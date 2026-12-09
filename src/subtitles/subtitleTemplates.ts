import {
  SubtitleConfig,
  SubtitleCue,
  SubtitleHighlightColor,
  SubtitleLanguageCode,
  SubtitleTemplateId,
} from '@/types/studio';

export interface SubtitleTemplatePreset {
  id: SubtitleTemplateId;
  name: string;
  badge: string;
  description: string;
  previewBg: string;
  patch: Partial<SubtitleConfig>;
}

export const SUBTITLE_LANGUAGES: {
  code: SubtitleLanguageCode;
  label: string;
  nativeLabel: string;
}[] = [
  { code: 'te', label: 'Telugu (Default)', nativeLabel: 'తెలుగు' },
  { code: 'te-en', label: 'Telugu + English', nativeLabel: 'తెలుగు + English' },
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം' },
];

export const TELUGU_FONT_OPTIONS = [
  { id: 'Noto Sans Telugu', label: 'Noto Sans Telugu (Recommended)' },
  { id: 'Noto Serif Telugu', label: 'Noto Serif Telugu (Classic)' },
  { id: 'Ramabhadra', label: 'Ramabhadra (Bold Display)' },
  { id: 'Outfit', label: 'Outfit (Modern Clean)' },
  { id: 'Inter', label: 'Inter (Minimal)' },
];

