import fs from 'node:fs';
import path from 'node:path';
import { SERVER_CONFIG } from '../config.js';
import {
  consolidateTranscriptSegments,
  deriveBackgroundMusicBed,
  extractAudioPairSinglePass,
  extractSpeakerCloneSample,
  prepareVideoOnlyFast,
} from '../ffmpeg/ffmpegRunner.js';
import { getLanguageByCode } from '../languages.js';
import { translateAllLanguagesWithGemini } from '../providers/geminiTranslator.js';
import {
  createConsentedSpeakerClone,
  deleteClonedVoice,
  isolateVocalsWithElevenLabs,
  synthesizeTranslatedSegment,
} from '../providers/voiceProvider.js';
import { transcribeAudio } from '../providers/whisperProvider.js';
import {
  getJobState,
  getTmpDir,
  getVideoDir,
  getVideoMeta,
  saveJobState,
  saveVideoMeta,
} from '../storage/store.js';
import {
  AudioTrackManifest,
  SeparationReport,
  TranslatedSegment,
  TranslationJobState,
  VoiceGenerationMode,
} from '../types.js';
import { runWithConcurrency } from '../utils/concurrency.js';
import { encodeWavToM4a, SegmentAudioItem, synchronizeTranslatedTrack } from './audioSync.js';
import { buildHlsMultiAudioPackage, buildMultiAudioContainer } from './mediaPackager.js';

export function startTranslationJobAsync(jobId: string): void {
  setImmediate(() => {
    void executeTranslationJob(jobId);
  });
}

