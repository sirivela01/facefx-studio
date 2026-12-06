import fs from 'node:fs';
import path from 'node:path';
import { SERVER_CONFIG } from '../config.js';
import {
  deriveBackgroundMusicBed,
  extractAudioWav,
  extractSpeakerCloneSample,
  extractWhisperAudioMp3,
  prepareVideoOnlyStream,
} from '../ffmpeg/ffmpegRunner.js';
import { getLanguageByCode } from '../languages.js';
import { translateSegmentsWithGemini } from '../providers/geminiTranslator.js';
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
  TranslationJobState,
  VoiceGenerationMode,
} from '../types.js';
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

    updateJob({ status: 'processing', progress: 8, stage: 'Extracting audio & preparing video stream...' });

    const videoOnlyPath = path.join(videoDir, 'video_only.mp4');
    if (!fs.existsSync(videoOnlyPath)) {
      await prepareVideoOnlyStream(
        meta.originalPath,
        {
          durationSec: meta.durationSec,
          width: meta.width,
          height: meta.height,
          videoCodec: meta.videoCodec,
          hasAudio: meta.hasAudio,
        },
        videoOnlyPath
      );
      meta.normalizedVideoPath = videoOnlyPath;
      saveVideoMeta(meta);
    }

    const originalWavPath = path.join(workDir, 'original_48k.wav');
    await extractAudioWav(meta.originalPath, originalWavPath);

    const whisperMp3Path = path.join(workDir, 'whisper_16k.mp3');
    await extractWhisperAudioMp3(originalWavPath, whisperMp3Path);

    // Step 2: Optional Speech / Background Music Separation
    updateJob({
      progress: 18,
      stage: job.preserveBackgroundMusic
        ? 'Separating speech & background music bed...'
        : 'Analyzing source audio...',
    });

    let cleanSpeechForAsrPath = whisperMp3Path;
    let musicBedWavPath: string | null = null;
    let isolatedVocalsPath: string | null = null;
    let separationReport: SeparationReport = {
      preservedBackgroundMusic: false,
      method: 'none',
      explanation: 'Background music preservation disabled by creator.',
    };

    if (job.preserveBackgroundMusic) {
      if (SERVER_CONFIG.elevenlabsApiKey) {
        try {
          const vocalsMp3 = path.join(workDir, 'isolated_vocals.mp3');
          await isolateVocalsWithElevenLabs(whisperMp3Path, vocalsMp3);
          isolatedVocalsPath = vocalsMp3;

          const musicCandidateWav = path.join(workDir, 'music_bed.wav');
          separationReport = await deriveBackgroundMusicBed(
            originalWavPath,
            vocalsMp3,
            musicCandidateWav
          );
          if (separationReport.preservedBackgroundMusic && fs.existsSync(musicCandidateWav)) {
            musicBedWavPath = musicCandidateWav;
          }
          cleanSpeechForAsrPath = vocalsMp3;
        } catch (sepErr) {
          separationReport = {
            preservedBackgroundMusic: false,
            method: 'unavailable',
            explanation: `Speech/music separation could not isolate cleanly (${
              sepErr instanceof Error ? sepErr.message : 'isolation error'
            }). Generated clean speech-only dubbed tracks instead of overlapping voices.`,
          };
        }
      } else {
        separationReport = {
          preservedBackgroundMusic: false,
          method: 'unavailable',
          explanation:
            'ELEVENLABS_API_KEY is not configured on the server for neural speech/background separation. Generated clean translated voice tracks without overlapping original speech.',
        };
      }
    }

    // Step 3: Multilingual Speech Recognition (Whisper)
    updateJob({ progress: 30, stage: 'Detecting spoken language & transcribing speech (Whisper)...' });
    const asr = await transcribeAudio(cleanSpeechForAsrPath, meta.durationSec, job.sourceLanguageHint);
    const origLang = getLanguageByCode(asr.languageCode);

    meta.originalLanguage = origLang.code;
    meta.originalLanguageName = origLang.label;
    meta.transcriptSegments = asr.segments;
    meta.separationReport = separationReport;
    saveVideoMeta(meta);

    updateJob({
      progress: 40,
      originalLanguage: origLang.code,
      originalLanguageName: origLang.label,
      separationReport,
      stage: `Detected ${origLang.label} (${asr.segments.length} segments). Preparing speaker voice profile...`,
    });

    // Step 4: Consent-based voice profile (ElevenLabs Instant Voice Clone when opted in)
    if (job.voiceCloneConsent && SERVER_CONFIG.elevenlabsApiKey) {
      updateJob({ progress: 45, stage: 'Creating authorized speaker voice profile (consented)...' });
      const cloneSampleMp3 = path.join(workDir, 'speaker_sample.mp3');
      await extractSpeakerCloneSample(
        isolatedVocalsPath || originalWavPath,
        asr.segments,
        cloneSampleMp3
      );
      ephemeralVoiceId = await createConsentedSpeakerClone(
        cloneSampleMp3,
        `FaceFX-${meta.videoId}-${Date.now()}`
      );
    }

    // Step 5: Always include Original Audio track as default first track
    const tracks: AudioTrackManifest[] = [];
    const origM4a = `track_${origLang.code}.m4a`;
    await encodeWavToM4a(originalWavPath, meta.durationSec, path.join(tracksDir, origM4a));
    tracks.push({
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
      segments: asr.segments.map((s) => ({ ...s, translatedText: s.text })),
    });

    // Optional dedicated Original + Background Music track when music bed was isolated separately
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

    // Step 6: Translate & Synthesize every selected target language (deduplicating original language)
    const uniqueTargets = Array.from(
      new Set(
        job.targetLanguages
          .map((c) => getLanguageByCode(c).code)
          .filter((c) => c !== origLang.code)
      )
    );

    const perLangShare = uniqueTargets.length > 0 ? 40 / uniqueTargets.length : 40;
    const completedLangs: string[] = [origLang.code];

    for (let tIdx = 0; tIdx < uniqueTargets.length; tIdx++) {
      const targetCode = uniqueTargets[tIdx];
      const tgtLang = getLanguageByCode(targetCode);
      const basePct = 48 + Math.round(tIdx * perLangShare);

      updateJob({
        progress: basePct,
        stage: `Translating & dubbing ${tgtLang.label} (${tIdx + 1}/${uniqueTargets.length})...`,
      });

      const translatedSegments = await translateSegmentsWithGemini(
        asr.segments,
        origLang.code,
        tgtLang.code
      );

      const langSegDir = path.join(workDir, `tts_${tgtLang.code}`);
      fs.mkdirSync(langSegDir, { recursive: true });

      const segmentItems: SegmentAudioItem[] = [];
      let usedVoiceMode: VoiceGenerationMode = 'elevenlabs_tts';

      for (const seg of translatedSegments) {
        const synth = await synthesizeTranslatedSegment({
          text: seg.translatedText,
          targetLanguageCode: tgtLang.code,
          outAudioBasePath: path.join(langSegDir, `seg_${seg.id}`),
          clonedVoiceId: ephemeralVoiceId,
        });
        usedVoiceMode = synth.voiceMode;
        segmentItems.push({ segment: seg, audioPath: synth.audioPath });
      }

      const trackM4a = `track_${tgtLang.code}.m4a`;
      await synchronizeTranslatedTrack({
        items: segmentItems,
        videoDurationSec: meta.durationSec,
        workDir: path.join(workDir, `sync_${tgtLang.code}`),
        musicBedWavPath,
        outM4aPath: path.join(tracksDir, trackM4a),
      });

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
    }

    // Step 7: Package HLS Multi-Audio stream + Downloadable Multi-Audio MKV & MP4 containers
    updateJob({ progress: 90, stage: 'Packaging HLS multi-audio stream for seamless web playback...' });
    await buildHlsMultiAudioPackage({
      videoOnlyPath,
      tracksDir,
      tracks,
      hlsDir,
    });

    updateJob({ progress: 95, stage: 'Muxing Multi-Audio MKV & MP4 downloadable packages...' });
    const allMkvPath = path.join(videoDir, 'all_languages.mkv');
    const allMp4Path = path.join(videoDir, 'all_languages.mp4');

    await buildMultiAudioContainer({
      videoOnlyPath,
      tracksDir,
      tracks,
      format: 'mkv',
      outPath: allMkvPath,
    });
    await buildMultiAudioContainer({
      videoOnlyPath,
      tracksDir,
      tracks,
      format: 'mp4',
      outPath: allMp4Path,
    });

    meta.tracks = tracks;
    meta.hlsReady = true;
    meta.mkvReady = true;
    meta.mp4Ready = true;
    meta.published = true;
    saveVideoMeta(meta);

    updateJob({
      status: 'completed',
      progress: 100,
      stage: `Completed! ${tracks.length} selectable audio tracks ready & published.`,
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
      // ignore scratch cleanup failure
    }
  }
}