export const SUBTITLE_TEMPLATES: SubtitleTemplatePreset[] = [
  {
    id: 'cinematic-telugu',
    name: 'Cinematic Telugu Style',
    badge: 'Recommended',
    description: 'Bold white Telugu Unicode text, crisp black outline & golden word highlights',
    previewBg: 'from-zinc-900 via-red-950/70 to-black',
    patch: {
      fontFamily: 'Noto Sans Telugu',
      fontSize: 44,
      fontWeight: 800,
      textColor: '#ffffff',
      bgColor: 'rgba(6, 6, 12, 0.56)',
      outlineColor: '#000000',
      outlineWidth: 6,
      shadowColor: 'rgba(0,0,0,0.9)',
      shadowBlur: 12,
      position: 'bottom',
      offsetYPercent: 84,
      highlightColor: 'gold',
      wordHighlightEnabled: true,
      animationStyle: 'karaoke',
    },
  },
  {
    id: 'instagram-reels',
    name: 'Instagram Reels Style',
    badge: 'Trending',
    description: 'Punchy dynamic pill backdrop & bright yellow kinetic active word pop',
    previewBg: 'from-fuchsia-950 via-zinc-900 to-black',
    patch: {
      fontFamily: 'Noto Sans Telugu',
      fontSize: 46,
      fontWeight: 900,
      textColor: '#ffffff',
      bgColor: 'rgba(15, 10, 26, 0.78)',
      outlineColor: '#09090f',
      outlineWidth: 4,
      shadowColor: 'rgba(0,0,0,0.85)',
      shadowBlur: 10,
      position: 'center',
      offsetYPercent: 72,
      highlightColor: 'yellow',
      wordHighlightEnabled: true,
      animationStyle: 'pop',
    },
  },
  {
    id: 'youtube-shorts',
    name: 'YouTube Shorts Style',
    badge: 'High Retention',
    description: 'High-contrast bold subtitles engineered for vertical mobile viewing',
    previewBg: 'from-red-950 via-zinc-900 to-black',
    patch: {
      fontFamily: 'Ramabhadra',
      fontSize: 48,
      fontWeight: 900,
      textColor: '#ffffff',
      bgColor: 'rgba(0, 0, 0, 0.72)',
      outlineColor: '#000000',
      outlineWidth: 7,
      shadowColor: 'rgba(0,0,0,0.95)',
      shadowBlur: 14,
      position: 'bottom',
      offsetYPercent: 78,
      highlightColor: 'red',
      wordHighlightEnabled: true,
      animationStyle: 'pop',
    },
  },
  {
    id: 'mass-elevation',
    name: 'Mass Elevation Style',
    badge: 'Mass Dialogue',
    description: 'Heavy dark-red & molten-gold typography for impactful elevation lines',
    previewBg: 'from-red-900 via-black to-amber-950/60',
    patch: {
      fontFamily: 'Ramabhadra',
      fontSize: 50,
      fontWeight: 900,
      textColor: '#fef3c7',
      bgColor: 'rgba(69, 10, 10, 0.78)',
      outlineColor: '#1a0202',
      outlineWidth: 7,
      shadowColor: 'rgba(220, 38, 38, 0.65)',
      shadowBlur: 18,
      position: 'bottom',
      offsetYPercent: 80,
      highlightColor: 'gold',
      wordHighlightEnabled: true,
      animationStyle: 'slide',
    },
  },
  {
    id: 'professional-white',
    name: 'Professional White Style',
    badge: 'Broadcast',
    description: 'Clean broadcast-grade pure white text with crisp outline & dark scrim',
    previewBg: 'from-slate-900 via-zinc-900 to-black',
    patch: {
      fontFamily: 'Noto Sans Telugu',
      fontSize: 40,
      fontWeight: 700,
      textColor: '#ffffff',
      bgColor: 'rgba(10, 12, 20, 0.62)',
      outlineColor: '#000000',
      outlineWidth: 5,
      shadowColor: 'rgba(0,0,0,0.85)',
      shadowBlur: 8,
      position: 'bottom',
      offsetYPercent: 86,
      highlightColor: 'white',
      wordHighlightEnabled: false,
      animationStyle: 'fade',
    },
  },
  {
    id: 'golden-highlight',
    name: 'Golden Highlight Style',
    badge: 'Royal Gold',
    description: 'Serif Telugu letterforms paired with radiant golden-yellow active words',
    previewBg: 'from-amber-950/80 via-zinc-950 to-black',
    patch: {
      fontFamily: 'Noto Serif Telugu',
      fontSize: 44,
      fontWeight: 800,
      textColor: '#f8fafc',
      bgColor: 'rgba(18, 12, 4, 0.68)',
      outlineColor: '#110a00',
      outlineWidth: 6,
      shadowColor: 'rgba(245, 158, 11, 0.45)',
      shadowBlur: 14,
      position: 'bottom',
      offsetYPercent: 83,
      highlightColor: 'gold',
      wordHighlightEnabled: true,
      animationStyle: 'karaoke',
    },
  },
  {
    id: 'bold-motivational',
    name: 'Bold Motivational Style',
    badge: 'Speaker',
    description: 'Large high-authority typography designed for speech & coaching clips',
    previewBg: 'from-blue-950/70 via-zinc-950 to-black',
    patch: {
      fontFamily: 'Noto Sans Telugu',
      fontSize: 46,
      fontWeight: 900,
      textColor: '#ffffff',
      bgColor: 'rgba(8, 15, 32, 0.72)',
      outlineColor: '#020617',
      outlineWidth: 6,
      shadowColor: 'rgba(0,0,0,0.9)',
      shadowBlur: 12,
      position: 'bottom',
      offsetYPercent: 81,
      highlightColor: 'yellow',
      wordHighlightEnabled: true,
      animationStyle: 'karaoke',
    },
  },
  {
    id: 'minimal-clean',
    name: 'Minimal Clean Style',
    badge: 'Minimal',
    description: 'Borderless subtitle look with soft shadow and zero boxy background',
    previewBg: 'from-zinc-800 via-zinc-900 to-black',
    patch: {
      fontFamily: 'Noto Sans Telugu',
      fontSize: 38,
      fontWeight: 700,
      textColor: '#ffffff',
      bgColor: 'transparent',
      outlineColor: '#000000',
      outlineWidth: 5,
      shadowColor: 'rgba(0,0,0,0.95)',
      shadowBlur: 14,
      position: 'bottom',
      offsetYPercent: 87,
      highlightColor: 'gold',
      wordHighlightEnabled: true,
      animationStyle: 'fade',
    },
  },
];

