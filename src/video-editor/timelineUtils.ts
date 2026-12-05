import { AspectRatio, VideoClip } from '@/types/studio';

export function getClipEffectiveDuration(clip: VideoClip): number {
  const raw = Math.max(0.1, clip.trimEnd - clip.trimStart);
  return raw / Math.max(0.25, clip.speed);
}

export function getMainTrackClips(clips: VideoClip[]): VideoClip[] {
  return clips.filter((c) => c.layer === 0);
}

export function getTotalTimelineDuration(clips: VideoClip[]): number {
  const main = getMainTrackClips(clips);
  const mainDur = main.reduce((acc, c) => acc + getClipEffectiveDuration(c), 0);
  const overlayDur = clips
    .filter((c) => c.layer > 0)
    .reduce((max, c) => Math.max(max, getClipEffectiveDuration(c)), 0);
  return Math.max(0, mainDur, overlayDur);
}

export function getActiveMainClipAtTime(
  clips: VideoClip[],
  timelineSec: number
): { clip: VideoClip; localTime: number; clipElapsed: number; clipStartTimeline: number } | null {
  const main = getMainTrackClips(clips);
  let cursor = 0;
  for (const clip of main) {
    const dur = getClipEffectiveDuration(clip);
    if (timelineSec >= cursor && timelineSec <= cursor + dur + 0.001) {
      const elapsed = Math.max(0, Math.min(dur, timelineSec - cursor));
      const sourceOffset = elapsed * clip.speed;
      const localTime = clip.reversed
        ? Math.max(clip.trimStart, clip.trimEnd - sourceOffset)
        : Math.min(clip.trimEnd, clip.trimStart + sourceOffset);
      return {
        clip,
        localTime,
        clipElapsed: elapsed,
        clipStartTimeline: cursor,
      };
    }
    cursor += dur;
  }
  return null;
}

export function splitClipAtTimelineTime(
  clips: VideoClip[],
  targetId: string,
  timelineSec: number
): VideoClip[] {
  const main = getMainTrackClips(clips);
  let cursor = 0;
  for (const c of main) {
    const dur = getClipEffectiveDuration(c);
    if (c.id === targetId) {
      const elapsed = timelineSec - cursor;
      if (elapsed <= 0.15 || elapsed >= dur - 0.15) return clips;
      const splitSourceTime = c.trimStart + elapsed * c.speed;
      const uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const first: VideoClip = { ...c, trimEnd: splitSourceTime };
      const second: VideoClip = {
        ...c,
        id: `${c.id}_seg_${uid}`,
        name: `${c.name.replace(/\s+\(Part \d+\)$/, '')} (Part 2)`,
        trimStart: splitSourceTime,
      };
      const idx = clips.findIndex((x) => x.id === targetId);
      const next = [...clips];
      next.splice(idx, 1, first, second);
      return next;
    }
    cursor += dur;
  }
  return clips;
}

export function findClipAtTimelineTime(
  clips: VideoClip[],
  timelineSec: number
): VideoClip | null {
  return getActiveMainClipAtTime(clips, timelineSec)?.clip ?? null;
}

export function resetClipsToOriginal(clips: VideoClip[]): VideoClip[] {
  const seenSources = new Set<string>();
  const out: VideoClip[] = [];
  for (const clip of clips) {
    const key = clip.mediaKey || clip.objectUrl || clip.id;
    if (clip.layer === 0) {
      if (seenSources.has(key)) continue;
      seenSources.add(key);
    }
    out.push({
      ...clip,
      name: clip.name.replace(/\s+\((?:Part|Seg)\s*\d+\)$/i, ''),
      trimStart: 0,
      trimEnd: clip.sourceDuration,
      speed: 1,
      reversed: false,
    });
  }
  return out;
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalCs = Math.round(safe * 100);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function parseTimecode(input: string): number | null {
  const clean = input.trim();
  if (!clean) return null;
  if (/^\d+(\.\d+)?$/.test(clean)) {
    const v = parseFloat(clean);
    return Number.isFinite(v) && v >= 0 ? v : null;
  }
  const parts = clean.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    return nums[0] * 60 + nums[1];
  }
  return nums[0] * 3600 + nums[1] * 60 + nums[2];
}

