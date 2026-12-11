import { VirtualBackgroundConfig } from '@/types/studio';
import { getBackgroundPresetById } from '@/backgrounds/backgroundCatalog';
import { getBackgroundCanvas } from '@/backgrounds/backgroundScenePainter';
import { SegmentationMaskFrame } from '@/backgrounds/selfieSegmentationService';

const customImageCache = new Map<string, HTMLImageElement>();

export function preloadVirtualBgImage(url: string, onLoad?: () => void): HTMLImageElement | null {
  if (!url) return null;
  const existing = customImageCache.get(url);
  if (existing) {
    if (existing.complete && existing.naturalWidth > 0) return existing;
    if (onLoad) existing.addEventListener('load', onLoad, { once: true });
    return null;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  if (onLoad) img.addEventListener('load', onLoad, { once: true });
  img.src = url;
  customImageCache.set(url, img);
  return null;
}

export async function ensureVirtualBgImagesLoaded(urls: (string | null | undefined)[]): Promise<void> {
  const unique = Array.from(new Set(urls.filter((u): u is string => Boolean(u))));
  await Promise.all(
    unique.map(
      (url) =>
        new Promise<void>((resolve) => {
          const ready = preloadVirtualBgImage(url, () => resolve());
          if (ready) resolve();
          else setTimeout(resolve, 3500);
        })
    )
  );
}

function getLoadedCustomImage(url: string): HTMLImageElement | null {
  return preloadVirtualBgImage(url);
}

export class VirtualBackgroundCompositor {
  private personCanvas: HTMLCanvasElement | null = null;
  private personCtx: CanvasRenderingContext2D | null = null;

  private ensurePersonCanvas(w: number, h: number) {
    if (!this.personCanvas) {
      this.personCanvas = document.createElement('canvas');
      this.personCtx = this.personCanvas.getContext('2d');
    }
    if (this.personCanvas.width !== w || this.personCanvas.height !== h) {
      this.personCanvas.width = w;
      this.personCanvas.height = h;
    }
  }

  /**
   * Renders the virtual background (solid, preset, custom image, or portrait blur)
   * and composites the segmented foreground person cleanly on top.
   * Never leaks raw unprocessed webcam room pixels when a replacement background is enabled.
   */
  render(
    targetCtx: CanvasRenderingContext2D,
    source: CanvasImageSource,
    width: number,
    height: number,
    config: VirtualBackgroundConfig,
    segMask: SegmentationMaskFrame | null,
    cameraCssFilter: string,
    mirrored: boolean,
    cameraZoom: number,
    drawTransparentCheckerboard = true
  ): boolean {
    if (!config.enabled || config.mode === 'none') {
      return false;
    }

    // For Portrait Blur specifically, keep original blurred camera fallback while model initializes
    if (config.mode === 'blur' && !segMask) {
      targetCtx.save();
      const blurPx = Math.max(8, config.blur || 14);
      targetCtx.filter = [cameraCssFilter !== 'none' ? cameraCssFilter : '', `blur(${blurPx}px)`]
        .filter(Boolean)
        .join(' ');
      targetCtx.translate(width / 2, height / 2);
      targetCtx.scale((mirrored ? -cameraZoom : cameraZoom) * 1.06, cameraZoom * 1.06);
      targetCtx.drawImage(source, -width / 2, -height / 2, width, height);
      targetCtx.restore();
      return true;
    }

    // Transparent Background mode: checkerboard in live preview, clean matte during recording
    if (config.mode === 'transparent') {
      targetCtx.save();
      if (drawTransparentCheckerboard) {
        const tile = Math.max(12, Math.round(Math.min(width, height) / 34));
        for (let y = 0; y < height; y += tile) {
          for (let x = 0; x < width; x += tile) {
            const odd = ((Math.floor(x / tile) + Math.floor(y / tile)) & 1) === 1;
            targetCtx.fillStyle = odd ? '#13131f' : '#1b1b2b';
            targetCtx.fillRect(x, y, tile, tile);
          }
        }
      } else {
        targetCtx.fillStyle = '#05050a';
        targetCtx.fillRect(0, 0, width, height);
      }
      targetCtx.restore();
      if (!segMask) return true;
    } else {
      // Never expose raw bedroom/room pixels when background replacement is active:
      // Always paint an opaque canvas base + the chosen background first.
      targetCtx.save();
      targetCtx.fillStyle = '#05050a';
      targetCtx.fillRect(0, 0, width, height);
      targetCtx.restore();
    }

    const intensity = Math.max(0, Math.min(1, config.intensity / 100));

    // 1. Draw base camera frame only in Portrait Blur mode (or explicitly lowered intensity < 100%)
    if (config.mode === 'blur' || (config.mode !== 'transparent' && intensity < 0.99)) {
      targetCtx.save();
      const blurPx = config.mode === 'blur' ? Math.max(8, config.blur || 14) : 0;
      const bgFilterParts = [
        cameraCssFilter !== 'none' ? cameraCssFilter : '',
        blurPx > 0 ? `blur(${blurPx}px)` : '',
        config.brightness !== 100 ? `brightness(${config.brightness}%)` : '',
        config.contrast !== 100 ? `contrast(${config.contrast}%)` : '',
      ].filter(Boolean);
      targetCtx.filter = bgFilterParts.length > 0 ? bgFilterParts.join(' ') : 'none';
      targetCtx.translate(width / 2, height / 2);
      const bleed = blurPx > 0 ? 1.06 : 1.0;
      targetCtx.scale((mirrored ? -cameraZoom : cameraZoom) * bleed, cameraZoom * bleed);
      targetCtx.drawImage(source, -width / 2, -height / 2, width, height);
      targetCtx.restore();
    }

    // 2. Draw Virtual Background Layer (preset / custom color / custom image)
    let customImg: HTMLImageElement | null = null;
    if (config.mode !== 'blur' && config.mode !== 'transparent') {
      targetCtx.save();
      targetCtx.globalAlpha = intensity;
      const bgFilters = [
        config.blur > 0 ? `blur(${config.blur}px)` : '',
        config.brightness !== 100 ? `brightness(${config.brightness}%)` : '',
        config.contrast !== 100 ? `contrast(${config.contrast}%)` : '',
      ].filter(Boolean);
      if (bgFilters.length > 0) {
        targetCtx.filter = bgFilters.join(' ');
      }

      const fitMode = config.fitMode ?? 'fill';
      const bgZoom = Math.max(0.25, Math.min(3.5, config.zoom || 1)) * (config.blur > 0 ? 1.04 : 1);
      const shiftX = (config.offsetX / 100) * width;
      const shiftY = (config.offsetY / 100) * height;

      if (config.mode === 'custom-color') {
        targetCtx.fillStyle = config.customColor || '#1e1b4b';
        targetCtx.fillRect(0, 0, width, height);
      } else if (config.mode === 'custom-image') {
        const layers = config.layers ?? [];
        if (layers.length > 0) {
          for (const layer of layers) {
            if (!layer.visible || !layer.imageUrl) continue;
            const layerImg = getLoadedCustomImage(layer.imageUrl);
            if (!layerImg) continue;
            targetCtx.save();
            targetCtx.globalAlpha = intensity * Math.max(0, Math.min(1, layer.opacity / 100));
            this.drawCoverImage(
              targetCtx,
              layerImg,
              layerImg.naturalWidth,
              layerImg.naturalHeight,
              width,
              height,
              Math.max(0.25, Math.min(3.5, layer.zoom || 1)),
              (layer.offsetX / 100) * width,
              (layer.offsetY / 100) * height,
              layer.fitMode ?? 'fill',
              layer.rotation || 0
            );
            targetCtx.restore();
          }
        } else if (config.customImageUrl) {
          customImg = getLoadedCustomImage(config.customImageUrl);
          if (customImg) {
            this.drawCoverImage(
              targetCtx,
              customImg,
              customImg.naturalWidth,
              customImg.naturalHeight,
              width,
              height,
              bgZoom,
              shiftX,
              shiftY,
              fitMode
            );
          }
        }
      } else if (config.mode === 'preset' && config.presetId) {
        const preset = getBackgroundPresetById(config.presetId);
        if (preset) {
          const bgCanvas = getBackgroundCanvas(preset);
          this.drawCoverImage(
            targetCtx,
            bgCanvas,
            bgCanvas.width,
            bgCanvas.height,
            width,
            height,
            bgZoom,
            shiftX,
            shiftY,
            fitMode
          );
        }
      }
      targetCtx.restore();
    }

    // Wait cleanly on the replacement background while segmentation finishes initial warm-up
    if (!segMask) {
      return true;
    }

    // 3. Extract Foreground Person cleanly into offscreen personCanvas
    this.ensurePersonCanvas(width, height);
    const pCtx = this.personCtx;
    const pCanvas = this.personCanvas;
    if (!pCtx || !pCanvas) return true;

    pCtx.clearRect(0, 0, width, height);

    // Draw mirrored/zoomed camera frame with active color filter
    pCtx.save();
    pCtx.imageSmoothingEnabled = true;
    pCtx.imageSmoothingQuality = 'high';
    pCtx.filter = cameraCssFilter;
    pCtx.translate(width / 2, height / 2);
    pCtx.scale(mirrored ? -cameraZoom : cameraZoom, cameraZoom);
    pCtx.drawImage(source, -width / 2, -height / 2, width, height);
    pCtx.restore();

    // Apply high-precision bicubic alpha mask compositing
    pCtx.save();
    pCtx.globalCompositeOperation = 'destination-in';
    pCtx.imageSmoothingEnabled = true;
    pCtx.imageSmoothingQuality = 'high';
    pCtx.translate(width / 2, height / 2);
    pCtx.scale(mirrored ? -cameraZoom : cameraZoom, cameraZoom);
    pCtx.drawImage(segMask.maskCanvas, -width / 2, -height / 2, width, height);
    pCtx.restore();

    // 4. Composite cut-out person seamlessly over virtual background
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.drawImage(pCanvas, 0, 0, width, height);
    targetCtx.restore();
    return true;
  }

  private drawCoverImage(
    ctx: CanvasRenderingContext2D,
    source: CanvasImageSource,
    srcW: number,
    srcH: number,
    dstW: number,
    dstH: number,
    zoom: number,
    shiftX: number,
    shiftY: number,
    fitMode: 'fill' | 'fit' = 'fill',
    rotationDeg = 0
  ) {
    const srcAspect = srcW / Math.max(1, srcH);
    const dstAspect = dstW / Math.max(1, dstH);
    let drawW = dstW;
    let drawH = dstH;
    if (fitMode === 'fit') {
      if (srcAspect > dstAspect) drawH = dstW / srcAspect;
      else drawW = dstH * srcAspect;
    } else {
      if (srcAspect > dstAspect) drawW = dstH * srcAspect;
      else drawH = dstW / srcAspect;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(dstW / 2 + shiftX, dstH / 2 + shiftY);
    if (rotationDeg !== 0) {
      ctx.rotate((rotationDeg * Math.PI) / 180);
    }
    ctx.scale(zoom, zoom);
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }
}
