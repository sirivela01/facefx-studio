import fs from 'node:fs';
import path from 'node:path';
import { runFfmpeg } from '../ffmpeg/ffmpegRunner.js';
import { AudioTrackManifest } from '../types.js';

/**
 * Generates an HLS VOD package with one shared video rendition (`v0/prog.m3u8`)
 * and separate selectable audio renditions (`a_<code >/prog.m3u8`) declared in `master.m3u8`.
 */
export async function buildHlsMultiAudioPackage(params: {
  videoOnlyPath: string;
  tracksDir: string;
  tracks: AudioTrackManifest[];
  hlsDir: string;
}): Promise<void> {
  const { videoOnlyPath, tracksDir, tracks, hlsDir } = params;
  fs.rmSync(hlsDir, { recursive: true, force: true });
  fs.mkdirSync(hlsDir, { recursive: true });

  const vDir = path.join(hlsDir, 'v0');
  fs.mkdirSync(vDir, { recursive: true });

  // Package shared video stream once into HLS TS segments (instant stream copy when already H.264)
  await runFfmpeg([
    '-i',
    videoOnlyPath,
    '-an',
    '-c:v',
    'copy',
    '-f',
    'hls',
    '-hls_time',
    '4',
    '-hls_playlist_type',
    'vod',
    '-hls_segment_filename',
    path.join(vDir, 'seg_%04d.ts'),
    path.join(vDir, 'prog.m3u8'),
  ]);

  // Package each selectable audio language into its own HLS rendition
  const mediaLines: string[] = [];
  for (const track of tracks) {
    const aFolder = `a_${track.code}`;
    const aDir = path.join(hlsDir, aFolder);
    fs.mkdirSync(aDir, { recursive: true });
    const srcM4a = path.join(tracksDir, track.m4aFileName);

    await runFfmpeg([
      '-i',
      srcM4a,
      '-vn',
      '-c:a',
      'copy',
      '-f',
      'hls',
      '-hls_time',
      '4',
      '-hls_playlist_type',
      'vod',
      '-hls_segment_filename',
      path.join(aDir, 'seg_%04d.ts'),
      path.join(aDir, 'prog.m3u8'),
    ]);

    const defaultFlag = track.isDefault ? 'YES' : 'NO';
    const autoSelect = track.isDefault ? 'YES' : 'YES';
    const safeLabel = track.label.replace(/"/g, "'");
    mediaLines.push(
      `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="${safeLabel}",LANGUAGE="${track.languageCode}",DEFAULT=${defaultFlag},AUTOSELECT=${autoSelect},URI="${aFolder}/prog.m3u8"`
    );
  }

  const masterContent = [
    '#EXTM3U',
    '#EXT-X-VERSION:4',
    '#EXT-X-INDEPENDENT-SEGMENTS',
    ...mediaLines,
    '#EXT-X-STREAM-INF:BANDWIDTH=2800000,CODECS="avc1.64001f,mp4a.40.2",AUDIO="audio"',
    'v0/prog.m3u8',
    '',
  ].join('\n');

  fs.writeFileSync(path.join(hlsDir, 'master.m3u8'), masterContent, 'utf8');
}

/**
 * Generates multi-audio downloadable containers (MKV and MP4) containing
 * 1 video stream + N discrete selectable labeled audio streams (NOT merged).
 */
export async function buildMultiAudioContainer(params: {
  videoOnlyPath: string;
  tracksDir: string;
  tracks: AudioTrackManifest[];
  format: 'mkv' | 'mp4';
  outPath: string;
}): Promise<void> {
  const { videoOnlyPath, tracksDir, tracks, format, outPath } = params;
  const args: string[] = ['-i', videoOnlyPath];

  for (const t of tracks) {
    args.push('-i', path.join(tracksDir, t.m4aFileName));
  }

  args.push('-map', '0:v:0');
  tracks.forEach((_, idx) => {
    args.push('-map', `${idx + 1}:a:0`);
  });

  args.push('-c:v', 'copy', '-c:a', 'copy');

  tracks.forEach((t, idx) => {
    args.push(`-metadata:s:a:${idx}`, `language=${t.iso639_2}`);
    args.push(`-metadata:s:a:${idx}`, `title=${t.label}`);
    args.push(`-metadata:s:a:${idx}`, `handler_name=${t.label}`);
    args.push(`-disposition:a:${idx}`, t.isDefault ? 'default' : '0');
  });

  if (format === 'mp4') {
    args.push('-movflags', '+faststart', '-f', 'mp4');
  } else {
    args.push('-f', 'matroska');
  }

  args.push(outPath);
  await runFfmpeg(args);
}

export async function buildSingleLanguageMp4(params: {
  videoOnlyPath: string;
  audioM4aPath: string;
  iso639_2: string;
  label: string;
  outPath: string;
}): Promise<void> {
  const { videoOnlyPath, audioM4aPath, iso639_2, label, outPath } = params;
  await runFfmpeg([
    '-i',
    videoOnlyPath,
    '-i',
    audioM4aPath,
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    '-c:v',
    'copy',
    '-c:a',
    'copy',
    '-metadata:s:a:0',
    `language=${iso639_2}`,
    '-metadata:s:a:0',
    `title=${label}`,
    '-disposition:a:0',
    'default',
    '-movflags',
    '+faststart',
    '-f',
    'mp4',
    outPath,
  ]);
}
