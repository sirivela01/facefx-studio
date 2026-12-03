import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';

const BASE = import.meta.env.BASE_URL || '/';
const LOCAL_WASM_PATH = `${BASE}mediapipe/wasm`;
const CDN_WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const LOCAL_MULTICLASS_MODEL_PATH = `${BASE}mediapipe/selfie_multiclass_256x256.tflite`;
const LOCAL_SEG_MODEL_PATH = `${BASE}mediapipe/selfie_segmenter.tflite`;
const CDN_SEG_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

async function assetExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

export interface SegmentationMaskFrame {
  maskCanvas: HTMLCanvasElement;
  width: number;
  height: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class SelfieSegmentationService {
  private segmenter: ImageSegmenter | null = null;
  private loadingPromise: Promise<ImageSegmenter> | null = null;
  private currentDelegate: 'GPU' | 'CPU' = 'GPU';
  private wasmPath = CDN_WASM_PATH;
  private modelPath = CDN_SEG_MODEL_PATH;

  private detCanvas: HTMLCanvasElement | null = null;
  private detCtx: CanvasRenderingContext2D | null = null;
  private outCanvas: HTMLCanvasElement | null = null;
  private outCtx: CanvasRenderingContext2D | null = null;
  private outImageData: ImageData | null = null;
  private prevMask: Float32Array | null = null;
  private lastTimestampMs = -1;

  async init(onStatus?: (msg: string) => void): Promise<ImageSegmenter> {
    if (this.segmenter) return this.segmenter;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      onStatus?.('Loading AI background segmentation...');
      const hasLocalWasm = await assetExists(`${LOCAL_WASM_PATH}/vision_wasm_internal.js`);
      this.wasmPath = hasLocalWasm ? LOCAL_WASM_PATH : CDN_WASM_PATH;
      const vision = await FilesetResolver.forVisionTasks(this.wasmPath);

      const hasMulticlass = await assetExists(LOCAL_MULTICLASS_MODEL_PATH);
      const hasLocalSeg = hasMulticlass ? false : await assetExists(LOCAL_SEG_MODEL_PATH);
      this.modelPath = hasMulticlass
        ? LOCAL_MULTICLASS_MODEL_PATH
        : hasLocalSeg
          ? LOCAL_SEG_MODEL_PATH
          : CDN_SEG_MODEL_PATH;

      const opts = {
        baseOptions: {
          modelAssetPath: this.modelPath,
          delegate: 'GPU' as const,
        },
        runningMode: 'VIDEO' as const,
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      };

      try {
        this.currentDelegate = 'GPU';
        this.segmenter = await ImageSegmenter.createFromOptions(vision, opts);
      } catch {
        this.currentDelegate = 'CPU';
        this.segmenter = await ImageSegmenter.createFromOptions(vision, {
          ...opts,
          baseOptions: { modelAssetPath: this.modelPath, delegate: 'CPU' },
        });
      }
      onStatus?.('AI Background ready');
      return this.segmenter;
    })();

