import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Film,
  Layers,
  Magnet,
  Play,
  Scissors,
  Trash2,
  Type,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AudioTrack, CutRange, EditorOverlay, VideoClip } from '@/types/studio';
import {
  formatTimecode,
  getClipEffectiveDuration,
  getCutRemovedDuration,
  getMainTrackClips,
  getTotalTimelineDuration,
  snapTimelineValue,
} from '@/video-editor/timelineUtils';

interface Props {
  clips: VideoClip[];
  cutRanges: CutRange[];
  pendingCutStart: number | null;
  pendingCutEnd: number | null;
  overlays: EditorOverlay[];
  audioTracks: AudioTrack[];
  noiseRemovalEnabled: boolean;
  noiseStrength: number;
  selectedClipId: string | null;
  selectedOverlayId: string | null;
  playhead: number;
  fps?: number;
  onSeek: (timeSec: number) => void;
  onSelectClip: (clipId: string) => void;
  onPreviewSegment: (clip: VideoClip, startTimeline: number, endTimeline: number) => void;
  onTrimClipByHandles: (clipId: string, trimStart: number, trimEnd: number) => void;
  onReorderClip: (clipId: string, dir: -1 | 1) => void;
  onDeleteClip: (clipId: string) => void;
  onSelectOverlay: (overlayId: string) => void;
  onOpenAudioStudio: () => void;
  onDeleteCutRange: (cutId: string) => void;
  onJumpToCut: (timeSec: number) => void;
}

// Module-level thumbnail strip cache keyed by objectUrl so clips extract thumbnails once
const stripCache = new Map<string, string[]>();
const stripInFlight = new Set<string>();

async function extractFilmstripThumbnails(url: string, count = 8): Promise<string[]> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.src = url;
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';

    const thumbs: string[] = [];
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 90;
    const ctx = c.getContext('2d');
    let settled = false;

    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      v.src = '';
      resolve(thumbs);
    };

    const watchdog = setTimeout(done, 5000);

    const resolveDuration = async (): Promise<number> => {
      if (Number.isFinite(v.duration) && v.duration > 0 && v.duration !== Infinity) {
        return v.duration;
      }
      return new Promise((res) => {
        const onChange = () => {
          if (Number.isFinite(v.duration) && v.duration > 0 && v.duration !== Infinity) {
            v.ondurationchange = null;
            v.onseeked = null;
            res(v.duration);
          }
        };
        v.ondurationchange = onChange;
        v.onseeked = onChange;
        try {
          v.currentTime = 1e10;
        } catch {
          res(5);
        }
        setTimeout(() => res(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 5), 1000);
      });
    };

    v.onloadeddata = async () => {
      try {
        const dur = await resolveDuration();
        for (let i = 0; i < count; i++) {
          const target = Math.min(Math.max(0.05, dur - 0.05), (i / Math.max(1, count - 1)) * dur);
          await new Promise<void>((resSeek) => {
            let sDone = false;
            const fin = () => {
              if (sDone) return;
              sDone = true;
              v.removeEventListener('seeked', fin);
              resSeek();
            };
            v.addEventListener('seeked', fin);
            v.currentTime = target;
            setTimeout(fin, 450);
          });
          if (ctx && v.videoWidth > 0) {
            ctx.drawImage(v, 0, 0, c.width, c.height);
            thumbs.push(c.toDataURL('image/jpeg', 0.55));
          }
        }
      } catch {
        // return whatever thumbs were captured
      }
      done();
    };

    v.onerror = done;
  });
}

