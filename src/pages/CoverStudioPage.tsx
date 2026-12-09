import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Film,
  Grid,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import { useStudio } from '@/hooks/useStudioState';
import {
  CoverAspectRatio,
  CoverBackgroundStyle,
  CoverDesignConfig,
  CoverHeadlineSuggestion,
  CoverTemplateId,
  CoverTextLayer,
  DEFAULT_COVER_DESIGN_CONFIG,
} from '@/types/studio';
import {
  COVER_BACKGROUND_OPTIONS,
  COVER_DIMENSIONS,
  COVER_TEMPLATES,
  applyTemplateToCoverDesign,
} from '@/cover/coverTemplates';
import {
  exportCoverImageBlob,
  extractVideoKeyframes,
  loadCoverImageAsync,
  renderCoverDesignToCanvas,
} from '@/cover/coverRenderer';
import { TELUGU_FONT_OPTIONS } from '@/subtitles/subtitleTemplates';
import { generateAiCoverCopyFromTranscript } from '@/subtitles/subtitleApi';
import { triggerBlobDownload } from '@/recording/videoRecorder';

type CoverTab = 'ai' | 'templates' | 'backdrop' | 'branding';

export const CoverStudioPage: React.FC = () => {
  const { project, updateProject, setExportModalOpen, showToast } = useStudio();
  const cover: CoverDesignConfig =
    project.coverDesign ?? JSON.parse(JSON.stringify(DEFAULT_COVER_DESIGN_CONFIG));
  const mainClip = project.clips.find((c) => c.layer === 0) ?? project.clips[0] ?? null;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgUploadRef = useRef<HTMLInputElement>(null);
  const subjectUploadRef = useRef<HTMLInputElement>(null);
  const dragTargetRef = useRef<{ layerId: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const [activeTab, setActiveTab] = useState<CoverTab>('ai');
  const [selectedLayerId, setSelectedLayerId] = useState<string>(cover.layers[0]?.id ?? 'layer_headline');
  const [undoHist, setUndoHist] = useState<CoverDesignConfig[]>([]);
  const [redoHist, setRedoHist] = useState<CoverDesignConfig[]>([]);
  const [videoKeyframes, setVideoKeyframes] = useState<string[]>([]);
  const [aiTopicInput, setAiTopicInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [exportingCover, setExportingCover] = useState(false);

  const commitCover = useCallback(
    (next: CoverDesignConfig, recordUndo = true) => {
      if (recordUndo) {
        setUndoHist((h) => [...h.slice(-24), JSON.parse(JSON.stringify(cover))]);
        setRedoHist([]);
      }
      updateProject((p) => ({ ...p, coverDesign: next }));
    },
    [cover, updateProject]
  );

  const patchCover = useCallback(
    (patch: Partial<CoverDesignConfig>, recordUndo = true) => {
      commitCover({ ...cover, ...patch }, recordUndo);
    },
    [commitCover, cover]
  );

  // Pre-seed topic box from generated Telugu subtitles
  useEffect(() => {
    if (!aiTopicInput && (project.subtitleCues?.length ?? 0) > 0) {
      const joined = (project.subtitleCues ?? [])
        .map((c) => c.text)
        .join(' ')
        .slice(0, 600);
      setAiTopicInput(joined);
    }
  }, [aiTopicInput, project.subtitleCues]);

  // Extract keyframes automatically when video clip is present & no subject set yet
  useEffect(() => {
    if (!mainClip) return;
    let cancelled = false;
    void extractVideoKeyframes(mainClip.objectUrl, 5, mainClip.sourceDuration)
      .then((frames) => {
        if (cancelled || frames.length === 0) return;
        setVideoKeyframes(frames);
        if (!cover.subjectFrameDataUrl) {
          patchCover({ subjectFrameDataUrl: frames[Math.floor(frames.length / 2)] }, false);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mainClip?.objectUrl, mainClip?.sourceDuration]);

  // Redraw high-DPI Canvas preview whenever cover design or loaded images update
  useEffect(() => {
    let cancelled = false;
    const renderPreview = async () => {
      await Promise.all([
        loadCoverImageAsync(cover.customBgDataUrl),
        loadCoverImageAsync(cover.subjectFrameDataUrl),
        typeof document !== 'undefined' && document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve(),
      ]);
      if (cancelled || !canvasRef.current) return;
      const dims = COVER_DIMENSIONS[cover.aspect];
      const canvas = canvasRef.current;
      if (canvas.width !== dims.width || canvas.height !== dims.height) {
        canvas.width = dims.width;
        canvas.height = dims.height;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderCoverDesignToCanvas(ctx, dims.width, dims.height, cover, true);
    };
    void renderPreview();
    return () => {
      cancelled = true;
    };
  }, [cover]);

  const handleAiCreatePowerfulCover = async () => {
    const transcriptSource =
      aiTopicInput.trim() ||
      (project.subtitleCues ?? []).map((c) => `${c.text} ${c.spokenText || ''}`).join(' ').trim();

    if (!transcriptSource) {
      showToast('Generate Telugu Subtitles first or type your video topic to suggest headlines.');
      return;
    }

    setAiLoading(true);
    try {
      const res = await generateAiCoverCopyFromTranscript({ transcriptText: transcriptSource });
      const top = res.suggestions[0];
      let next: CoverDesignConfig = {
        ...cover,
        headlineSuggestions: res.suggestions,
      };
      if (top) {
        if (top.recommendedTemplateId) {
          next = applyTemplateToCoverDesign(next, top.recommendedTemplateId as CoverTemplateId);
        }
        next.layers = next.layers.map((l) => {
          if (l.role === 'headline') {
            return {
              ...l,
              text: top.teluguHeadline,
              highlightWords: top.highlightWords ?? l.highlightWords,
            };
          }
          if (l.role === 'subtitle') {
            return { ...l, text: top.englishSubtitle };
          }
          return l;
        });
      }
      commitCover(next);
      showToast(`AI generated ${res.suggestions.length} Telugu cover headlines from your video!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI cover analysis failed');
    } finally {
      setAiLoading(false);
    }
  };

  const applyHeadlineSuggestion = (sug: CoverHeadlineSuggestion) => {
    let next = { ...cover };
    if (sug.recommendedTemplateId) {
      next = applyTemplateToCoverDesign(next, sug.recommendedTemplateId);
    }
    next.layers = next.layers.map((l) => {
      if (l.role === 'headline') {
        return {
          ...l,
          text: sug.teluguHeadline,
          highlightWords: sug.highlightWords ?? l.highlightWords,
        };
      }
      if (l.role === 'subtitle') {
        return { ...l, text: sug.englishSubtitle };
      }
      return l;
    });
    commitCover(next);
  };

  const selectedLayer = cover.layers.find((l) => l.id === selectedLayerId) ?? cover.layers[0] ?? null;

  const updateSelectedLayer = (patch: Partial<CoverTextLayer>) => {
    if (!selectedLayer) return;
    patchCover({
      layers: cover.layers.map((l) => (l.id === selectedLayer.id ? { ...l, ...patch } : l)),
    });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || cover.layers.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const pxPct = ((e.clientX - rect.left) / rect.width) * 100;
    const pyPct = ((e.clientY - rect.top) / rect.height) * 100;

    // Pick closest visible text layer to click point
    let best = cover.layers[0];
    let bestDist = Infinity;
    for (const l of cover.layers) {
      if (!l.visible) continue;
      const d = Math.hypot(l.x - pxPct, l.y - pyPct);
      if (d < bestDist) {
        bestDist = d;
        best = l;
      }
    }
    if (best) {
      setSelectedLayerId(best.id);
      dragTargetRef.current = {
        layerId: best.id,
        startX: pxPct,
        startY: pyPct,
        origX: best.x,
        origY: best.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragTargetRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const pxPct = ((e.clientX - rect.left) / rect.width) * 100;
    const pyPct = ((e.clientY - rect.top) / rect.height) * 100;
    const nx = Math.max(8, Math.min(92, drag.origX + (pxPct - drag.startX)));
    const ny = Math.max(8, Math.min(92, drag.origY + (pyPct - drag.startY)));
    patchCover(
      {
        layers: cover.layers.map((l) =>
          l.id === drag.layerId ? { ...l, x: Math.round(nx), y: Math.round(ny) } : l
        ),
      },
      false
    );
  };

  const handleDownloadCover = async (format: 'png' | 'jpeg') => {
    setExportingCover(true);
    try {
      const { blob, width, height } = await exportCoverImageBlob(cover, format);
      triggerBlobDownload(
        blob,
        `${cover.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${width}x${height}.${format}`
      );
      showToast(`Downloaded ${width}×${height} ${format.toUpperCase()} cover image!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cover export failed');
    } finally {
      setExportingCover(false);
    }
  };

  const handleFileUploadTo = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'bg' | 'subject'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      if (target === 'bg') {
        patchCover({ backgroundStyle: 'custom-image', customBgDataUrl: dataUrl });
      } else {
        patchCover({ subjectFrameDataUrl: dataUrl, subjectVisible: true });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUndo = () => {
    if (undoHist.length === 0) return;
    const prev = undoHist[undoHist.length - 1];
    setRedoHist((r) => [...r, JSON.parse(JSON.stringify(cover))]);
    setUndoHist((h) => h.slice(0, -1));
    commitCover(prev, false);
  };

  const handleRedo = () => {
    if (redoHist.length === 0) return;
    const next = redoHist[redoHist.length - 1];
    setUndoHist((h) => [...h, JSON.parse(JSON.stringify(cover))]);
    setRedoHist((r) => r.slice(0, -1));
    commitCover(next, false);
  };

  const saveCoverPreset = () => {
    const copy: CoverDesignConfig = {
      ...JSON.parse(JSON.stringify(cover)),
      id: `cover_${Date.now()}`,
      name: `${cover.name} (${cover.aspect})`,
    };
    updateProject((p) => ({
      ...p,
      savedCovers: [...(p.savedCovers ?? []), copy],
    }));
    showToast('Cover saved to project library!');
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
            <LayoutTemplate className="w-6 h-6 text-amber-400" />
            AI Cinematic Video Cover Page Studio
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            12 cinema poster templates, authentic Telugu headline AI, Noto Serif/Sans Telugu typography &amp; Instagram 1:1 profile-grid crop optimization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleUndo}
            disabled={undoHist.length === 0}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 disabled:opacity-35"
            title="Undo Cover Edit"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoHist.length === 0}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 disabled:opacity-35"
            title="Redo Cover Edit"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            onClick={saveCoverPreset}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5 text-amber-400" /> Save Cover
          </button>
          <button
            onClick={() => {
              const dup = { ...JSON.parse(JSON.stringify(cover)), id: `cover_${Date.now()}`, name: `${cover.name} Copy` };
              updateProject((p) => ({ ...p, savedCovers: [...(p.savedCovers ?? []), dup], coverDesign: dup }));
              showToast('Duplicated cover design');
            }}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" /> Duplicate
          </button>
          <button
            onClick={() => commitCover(JSON.parse(JSON.stringify(DEFAULT_COVER_DESIGN_CONFIG)))}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          <button
            onClick={handleAiCreatePowerfulCover}
            disabled={aiLoading}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 via-red-500 to-amber-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg disabled:opacity-45"
          >
            {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            AI Create Powerful Cover
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Cover Canvas Preview & Export Bar */}
        <div className="xl:col-span-6 space-y-4">
          <div className="glass-panel rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              {(Object.keys(COVER_DIMENSIONS) as CoverAspectRatio[]).map((ar) => (
                <button
                  key={ar}
                  onClick={() => patchCover({ aspect: ar })}
                  className={`px-2.5 py-1.5 rounded-xl font-semibold border transition ${
                    cover.aspect === ar
                      ? 'bg-red-600/30 border-red-400 text-white'
                      : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  {ar === '9:16' ? 'Reels 1080×1920' : ar === '1:1' ? 'Square 1080×1080' : 'YouTube 1280×720'}
                </button>
              ))}
            </div>

            {cover.aspect === '9:16' && (
              <button
                onClick={() => patchCover({ gridCropPreview: !cover.gridCropPreview })}
                className={`px-2.5 py-1.5 rounded-xl font-semibold border flex items-center gap-1 ${
                  cover.gridCropPreview
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-white/5 border-white/10 text-zinc-400'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                IG Profile Grid Crop
              </button>
            )}
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#050508] p-4 flex items-center justify-center">
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={() => {
                dragTargetRef.current = null;
              }}
              className="max-h-[620px] max-w-full w-auto h-auto rounded-2xl shadow-2xl cursor-move"
            />
          </div>

          {/* Export Cover & Optional Video Intro Integration */}
          <div className="glass-panel rounded-2xl p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                onClick={() => handleDownloadCover('png')}
                disabled={exportingCover}
                className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 text-white font-bold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Download Cover PNG
              </button>
              <button
                onClick={() => handleDownloadCover('jpeg')}
                disabled={exportingCover}
                className="py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 font-semibold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4 text-amber-400" />
                Download Cover JPG
              </button>
            </div>

            <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-2">
              <label className="flex items-center justify-between font-semibold text-zinc-200 cursor-pointer">
                <span className="flex items-center gap-1.5">
                  <Film className="w-4 h-4 text-amber-400" />
                  Add Cover as Opening Title Card to Exported Video
                </span>
                <input
                  type="checkbox"
                  checked={cover.openingCardEnabled}
                  onChange={(e) => patchCover({ openingCardEnabled: e.target.checked })}
                  className="w-4 h-4 accent-red-500"
                />
              </label>
              {cover.openingCardEnabled && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-zinc-400">Title Card Duration: {cover.openingCardDurationSec.toFixed(1)}s</span>
                  <input
                    type="range"
                    min={0.5}
                    max={5.0}
                    step={0.5}
                    value={cover.openingCardDurationSec}
                    onChange={(e) => patchCover({ openingCardDurationSec: Number(e.target.value) })}
                    className="w-36"
                  />
                  <button
                    onClick={() => setExportModalOpen(true)}
                    disabled={!mainClip}
                    className="px-3 py-1 rounded-lg bg-red-600 text-white font-semibold disabled:opacity-40"
                  >
                    Export Video
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: 4 Editor Tabs (AI Headlines / 12 Templates / Background & Subject / MITRAMA SPEAKS Branding) */}
        <div className="xl:col-span-6 glass-panel rounded-3xl p-4 space-y-4">
          <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-black/45 border border-white/10 text-[11px]">
            {(
              [
                ['ai', 'Headlines & Text', Type],
                ['templates', '12 Templates', LayoutTemplate],
                ['backdrop', 'BG & Mask', ImageIcon],
                ['branding', 'Branding', Layers],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`py-2 px-1.5 rounded-xl font-semibold flex items-center justify-center gap-1 transition ${
                  activeTab === id ? 'bg-red-600/30 border border-red-400/50 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {activeTab === 'ai' && (
            <div className="space-y-4 text-xs max-h-[640px] overflow-y-auto pr-1">
              <div className="space-y-2 p-3 rounded-2xl bg-red-950/20 border border-red-500/25">
                <div className="font-semibold text-amber-200 flex items-center justify-between">
                  <span>Telugu Content Analyzer &amp; Headline Generator</span>
                  <button
                    onClick={handleAiCreatePowerfulCover}
                    disabled={aiLoading}
                    className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" /> Suggest Headlines
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={aiTopicInput}
                  onChange={(e) => setAiTopicInput(e.target.value)}
                  placeholder="Auto-filled from your Telugu subtitles, or describe what you spoke about..."
                  className="w-full px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/10 text-white text-xs"
                />
                {(cover.headlineSuggestions?.length ?? 0) > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {cover.headlineSuggestions!.map((sug, i) => (
                      <button
                        key={i}
                        onClick={() => applyHeadlineSuggestion(sug)}
                        className="p-2 rounded-xl bg-black/45 hover:bg-red-950/40 border border-white/10 hover:border-amber-400/50 text-left transition"
                      >
                        <div className="text-[10px] uppercase tracking-wider text-amber-400 font-bold">
                          {sug.category}
                        </div>
                        <div className="font-bold text-white text-xs mt-0.5 leading-snug" style={{ fontFamily: '"Noto Sans Telugu", sans-serif' }}>
                          {sug.teluguHeadline}
                        </div>
                        <div className="text-[10px] text-zinc-400">{sug.englishSubtitle}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Multi-Layer Stack & Inspector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-200">Text Layers (drag on cover to move)</span>
                  <button
                    onClick={() => {
                      const newLayer: CoverTextLayer = {
                        id: `layer_${Date.now()}`,
                        role: 'custom',
                        text: 'శక్తివంతమైన మాటలు',
                        x: 50,
                        y: 50,
                        fontSize: 56,
                        fontFamily: 'Noto Sans Telugu',
                        fontWeight: 800,
                        color: '#ffffff',
                        highlightColor: '#fbbf24',
                        highlightWords: [],
                        outlineColor: '#000000',
                        outlineWidth: 7,
                        shadowBlur: 14,
                        rotation: 0,
                        align: 'center',
                        lineSpacing: 1.2,
                        maxWidthPct: 86,
                        visible: true,
                      };
                      patchCover({ layers: [...cover.layers, newLayer] });
                      setSelectedLayerId(newLayer.id);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Text Layer
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {cover.layers.map((l) => (
                    <button
                      key={l.id}
                      onClick={() => setSelectedLayerId(l.id)}
                      className={`px-2.5 py-1 rounded-lg border font-medium truncate max-w-[160px] ${
                        selectedLayer?.id === l.id
                          ? 'border-amber-400 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-zinc-300'
                      }`}
                    >
                      {l.role.toUpperCase()}: {l.text.split('\n')[0] || 'Text'}
                    </button>
                  ))}
                </div>

                {selectedLayer && (
                  <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-amber-200">Editing: {selectedLayer.role}</span>
                      {cover.layers.length > 1 && (
                        <button
                          onClick={() => {
                            const remaining = cover.layers.filter((l) => l.id !== selectedLayer.id);
                            patchCover({ layers: remaining });
                            setSelectedLayerId(remaining[0]?.id ?? '');
                          }}
                          className="text-red-400 hover:text-red-300 flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      )}
                    </div>

                    <textarea
                      rows={2}
                      value={selectedLayer.text}
                      onChange={(e) => updateSelectedLayer({ text: e.target.value })}
                      style={{ fontFamily: `"${selectedLayer.fontFamily}", "Noto Sans Telugu", sans-serif` }}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-black/55 border border-white/10 text-white text-sm"
                    />

                    <input
                      value={selectedLayer.highlightWords.join(', ')}
                      placeholder="Highlight keywords in gold/red (comma separated)"
                      onChange={(e) =>
                        updateSelectedLayer({
                          highlightWords: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-amber-200 text-xs"
                    />

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="space-y-1">
                        <span className="text-zinc-300">Font</span>
                        <select
                          value={selectedLayer.fontFamily}
                          onChange={(e) => updateSelectedLayer({ fontFamily: e.target.value })}
                          className="w-full px-2 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-white"
                        >
                          {TELUGU_FONT_OPTIONS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-zinc-300">Size ({selectedLayer.fontSize}px)</span>
                        <input
                          type="range"
                          min={20}
                          max={140}
                          value={selectedLayer.fontSize}
                          onChange={(e) => updateSelectedLayer({ fontSize: Number(e.target.value) })}
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-zinc-300">Text Color</span>
                        <input
                          type="color"
                          value={selectedLayer.color}
                          onChange={(e) => updateSelectedLayer({ color: e.target.value })}
                          className="w-full h-8 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-zinc-300">Highlight Color</span>
                        <input
                          type="color"
                          value={selectedLayer.highlightColor}
                          onChange={(e) => updateSelectedLayer({ highlightColor: e.target.value })}
                          className="w-full h-8 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-zinc-300">Rotate ({selectedLayer.rotation}°)</span>
                        <input
                          type="range"
                          min={-30}
                          max={30}
                          value={selectedLayer.rotation}
                          onChange={(e) => updateSelectedLayer({ rotation: Number(e.target.value) })}
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-zinc-300">Outline ({selectedLayer.outlineWidth}px)</span>
                        <input
                          type="range"
                          min={0}
                          max={16}
                          value={selectedLayer.outlineWidth}
                          onChange={(e) => updateSelectedLayer({ outlineWidth: Number(e.target.value) })}
                          className="w-full"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'templates' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs max-h-[620px] overflow-y-auto pr-1">
              {COVER_TEMPLATES.map((tpl) => {
                const active = cover.templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    onClick={() => commitCover(applyTemplateToCoverDesign(cover, tpl.id))}
                    className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between min-h-[112px] bg-gradient-to-br ${tpl.swatchGradient} ${
                      active ? 'border-amber-400 ring-2 ring-amber-400/40' : 'border-white/15 hover:border-white/40'
                    }`}
                  >
                    <span className="text-[10px] uppercase tracking-wider font-bold text-amber-300">
                      {tpl.category}
                    </span>
                    <div>
                      <div className="font-bold text-white text-xs leading-tight">{tpl.name}</div>
                      <div className="text-[10px] text-zinc-300/80 mt-0.5 line-clamp-2">{tpl.description}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'backdrop' && (
            <div className="space-y-4 text-xs max-h-[620px] overflow-y-auto pr-1">
              <div className="space-y-2">
                <div className="flex items-center justify-between font-semibold text-zinc-200">
                  <span>Cinematic Background Designs</span>
                  <button
                    onClick={() => bgUploadRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white flex items-center gap-1"
                  >
                    <Upload className="w-3.5 h-3.5" /> Upload BG
                  </button>
                  <input
                    ref={bgUploadRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUploadTo(e, 'bg')}
                    className="hidden"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {COVER_BACKGROUND_OPTIONS.map((bg) => (
                    <button
                      key={bg.id}
                      onClick={() => patchCover({ backgroundStyle: bg.id as CoverBackgroundStyle })}
                      className={`p-2 rounded-xl border text-[11px] font-semibold text-white text-left ${
                        cover.backgroundStyle === bg.id ? 'border-amber-400' : 'border-white/15'
                      }`}
                      style={{ background: bg.previewCss }}
                    >
                      {bg.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10">
                <label className="space-y-1">
                  <span className="text-zinc-300">BG Brightness ({cover.bgBrightness}%)</span>
                  <input type="range" min={40} max={160} value={cover.bgBrightness} onChange={(e) => patchCover({ bgBrightness: Number(e.target.value) })} className="w-full" />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-300">BG Blur ({cover.bgBlur}px)</span>
                  <input type="range" min={0} max={24} value={cover.bgBlur} onChange={(e) => patchCover({ bgBlur: Number(e.target.value) })} className="w-full" />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-300">Cinematic Vignette ({cover.vignette}%)</span>
                  <input type="range" min={0} max={100} value={cover.vignette} onChange={(e) => patchCover({ vignette: Number(e.target.value) })} className="w-full" />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-300">Lighting Glow ({cover.glowStrength}%)</span>
                  <input type="range" min={0} max={100} value={cover.glowStrength} onChange={(e) => patchCover({ glowStrength: Number(e.target.value) })} className="w-full" />
                </label>
              </div>

              {/* Recorded Video Frame & Subject Integration */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between font-semibold text-zinc-200">
                  <span>Face Mask / Subject Video Frame</span>
                  <button
                    onClick={() => subjectUploadRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white flex items-center gap-1"
                  >
                    <Upload className="w-3.5 h-3.5" /> Upload Portrait
                  </button>
                  <input
                    ref={subjectUploadRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUploadTo(e, 'subject')}
                    className="hidden"
                  />
                </div>
                {videoKeyframes.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {videoKeyframes.map((kf, i) => (
                      <button
                        key={i}
                        onClick={() => patchCover({ subjectFrameDataUrl: kf, subjectVisible: true })}
                        className={`w-16 h-16 rounded-xl overflow-hidden border shrink-0 ${
                          cover.subjectFrameDataUrl === kf ? 'border-amber-400' : 'border-white/15'
                        }`}
                      >
                        <img src={kf} alt={`Frame ${i + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-zinc-300">Subject Zoom ({Math.round(cover.subjectZoom * 100)}%)</span>
                    <input type="range" min={0.5} max={2.2} step={0.05} value={cover.subjectZoom} onChange={(e) => patchCover({ subjectZoom: Number(e.target.value) })} className="w-full" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-300">Subject Y ({cover.subjectY}%)</span>
                    <input type="range" min={-35} max={35} value={cover.subjectY} onChange={(e) => patchCover({ subjectY: Number(e.target.value) })} className="w-full" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'branding' && (
            <div className="space-y-4 text-xs">
              <label className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
                <div>
                  <div className="font-bold text-amber-300">MITRAMA SPEAKS Branding</div>
                  <div className="text-[11px] text-zinc-400">Optional cinematic dark red, black &amp; gold channel badge</div>
                </div>
                <input
                  type="checkbox"
                  checked={cover.brandEnabled}
                  onChange={(e) => patchCover({ brandEnabled: e.target.checked })}
                  className="w-4 h-4 accent-amber-400"
                />
              </label>

              {cover.brandEnabled && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 col-span-2">
                    <span className="text-zinc-300">Brand Text</span>
                    <input
                      value={cover.brandText}
                      onChange={(e) => patchCover({ brandText: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-amber-200 font-bold"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-300">Position</span>
                    <select
                      value={cover.brandPosition}
                      onChange={(e) =>
                        patchCover({ brandPosition: e.target.value as CoverDesignConfig['brandPosition'] })
                      }
                      className="w-full px-2.5 py-2 rounded-xl bg-zinc-900 border border-white/10 text-white"
                    >
                      <option value="top-center">Top Center</option>
                      <option value="top-left">Top Left</option>
                      <option value="top-right">Top Right</option>
                      <option value="bottom-center">Bottom Center</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-300">Brand Color</span>
                    <input
                      type="color"
                      value={cover.brandColor}
                      onChange={(e) => patchCover({ brandColor: e.target.value })}
                      className="w-full h-9 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1 col-span-2">
                    <span className="text-zinc-300">Brand Size ({cover.brandSize}px)</span>
                    <input
                      type="range"
                      min={18}
                      max={54}
                      value={cover.brandSize}
                      onChange={(e) => patchCover({ brandSize: Number(e.target.value) })}
                      className="w-full"
                    />
                  </label>
                </div>
              )}

              {cover.aspect === '9:16' && (
                <label className="space-y-1 block pt-2 border-t border-white/10">
                  <span className="text-zinc-300">IG Profile Grid Safe Area Y Offset ({cover.safeAreaOffsetY}%)</span>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    value={cover.safeAreaOffsetY}
                    onChange={(e) => patchCover({ safeAreaOffsetY: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
