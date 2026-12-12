import * as THREE from 'three';
import { useEffect, useState } from 'react';
import { CharacterHeadDefinition } from '@/types/studio';
import { buildThreeCharacter } from '@/characters/threeCharacterBuilder';
import { createStudioEnvironmentTexture } from '@/characters/pbrTextureFactory';
import { disposeObject3D } from '@/characters/glbAssetLoader';

const thumbCache = new Map<string, string>();
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedEnv: THREE.Texture | null = null;

function renderCharacterThumbnailDataUrl(def: CharacterHeadDefinition): string {
  const cached = thumbCache.get(def.id);
  if (cached) return cached;

  try {
    if (!sharedRenderer) {
      sharedRenderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      });
      sharedRenderer.setSize(256, 256, false);
      sharedRenderer.setClearColor(0x000000, 0);
      sharedRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      sharedRenderer.toneMappingExposure = 1.15;
      sharedEnv = createStudioEnvironmentTexture(sharedRenderer);
    }

    const scene = new THREE.Scene();
    scene.environment = sharedEnv;
    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(2.8, 3.8, 5.5);
    const rim = new THREE.DirectionalLight(0xbae6fd, 1.3);
    rim.position.set(-3.5, 2.0, -4.0);
    scene.add(key, rim);

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
    camera.position.set(0, -0.05, 5.4);

    const rig = buildThreeCharacter(def);
    rig.headGroup.rotation.set(0.08, 0.28, 0);
    scene.add(rig.root);

    sharedRenderer.render(scene, camera);
    const dataUrl = sharedRenderer.domElement.toDataURL('image/png');
    scene.remove(rig.root);
    disposeObject3D(rig.root);

    thumbCache.set(def.id, dataUrl);
    return dataUrl;
  } catch {
    return '';
  }
}

export function useCharacterThumbnail(def: CharacterHeadDefinition): string {
  const [url, setUrl] = useState<string>(() => thumbCache.get(def.id) ?? '');

  useEffect(() => {
    if (thumbCache.has(def.id)) {
      setUrl(thumbCache.get(def.id)!);
      return;
    }
    let cancelled = false;
    const id = requestAnimationFrame(() => {
      if (cancelled) return;
      const rendered = renderCharacterThumbnailDataUrl(def);
      if (!cancelled && rendered) {
        setUrl(rendered);
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [def]);

  return url;
}