export const ProVideoTimeline: React.FC<Props> = ({
  clips,
  cutRanges,
  pendingCutStart,
  pendingCutEnd,
  overlays,
  audioTracks,
  noiseRemovalEnabled,
  noiseStrength,
  selectedClipId,
  selectedOverlayId,
  playhead,
  fps = 30,
  onSeek,
  onSelectClip,
  onPreviewSegment,
  onTrimClipByHandles,
  onReorderClip,
  onDeleteClip,
  onSelectOverlay,
  onOpenAudioStudio,
  onDeleteCutRange,
  onJumpToCut,
}) => {
  const [zoom, setZoom] = useState(1);
  const [snapToCut, setSnapToCut] = useState(true);
  const [snapToFrame, setSnapToFrame] = useState(true);
  const [thumbVersion, setThumbVersion] = useState(0);

  const trackRef = useRef<HTMLDivElement>(null);
  const draggingPlayheadRef = useRef(false);
  const draggingHandleRef = useRef<{
    clip: VideoClip;
    side: 'start' | 'end';
    startClientX: number;
    trackWidthPx: number;
    initialTrimStart: number;
    initialTrimEnd: number;
  } | null>(null);

  const mainClips = useMemo(() => getMainTrackClips(clips), [clips]);
  const totalDuration = useMemo(() => Math.max(0.1, getTotalTimelineDuration(clips)), [clips]);
  const removedDuration = useMemo(
    () => getCutRemovedDuration(cutRanges, totalDuration),
    [cutRanges, totalDuration]
  );
  const finalDuration = Math.max(0, totalDuration - removedDuration);

  // Extract thumbnails lazily for any new clip objectUrl
  useEffect(() => {
    let mounted = true;
    for (const c of mainClips) {
      if (!c.objectUrl || stripCache.has(c.objectUrl) || stripInFlight.has(c.objectUrl)) continue;
      stripInFlight.add(c.objectUrl);
      void extractFilmstripThumbnails(c.objectUrl, 8).then((thumbs) => {
        stripInFlight.delete(c.objectUrl);
        if (thumbs.length > 0) {
          stripCache.set(c.objectUrl, thumbs);
          if (mounted) setThumbVersion((v) => v + 1);
        }
      });
    }
    return () => {
      mounted = false;
    };
  }, [mainClips]);

  // Compute segment layout positions + snap points
  const segmentLayouts = useMemo(() => {
    let cursor = 0;
    return mainClips.map((clip, idx) => {
      const dur = getClipEffectiveDuration(clip);
      const start = cursor;
      const end = cursor + dur;
      cursor = end;
      return { clip, index: idx, start, end, dur };
    });
  }, [mainClips]);

  const cutSnapPoints = useMemo(() => {
    const pts = new Set<number>([0, totalDuration]);
    segmentLayouts.forEach((s) => {
      pts.add(s.start);
      pts.add(s.end);
    });
    cutRanges.forEach((c) => {
      pts.add(c.start);
      pts.add(c.end);
    });
    if (pendingCutStart !== null) pts.add(pendingCutStart);
    if (pendingCutEnd !== null) pts.add(pendingCutEnd);
    return Array.from(pts);
  }, [segmentLayouts, cutRanges, pendingCutStart, pendingCutEnd, totalDuration]);

  const clientXToTime = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return playhead;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const raw = ratio * totalDuration;
    return snapTimelineValue(raw, totalDuration, {
      snapToCut,
      snapToFrame,
      fps,
      cutPoints: cutSnapPoints,
    });
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (draggingPlayheadRef.current) {
        onSeek(clientXToTime(e.clientX));
        return;
      }
      const handleState = draggingHandleRef.current;
      if (handleState) {
        const { clip, side, startClientX, trackWidthPx, initialTrimStart, initialTrimEnd } = handleState;
        const deltaSec = ((e.clientX - startClientX) / Math.max(1, trackWidthPx)) * totalDuration * clip.speed;
        if (side === 'start') {
          let nextStart = Math.max(0, Math.min(initialTrimEnd - 0.2, initialTrimStart + deltaSec));
          if (snapToFrame) nextStart = Math.round(nextStart * fps) / fps;
          nextStart = Math.max(0, Math.min(initialTrimEnd - 0.2, nextStart));
          onTrimClipByHandles(clip.id, Number(nextStart.toFixed(2)), initialTrimEnd);
        } else {
          let nextEnd = Math.min(clip.sourceDuration, Math.max(initialTrimStart + 0.2, initialTrimEnd + deltaSec));
          if (snapToFrame) nextEnd = Math.round(nextEnd * fps) / fps;
          nextEnd = Math.min(clip.sourceDuration, Math.max(initialTrimStart + 0.2, nextEnd));
          onTrimClipByHandles(clip.id, initialTrimStart, Number(nextEnd.toFixed(2)));
        }
      }
    };

    const handlePointerUp = () => {
      draggingPlayheadRef.current = false;
      draggingHandleRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  });

  // Ruler tick spacing adapts cleanly to zoom + totalDuration
  const rulerTicks = useMemo(() => {
    const desiredCount = Math.max(4, Math.min(20, Math.round(8 * zoom)));
    const step = Math.max(0.5, totalDuration / desiredCount);
    const ticks: number[] = [];
    for (let t = 0; t <= totalDuration + 0.001; t += step) {
      ticks.push(Math.min(totalDuration, Number(t.toFixed(2))));
    }
    return ticks;
  }, [totalDuration, zoom]);

  const pendingRange =
    pendingCutStart !== null && pendingCutEnd !== null && pendingCutEnd > pendingCutStart + 0.05
      ? { start: pendingCutStart, end: pendingCutEnd }
      : null;

  const playheadPct = Math.max(0, Math.min(100, (playhead / totalDuration) * 100));

  return (
    <div className="glass-panel rounded-2xl p-3.5 sm:p-4 space-y-3" data-testid="pro-video-timeline">
      {/* Timeline Header: Title, Zoom, Snap, Live Timecode Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 font-semibold text-white">
            <Layers className="w-4 h-4 text-violet-400" />
            <span>Pro Video Timeline</span>
          </div>

          <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-xl px-2 py-1">
            <button
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              title="Zoom Out Timeline"
              className="p-1 rounded hover:bg-white/10 text-zinc-300"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={1}
              max={6}
              step={0.25}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              aria-label="Timeline Zoom"
              className="w-16 sm:w-24 h-1 cursor-pointer"
            />
            <button
              onClick={() => setZoom((z) => Math.min(6, Number((z + 0.5).toFixed(1))))}
              title="Zoom In Timeline"
              className="p-1 rounded hover:bg-white/10 text-zinc-300"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoom(1)}
              className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 text-[10px] font-mono text-zinc-300"
            >
              {zoom.toFixed(1)}x
            </button>
          </div>

          <button
            onClick={() => setSnapToCut((s) => !s)}
            title="Snap playhead & handles to cut points"
            className={`px-2 py-1 rounded-lg border text-[11px] flex items-center gap-1 transition ${
              snapToCut
                ? 'bg-violet-500/20 border-violet-400/40 text-violet-200'
                : 'bg-white/5 border-white/10 text-zinc-400'
            }`}
          >
            <Magnet className="w-3 h-3" /> Snap Cut
          </button>

          <button
            onClick={() => setSnapToFrame((s) => !s)}
            title="Snap playhead to frame grid"
            className={`px-2 py-1 rounded-lg border text-[11px] font-mono transition ${
              snapToFrame
                ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                : 'bg-white/5 border-white/10 text-zinc-400'
            }`}
          >
            Frame Snap
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
          <span className="text-zinc-300">
            Playhead: <strong className="text-cyan-300">{formatTimecode(playhead)}</strong>
          </span>
          <span className="text-zinc-400">
            Duration: <strong className="text-white">{formatTimecode(totalDuration)}</strong>
          </span>
          {removedDuration > 0.01 && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-300">
              Edited: {formatTimecode(finalDuration)} (-{removedDuration.toFixed(1)}s)
            </span>
          )}
        </div>
      </div>

      {/* Scrollable Multi-Track Timeline Canvas */}
      <div className="overflow-x-auto pb-1.5">
        <div
          ref={trackRef}
          style={{ width: `${Math.max(100, zoom * 100)}%`, minWidth: '100%' }}
          className="relative select-none space-y-2"
        >
          {/* Timecode Ruler (click/drag to scrub playhead) */}
          <div
            onPointerDown={(e) => {
              draggingPlayheadRef.current = true;
              onSeek(clientXToTime(e.clientX));
            }}
            className="relative h-7 rounded-lg bg-white/5 border border-white/10 cursor-ew-resize overflow-hidden"
          >
            {rulerTicks.map((t, i) => {
              const leftPct = (t / totalDuration) * 100;
              return (
                <div
                  key={`${t}_${i}`}
                  style={{ left: `${leftPct}%` }}
                  className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
                >
                  <div className="w-px h-2 bg-white/30" />
                  <span className="text-[9px] font-mono text-zinc-400 -translate-x-1/2 px-1 pb-0.5 whitespace-nowrap">
                    {formatTimecode(t)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Video Track with Filmstrip Thumbnails + Purple Selection + Red Cut Overlays */}
          <div className="relative flex items-stretch gap-2">
            <div className="w-16 sm:w-20 shrink-0 flex items-center gap-1 text-xs text-zinc-400">
              <Film className="w-3.5 h-3.5 text-violet-400 shrink-0" />
              <span>Video</span>
            </div>

            <div className="relative flex-1 min-h-[68px] rounded-xl bg-white/5 border border-white/10 overflow-hidden">
              {segmentLayouts.length === 0 ? (
                <div className="h-[68px] flex items-center justify-center text-xs text-zinc-500">
                  Empty video track — upload or record a clip
                </div>
              ) : (
                <div className="relative w-full h-[68px]">
                  {segmentLayouts.map(({ clip, index, start, dur }) => {
                    const leftPct = (start / totalDuration) * 100;
                    const widthPct = Math.max(1.5, (dur / totalDuration) * 100);
                    const isSelected = selectedClipId === clip.id;
                    const thumbs = stripCache.get(clip.objectUrl) ?? [];
                    void thumbVersion;

                    return (
                      <div
                        key={clip.id}
                        onClick={() => onSelectClip(clip.id)}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className={`absolute top-1 bottom-1 rounded-lg overflow-hidden cursor-pointer border-2 transition ${
                          isSelected
                            ? 'border-violet-400 bg-violet-600/25 shadow-neon z-10'
                            : 'border-violet-500/40 bg-violet-950/35 hover:border-violet-400/70'
                        }`}
                      >
                        {/* Filmstrip thumbnail background */}
                        {thumbs.length > 0 && (
                          <div className="absolute inset-0 flex opacity-55 pointer-events-none">
                            {thumbs.map((src, tIdx) => (
                              <img
                                key={tIdx}
                                src={src}
                                alt=""
                                className="h-full flex-1 object-cover min-w-0 border-r border-black/30 last:border-r-0"
                              />
                            ))}
                          </div>
                        )}

                        {/* Purple Trim Handles when selected */}
                        {isSelected && (
                          <>
                            <div
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                draggingHandleRef.current = {
                                  clip,
                                  side: 'start',
                                  startClientX: e.clientX,
                                  trackWidthPx: trackRef.current?.getBoundingClientRect().width || 600,
                                  initialTrimStart: clip.trimStart,
                                  initialTrimEnd: clip.trimEnd,
                                };
                              }}
                              title="Drag Start Handle"
                              className="absolute left-0 top-0 bottom-0 w-2.5 bg-violet-500 hover:bg-violet-400 cursor-ew-resize z-20 flex items-center justify-center"
                            >
                              <div className="w-0.5 h-5 bg-white/80 rounded" />
                            </div>
                            <div
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                draggingHandleRef.current = {
                                  clip,
                                  side: 'end',
                                  startClientX: e.clientX,
                                  trackWidthPx: trackRef.current?.getBoundingClientRect().width || 600,
                                  initialTrimStart: clip.trimStart,
                                  initialTrimEnd: clip.trimEnd,
                                };
                              }}
                              title="Drag End Handle"
                              className="absolute right-0 top-0 bottom-0 w-2.5 bg-violet-500 hover:bg-violet-400 cursor-ew-resize z-20 flex items-center justify-center"
                            >
                              <div className="w-0.5 h-5 bg-white/80 rounded" />
                            </div>
                          </>
                        )}

                        {/* Segment Info + Quick Reorder / Preview / Delete Controls */}
                        <div className="relative z-10 h-full px-3 py-1 flex flex-col justify-between bg-gradient-to-t from-black/75 via-black/25 to-black/60">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-semibold text-white truncate">
                              {clip.name}
                            </span>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onPreviewSegment(clip, start, start + dur);
                                }}
                                title="Preview this segment"
                                className="p-0.5 rounded bg-black/50 hover:bg-violet-600 text-zinc-200"
                              >
                                <Play className="w-2.5 h-2.5" />
                              </button>
                              {index > 0 && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onReorderClip(clip.id, -1);
                                  }}
                                  title="Move segment left"
                                  className="p-0.5 rounded bg-black/50 hover:bg-white/20 text-zinc-200"
                                >
                                  <ArrowLeft className="w-2.5 h-2.5" />
                                </button>
                              )}
                              {index < segmentLayouts.length - 1 && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onReorderClip(clip.id, 1);
                                  }}
                                  title="Move segment right"
                                  className="p-0.5 rounded bg-black/50 hover:bg-white/20 text-zinc-200"
                                >
                                  <ArrowRight className="w-2.5 h-2.5" />
                                </button>
                              )}
                              {mainClips.length > 1 && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteClip(clip.id);
                                  }}
                                  title="Delete segment"
                                  className="p-0.5 rounded bg-black/50 hover:bg-red-600 text-red-300 hover:text-white"
                                >
                                  <Trash2 className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="text-[10px] font-mono text-violet-200 flex items-center justify-between">
                            <span>
                              {clip.trimStart.toFixed(1)}s–{clip.trimEnd.toFixed(1)}s ({dur.toFixed(1)}s)
                            </span>
                            <span>{clip.speed}x</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Staged Red Cut Ranges Overlay */}
                  {cutRanges.map((cut, cIdx) => {
                    const leftPct = (cut.start / totalDuration) * 100;
                    const widthPct = Math.max(0.8, ((cut.end - cut.start) / totalDuration) * 100);
                    return (
                      <div
                        key={cut.id}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onJumpToCut(cut.start);
                        }}
                        title={`Cut #${cIdx + 1}: ${cut.start.toFixed(1)}s – ${cut.end.toFixed(1)}s (Click to jump)`}
                        className="absolute top-0 bottom-0 z-20 bg-red-600/45 border-x-2 border-red-400 flex flex-col items-center justify-center cursor-pointer group"
                      >
                        <div className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold flex items-center gap-1 shadow">
                          <Scissors className="w-2.5 h-2.5" />
                          <span>Cut {cIdx + 1}</span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteCutRange(cut.id);
                            }}
                            title="Remove cut marker"
                            className="hover:text-red-200 ml-0.5"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* Active Unwanted Middle Selection Preview in Red (before adding/removing) */}
                  {pendingRange && (
                    <div
                      style={{
                        left: `${(pendingRange.start / totalDuration) * 100}%`,
                        width: `${Math.max(0.8, ((pendingRange.end - pendingRange.start) / totalDuration) * 100)}%`,
                      }}
                      className="absolute top-0 bottom-0 z-20 bg-rose-500/35 border-2 border-dashed border-rose-400 flex items-center justify-center pointer-events-none"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-rose-600/90 text-white text-[9px] font-bold">
                        Remove ({(pendingRange.end - pendingRange.start).toFixed(1)}s)
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Movable Playhead Line on Video Track */}
              <div
                style={{ left: `${playheadPct}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)] z-30 pointer-events-none"
              >
                <div className="w-3 h-3 -ml-[5px] -mt-1 rotate-45 bg-cyan-400 rounded-[2px]" />
              </div>
            </div>
          </div>

          {/* Overlays Track */}
          <div className="flex items-center gap-2 text-xs">
            <span className="w-16 sm:w-20 shrink-0 text-zinc-400 flex items-center gap-1">
              <Type className="w-3.5 h-3.5 text-amber-400" /> Overlays
            </span>
            <div className="flex-1 flex items-center gap-1.5 overflow-x-auto bg-white/5 rounded-xl p-1.5 min-h-[38px] border border-white/5">
              {overlays.length === 0 ? (
                <span className="text-zinc-500 px-2">No text or sticker layers</span>
              ) : (
                overlays.map((ov) => (
                  <button
                    key={ov.id}
                    onClick={() => onSelectOverlay(ov.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] truncate max-w-[160px] ${
                      selectedOverlayId === ov.id
                        ? 'bg-amber-500/30 border-amber-400 text-white'
                        : 'bg-amber-500/15 border-amber-400/25 text-amber-100'
                    }`}
                  >
                    {ov.content} ({ov.startTime.toFixed(1)}s–{ov.endTime.toFixed(1)}s)
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Audio Track */}
          <div className="flex items-center gap-2 text-xs">
            <span className="w-16 sm:w-20 shrink-0 text-zinc-400 flex items-center gap-1">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> Audio
            </span>
            <div className="relative flex-1 flex items-center gap-1.5 overflow-x-auto bg-white/5 rounded-xl p-1.5 min-h-[38px] border border-white/5">
              {mainClips.length > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-[11px]">
                  Synced Clip Audio ({formatTimecode(finalDuration)})
                </span>
              )}
              {noiseRemovalEnabled && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold">
                  AI Cleaned Voice ({noiseStrength}%)
                </span>
              )}
              {audioTracks.map((a) => (
                <span
                  key={a.id}
                  onClick={onOpenAudioStudio}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/30 text-cyan-100 text-[11px] cursor-pointer"
                >
                  {a.name}
                </span>
              ))}
              {mainClips.length === 0 && !noiseRemovalEnabled && audioTracks.length === 0 && (
                <span className="text-zinc-500 px-2">Original clip audio • Open Audio Studio for AI Clean &amp; Voiceover</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
