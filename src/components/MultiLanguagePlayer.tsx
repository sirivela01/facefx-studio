import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Captions,
  Check,
  Globe,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiUrl, TranslationTrackInfo } from '@/translation/translationApi';

interface MultiLanguagePlayerProps {
  videoId: string;
  title: string;
  hlsMasterUrl: string;
  sourcePreviewUrl: string;
  hlsReady: boolean;
  tracks: TranslationTrackInfo[];
  selectedLanguageCode: string;
  onSelectLanguage: (code: string) => void;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const MultiLanguagePlayer: React.FC<MultiLanguagePlayerProps> = ({
  videoId,
  hlsMasterUrl,
  sourcePreviewUrl,
  hlsReady,
  tracks,
  selectedLanguageCode,
  onSelectLanguage,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const externalAudioRef = useRef<HTMLAudioElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playbackMode, setPlaybackMode] = useState<'hls' | 'native_hls' | 'synced_audio' | 'preview'>('preview');
  const [switchBanner, setSwitchBanner] = useState<string | null>(null);

  const activeTrack = useMemo(() => {
    return (
      tracks.find((t) => t.code === selectedLanguageCode) ||
      tracks.find((t) => t.isDefault) ||
      tracks[0]
    );
  }, [tracks, selectedLanguageCode]);

  const activeSubtitle = useMemo(() => {
    if (!showCaptions || !activeTrack?.segments) return null;
    const hit = activeTrack.segments.find(
      (s) => currentTime >= s.start && currentTime <= s.end + 0.15
    );
    return hit ? hit.translatedText || hit.text : null;
  }, [showCaptions, activeTrack, currentTime]);

  // Attach HLS master playlist (single video + selectable audio renditions) or fallback preview
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const masterFullUrl = apiUrl(hlsMasterUrl);
    const previewFullUrl = apiUrl(sourcePreviewUrl);

    if (hlsReady && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        startPosition: -1,
      });
      hlsRef.current = hls;
      hls.loadSource(masterFullUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setPlaybackMode('hls');
        const idx = findHlsAudioIndex(hls, selectedLanguageCode, tracks);
        if (idx >= 0) hls.audioTrack = idx;
      });

      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (data.fatal) {
          hls.destroy();
          hlsRef.current = null;
          // Graceful fallback to synchronized external audio stream over source preview video
          video.src = previewFullUrl;
          setPlaybackMode(tracks.length > 0 ? 'synced_audio' : 'preview');
        }
      });

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    if (hlsReady && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = masterFullUrl;
      setPlaybackMode('native_hls');
    } else {
      video.src = previewFullUrl;
      setPlaybackMode(tracks.length > 0 ? 'synced_audio' : 'preview');
    }
    return undefined;
    // Intentionally re-run only when videoId / hlsReady / URLs change (never reload on language switch!)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, hlsReady, hlsMasterUrl, sourcePreviewUrl]);

  // Instant seamless audio track switching WITHOUT reloading or restarting the video
  const switchAudioWithoutRestart = useCallback(
    (langCode: string) => {
      const video = videoRef.current;
      const track = tracks.find((t) => t.code === langCode) || tracks[0];
      if (!video || !track) return;

      const exactTime = video.currentTime;
      const wasPlaying = !video.paused;

      if (playbackMode === 'hls' && hlsRef.current) {
        const idx = findHlsAudioIndex(hlsRef.current, track.code, tracks);
        if (idx >= 0) {
          hlsRef.current.audioTrack = idx;
        }
      } else if (playbackMode === 'native_hls') {
        const audioTracks = (video as unknown as { audioTracks?: Array<{ language: string; label: string; enabled: boolean }> }).audioTracks;
        if (audioTracks) {
          for (let i = 0; i < audioTracks.length; i++) {
            const at = audioTracks[i];
            at.enabled =
              at.label.toLowerCase() === track.label.toLowerCase() ||
              at.language.toLowerCase() === track.languageCode.toLowerCase();
          }
        }
      } else if (playbackMode === 'synced_audio' && externalAudioRef.current) {
        const extAudio = externalAudioRef.current;
        video.muted = true;
        extAudio.src = apiUrl(track.audioUrl);
        extAudio.currentTime = exactTime;
        extAudio.volume = muted ? 0 : volume;
        if (wasPlaying) {
          extAudio.play().catch(() => {});
        }
      }

      setSwitchBanner(`Audio: ${track.label}`);
      setTimeout(() => setSwitchBanner(null), 1800);
    },
    [tracks, playbackMode, muted, volume]
  );

  // Sync external audio track only when playbackMode is 'synced_audio'
  useEffect(() => {
    const video = videoRef.current;
    const extAudio = externalAudioRef.current;
    if (!video || !extAudio) return;

    if (playbackMode !== 'synced_audio' || !activeTrack) {
      extAudio.pause();
      video.muted = muted;
      video.volume = volume;
      return;
    }

    video.muted = true;
    const targetSrc = apiUrl(activeTrack.audioUrl);
    if (extAudio.src !== new URL(targetSrc, window.location.origin).href) {
      extAudio.src = targetSrc;
      extAudio.currentTime = video.currentTime;
    }
    extAudio.volume = muted ? 0 : volume;
    if (!video.paused) {
      extAudio.play().catch(() => {});
    }
  }, [playbackMode, activeTrack, muted, volume]);

  const handleLanguagePick = (code: string) => {
    onSelectLanguage(code);
    switchAudioWithoutRestart(code);
    setSettingsOpen(false);
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      if (playbackMode === 'synced_audio' && externalAudioRef.current) {
        externalAudioRef.current.currentTime = video.currentTime;
        externalAudioRef.current.play().catch(() => {});
      }
    } else {
      video.pause();
      if (externalAudioRef.current) externalAudioRef.current.pause();
    }
  };

  const handleSeek = (nextTime: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
    if (playbackMode === 'synced_audio' && externalAudioRef.current) {
      externalAudioRef.current.currentTime = nextTime;
    }
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl group select-none"
    >
      <video
        ref={videoRef}
        playsInline
        onClick={togglePlay}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          setCurrentTime(t);
          if (
            playbackMode === 'synced_audio' &&
            externalAudioRef.current &&
            !e.currentTarget.paused &&
            Math.abs(externalAudioRef.current.currentTime - t) > 0.25
          ) {
            externalAudioRef.current.currentTime = t;
          }
        }}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => {
          setIsPlaying(false);
          externalAudioRef.current?.pause();
        }}
        onEnded={() => {
          setIsPlaying(false);
          externalAudioRef.current?.pause();
        }}
        className="w-full max-h-[520px] aspect-video bg-black cursor-pointer object-contain"
      />
      <audio ref={externalAudioRef} className="hidden" />

      {/* Active Language Switch Toast inside Player */}
      {switchBanner && (
        <div className="absolute top-4 left-4 z-20 px-3 py-1.5 rounded-full bg-black/80 backdrop-blur-md border border-cyan-400/40 text-xs font-semibold text-cyan-200 flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-cyan-400" />
          {switchBanner}
        </div>
      )}

      {/* Synchronized Translated Subtitles */}
      {activeSubtitle && (
        <div className="pointer-events-none absolute bottom-20 inset-x-4 flex justify-center z-10">
          <div className="max-w-2xl px-4 py-1.5 rounded-xl bg-black/80 backdrop-blur-sm text-white text-xs sm:text-sm font-medium text-center shadow-lg">
            {activeSubtitle}
          </div>
        </div>
      )}

      {/* Netflix/YouTube-Style Audio Language Settings Popover */}
      {settingsOpen && (
        <div className="absolute bottom-16 right-3 z-30 w-72 max-h-80 overflow-y-auto rounded-2xl bg-[#0e0f1a]/95 backdrop-blur-xl border border-white/15 shadow-2xl p-3 space-y-2">
          <div className="flex items-center justify-between px-1 pb-1.5 border-b border-white/10">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-cyan-400" />
              Audio Language ({tracks.length})
            </span>
            <span className="text-[10px] uppercase tracking-wider text-zinc-400">
              {playbackMode === 'hls' ? 'HLS Live' : 'Multi-Track'}
            </span>
          </div>

          {tracks.length === 0 ? (
            <div className="text-xs text-zinc-400 p-2">
              Generate translated languages below to enable audio track switching.
            </div>
          ) : (
            <div className="space-y-1">
              {tracks.map((trk) => {
                const active = activeTrack?.code === trk.code;
                return (
                  <button
                    key={trk.code}
                    onClick={() => handleLanguagePick(trk.code)}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition ${
                      active
                        ? 'bg-cyan-500/20 border border-cyan-400/40 text-white font-semibold'
                        : 'hover:bg-white/10 text-zinc-200 border border-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{trk.label}</div>
                      {trk.voiceMode === 'elevenlabs_cloned' && (
                        <div className="text-[10px] text-emerald-300">Original Speaker Voice</div>
                      )}
                    </div>
                    {active && <Check className="w-4 h-4 text-cyan-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Player Control Bar */}
      <div className="bg-gradient-to-t from-black/95 via-black/80 to-transparent px-3 sm:px-4 pt-6 pb-3 space-y-2">
        <input
          type="range"
          min={0}
          max={Math.max(0.1, duration)}
          step={0.05}
          value={currentTime}
          onChange={(e) => handleSeek(parseFloat(e.target.value))}
          className="w-full h-1.5 accent-cyan-400 bg-white/20 rounded-lg cursor-pointer"
        />

        <div className="flex items-center justify-between gap-2 text-xs text-white">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={togglePlay}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  const nextMuted = !muted;
                  setMuted(nextMuted);
                  if (videoRef.current && playbackMode !== 'synced_audio') {
                    videoRef.current.muted = nextMuted;
                  }
                  if (externalAudioRef.current) {
                    externalAudioRef.current.volume = nextMuted ? 0 : volume;
                  }
                }}
                className="p-1.5 rounded-lg hover:bg-white/10"
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setVolume(v);
                  setMuted(v === 0);
                  if (videoRef.current && playbackMode !== 'synced_audio') {
                    videoRef.current.volume = v;
                  }
                  if (externalAudioRef.current) {
                    externalAudioRef.current.volume = v;
                  }
                }}
                className="hidden sm:block w-16 h-1 accent-violet-400"
              />
            </div>

            <span className="font-mono text-[11px] text-zinc-300">
              {formatSec(currentTime)} / {formatSec(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Active Language Pill */}
            {activeTrack && (
              <button
                onClick={() => setSettingsOpen((o) => !o)}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold flex items-center gap-1.5 text-cyan-200"
                title="Switch Audio Language"
              >
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                <span className="max-w-[120px] truncate">{activeTrack.label}</span>
              </button>
            )}

            <button
              onClick={() => setShowCaptions((c) => !c)}
              title="Toggle Translated Subtitles"
              className={`p-1.5 rounded-lg border transition ${
                showCaptions
                  ? 'bg-violet-500/25 border-violet-400/50 text-white'
                  : 'bg-white/5 border-white/10 text-zinc-400'
              }`}
            >
              <Captions className="w-4 h-4" />
            </button>

            <button
              onClick={() => setSettingsOpen((o) => !o)}
              title="Settings • Audio Language"
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition ${
                settingsOpen
                  ? 'bg-cyan-500/25 border-cyan-400/50 text-white'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-zinc-200'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              className="p-1.5 rounded-lg hover:bg-white/10"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

function findHlsAudioIndex(
  hls: Hls,
  code: string,
  tracks: TranslationTrackInfo[]
): number {
  const target = tracks.find((t) => t.code === code);
  const hlsTracks = hls.audioTracks || [];
  if (hlsTracks.length === 0) return -1;

  if (target) {
    const byName = hlsTracks.findIndex(
      (ht) => ht.name.toLowerCase() === target.label.toLowerCase()
    );
    if (byName >= 0) return byName;
  }
  const byLang = hlsTracks.findIndex(
    (ht) => (ht.lang || '').toLowerCase() === code.toLowerCase()
  );
  return byLang;
}
