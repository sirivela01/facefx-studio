import { MaskDefinition } from '@/types/studio';

/**
 * Returns the exact transparent Golden Warrior Mask image asset URL directly for
 * instant, pixel-accurate gallery & switcher thumbnails with zero background rectangle.
 */
export function getMaskThumbnail(mask: MaskDefinition): string {
  return mask.textureUrl || './masks/golden-warrior-mask.png';
}

export function useMaskThumbnail(mask: MaskDefinition): string | null {
  return getMaskThumbnail(mask);
}
