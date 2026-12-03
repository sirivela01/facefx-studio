export type CoverMotif =
  | 'fort'
  | 'chariot'
  | 'crown'
  | 'temple'
  | 'flute'
  | 'bow'
  | 'arena'
  | 'longship'
  | 'pyramid'
  | 'samurai'
  | 'castle'
  | 'warrior';

const coverCache = new Map<string, string>();

/**
 * Generates high-contrast royal dark + gold + saffron cinematic cover artwork as an inline SVG data URL
 * so historical music cards render crisp movie-poster style covers with zero external network failures.
 */
export function getHistoricalCoverUrl(
  id: string,
  motif: CoverMotif,
  primaryHex = '#d97706',
  secondaryHex = '#9a3412'
): string {
  const key = `${id}_${motif}`;
  const cached = coverCache.get(key);
  if (cached) return cached;

  let silhouette = '';
  switch (motif) {
    case 'fort':
      silhouette = `
        <path d="M8 108 L8 72 L24 72 L24 58 L38 58 L38 44 L52 44 L52 34 L68 34 L68 44 L82 44 L82 58 L96 58 L96 72 L112 72 L112 108 Z" fill="#0d0705" opacity="0.92"/>
        <path d="M58 14 L58 34 M58 14 L82 21 L58 27" stroke="#f97316" stroke-width="2.5" fill="#f97316"/>
      `;
      break;
    case 'crown':
      silhouette = `
        <path d="M20 88 L28 46 L46 66 L60 36 L74 66 L92 46 L100 88 Z" fill="#f59e0b" opacity="0.22" stroke="#fbbf24" stroke-width="2.2"/>
        <circle cx="60" cy="30" r="4" fill="#fde68a"/>
        <rect x="20" y="92" width="80" height="8" rx="3" fill="#f59e0b" opacity="0.45"/>
      `;
      break;
    case 'temple':
      silhouette = `
        <path d="M22 108 L22 86 L34 86 L38 66 L46 66 L50 42 L60 22 L70 42 L74 66 L82 66 L86 86 L98 86 L98 108 Z" fill="#0d0705" opacity="0.92" stroke="#f59e0b" stroke-width="1.3"/>
        <circle cx="60" cy="18" r="3" fill="#fbbf24"/>
      `;
      break;
    case 'chariot':
      silhouette = `
        <circle cx="60" cy="54" r="24" fill="none" stroke="#fbbf24" stroke-width="2.4" opacity="0.85"/>
        <circle cx="60" cy="54" r="6" fill="#f97316"/>
        <path d="M60 30 L60 78 M36 54 L84 54 M43 37 L77 71 M77 37 L43 71" stroke="#fbbf24" stroke-width="1.4" opacity="0.7"/>
        <path d="M12 108 Q60 88 108 108 Z" fill="#0d0705"/>
      `;
      break;
    case 'flute':
      silhouette = `
        <path d="M24 72 L96 42" stroke="#fde68a" stroke-width="6" stroke-linecap="round"/>
        <circle cx="48" cy="62" r="2" fill="#0b0812"/>
        <circle cx="60" cy="57" r="2" fill="#0b0812"/>
        <circle cx="72" cy="52" r="2" fill="#0b0812"/>
        <ellipse cx="32" cy="40" rx="10" ry="18" transform="rotate(-25 32 40)" fill="#14b8a6" opacity="0.35" stroke="#fbbf24" stroke-width="1.5"/>
        <circle cx="32" cy="36" r="4" fill="#1e3a8a"/>
      `;
      break;
    case 'bow':
      silhouette = `
        <path d="M40 24 Q84 58 40 94" fill="none" stroke="#fbbf24" stroke-width="3.2"/>
        <line x1="40" y1="24" x2="40" y2="94" stroke="#fde68a" stroke-width="1" opacity="0.75"/>
        <line x1="28" y1="59" x2="96" y2="59" stroke="#f97316" stroke-width="2.4"/>
        <polygon points="98,59 88,54 88,64" fill="#fde68a"/>
      `;
      break;
    case 'arena':
      silhouette = `
        <path d="M14 108 L18 52 L102 52 L106 108 Z" fill="#0c0908" opacity="0.9" stroke="#f59e0b" stroke-width="1.4"/>
        <path d="M28 108 L28 76 Q34 68 40 76 L40 108 M54 108 L54 76 Q60 68 66 76 L66 108 M80 108 L80 76 Q86 68 92 76 L92 108" fill="#f59e0b" opacity="0.22"/>
      `;
      break;
    case 'longship':
      silhouette = `
        <path d="M18 82 Q60 100 102 82 L94 96 L26 96 Z" fill="#0c0908" stroke="#f59e0b" stroke-width="1.5"/>
        <line x1="60" y1="30" x2="60" y2="86" stroke="#fbbf24" stroke-width="2.2"/>
        <path d="M36 40 Q60 32 84 40 L80 72 Q60 66 40 72 Z" fill="#dc2626" opacity="0.42" stroke="#fbbf24" stroke-width="1.3"/>
      `;
      break;
    case 'pyramid':
      silhouette = `
        <polygon points="18,104 60,34 102,104" fill="#0d0705" opacity="0.9" stroke="#fbbf24" stroke-width="1.5"/>
        <polygon points="60,34 102,104 76,104" fill="#f59e0b" opacity="0.16"/>
        <circle cx="60" cy="24" r="7" fill="#fbbf24" opacity="0.35"/>
      `;
      break;
    case 'samurai':
      silhouette = `
        <circle cx="60" cy="56" r="28" fill="#dc2626" opacity="0.35"/>
        <path d="M20 44 L100 44 M30 44 L30 98 M90 44 L90 98 M14 34 Q60 44 106 34" stroke="#0c0908" stroke-width="5" fill="none"/>
        <path d="M14 34 Q60 44 106 34" stroke="#fbbf24" stroke-width="1.4" fill="none"/>
      `;
      break;
    case 'castle':
      silhouette = `
        <path d="M16 108 L16 62 L32 62 L32 42 L48 42 L48 62 L72 62 L72 42 L88 42 L88 62 L104 62 L104 108 Z" fill="#0c0908" stroke="#f59e0b" stroke-width="1.4"/>
        <polygon points="32,42 40,22 48,42" fill="#f59e0b" opacity="0.5"/>
        <polygon points="72,42 80,22 88,42" fill="#f59e0b" opacity="0.5"/>
      `;
      break;
    default:
      silhouette = `
        <line x1="34" y1="90" x2="86" y2="28" stroke="#fde68a" stroke-width="3.2" stroke-linecap="round"/>
        <line x1="86" y1="90" x2="34" y2="28" stroke="#f97316" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="60" cy="59" r="14" fill="none" stroke="#fbbf24" stroke-width="2" opacity="0.8"/>
      `;
      break;
  }

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <defs>
        <radialGradient id="g" cx="50%" cy="35%" r="72%">
          <stop offset="0%" stop-color="${primaryHex}" stop-opacity="0.72"/>
          <stop offset="55%" stop-color="${secondaryHex}" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#09070d" stop-opacity="1"/>
        </radialGradient>
      </defs>
      <rect width="120" height="120" rx="16" fill="url(#g)"/>
      <circle cx="60" cy="46" r="36" fill="${primaryHex}" opacity="0.16"/>
      ${silhouette}
      <rect x="1.5" y="1.5" width="117" height="117" rx="14.5" fill="none" stroke="#f59e0b" stroke-opacity="0.45" stroke-width="1.5"/>
    </svg>
  `.trim();

  const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  coverCache.set(key, url);
  return url;
}