    try {
      return await this.loadingPromise;
    } catch (err) {
      this.loadingPromise = null;
      throw err;
    }
  }

  private async fallbackToCpu() {
    if (this.currentDelegate === 'CPU') return;
    this.currentDelegate = 'CPU';
    try {
      this.segmenter?.close();
      this.segmenter = null;
      const vision = await FilesetResolver.forVisionTasks(this.wasmPath);
      this.segmenter = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: { modelAssetPath: this.modelPath, delegate: 'CPU' },
        runningMode: 'VIDEO',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    } catch {
      // ignore
    }
  }

  /**
   * Segments person foreground from background at high FPS using a downscaled
   * 256px canvas, temporal EMA smoothing, and smoothstep hair/shoulder feathering.
   */
  segmentFrame(
    video: HTMLVideoElement,
    timestampMs: number,
    edgeFeather = 65
  ): SegmentationMaskFrame | null {
    if (!this.segmenter || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const detW = 384;
    const detH = Math.max(2, Math.round((video.videoHeight / video.videoWidth) * detW));

    if (!this.detCanvas) {
      this.detCanvas = document.createElement('canvas');
      this.detCtx = this.detCanvas.getContext('2d');
    }
    if (this.detCanvas.width !== detW || this.detCanvas.height !== detH) {
      this.detCanvas.width = detW;
      this.detCanvas.height = detH;
    }

    const ts = Math.max(this.lastTimestampMs + 1, Math.floor(timestampMs));
    this.lastTimestampMs = ts;

    let result;
    try {
      if (this.detCtx) {
        this.detCtx.drawImage(video, 0, 0, detW, detH);
        result = this.segmenter.segmentForVideo(this.detCanvas, ts);
      } else {
        result = this.segmenter.segmentForVideo(video, ts);
      }
    } catch {
      if (this.currentDelegate === 'GPU') {
        void this.fallbackToCpu();
      }
      return null;
    }

    try {
      const masks = result.confidenceMasks;
      if (!masks || masks.length === 0) return null;

      // multiclass model outputs 6 masks: [0]=bg, [1]=hair, [2]=body-skin, [3]=face-skin, [4]=clothes, [5]=others
      const isMulticlass = masks.length >= 6;
      const targetMask = isMulticlass ? masks[0] : masks.length >= 2 ? masks[1] : masks[0];
      const bodySkinRaw = isMulticlass ? masks[2].getAsFloat32Array() : null;
      const mw = targetMask.width;
      const mh = targetMask.height;
      const raw = targetMask.getAsFloat32Array();

      if (!this.outCanvas) {
        this.outCanvas = document.createElement('canvas');
        this.outCtx = this.outCanvas.getContext('2d');
      }
      if (this.outCanvas.width !== mw || this.outCanvas.height !== mh) {
        this.outCanvas.width = mw;
        this.outCanvas.height = mh;
        this.outImageData = null;
        this.prevMask = null;
      }
      if (!this.outCtx) return null;
      if (!this.outImageData) {
        this.outImageData = this.outCtx.createImageData(mw, mh);
      }
      if (!this.prevMask || this.prevMask.length !== raw.length) {
        this.prevMask = new Float32Array(raw.length);
        for (let i = 0; i < raw.length; i++) {
          this.prevMask[i] = isMulticlass ? 1 - raw[i] : raw[i];
        }
      }

      const featherSpan = 0.08 + (edgeFeather / 100) * 0.20;
      const lowEdge = Math.max(0.18, 0.42 - featherSpan * 0.5);
      const highEdge = Math.min(0.88, 0.42 + featherSpan * 0.5);

      const data = this.outImageData.data;
      const prev = this.prevMask;

      for (let i = 0; i < raw.length; i++) {
        let personRaw = isMulticlass ? 1 - raw[i] : raw[i];
        // Boost body-skin signal so raised hands and fingers stay solid and crisp
        if (bodySkinRaw && bodySkinRaw[i] > 0.12) {
          personRaw = Math.max(personRaw, Math.min(1, bodySkinRaw[i] * 1.45));
        }

        // Asymmetric EMA: snap rapidly when hand/person enters frame, smooth gently when leaving
        const weight = personRaw > prev[i] ? 0.94 : 0.72;
        const smoothed = weight * personRaw + (1 - weight) * prev[i];
        prev[i] = smoothed;
        const alpha = Math.round(smoothstep(lowEdge, highEdge, smoothed) * 255);
        const p = i * 4;
        data[p] = 255;
        data[p + 1] = 255;
        data[p + 2] = 255;
        data[p + 3] = alpha;
      }

      this.outCtx.putImageData(this.outImageData, 0, 0);
      return { maskCanvas: this.outCanvas, width: mw, height: mh };
    } finally {
      result.close();
    }
  }

  resetSmoothing() {
    this.prevMask = null;
  }

  dispose() {
    this.segmenter?.close();
    this.segmenter = null;
    this.loadingPromise = null;
    this.prevMask = null;
  }
}

export const selfieSegmentationService = new SelfieSegmentationService();
