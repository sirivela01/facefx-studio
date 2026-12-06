import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { SERVER_CONFIG } from '../config.js';
import { SeparationReport, TranscriptSegment } from '../types.js';

export interface MediaProbeInfo {
  durationSec: number;
  width: number;
  height: number;
  videoCodec: string;
  hasAudio: boolean;
  audioCodec?: string;
  audioSampleRate?: number;
}

export function runBinary(bin: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const tail = stderr.slice(-1200);
        reject(new Error(`${path.basename(bin)} exited with code ${code}: ${tail}`));
      }
    });
  });
}

export async function runFfmpeg(args: string[]): Promise<{ stdout: string; stderr: string }> {
  return runBinary(SERVER_CONFIG.ffmpegPath, ['-y', '-hide_banner', ...args]);
}

export async function probeMedia(filePath: string): Promise<MediaProbeInfo> {
  const { stdout } = await runBinary(SERVER_CONFIG.ffprobePath, [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);
  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      duration?: string;
      sample_rate?: string;
    }>;
  };
  const streams = parsed.streams ?? [];
  const vStream = streams.find((s) => s.codec_type === 'video');
  const aStream = streams.find((s) => s.codec_type === 'audio');
  const durStr = parsed.format?.duration ?? vStream?.duration ?? aStream?.duration ?? '0';
  const durationSec = Math.max(0.1, Number.parseFloat(durStr) || 0.1);

  return {
    durationSec,
    width: vStream?.width ?? 1280,
    height: vStream?.height ?? 720,
    videoCodec: vStream?.codec_name ?? 'unknown',
    hasAudio: Boolean(aStream),
    audioCodec: aStream?.codec_name,
    audioSampleRate: aStream?.sample_rate ? Number.parseInt(aStream.sample_rate, 10) : undefined,
  };
}

/**
 * Ensures we have an MP4/MKV/HLS-compatible H.264 video-only intermediate stream.
 * If the uploaded file is already H.264/AVC in MP4/MOV, stream copy is instantaneous.
 * If the uploaded file is WebM (VP8/VP9/AV1) from browser recording, re-encodes once to H.264 cleanly.
 */
export async function prepareVideoOnlyStream(
  inputPath: string,
  probe: MediaProbeInfo,
  outVideoPath: string
): Promise<string> {
  const isH264 = probe.videoCodec.toLowerCase() === 'h264';
  if (isH264) {
    await runFfmpeg(['-i', inputPath, '-an', '-c:v', 'copy', '-movflags', '+faststart', outVideoPath]);
  } else {
    await runFfmpeg([
      '-i',
      inputPath,
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-g',
      '60',
      '-movflags',
      '+faststart',
      outVideoPath,
    ]);
  }
  return outVideoPath;
}

export async function extractAudioWav(inputPath: string, outWavPath: string): Promise<void> {
  await runFfmpeg([
    '-i',
    inputPath,
    '-vn',
    '-acodec',
    'pcm_s16le',
    '-ar',
    '48000',
    '-ac',
    '2',
    outWavPath,
  ]);
}

export async function extractWhisperAudioMp3(wavPath: string, outMp3Path: string): Promise<void> {
  await runFfmpeg([
    '-i',
    wavPath,
    '-vn',
    '-ac',
    '1',
    '-ar',
    '16000',
    '-b:a',
    '64k',
    outMp3Path,
  ]);
}

/**
 * Extracts up to ~75s of clean speech audio from detected segments for consented voice cloning.
 */
