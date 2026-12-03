import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const glbCache = new Map<string, THREE.Group>();

export async function loadCachedGlbModel(url: string): Promise<THREE.Group | null> {
  if (glbCache.has(url)) {
    return glbCache.get(url)!.clone(true);
  }
  try {
    const gltf = await loader.loadAsync(url);
    glbCache.set(url, gltf.scene);
    return gltf.scene.clone(true);
  } catch {
    return null;
  }
}

export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        m.dispose();
      }
    }
  });
}