async function executeTranslationJob(jobId: string): Promise<void> {
  const job = getJobState(jobId);
  if (!job) return;
  const meta = getVideoMeta(job.videoId);
  if (!meta) {
    saveJobState({
      ...job,
      status: 'failed',
      stage: 'Video not found',
      error: `Video ${job.videoId} was removed or expired.`,
    });
    return;
  }

  const startedAt = Date.now();
  const updateJob = (patch: Partial<TranslationJobState>) => {
    const latest = getJobState(jobId);
    if (!latest) return;
    saveJobState({ ...latest, ...patch });
  };

  const workDir = path.join(getTmpDir(), `job_${jobId}`);
  const videoDir = getVideoDir(meta.videoId);
  const tracksDir = path.join(videoDir, 'tracks');
  const hlsDir = path.join(videoDir, 'hls');
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(tracksDir, { recursive: true });

  let ephemeralVoiceId: string | null = null;

  try {
    if (!meta.hasAudio) {
      throw new Error('Uploaded video has no audio stream to transcribe or translate.');
    }

    // STEP 1 (<0.5s): Extract audio pair + stream-copy video stream concurrently (zero video re-encoding)
    updateJob({ status: 'processing', progress: 10, stage: 'Extracting audio & stream-copying video track...' });

    const originalWavPath = path.join(workDir, 'original_48k.wav');
    const whisperMp3Path = path.join(workDir, 'whisper_16k.mp3');

    const [{ videoOnlyPath, isH264 }] = await Promise.all([
      prepareVideoOnlyFast(
        meta.originalPath,
        {
          durationSec: meta.durationSec,
          width: meta.width,
          height: meta.height,
          videoCodec: meta.videoCodec,
          hasAudio: meta.hasAudio,
        },
        videoDir
      ),
      extractAudioPairSinglePass(meta.originalPath, originalWavPath, whisperMp3Path),
    ]);

    meta.normalizedVideoPath = videoOnlyPath;
    saveVideoMeta(meta);

    // STEP 2 (Parallel): Run Vocal/Music Isolation AND Whisper Speech Recognition simultaneously!
    updateJob({
      progress: 22,
      stage: job.preserveBackgroundMusic
        ? 'Transcribing speech (Whisper) & isolating background music in parallel...'
        : 'Detecting language & transcribing speech (Whisper)...',
    });

    const isolationPromise = (async (): Promise<{
      report: SeparationReport;
      musicBedPath: string | null;
      vocalsPath: string | null;
    }> => {
      if (!job.preserveBackgroundMusic) {
        return {
          report: {
            preservedBackgroundMusic: false,
            method: 'none',
            explanation: 'Background music preservation disabled by creator.',
          },
          musicBedPath: null,
          vocalsPath: null,
        };
      }
      if (!SERVER_CONFIG.elevenlabsApiKey) {
        return {
          report: {
            preservedBackgroundMusic: false,
            method: 'unavailable',
            explanation:
              'ELEVENLABS_API_KEY is not configured for neural speech/background separation. Generated clean translated voice tracks.',
          },
          musicBedPath: null,
          vocalsPath: null,
        };
      }
      try {
        const vocalsMp3 = path.join(workDir, 'isolated_vocals.mp3');
        await isolateVocalsWithElevenLabs(whisperMp3Path, vocalsMp3);
        const musicCandidateWav = path.join(workDir, 'music_bed.wav');
        const report = await deriveBackgroundMusicBed(originalWavPath, vocalsMp3, musicCandidateWav);
        return {
          report,
          musicBedPath: report.preservedBackgroundMusic && fs.existsSync(musicCandidateWav) ? musicCandidateWav : null,
          vocalsPath: vocalsMp3,
        };
      } catch (sepErr) {
        return {
          report: {
            preservedBackgroundMusic: false,
            method: 'unavailable',
            explanation: `Speech/music separation could not isolate cleanly (${
              sepErr instanceof Error ? sepErr.message : 'isolation error'
            }). Generated clean speech-only dubbed tracks instead of overlapping voices.`,
          },
          musicBedPath: null,
          vocalsPath: null,
        };
      }
    })();

    const [isoResult, rawAsr] = await Promise.all([
      isolationPromise,
      transcribeAudio(whisperMp3Path, meta.durationSec, job.sourceLanguageHint),
    ]);

    const origLang = getLanguageByCode(rawAsr.languageCode);
    const segments = consolidateTranscriptSegments(rawAsr.segments);
    const musicBedWavPath = isoResult.musicBedPath;
    const isolatedVocalsPath = isoResult.vocalsPath;
    const separationReport = isoResult.report;

    meta.originalLanguage = origLang.code;
    meta.originalLanguageName = origLang.label;
    meta.transcriptSegments = segments;
    meta.separationReport = separationReport;
    saveVideoMeta(meta);

    const uniqueTargets = Array.from(
      new Set(
        job.targetLanguages
          .map((c) => getLanguageByCode(c).code)
          .filter((c) => c !== origLang.code)
      )
    );

    // STEP 3 (Parallel): Batch-translate ALL target languages in 1 Gemini call
    // + encode original M4A + optionally create consented speaker clone simultaneously!
    updateJob({
      progress: 42,
      originalLanguage: origLang.code,
      originalLanguageName: origLang.label,
      separationReport,
      stage: `Detected ${origLang.label} (${segments.length} phrases). Translating all ${uniqueTargets.length} languages in parallel...`,
    });

    const origM4a = `track_${origLang.code}.m4a`;
    const clonePromise = (async (): Promise<string | null> => {
      if (!job.voiceCloneConsent || !SERVER_CONFIG.elevenlabsApiKey) return null;
      const cloneSampleMp3 = path.join(workDir, 'speaker_sample.mp3');
      await extractSpeakerCloneSample(isolatedVocalsPath || originalWavPath, segments, cloneSampleMp3);
      return createConsentedSpeakerClone(cloneSampleMp3, `FaceFX-${meta.videoId}-${Date.now()}`);
    })();

    const [translationMap, , clonedVoiceId] = await Promise.all([
      translateAllLanguagesWithGemini(segments, origLang.code, uniqueTargets),
      encodeWavToM4a(originalWavPath, meta.durationSec, path.join(tracksDir, origM4a)),
      clonePromise,
    ]);
    ephemeralVoiceId = clonedVoiceId;

    const tracks: AudioTrackManifest[] = [
      {
        code: origLang.code,
        languageCode: origLang.code,
        iso639_2: origLang.iso639_2,
        label: `${origLang.label} (Original)`,
        type: 'original',
        isDefault: true,
        audioUrl: `/api/video-translation/audio/${meta.videoId}/${origLang.code}`,
        downloadSingleUrl: `/api/video-translation/download/${meta.videoId}?mode=single&language=${origLang.code}&format=mp4`,
        voiceMode: 'original',
        m4aFileName: origM4a,
        segments: segments.map((s) => ({ ...s, translatedText: s.text })),
      },
    ];

    if (musicBedWavPath && isolatedVocalsPath && fs.existsSync(musicBedWavPath)) {
      const origMusicCode = `${origLang.code}-bgm`;
      const origMusicM4a = `track_${origMusicCode}.m4a`;
      await encodeWavToM4a(originalWavPath, meta.durationSec, path.join(tracksDir, origMusicM4a));
      tracks.push({
        code: origMusicCode,
        languageCode: origLang.code,
        iso639_2: origLang.iso639_2,
        label: `${origLang.label} (Original + Background Music)`,
        type: 'original_music',
        isDefault: false,
        audioUrl: `/api/video-translation/audio/${meta.videoId}/${origMusicCode}`,
        downloadSingleUrl: `/api/video-translation/download/${meta.videoId}?mode=single&language=${origMusicCode}&format=mp4`,
        voiceMode: 'original',
        m4aFileName: origMusicM4a,
        notes: 'Original spoken dialogue with preserved background music mix.',
      });
    }

    // STEP 4: Bounded-Concurrency TTS Worker Pool across ALL languages & segments simultaneously!
    const ttsTasks: Array<{
      langCode: string;
      seg: TranslatedSegment;
      outBase: string;
    }> = [];
    for (const langCode of uniqueTargets) {
      const segDir = path.join(workDir, `tts_${langCode}`);
      fs.mkdirSync(segDir, { recursive: true });
      const langSegs = translationMap.get(langCode) ?? [];
      for (const seg of langSegs) {
        ttsTasks.push({ langCode, seg, outBase: path.join(segDir, `seg_${seg.id}`) });
      }
    }

    updateJob({
      progress: 56,
      stage: `Generating ${ephemeralVoiceId ? 'cloned-voice ' : ''}speech for ${uniqueTargets.length} languages (${ttsTasks.length} clips in parallel)...`,
    });

    const perLangItems = new Map<string, SegmentAudioItem[]>();
    const perLangVoiceMode = new Map<string, VoiceGenerationMode>();
    for (const c of uniqueTargets) perLangItems.set(c, []);

    let doneTts = 0;
    await runWithConcurrency(ttsTasks, 4, async (task) => {
      const synth = await synthesizeTranslatedSegment({
        text: task.seg.translatedText,
        targetLanguageCode: task.langCode,
        outAudioBasePath: task.outBase,
        clonedVoiceId: ephemeralVoiceId,
      });
      perLangItems.get(task.langCode)!.push({ segment: task.seg, audioPath: synth.audioPath });
      perLangVoiceMode.set(task.langCode, synth.voiceMode);
      doneTts++;
      if (doneTts % 2 === 0 || doneTts === ttsTasks.length) {
        const pct = 56 + Math.round((doneTts / Math.max(1, ttsTasks.length)) * 22);
        updateJob({
          progress: pct,
          stage: `Synthesized ${doneTts}/${ttsTasks.length} translated speech clips...`,
        });
      }
    });

    // STEP 5: Single-Pass FFmpeg Audio Sync per language (concurrency 2)
    updateJob({ progress: 80, stage: 'Synchronizing & ducking language audio tracks...' });
    const completedLangs: string[] = [origLang.code];

    await runWithConcurrency(uniqueTargets, 2, async (tgtCode) => {
      const tgtLang = getLanguageByCode(tgtCode);
      const items = (perLangItems.get(tgtCode) ?? []).sort((a, b) => a.segment.id - b.segment.id);
      const trackM4a = `track_${tgtLang.code}.m4a`;
      await synchronizeTranslatedTrack({
        items,
        videoDurationSec: meta.durationSec,
        musicBedWavPath,
        outM4aPath: path.join(tracksDir, trackM4a),
      });

      const usedVoiceMode = perLangVoiceMode.get(tgtCode) ?? 'elevenlabs_tts';
      const translatedSegments = translationMap.get(tgtCode) ?? [];

      tracks.push({
        code: tgtLang.code,
        languageCode: tgtLang.code,
        iso639_2: tgtLang.iso639_2,
        label: tgtLang.label,
        type: 'translated',
        isDefault: false,
        audioUrl: `/api/video-translation/audio/${meta.videoId}/${tgtLang.code}`,
        downloadSingleUrl: `/api/video-translation/download/${meta.videoId}?mode=single&language=${tgtLang.code}&format=mp4`,
        voiceMode: usedVoiceMode,
        m4aFileName: trackM4a,
        segments: translatedSegments,
        notes:
          usedVoiceMode === 'elevenlabs_cloned'
            ? 'Speaker-cloned voice (consented, ElevenLabs v3)'
            : usedVoiceMode === 'elevenlabs_tts'
              ? 'Licensed multilingual voice (ElevenLabs v3)'
              : usedVoiceMode === 'google_tts'
                ? 'Licensed multilingual voice (Google TTS)'
                : 'Licensed multilingual voice (OpenAI TTS)',
      });
      completedLangs.push(tgtLang.code);
      updateJob({ completedLanguages: [...completedLangs] });
    });

    // STEP 6: Package Multi-Audio MKV (always instant) + HLS & MP4 (when H.264) in parallel
    updateJob({ progress: 92, stage: 'Packaging HLS & multi-audio MKV/MP4 containers...' });
    const allMkvPath = path.join(videoDir, 'all_languages.mkv');
    const allMp4Path = path.join(videoDir, 'all_languages.mp4');

    const packTasks: Array<Promise<void>> = [
      buildMultiAudioContainer({
        videoOnlyPath,
        tracksDir,
        tracks,
        format: 'mkv',
        outPath: allMkvPath,
      }),
    ];

    if (isH264) {
      packTasks.push(
        buildHlsMultiAudioPackage({ videoOnlyPath, tracksDir, tracks, hlsDir }),
        buildMultiAudioContainer({
          videoOnlyPath,
          tracksDir,
          tracks,
          format: 'mp4',
          outPath: allMp4Path,
        })
      );
    }

    await Promise.all(packTasks);

    meta.tracks = tracks;
    meta.hlsReady = isH264;
    meta.mkvReady = true;
    meta.mp4Ready = isH264;
    meta.published = true;
    saveVideoMeta(meta);

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    updateJob({
      status: 'completed',
      progress: 100,
      stage: `Completed in ${elapsedSec}s! ${tracks.length} selectable audio tracks published.`,
      completedLanguages: completedLangs,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Translation pipeline failed unexpectedly.';
    updateJob({
      status: 'failed',
      stage: 'Translation failed',
      error: msg,
    });
  } finally {
    if (ephemeralVoiceId) {
      await deleteClonedVoice(ephemeralVoiceId);
    }
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}