export async function extractSpeakerCloneSample(
  sourceAudioPath: string,
  segments: TranscriptSegment[],
  outMp3Path: string
): Promise<void> {
  const usable = segments.filter((s) => s.end - s.start >= 0.8 && s.text.trim().length > 2);
  if (usable.length === 0) {
    await runFfmpeg([
      '-i',
      sourceAudioPath,
      '-t',
      '75',
      '-ac',
      '1',
      '-ar',
      '44100',
      '-b:a',
      '128k',
      outMp3Path,
    ]);
    return;
  }

  let accumulated = 0;
  const chosen: TranscriptSegment[] = [];
  for (const seg of usable) {
    const dur = Math.min(20, seg.end - seg.start);
    if (accumulated + dur > 75 && chosen.length > 0) break;
    chosen.push(seg);
    accumulated += dur;
  }

  // Merge segments with FFmpeg trim+concat filter
  const filters: string[] = [];
  const concatInputs: string[] = [];
  chosen.forEach((seg, idx) => {
    const start = Math.max(0, seg.start);
    const end = Math.max(start + 0.5, seg.end);
    filters.push(`[0:a]atrim=start=${start.toFixed(3)}:end=${end.toFixed(3)},asetpts=PTS-STARTPTS[a${idx}]`);
    concatInputs.push(`[a${idx}]`);
  });
  const filterGraph = `${filters.join(';')};${concatInputs.join('')}concat=n=${chosen.length}:v=0:a=1[out]`;

  await runFfmpeg([
    '-i',
    sourceAudioPath,
    '-filter_complex',
    filterGraph,
    '-map',
    '[out]',
    '-ac',
    '1',
    '-ar',
    '44100',
    '-b:a',
    '128k',
    outMp3Path,
  ]);
}

export async function measureMeanVolumeDb(audioPath: string): Promise<number> {
  const { stderr } = await runFfmpeg(['-i', audioPath, '-af', 'volumedetect', '-f', 'null', '-']);
  const match = stderr.match(/mean_volume:\s*([-\d.]+)\s*dB/i);
  return match ? Number.parseFloat(match[1]) : -91;
}

/**
 * Derives background music bed cleanly from original audio minus isolated vocals.
 * Checks residual energy truthfully: if no distinct music bed exists or residual bleed/distortion
 * fails threshold, refuses to produce muddy overlapping audio and explains why.
 */
export async function deriveBackgroundMusicBed(
  originalWavPath: string,
  isolatedVocalsPath: string,
  outMusicWavPath: string
): Promise<SeparationReport> {
  const origMeanDb = await measureMeanVolumeDb(originalWavPath);

  await runFfmpeg([
    '-i',
    originalWavPath,
    '-i',
    isolatedVocalsPath,
    '-filter_complex',
    '[0:a]aresample=48000[orig];[1:a]aresample=48000,aformat=channel_layouts=stereo[voc];[orig][voc]amix=inputs=2:duration=first:weights=1 -1:normalize=0[res]',
    '-map',
    '[res]',
    '-acodec',
    'pcm_s16le',
    '-ar',
    '48000',
    '-ac',
    '2',
    outMusicWavPath,
  ]);

  const resMeanDb = await measureMeanVolumeDb(outMusicWavPath);
  const diffDb = origMeanDb - resMeanDb;

  // If residual is essentially silent (< -48 dB or > 26 dB quieter than original), there was no background music
  if (resMeanDb < -48 || diffDb > 26) {
    try {
      fs.rmSync(outMusicWavPath, { force: true });
    } catch {
      // ignore
    }
    return {
      preservedBackgroundMusic: false,
      method: 'elevenlabs_audio_isolation',
      musicEnergyDb: resMeanDb,
      explanation:
        'Vocal isolation succeeded, and analysis detected virtually no separate background music bed (speech-only source audio). Clean translated voice tracks were generated without residual noise.',
    };
  }

  // If residual energy >= original energy (phase mismatch / severe echo bleed), avoid poor quality overlap
  if (diffDb < 1.2) {
    try {
      fs.rmSync(outMusicWavPath, { force: true });
    } catch {
      // ignore
    }
    return {
      preservedBackgroundMusic: false,
      method: 'elevenlabs_audio_isolation',
      musicEnergyDb: resMeanDb,
      explanation:
        'Background music and speech are tightly coupled with heavy reverb/phase differences, so subtracting vocals cleanly without voice ghosting is not reliable. Generated clean translated speech-only tracks instead of low-quality overlapping audio.',
    };
  }

  return {
    preservedBackgroundMusic: true,
    method: 'elevenlabs_audio_isolation',
    musicEnergyDb: resMeanDb,
    explanation: `Background music/ambience separated via ElevenLabs Audio Isolation + phase subtraction (residual bed ${resMeanDb.toFixed(1)} dB) and mixed beneath translated speech with automatic vocal ducking.`,
  };
}