export function mergeWithNextClip(clips: VideoClip[], targetId: string): VideoClip[] {
  const idx = clips.findIndex((c) => c.id === targetId);
  if (idx < 0 || idx >= clips.length - 1) return clips;
  const a = clips[idx];
  const b = clips[idx + 1];
  if (a.mediaKey === b.mediaKey && Math.abs(a.trimEnd - b.trimStart) < 0.08) {
    const merged: VideoClip = {
      ...a,
      trimEnd: b.trimEnd,
      name: a.name.replace(' (Part 2)', ''),
    };
    const next = [...clips];
    next.splice(idx, 2, merged);
    return next;
  }
  // If separate media files, keep sequential seamless transition
  const next = [...clips];
  next[idx + 1] = { ...b, transitionIn: 'smooth', transitionDuration: 0.45 };
  return next;
}

export function getCanvasDimensionsForAspect(
  aspect: AspectRatio,
  resolution: '480p' | '720p' | '1080p' | '2k' | '4k' = '1080p'
): { width: number; height: number } {
  const shortSideMap = {
    '480p': 480,
    '720p': 720,
    '1080p': 1080,
    '2k': 1440,
    '4k': 2160,
  };
  const s = shortSideMap[resolution];
  switch (aspect) {
    case '16:9':
      return { width: Math.round((s * 16) / 9 / 2) * 2, height: s };
    case '9:16':
      return { width: s, height: Math.round((s * 16) / 9 / 2) * 2 };
    case '1:1':
      return { width: s, height: s };
    case '4:5':
      return { width: s, height: Math.round((s * 5) / 4 / 2) * 2 };
  }
}

export function readVideoMetadata(url: string): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.src = url;
    let settled = false;

    const finish = (dur?: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      v.onloadedmetadata = null;
      v.ondurationchange = null;
      v.onseeked = null;
      v.onerror = null;
      const finalDur =
        dur && Number.isFinite(dur) && dur > 0
          ? dur
          : Number.isFinite(v.duration) && v.duration > 0
            ? v.duration
            : 5;
      resolve({ duration: finalDur, width: v.videoWidth || 1280, height: v.videoHeight || 720 });
    };

    const timer = setTimeout(() => {
      finish(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : undefined);
    }, 3000);

    v.onloadedmetadata = () => {
      if (Number.isFinite(v.duration) && v.duration > 0 && v.duration !== Infinity) {
        finish(v.duration);
        return;
      }
      // MediaRecorder WebM blobs often report duration === Infinity until seeking near end
      const resolveInfinity = () => {
        if (Number.isFinite(v.duration) && v.duration > 0 && v.duration !== Infinity) {
          const resolved = v.duration;
          v.currentTime = 0;
          finish(resolved);
        }
      };
      v.ondurationchange = resolveInfinity;
      v.onseeked = resolveInfinity;
      try {
        v.currentTime = 1e10;
      } catch {
        finish(5);
      }
    };

    v.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('Failed to load video metadata. Format may be unsupported.'));
    };
  });
}

export function captureVideoThumbnail(url: string): Promise<string> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;
    let settled = false;

    const snap = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = 180;
        const ctx = c.getContext('2d');
        if (ctx && v.videoWidth > 0) {
          ctx.drawImage(v, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.75));
          return;
        }
      } catch {
        // ignore canvas error
      }
      resolve('');
    };

    // Never hang indefinitely on WebM blobs whose duration is Infinity
    const timer = setTimeout(snap, 1400);

    v.onloadeddata = () => {
      if (Number.isFinite(v.duration) && v.duration > 0.35) {
        v.currentTime = Math.min(0.4, v.duration * 0.2);
      } else {
        snap();
      }
    };
    v.onseeked = snap;
    v.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve('');
    };
  });
}
