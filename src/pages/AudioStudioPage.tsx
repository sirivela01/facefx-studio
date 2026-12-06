import React, { useEffect, useRef, useState } from 'react';
import {
  AudioWaveform,
  CheckCircle2,
  Download,
  Mic,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import { DEFAULT_NOISE_REMOVAL, NoiseRemovalConfig } from '@/types/studio';
import {
  CleanedAudioResult,
  decodeAudioFromUrl,
  extractWaveformPeaks,
  generateNoisySpeechSample,
  processAudioWithAI,
} from '@/noise-removal/aiNoiseRemover';
import {
  BUILTIN_SFX_PRESETS,
  generateBuiltInAudioTrack,
} from '@/audio/audioStudioEngine';
import { saveMediaBlob } from '@/storage/indexedDb';
import { triggerBlobDownload } from '@/recording/videoRecorder';

const WaveformBars: React.FC<{
  peaks: number[];
  colorClass: string;
  label: string;
  sublabel?: string;
}> = ({ peaks, colorClass, label, sublabel }) => (
  <div className="rounded-2xl bg-[#09090f] border border-white/10 p-3.5 space-y-2">
    <div className="flex items-center justify-between text-xs">
      <span className="font-semibold text-zinc-200">{label}</span>
      {sublabel && <span className="font-mono text-zinc-400">{sublabel}</span>}
    </div>
    <div className="h-20 flex items-center gap-[2px]">
      {peaks.length === 0 ? (
        <div className="w-full text-center text-xs text-zinc-500">No waveform loaded yet</div>
      ) : (
        peaks.map((p, i) => (
          <div
            key={i}
            className={`flex-1 rounded-full transition-all ${colorClass}`}
            style={{ height: `${Math.max(6, Math.round(p * 100))}%` }}
          />
        ))
      )}
    </div>
  </div>
);

export const AudioStudioPage: React.FC = () => {
  const { project, updateProject, saveCurrentProject, cleanedAudio, setCleanedAudio, showToast } = useStudio();

  const [sourceAudioUrl, setSourceAudioUrl] = useState<string | null>(null);
  const [sourceAudioName, setSourceAudioName] = useState<string>('Project Video Audio');
  const [originalBuffer, setOriginalBuffer] = useState<AudioBuffer | null>(null);
  const [originalPeaks, setOriginalPeaks] = useState<number[]>([]);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [previewMode, setPreviewMode] = useState<'before' | 'after'>('after');
  const [isPlaying, setIsPlaying] = useState(false);
  const audioElRef = useRef<HTMLAudioElement>(null);

  // Voiceover recording
  const [voRecording, setVoRecording] = useState(false);
  const voRecorderRef = useRef<MediaRecorder | null>(null);
  const voChunksRef = useRef<Blob[]>([]);

  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const cfg = project.noiseRemoval;

  const setCfg = (patch: Partial<NoiseRemovalConfig>) => {
    updateProject((p) => ({
      ...p,
      noiseRemoval: { ...p.noiseRemoval, ...patch },
    }));
  };

  // Auto-extract audio from first clip when entering Audio Studio if none loaded
  useEffect(() => {
    if (originalBuffer || project.clips.length === 0) return;
    const firstClip = project.clips[0];
    if (!firstClip?.objectUrl) return;
    (async () => {
      try {
        const buf = await decodeAudioFromUrl(firstClip.objectUrl);
        setOriginalBuffer(buf);
        setOriginalPeaks(extractWaveformPeaks(buf));
        setSourceAudioUrl(firstClip.objectUrl);
        setSourceAudioName(firstClip.name);
      } catch {
        // Clip may have no audio track
      }
    })();
  }, [originalBuffer, project.clips]);

  const handleLoadSampleNoisySpeech = async () => {
    setErrorMsg(null);
    const sample = await generateNoisySpeechSample();
    setOriginalBuffer(sample.buffer);
    setOriginalPeaks(extractWaveformPeaks(sample.buffer));
    setSourceAudioUrl(sample.url);
    setSourceAudioName('Sample Noisy Speech (Fan + Hiss + Voice)');
    setCleanedAudio(null);
    showToast('Loaded noisy speech sample — click CLEAN AUDIO (AI) to test!');
  };

  const handleUploadAudioForCleaning = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const url = URL.createObjectURL(file);
      const buf = await decodeAudioFromUrl(url);
      setOriginalBuffer(buf);
      setOriginalPeaks(extractWaveformPeaks(buf));
      setSourceAudioUrl(url);
      setSourceAudioName(file.name);
      setCleanedAudio(null);

      // Also add to project audio tracks
      const mediaKey = `audio_${Date.now()}`;
      await saveMediaBlob(mediaKey, file);
      updateProject((p) => ({
        ...p,
        audioTracks: [
          ...p.audioTracks,
          {
            id: `aud_${Date.now()}`,
            name: file.name,
            kind: 'uploaded',
            mediaKey,
            objectUrl: url,
            duration: buf.duration,
            startTime: 0,
            trimStart: 0,
            trimEnd: buf.duration,
            volume: 1,
            muted: false,
            fadeIn: 0,
            fadeOut: 0,
          },
        ],
      }), true);
      showToast(`Loaded "${file.name}" into Audio Studio`);
    } catch {
      setErrorMsg('Could not decode audio file. Please upload WAV, MP3, M4A, WebM, or MP4.');
    }
    e.target.value = '';
  };

  const handleRunAICleanAudio = async () => {
    setErrorMsg(null);
    let targetBuf = originalBuffer;
    if (!targetBuf) {
      // Fallback: try decoding first clip or tell user
      if (project.clips[0]?.objectUrl) {
        try {
          targetBuf = await decodeAudioFromUrl(project.clips[0].objectUrl);
          setOriginalBuffer(targetBuf);
          setOriginalPeaks(extractWaveformPeaks(targetBuf));
          setSourceAudioUrl(project.clips[0].objectUrl);
          setSourceAudioName(project.clips[0].name);
        } catch {
          setErrorMsg('Current video clip has no audio track. Upload an audio file or load the sample noisy speech.');
          return;
        }
      } else {
        setErrorMsg('No audio source loaded yet. Upload a video/audio file or click "Load Noisy Speech Sample".');
        return;
      }
    }

    setProcessing(true);
    try {
      const nextCfg: NoiseRemovalConfig = { ...cfg, enabled: true };
      const result: CleanedAudioResult = await processAudioWithAI(targetBuf, nextCfg);
      const cleanedKey = `cleaned_${Date.now()}`;
      await saveMediaBlob(cleanedKey, result.wavBlob).catch(() => {});
      updateProject((p) => ({
        ...p,
        noiseRemoval: nextCfg,
        cleanedAudioMediaKey: cleanedKey,
        cleanedAudioUrl: result.wavUrl,
      }));
      setCleanedAudio(result);
      setPreviewMode('after');
      showToast(`AI Audio Cleaned! Reduced background noise floor by ${result.noiseReductionDb} dB`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI audio processing failed');
    } finally {
      setProcessing(false);
    }
  };

  const activeCleanedUrl = cleanedAudio?.wavUrl ?? project.cleanedAudioUrl ?? null;

  const handleDownloadCleanedAudio = async () => {
    const cleanBase =
      (sourceAudioName || project.name || 'facefx-cleaned-audio')
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-') || 'facefx-cleaned-audio';

    if (cleanedAudio?.wavBlob) {
      triggerBlobDownload(cleanedAudio.wavBlob, `${cleanBase}-cleaned-ai.wav`);
      showToast(`Downloading ${cleanBase}-cleaned-ai.wav`);
      return;
    }
    if (project.cleanedAudioUrl) {
      try {
        const res = await fetch(project.cleanedAudioUrl);
        const blob = await res.blob();
        triggerBlobDownload(blob, `${cleanBase}-cleaned-ai.wav`);
        showToast(`Downloading ${cleanBase}-cleaned-ai.wav`);
        return;
      } catch {
        // fall through
      }
    }
    showToast('Click CLEAN AUDIO (AI) first to generate cleaned audio.');
  };

  const handleSaveCleanedAudioToProject = async () => {
    if (!cleanedAudio && !project.cleanedAudioUrl) {
      showToast('Click CLEAN AUDIO (AI) first to generate cleaned audio.');
      return;
    }
    try {
      if (cleanedAudio) {
        const cleanedKey = project.cleanedAudioMediaKey || `cleaned_${Date.now()}`;
        await saveMediaBlob(cleanedKey, cleanedAudio.wavBlob);
        updateProject((p) => ({
          ...p,
          noiseRemoval: { ...p.noiseRemoval, enabled: true },
          cleanedAudioMediaKey: cleanedKey,
          cleanedAudioUrl: cleanedAudio.wavUrl,
        }));
      }
      await saveCurrentProject();
      showToast('Cleaned Audio (AI) saved to project & enabled for Video Download!');
    } catch {
      showToast('Could not save cleaned audio to project.');
    }
  };

  const handleResetAudio = () => {
    updateProject((p) => ({
      ...p,
      noiseRemoval: { ...DEFAULT_NOISE_REMOVAL },
      cleanedAudioMediaKey: undefined,
      cleanedAudioUrl: undefined,
    }));
    setCleanedAudio(null);
    setPreviewMode('before');
    showToast('Audio cleaning settings reset');
  };

  const togglePlayPreview = () => {
    const el = audioElRef.current;
    if (!el) return;
    const url = previewMode === 'after' && activeCleanedUrl ? activeCleanedUrl : sourceAudioUrl;
    if (!url) {
      showToast('Load audio or run Clean Audio first');
      return;
    }
    if (el.src !== url) el.src = url;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  useEffect(() => {
    const el = audioElRef.current;
    if (!el || !isPlaying) return;
    const url = previewMode === 'after' && activeCleanedUrl ? activeCleanedUrl : sourceAudioUrl;
    if (url && el.src !== url) {
      el.src = url;
      el.play().catch(() => {});
    }
  }, [previewMode, activeCleanedUrl, sourceAudioUrl, isPlaying]);

  const addBuiltInTrack = async (id: string, name: string, kind: 'music' | 'sfx') => {
    const gen = await generateBuiltInAudioTrack(id);
    const mediaKey = `audio_${Date.now()}_${id}`;
    await saveMediaBlob(mediaKey, gen.blob);
    updateProject((p) => ({
      ...p,
      audioTracks: [
        ...p.audioTracks,
        {
          id: `trk_${Date.now()}`,
          name,
          kind,
          mediaKey,
          objectUrl: gen.url,
          duration: gen.duration,
          startTime: 0,
          trimStart: 0,
          trimEnd: gen.duration,
          volume: kind === 'music' ? 0.55 : 0.9,
          muted: false,
          fadeIn: kind === 'music' ? 0.8 : 0,
          fadeOut: kind === 'music' ? 1.2 : 0,
        },
      ],
    }), true);
    showToast(`Added "${name}" to project audio tracks`);
  };

  const toggleVoiceoverRecord = async () => {
    if (voRecording) {
      voRecorderRef.current?.stop();
      setVoRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voChunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) voChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const buf = await decodeAudioFromUrl(url);
        const mediaKey = `vo_${Date.now()}`;
        await saveMediaBlob(mediaKey, blob);

        setOriginalBuffer(buf);
        setOriginalPeaks(extractWaveformPeaks(buf));
        setSourceAudioUrl(url);
        setSourceAudioName('Recorded Voiceover');

        updateProject((p) => ({
          ...p,
          audioTracks: [
            ...p.audioTracks,
            {
              id: `vo_${Date.now()}`,
              name: `Voiceover (${buf.duration.toFixed(1)}s)`,
              kind: 'voiceover',
              mediaKey,
              objectUrl: url,
              duration: buf.duration,
              startTime: 0,
              trimStart: 0,
              trimEnd: buf.duration,
              volume: 1.1,
              muted: false,
              fadeIn: 0.1,
              fadeOut: 0.1,
            },
          ],
        }), true);
        showToast('Voiceover recorded & added to Audio Tracks!');
      };
      voRecorderRef.current = rec;
      rec.start();
      setVoRecording(true);
      showToast('Recording voiceover... click Stop when finished');
    } catch {
      showToast('Microphone permission denied or unavailable.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <audio ref={audioElRef} onEnded={() => setIsPlaying(false)} className="hidden" />
      <input
        ref={audioFileInputRef}
        type="file"
        accept="audio/*,video/*"
        className="hidden"
        onChange={handleUploadAudioForCleaning}
      />

      {/* Header + Prominent CLEAN AUDIO (AI) CTA */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-cyan-500/20">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300 mb-1">
            <Sparkles className="w-4 h-4" />
            STFT Spectral Wiener Noise Suppressor &amp; Vocal Enhancer
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            AI Audio &amp; Background Noise Removal Studio
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Remove fan, AC, wind, traffic, typing &amp; electrical hum while preserving natural human voice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => audioFileInputRef.current?.click()}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs sm:text-sm font-semibold flex items-center gap-2"
          >
            <Upload className="w-4 h-4 text-blue-400" />
            Upload Audio
          </button>

          <button
            onClick={handleLoadSampleNoisySpeech}
            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs sm:text-sm font-medium text-zinc-200"
          >
            Load Noisy Sample
          </button>

          <button
            onClick={handleRunAICleanAudio}
            disabled={processing}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-cyan-500 to-blue-600 hover:brightness-110 text-white font-bold text-sm shadow-neon-cyan flex items-center gap-2 transition active:scale-95 disabled:opacity-60"
          >
            <Wand2 className="w-4 h-4" />
            {processing ? 'Processing AI Denoise...' : 'CLEAN AUDIO (AI)'}
          </button>

          {activeCleanedUrl && (
            <button
              onClick={() => void handleDownloadCleanedAudio()}
              className="px-4 py-3 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-bold text-sm flex items-center gap-2 transition"
            >
              <Download className="w-4 h-4" />
              Download Cleaned (.wav)
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-500/30 text-sm text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Before & After Waveforms + Preview Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AudioWaveform className="w-5 h-5 text-cyan-400" />
              <span className="font-semibold text-sm text-white truncate max-w-[260px]">
                {sourceAudioName}
              </span>
            </div>

            {cleanedAudio && (
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  -{cleanedAudio.noiseReductionDb} dB Noise Floor
                </span>
              </div>
            )}
          </div>

          <WaveformBars
            peaks={originalPeaks}
            colorClass="bg-amber-400/75"
            label="Original Audio Waveform"
            sublabel={originalBuffer ? `${originalBuffer.duration.toFixed(1)}s • ${originalBuffer.sampleRate} Hz` : undefined}
          />

          <WaveformBars
            peaks={cleanedAudio?.processedPeaks ?? []}
            colorClass="bg-gradient-to-t from-cyan-500 to-emerald-400"
            label="Processed Audio Waveform (AI Cleaned)"
            sublabel={cleanedAudio ? `SNR Gain +${cleanedAudio.estimatedSnrGainDb} dB` : 'Click CLEAN AUDIO (AI)'}
          />

          {/* Before / After Comparison Player */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="inline-flex rounded-xl bg-white/5 p-1 border border-white/10">
              <button
                onClick={() => setPreviewMode('before')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  previewMode === 'before' ? 'bg-amber-500/25 text-amber-200' : 'text-zinc-400'
                }`}
              >
                Before Preview
              </button>
              <button
                onClick={() => setPreviewMode('after')}
                disabled={!activeCleanedUrl}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-40 ${
                  previewMode === 'after' ? 'bg-emerald-500/25 text-emerald-200' : 'text-zinc-400'
                }`}
              >
                After Preview (Cleaned)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={togglePlayPreview}
                className="px-4 py-2 rounded-xl neon-gradient-btn text-white text-xs font-semibold flex items-center gap-1.5"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {isPlaying ? 'Pause' : `Play ${previewMode === 'after' && activeCleanedUrl ? 'Cleaned' : 'Original'}`}
              </button>
              <button
                onClick={handleResetAudio}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Audio
              </button>
            </div>
          </div>

          {activeCleanedUrl && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-emerald-200">
                <div className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Cleaned Audio (AI) is Ready
                </div>
                <div className="text-[11px] text-emerald-300/80 mt-0.5">
                  Download the standalone .wav file or save it to your project for Video Editor Download.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => void handleSaveCleanedAudioToProject()}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5 text-violet-300" />
                  Save Cleaned Audio
                </button>
                <button
                  onClick={() => void handleDownloadCleanedAudio()}
                  className="px-4 py-2 rounded-xl neon-gradient-btn text-white text-xs font-bold flex items-center gap-1.5 shadow-neon"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Cleaned (.wav)
                </button>
              </div>
            </div>
          )}
        </div>

        {/* AI Noise Reduction Controls */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-white">Noise Reduction Controls</h2>
            <button
              onClick={() => setCfg({ enabled: !cfg.enabled })}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                cfg.enabled
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-zinc-400'
              }`}
            >
              AI Noise Removal: {cfg.enabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <label className="block space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-zinc-300">Noise Reduction Strength</span>
              <span className="font-mono text-cyan-300 font-semibold">{cfg.strength}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={cfg.strength}
              onChange={(e) => setCfg({ strength: Number(e.target.value) })}
              className="w-full h-1.5 bg-white/10 rounded-lg"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {(
              [
                ['voiceEnhancement', 'Voice Enhancement'],
                ['bgNoiseSuppression', 'BG Noise Suppression'],
                ['windNoiseReduction', 'Wind Noise Reduction'],
                ['echoReduction', 'Echo Reduction'],
                ['clarityEnhancement', 'Audio Clarity Boost'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setCfg({ [key]: !cfg[key] })}
                className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition ${
                  cfg[key]
                    ? 'bg-violet-500/15 border-violet-400/40 text-white'
                    : 'bg-white/5 border-white/10 text-zinc-400'
                }`}
              >
                <span>{label}</span>
                <span className={`text-[10px] font-bold ${cfg[key] ? 'text-emerald-300' : 'text-zinc-500'}`}>
                  {cfg[key] ? 'ON' : 'OFF'}
                </span>
              </button>
            ))}

            <button
              onClick={() =>
                updateProject((p) => ({ ...p, muteOriginalVideoAudio: !p.muteOriginalVideoAudio }))
              }
              className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition ${
                project.muteOriginalVideoAudio
                  ? 'bg-red-500/15 border-red-400/40 text-red-200'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <span>Mute Original Audio</span>
              {project.muteOriginalVideoAudio ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="space-y-2.5 pt-1 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between text-zinc-300">
                <span>Voice Volume</span>
                <span className="font-mono text-violet-300">{cfg.voiceVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                value={cfg.voiceVolume}
                onChange={(e) => setCfg({ voiceVolume: Number(e.target.value) })}
                className="w-full h-1.5 bg-white/10 rounded-lg"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-zinc-300">
                <span>Original Audio Volume</span>
                <span className="font-mono text-violet-300">{cfg.originalAudioVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                value={cfg.originalAudioVolume}
                onChange={(e) => setCfg({ originalAudioVolume: Number(e.target.value) })}
                className="w-full h-1.5 bg-white/10 rounded-lg"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-zinc-300">
                <span>Background Music Volume</span>
                <span className="font-mono text-violet-300">{cfg.musicVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                value={cfg.musicVolume}
                onChange={(e) => setCfg({ musicVolume: Number(e.target.value) })}
                className="w-full h-1.5 bg-white/10 rounded-lg"
              />
            </label>
          </div>

          <button
            onClick={handleRunAICleanAudio}
            disabled={processing}
            className="w-full py-2.5 rounded-xl neon-gradient-btn text-white text-xs font-semibold"
          >
            {cleanedAudio ? 'Re-Apply Changes with Current Settings' : 'Apply Changes'}
          </button>
        </div>
      </div>

      {/* Voiceover & Sound Effects Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
              <Music className="w-4 h-4 text-violet-400" />
              Voiceover &amp; Sound Effects
            </h2>
            <button
              onClick={toggleVoiceoverRecord}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${
                voRecording
                  ? 'bg-red-500/25 border-red-400 text-red-200 animate-pulse'
                  : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
              }`}
            >
              {voRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-rose-400" />}
              {voRecording ? 'Stop Voiceover' : 'Record Voiceover'}
            </button>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Sound Effects</div>
            <div className="flex flex-wrap gap-2">
              {BUILTIN_SFX_PRESETS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => addBuiltInTrack(s.id, s.name, 'sfx')}
                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200"
                >
                  + {s.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Active Project Audio Tracks */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-white">
              Project Audio Tracks ({project.audioTracks.length})
            </h2>
            <button
              onClick={() => setCfg({ autoDuckMusic: cfg.autoDuckMusic === false })}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                cfg.autoDuckMusic !== false
                  ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                  : 'bg-white/5 border-white/10 text-zinc-400'
              }`}
            >
              Auto-Duck on Speech: {cfg.autoDuckMusic !== false ? 'ON' : 'OFF'}
            </button>
          </div>

          {project.audioTracks.length === 0 ? (
            <div className="p-6 rounded-xl bg-white/5 border border-white/10 text-center text-xs text-zinc-400">
              No extra audio tracks added yet. Add sound effects, upload an audio file, or record a voiceover.
            </div>
          ) : (
            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {project.audioTracks.map((trk) => (
                <div key={trk.id} className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-white">{trk.name}</span>
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 text-[10px] uppercase">
                        {trk.kind}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {trk.kind === 'music' && (
                        <button
                          onClick={() =>
                            updateProject((p) => ({
                              ...p,
                              audioTracks: p.audioTracks.map((a) =>
                                a.id === trk.id ? { ...a, loop: a.loop === false } : a
                              ),
                            }))
                          }
                          title="Loop music across timeline"
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 border ${
                            trk.loop !== false
                              ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                              : 'bg-white/5 border-white/10 text-zinc-400'
                          }`}
                        >
                          <Repeat className="w-3 h-3" /> Loop
                        </button>
                      )}
                      <button
                        onClick={() =>
                          updateProject((p) => ({
                            ...p,
                            audioTracks: p.audioTracks.map((a) =>
                              a.id === trk.id ? { ...a, muted: !a.muted } : a
                            ),
                          }))
                        }
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10"
                      >
                        {trk.muted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                      </button>
                      <button
                        onClick={() =>
                          updateProject((p) => ({
                            ...p,
                            audioTracks: p.audioTracks.filter((a) => a.id !== trk.id),
                          }), true)
                        }
                        className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="text-zinc-400">Vol ({Math.round(trk.volume * 100)}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={trk.volume}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            audioTracks: p.audioTracks.map((a) =>
                              a.id === trk.id ? { ...a, volume: parseFloat(e.target.value) } : a
                            ),
                          }))
                        }
                        className="w-full h-1"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Fade In ({trk.fadeIn}s)</span>
                      <input
                        type="range"
                        min={0}
                        max={4}
                        step={0.1}
                        value={trk.fadeIn}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            audioTracks: p.audioTracks.map((a) =>
                              a.id === trk.id ? { ...a, fadeIn: parseFloat(e.target.value) } : a
                            ),
                          }))
                        }
                        className="w-full h-1"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Fade Out ({trk.fadeOut}s)</span>
                      <input
                        type="range"
                        min={0}
                        max={4}
                        step={0.1}
                        value={trk.fadeOut}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            audioTracks: p.audioTracks.map((a) =>
                              a.id === trk.id ? { ...a, fadeOut: parseFloat(e.target.value) } : a
                            ),
                          }))
                        }
                        className="w-full h-1"
                      />
                    </label>
                  </div>

                  {/* Trim & Timeline Sync Controls */}
                  <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/5">
                    <label className="space-y-1">
                      <span className="text-zinc-400">Sync Start ({trk.startTime.toFixed(1)}s)</span>
                      <input
                        type="range"
                        min={0}
                        max={60}
                        step={0.2}
                        value={trk.startTime}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            audioTracks: p.audioTracks.map((a) =>
                              a.id === trk.id ? { ...a, startTime: parseFloat(e.target.value) } : a
                            ),
                          }))
                        }
                        className="w-full h-1"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Trim In ({trk.trimStart.toFixed(1)}s)</span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, trk.trimEnd - 0.5)}
                        step={0.2}
                        value={trk.trimStart}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            audioTracks: p.audioTracks.map((a) =>
                              a.id === trk.id ? { ...a, trimStart: parseFloat(e.target.value) } : a
                            ),
                          }))
                        }
                        className="w-full h-1"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Trim Out ({trk.trimEnd.toFixed(1)}s)</span>
                      <input
                        type="range"
                        min={Math.min(trk.duration, trk.trimStart + 0.5)}
                        max={trk.duration}
                        step={0.2}
                        value={trk.trimEnd}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            audioTracks: p.audioTracks.map((a) =>
                              a.id === trk.id ? { ...a, trimEnd: parseFloat(e.target.value) } : a
                            ),
                          }))
                        }
                        className="w-full h-1"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
