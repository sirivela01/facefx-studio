import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { MaskDefinition } from '@/types/studio';
import { buildPreviewMannequinBust, buildThreeMask } from '@/masks/threeMaskBuilder';
import { createStudioEnvironmentTexture } from '@/masks/pbrTextureFactory';
import { disposeObject3D } from '@/masks/glbAssetLoader';

const thumbCache = new Map<string, string>();
const listeners = new Map<string, Set<(url: string) => void>>();
const queue: MaskDefinition[] = [];
let processingQueue = false;

let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;

function ensureSnapshotRig() {
  if (sharedRenderer && sharedScene && sharedCamera) return;
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(1);
  renderer.setSize(320, 320, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;

  const scene = new THREE.Scene();
  scene.environment = createStudioEnvironmentTexture(renderer);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
  camera.position.set(0.35, 0.18, 4.4);
  camera.lookAt(0, 0.05, 0);

  const ambient = new THREE.AmbientLight(0xffffff, 0.7);
  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(2.5, 4, 5);
  const fill = new THREE.DirectionalLight(0x93c5fd, 0.9);
  fill.position.set(-4, 0, 4);
  const rim = new THREE.DirectionalLight(0xc084fc, 1.3);
  rim.position.set(0, 3, -5);

  scene.add(ambient, key, fill, rim);

  sharedRenderer = renderer;
  sharedScene = scene;
  sharedCamera = camera;
}

/**
 * Renders an authentic 3D WebGL PBR snapshot of the wearable mask on a
 * transparent background (zero 2D cartoon drawings).
 */
export function getMaskThumbnail(mask: MaskDefinition): string {
  const cached = thumbCache.get(mask.id);
  if (cached) return cached;

  ensureSnapshotRig();
  if (!sharedRenderer || !sharedScene || !sharedCamera) return '';

  const rig = buildThreeMask(mask);
  if (mask.features.openEyes || mask.features.openLowerFace) {
    rig.headGroup.add(buildPreviewMannequinBust());
  }
  rig.headGroup.rotation.set(0.06, -0.22, 0);
  sharedScene.add(rig.root);
  sharedRenderer.render(sharedScene, sharedCamera);
  const dataUrl = sharedRenderer.domElement.toDataURL('image/png');
  sharedScene.remove(rig.root);
  disposeObject3D(rig.root);

  thumbCache.set(mask.id, dataUrl);
  return dataUrl;
}

function scheduleQueueDrain() {
  if (processingQueue || queue.length === 0) return;
  processingQueue = true;

  const step = () => {
    const batch = queue.splice(0, 2);
    for (const mask of batch) {
      const url = getMaskThumbnail(mask);
      const subs = listeners.get(mask.id);
      if (subs) {
        subs.forEach((cb) => cb(url));
        listeners.delete(mask.id);
      }
    }
    if (queue.length > 0) {
      requestAnimationFrame(step);
    } else {
      processingQueue = false;
    }
  };

  requestAnimationFrame(step);
}

/**
 * Non-blocking React hook that renders 3D WebGL transparent thumbnails in small
 * batches so the Mask Gallery opens instantly without main-thread frame drops.
 */
export function useMaskThumbnail(mask: MaskDefinition): string | null {
  const [url, setUrl] = useState<string | null>(() => thumbCache.get(mask.id) ?? null);

  useEffect(() => {
    const cached = thumbCache.get(mask.id);
    if (cached) {
      setUrl(cached);
      return;
    }

    let set = listeners.get(mask.id);
    if (!set) {
      set = new Set();
      listeners.set(mask.id, set);
      queue.push(mask);
      scheduleQueueDrain();
    }
    const cb = (rendered: string) => setUrl(rendered);
    set.add(cb);

    return () => {
      listeners.get(mask.id)?.delete(cb);
    };
  }, [mask]);

  return url;
}
