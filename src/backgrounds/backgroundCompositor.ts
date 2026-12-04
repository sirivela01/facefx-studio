import { VirtualBackgroundConfig } from '@/types/studio';
import { getBackgroundPresetById } from '@/backgrounds/backgroundCatalog';
import { getBackgroundCanvas } from '@/backgrounds/backgroundScenePainter';
import { SegmentationMaskFrame } from '@/backgrounds/selfieSegmentationService';

const customImageCache = new Map<string, HTMLImageElement>();

function getLoadedCustomImage(url: string): HTMLImageElement | null {
  const existing = customImageCache.get(url);
  if (existing) return existing.complete && existing.naturalWidth > 0 ? existing : null;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  customImageCache.set(url, img);
  return null;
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
   * Returns true if virtual background was rendered; false if caller should draw raw camera.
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
    cameraZoom: number
  ): boolean {
    if (!config.enabled || config.mode === 'none') {
      return false;
    }

    // If segmentation isn't ready yet, gracefully fall back to normal video
    if (!segMask) {
      return false;
    }

    // If custom image is still loading or preset unresolved, do NOT paint black; fall back to normal video
    if (config.mode === 'custom-image') {
      if (!config.customImageUrl || !getLoadedCustomImage(config.customImageUrl)) {
        return false;
      }
    } else if (config.mode === 'preset') {
      if (!config.presetId || !getBackgroundPresetById(config.presetId)) {
        return false;
      }
    }

    const intensity = Math.max(0, Math.min(1, config.intensity / 100));

    // 1. Draw base original camera frame first when intensity < 100% or in blur mode
    if (intensity < 0.99 || config.mode === 'blur') {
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
      // Slight 1.06x bleed when blurred prevents dark blur vignette edges
      const bleed = blurPx > 0 ? 1.06 : 1.0;
      targetCtx.scale((mirrored ? -cameraZoom : cameraZoom) * bleed, cameraZoom * bleed);
      targetCtx.drawImage(source, -width / 2, -height / 2, width, height);
      targetCtx.restore();
    }

    // 2. Draw Virtual Background Layer (preset / custom color / custom image)
    if (config.mode !== 'blur') {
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

      const bgZoom = Math.max(1, config.zoom) * (config.blur > 0 ? 1.05 : 1);
      const shiftX = (config.offsetX / 100) * width;
      const shiftY = (config.offsetY / 100) * height;

      if (config.mode === 'custom-color') {
        targetCtx.fillStyle = config.customColor || '#1e1b4b';
        targetCtx.fillRect(0, 0, width, height);
      } else if (config.mode === 'custom-image' && config.customImageUrl) {
        const img = getLoadedCustomImage(config.customImageUrl);
        if (img) {
          this.drawCoverImage(targetCtx, img, img.naturalWidth, img.naturalHeight, width, height, bgZoom, shiftX, shiftY);
        }
      } else if (config.mode === 'preset' && config.presetId) {
        const preset = getBackgroundPresetById(config.presetId);
        if (preset) {
          const bgCanvas = getBackgroundCanvas(preset);
          this.drawCoverImage(targetCtx, bgCanvas, bgCanvas.width, bgCanvas.height, width, height, bgZoom, shiftX, shiftY);
        }
      }
      targetCtx.restore();
    }

    // 3. Extract Foreground Person cleanly into offscreen personCanvas
    this.ensurePersonCanvas(width, height);
    const pCtx = this.personCtx;
    const pCanvas = this.personCanvas;
    if (!pCtx || !pCanvas) return false;

    pCtx.clearRect(0, 0, width, height);

    // Draw mirrored/zoomed camera frame with active color filter
    pCtx.save();
    pCtx.filter = cameraCssFilter;
    pCtx.translate(width / 2, height / 2);
    pCtx.scale(mirrored ? -cameraZoom : cameraZoom, cameraZoom);
    pCtx.drawImage(source, -width / 2, -height / 2, width, height);
    pCtx.restore();

    // Apply fast hardware bilinear mask compositing (avoids slow full-res CPU canvas blur!)
    pCtx.save();
    pCtx.globalCompositeOperation = 'destination-in';
    pCtx.imageSmoothingEnabled = true;
    pCtx.imageSmoothingQuality = 'low';
    pCtx.translate(width / 2, height / 2);
    pCtx.scale(mirrored ? -cameraZoom : cameraZoom, cameraZoom);
    pCtx.drawImage(segMask.maskCanvas, -width / 2, -height / 2, width, height);
    pCtx.restore();

    // 4. Composite cut-out person seamlessly over virtual background
    targetCtx.drawImage(pCanvas, 0, 0, width, height);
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
    shiftY: number
  ) {
    const srcAspect = srcW / Math.max(1, srcH);
    const dstAspect = dstW / Math.max(1, dstH);
    let drawW = dstW;
    let drawH = dstH;
    if (srcAspect > dstAspect) {
      drawW = dstH * srcAspect;
    } else {
      drawH = dstW / srcAspect;
    }
    ctx.save();
    ctx.translate(dstW / 2 + shiftX, dstH / 2 + shiftY);
    ctx.scale(zoom, zoom);
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }
}
