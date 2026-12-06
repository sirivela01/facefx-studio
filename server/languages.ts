import { LanguageDefinition } from './types.js';

export const SUPPORTED_LANGUAGES: LanguageDefinition[] = [
  {
    code: 'te',
    iso639_2: 'tel',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    googleLocale: 'te-IN',
    elevenV3Supported: true,
    openaiTtsSupported: false,
  },
  {
    code: 'en',
    iso639_2: 'eng',
    label: 'English',
    nativeLabel: 'English',
    googleLocale: 'en-US',
    elevenV3Supported: true,
    openaiTtsSupported: true,
  },
  {
    code: 'hi',
    iso639_2: 'hin',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    googleLocale: 'hi-IN',
    elevenV3Supported: true,
    openaiTtsSupported: true,
  },
  {
    code: 'ta',
    iso639_2: 'tam',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    googleLocale: 'ta-IN',
    elevenV3Supported: true,
    openaiTtsSupported: true,
  },
  {
    code: 'kn',
    iso639_2: 'kan',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    googleLocale: 'kn-IN',
    elevenV3Supported: true,
    openaiTtsSupported: false,
  },
  {
    code: 'ml',
    iso639_2: 'mal',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം',
    googleLocale: 'ml-IN',
    elevenV3Supported: true,
    openaiTtsSupported: false,
  },
  {
    code: 'bn',
    iso639_2: 'ben',
    label: 'Bengali',
    nativeLabel: 'বাংলা',
    googleLocale: 'bn-IN',
    elevenV3Supported: true,
    openaiTtsSupported: false,
  },
  {
    code: 'mr',
    iso639_2: 'mar',
    label: 'Marathi',
    nativeLabel: 'मराठी',
    googleLocale: 'mr-IN',
    elevenV3Supported: true,
    openaiTtsSupported: false,
  },
  {
    code: 'gu',
    iso639_2: 'guj',
    label: 'Gujarati',
    nativeLabel: 'ગુજરાતી',
    googleLocale: 'gu-IN',
    elevenV3Supported: true,
    openaiTtsSupported: false,
  },
  {
    code: 'pa',
    iso639_2: 'pan',
    label: 'Punjabi',
    nativeLabel: 'ਪੰਜਾਬੀ',
    googleLocale: 'pa-IN',
    elevenV3Supported: true,
    openaiTtsSupported: false,
  },
  {
    code: 'es',
    iso639_2: 'spa',
    label: 'Spanish',
    nativeLabel: 'Español',
    googleLocale: 'es-ES',
    elevenV3Supported: true,
    openaiTtsSupported: true,
  },
  {
    code: 'fr',
    iso639_2: 'fra',
    label: 'French',
    nativeLabel: 'Français',
    googleLocale: 'fr-FR',
    elevenV3Supported: true,
    openaiTtsSupported: true,
  },
  {
    code: 'de',
    iso639_2: 'deu',
    label: 'German',
    nativeLabel: 'Deutsch',
    googleLocale: 'de-DE',
    elevenV3Supported: true,
    openaiTtsSupported: true,
  },
  {
    code: 'ja',
    iso639_2: 'jpn',
    label: 'Japanese',
    nativeLabel: '日本語',
    googleLocale: 'ja-JP',
    elevenV3Supported: true,
    openaiTtsSupported: true,
  },
  {
    code: 'ko',
    iso639_2: 'kor',
    label: 'Korean',
    nativeLabel: '한국어',
    googleLocale: 'ko-KR',
    elevenV3Supported: true,
    openaiTtsSupported: true,
  },
  {
    code: 'ar',
    iso639_2: 'ara',
    label: 'Arabic',
    nativeLabel: 'العربية',
    googleLocale: 'ar-XA',
    elevenV3Supported: true,
    openaiTtsSupported: true,
  },
  {
    code: 'pt',
    iso639_2: 'por',
    label: 'Portuguese',
    nativeLabel: 'Português',
    googleLocale: 'pt-BR',
    elevenV3Supported: true,
    openaiTtsSupported: true,
  },
];

const BY_CODE = new Map<string, LanguageDefinition>();
const BY_NAME = new Map<string, LanguageDefinition>();

for (const lang of SUPPORTED_LANGUAGES) {
  BY_CODE.set(lang.code.toLowerCase(), lang);
  BY_CODE.set(lang.iso639_2.toLowerCase(), lang);
  BY_NAME.set(lang.label.toLowerCase(), lang);
}

export function normalizeLanguageCode(raw?: string | null): LanguageDefinition {
  const key = (raw || 'en').trim().toLowerCase();
  const byCode = BY_CODE.get(key);
  if (byCode) return byCode;

  const base = key.split(/[-_]/)[0];
  const byBase = BY_CODE.get(base);
  if (byBase) return byBase;

  const byName = BY_NAME.get(key);
  if (byName) return byName;

  return {
    code: base.slice(0, 2) || 'und',
    iso639_2: base.slice(0, 3) || 'und',
    label: raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Unknown',
    nativeLabel: raw || 'Unknown',
    googleLocale: 'en-US',
    elevenV3Supported: true,
    openaiTtsSupported: false,
  };
}

export function getLanguageByCode(code: string): LanguageDefinition {
  return normalizeLanguageCode(code);
}
