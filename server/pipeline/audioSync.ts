import fs from 'node:fs';
import { probeMedia, runFfmpeg } from '../ffmpeg/ffmpegRunner.js';
import { TranslatedSegment } from '../types.js';
import { runWithConcurrency } from '../utils/concurrency.js';

export interface SegmentAudioItem {
  segment: TranslatedSegment;
  audioPath: string;
}

/**
 * Single-pass FFmpeg segment timing, alignment, normalization, and background-music ducking.
 * Probes segment durations in parallel and runs ONE FFmpeg filtergraph per language
 * (eliminating N per-segment intermediate WAV transcodes).
 */
export async function synchronizeTranslatedTrack(params: {
  items: SegmentAudioItem[];
  videoDurationSec: number;
  musicBedWavPath?: string | null;
  outM4aPath: string;
}): Promise<void> {
  const { items, videoDurationSec, musicBedWavPath, outM4aPath } = params;

  if (items.length === 0) {
    await runFfmpeg([
      '-f',
      'lavfi',
      '-i',
      'anullsrc=r=48000:cl=stereo',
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

  // Probe all synthesized segment durations concurrently
  const probes = await runWithConcurrency(items, 4, async (item) => probeMedia(item.audioPath));

  const inputs: string[] = [];
  const filterChains: string[] = [];
  const mixLabels: string[] = [];

  for (let i = 0; i < items.length; i++) {
    const { segment, audioPath } = items[i];
    const nextStart = i + 1 < items.length ? items[i + 1].segment.start : videoDurationSec;
    const maxSlotDur = Math.max(0.45, nextStart - segment.start - 0.03);
    const rawDur = Math.max(0.1, probes[i].durationSec);
    const neededTempo = rawDur / maxSlotDur;
    const delayMs = Math.max(0, Math.round(segment.start * 1000));

    inputs.push('-i', audioPath);

    let chain = `[${i}:a]`;
    if (neededTempo > 1.03) {
      const clampedTempo = Math.min(1.38, neededTempo);
      chain += `atempo=${clampedTempo.toFixed(3)},atrim=0:${maxSlotDur.toFixed(3)},`;
    } else if (neededTempo < 0.72 && rawDur > 0.4) {
      chain += `atempo=0.88,`;
    }
    chain += `aresample=48000,aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs}[d${i}]`;
    filterChains.push(chain);
    mixLabels.push(`[d${i}]`);
  }

  const hasMusic = Boolean(musicBedWavPath && fs.existsSync(musicBedWavPath));
  if (hasMusic && musicBedWavPath) {
    const musicInputIdx = items.length;
    inputs.push('-i', musicBedWavPath);
    const filterComplex =
      `${filterChains.join(';')};` +
      `${mixLabels.join('')}amix=inputs=${items.length}:duration=longest:normalize=0,` +
      `apad=whole_dur=${videoDurationSec.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11,asplit=2[sp_main][sp_sc];` +
      `[${musicInputIdx}:a]volume=0.82[mus];` +
      `[mus][sp_sc]sidechaincompress=threshold=0.025:ratio=5:attack=40:release=320[ducked];` +
      `[sp_main][ducked]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[out]`;

    await runFfmpeg([
      ...inputs,
      '-filter_complex',
      filterComplex,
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
    const filterComplex =
      `${filterChains.join(';')};` +
      `${mixLabels.join('')}amix=inputs=${items.length}:duration=longest:normalize=0,` +
      `apad=whole_dur=${videoDurationSec.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11[out]`;

    await runFfmpeg([
      ...inputs,
      '-filter_complex',
      filterComplex,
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