export function resolveHighlightHex(color: SubtitleHighlightColor, customHex: string): string {
  switch (color) {
    case 'gold':
      return '#fbbf24';
    case 'yellow':
      return '#fde047';
    case 'red':
      return '#ef4444';
    case 'white':
      return '#ffffff';
    case 'custom':
      return customHex || '#fbbf24';
  }
}

export function getSubtitleTemplateById(id: SubtitleTemplateId): SubtitleTemplatePreset {
  return SUBTITLE_TEMPLATES.find((t) => t.id === id) ?? SUBTITLE_TEMPLATES[0];
}

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

export function formatSrtTime(sec: number): string {
  const s = Math.max(0, sec);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000) % 1000;
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)},${pad3(ms)}`;
}

export function formatVttTime(sec: number): string {
  const s = Math.max(0, sec);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000) % 1000;
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}.${pad3(ms)}`;
}

export function generateSrtContent(cues: SubtitleCue[], includeSecondary = false): string {
  const sorted = [...cues].sort((a, b) => a.start - b.start);
  return sorted
    .map((cue, idx) => {
      const body =
        includeSecondary && cue.secondaryText
          ? `${cue.text}\n${cue.secondaryText}`
          : cue.text;
      return `${idx + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${body}\n`;
    })
    .join('\n');
}

export function generateVttContent(cues: SubtitleCue[], includeSecondary = false): string {
  const sorted = [...cues].sort((a, b) => a.start - b.start);
  const blocks = sorted
    .map((cue, idx) => {
      const body =
        includeSecondary && cue.secondaryText
          ? `${cue.text}\n${cue.secondaryText}`
          : cue.text;
      return `${idx + 1}\n${formatVttTime(cue.start)} --> ${formatVttTime(cue.end)}\n${body}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${blocks}\n`;
}

export function splitSubtitleCueAtMidpoint(cue: SubtitleCue): [SubtitleCue, SubtitleCue] | null {
  const words = cue.text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return null;
  const midWord = Math.ceil(words.length / 2);
  const firstText = words.slice(0, midWord).join(' ');
  const secondText = words.slice(midWord).join(' ');
  const midTime = Number(((cue.start + cue.end) * 0.5).toFixed(3));
  const secWords = cue.secondaryText ? cue.secondaryText.trim().split(/\s+/).filter(Boolean) : [];
  const midSec = Math.ceil(secWords.length / 2);

  return [
    {
      ...cue,
      id: `${cue.id}_a_${Date.now()}`,
      end: midTime,
      text: firstText,
      secondaryText: secWords.length > 1 ? secWords.slice(0, midSec).join(' ') : cue.secondaryText,
      words: undefined,
    },
    {
      ...cue,
      id: `${cue.id}_b_${Date.now()}`,
      start: midTime,
      text: secondText,
      secondaryText: secWords.length > 1 ? secWords.slice(midSec).join(' ') : undefined,
      words: undefined,
    },
  ];
}

export function mergeWithNextSubtitleCue(cues: SubtitleCue[], idx: number): SubtitleCue[] {
  if (idx < 0 || idx >= cues.length - 1) return cues;
  const a = cues[idx];
  const b = cues[idx + 1];
  const merged: SubtitleCue = {
    id: a.id,
    start: Math.min(a.start, b.start),
    end: Math.max(a.end, b.end),
    text: `${a.text.trim()} ${b.text.trim()}`.trim(),
    secondaryText:
      a.secondaryText || b.secondaryText
        ? `${a.secondaryText || ''} ${b.secondaryText || ''}`.trim()
        : undefined,
    spokenText: `${a.spokenText || ''} ${b.spokenText || ''}`.trim(),
  };
  return [...cues.slice(0, idx), merged, ...cues.slice(idx + 2)];
}
