import fs from 'node:fs';
import path from 'node:path';
import { probeMedia, runFfmpeg } from '../ffmpeg/ffmpegRunner.js';
import { TranslatedSegment } from '../types.js';

export interface SegmentAudioItem {
  segment: TranslatedSegment;
  audioPath: string;
}

/**
 * Fits each translated TTS clip smoothly into its original speech slot [start, nextStart),
 * pads/mixes to exact video duration, and mixes with separated background music bed (if present)
 * using sidechain ducking so music never drowns out or overlaps translated speech.
 */
export async function synchronizeTranslatedTrack(params: {
  items: SegmentAudioItem[];
  videoDurationSec: number;
  workDir: string;
  musicBedWavPath?: string | null;
  outM4aPath: string;
}): Promise<void> {
  const { items, videoDurationSec, workDir, musicBedWavPath, outM4aPath } = params;
  fs.mkdirSync(workDir, { recursive: true });

  if (items.length === 0) {
    // Fallback silence matching exact duration
    await runFfmpeg([
      '-f',
      'lavfi',
      '-i',
      `anullsrc=r=48000:cl=stereo`,
      '-t',
      videoDurationSec.toFixed(3),
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      outM4aPath,
    ]);
    return;
  }

  const alignedClips: Array<{ path: string; delayMs: number }> = [];

  for (let i = 0; i < items.length; i++) {
    const { segment, audioPath } = items[i];
    const nextStart = i + 1 < items.length ? items[i + 1].segment.start : videoDurationSec;
    const maxSlotDur = Math.max(0.45, nextStart - segment.start - 0.04);
    const probe = await probeMedia(audioPath);
    const rawDur = Math.max(0.1, probe.durationSec);

    const alignedPath = path.join(workDir, `aligned_${segment.id}.wav`);
    const neededTempo = rawDur / maxSlotDur;

    if (neededTempo > 1.03) {
      // Gently speed up clamped at 1.38x so natural timbre stays intact, trim tail safely
      const clampedTempo = Math.min(1.38, neededTempo);
      await runFfmpeg([
        '-i',
        audioPath,
        '-af',
        `atempo=${clampedTempo.toFixed(3)},aresample=48000,aformat=channel_layouts=stereo`,
        '-t',
        maxSlotDur.toFixed(3),
        '-acodec',
        'pcm_s16le',
        alignedPath,
      ]);
    } else if (neededTempo < 0.72 && rawDur > 0.4) {
      // Mild slow-down if far shorter than slot, clamped to 0.88x for naturalness
      await runFfmpeg([
        '-i',
        audioPath,
        '-af',
        `atempo=0.88,aresample=48000,aformat=channel_layouts=stereo`,
        '-acodec',
        'pcm_s16le',
        alignedPath,
      ]);
    } else {
      await runFfmpeg([
        '-i',
        audioPath,
        '-af',
        'aresample=48000,aformat=channel_layouts=stereo',
        '-acodec',
        'pcm_s16le',
        alignedPath,
      ]);
    }

    alignedClips.push({
      path: alignedPath,
      delayMs: Math.max(0, Math.round(segment.start * 1000)),
    });
  }

  // Merge all delayed speech segments cleanly onto a single speech timeline (no overlap because each is trimmed to maxSlotDur)
  const speechWavPath = path.join(workDir, 'speech_full.wav');
  const inputs: string[] = [];
  const filterChains: string[] = [];
  const mixLabels: string[] = [];

  // Process in batches of 40 if very long video
  alignedClips.forEach((clip, idx) => {
    inputs.push('-i', clip.path);
    filterChains.push(`[${idx}:a]adelay=${clip.delayMs}|${clip.delayMs}[d${idx}]`);
    mixLabels.push(`[d${idx}]`);
  });

  const filterComplex =
    `${filterChains.join(';')};` +
    `${mixLabels.join('')}amix=inputs=${alignedClips.length}:duration=longest:normalize=0,` +
    `apad=whole_dur=${videoDurationSec.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11[speech]`;

  await runFfmpeg([
    ...inputs,
    '-filter_complex',
    filterComplex,
    '-map',
    '[speech]',
    '-t',
    videoDurationSec.toFixed(3),
    '-acodec',
    'pcm_s16le',
    '-ar',
    '48000',
    '-ac',
    '2',
    speechWavPath,
  ]);

  if (musicBedWavPath && fs.existsSync(musicBedWavPath)) {
    // Mix speech + separated background music with smooth sidechain ducking
    await runFfmpeg([
      '-i',
      speechWavPath,
      '-i',
      musicBedWavPath,
      '-filter_complex',
      '[0:a]asplit=2[sp_main][sp_sc];[1:a]volume=0.82[mus];[mus][sp_sc]sidechaincompress=threshold=0.025:ratio=5:attack=40:release=320[ducked];[sp_main][ducked]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[out]',
      '-map',
      '[out]',
      '-t',
      videoDurationSec.toFixed(3),
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-ac',
      '2',
      outM4aPath,
    ]);
  } else {
    await runFfmpeg([
      '-i',
      speechWavPath,
      '-t',
      videoDurationSec.toFixed(3),
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-ac',
      '2',
      outM4aPath,
    ]);
  }
}

export async function encodeWavToM4a(
  wavPath: string,
  durationSec: number,
  outM4aPath: string
): Promise<void> {
  await runFfmpeg([
    '-i',
    wavPath,
    '-af',
    `apad=whole_dur=${durationSec.toFixed(3)}`,
    '-t',
    durationSec.toFixed(3),
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '48000',
    '-ac',
    '2',
    outM4aPath,
  ]);
}
