import * as THREE from 'three';
import { MaskCustomization, MaskDefinition } from '@/types/studio';
import { SmoothedExpressionState } from '@/animations/expressionSmoother';
import { applyTrackingToThreeMask, buildThreeMask, refreshCachedMaskTextures, RiggedMaskInstance } from '@/masks/threeMaskBuilder';
import { createStudioEnvironmentTexture } from '@/masks/pbrTextureFactory';
import { disposeObject3D, loadCachedGlbModel } from '@/masks/glbAssetLoader';

const MAX_CACHED_MASKS = 8;

export class ThreeMaskStage {
  private renderer!: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private envTex!: THREE.Texture;
  private glintLight: THREE.PointLight;
  private rigs = new Map<string, RiggedMaskInstance[]>();
  private glbLoaded = new Set<string>();
  private width = 960;
  private height = 540;
  private contextLost = false;
  private contextLostAt = 0;

  private handleContextLost = (ev: Event) => {
    ev.preventDefault();
    this.contextLost = true;
    this.contextLostAt = performance.now();
  };

  private clearRigs() {
    for (const pool of this.rigs.values()) {
      for (const r of pool) {
        this.scene.remove(r.root);
        disposeObject3D(r.root);
      }
    }
    this.rigs.clear();
  }

  private handleContextRestored = () => {
    this.contextLost = false;
    this.contextLostAt = 0;
    this.renderer.setClearColor(0x000000, 0);
    this.envTex?.dispose();
    this.envTex = createStudioEnvironmentTexture(this.renderer);
    this.scene.environment = this.envTex;
    this.clearRigs();
    refreshCachedMaskTextures();
  };

  private createRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setSize(this.width, this.height, false);
    this.envTex = createStudioEnvironmentTexture(this.renderer);
    this.scene.environment = this.envTex;
  }

  private rebuildAfterStuckContextLoss() {
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.clearRigs();
    this.envTex?.dispose();
    this.renderer.dispose();
    this.contextLost = false;
    this.contextLostAt = 0;
    this.createRenderer();
    refreshCachedMaskTextures();
  }

  constructor() {
    this.scene = new THREE.Scene();

    const aspect = this.width / this.height;
    this.camera = new THREE.OrthographicCamera(-2 * aspect, 2 * aspect, 2, -2, 0.1, 100);
    this.camera.position.set(0, 0, 10);

    // 3-Point Cinematic Studio Lighting + Dynamic Metallic Specular Sweep Light
    const ambient = new THREE.AmbientLight(0xffffff, 0.72);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.45);
    keyLight.position.set(2.8, 4.2, 6);
    const fillLight = new THREE.DirectionalLight(0xbae6fd, 1.15);
    fillLight.position.set(-4.5, -1.0, 5.0);
    const rimLight = new THREE.DirectionalLight(0xe9d5ff, 1.55);
    rimLight.position.set(0, 3.8, -4.5);

    this.glintLight = new THREE.PointLight(0xffffff, 18, 22, 1.4);
    this.glintLight.position.set(0.8, 1.6, 5.2);

    this.scene.add(ambient, keyLight, fillLight, rimLight, this.glintLight);
    this.createRenderer();
  }

  resize(width: number, height: number) {
    if (width <= 0 || height <= 0) return;
    const maxW = 960;
    const scale = width > maxW ? maxW / width : 1;
    const rw = Math.max(2, Math.round(width * scale));
    const rh = Math.max(2, Math.round(height * scale));
    if (this.width === rw && this.height === rh) return;
    this.width = rw;
    this.height = rh;
    this.renderer.setSize(rw, rh, false);
    const aspect = rw / rh;
    this.camera.left = -2 * aspect;
    this.camera.right = 2 * aspect;
    this.camera.top = 2;
    this.camera.bottom = -2;
    this.camera.updateProjectionMatrix();
  }

  private evictOldestIfNeeded(activeId: string) {
    if (this.rigs.size <= MAX_CACHED_MASKS) return;
    for (const [id, pool] of this.rigs.entries()) {
      if (id === activeId) continue;
      for (const rig of pool) {
        this.scene.remove(rig.root);
        disposeObject3D(rig.root);
      }
      this.rigs.delete(id);
      if (this.rigs.size <= MAX_CACHED_MASKS) break;
    }
  }

  private getOrCreateRig(mask: MaskDefinition, slotIndex: number): RiggedMaskInstance {
    // Lazy load custom GLB asset if configured
    if (mask.modelUrl && !this.glbLoaded.has(mask.modelUrl)) {
      this.glbLoaded.add(mask.modelUrl);
      void loadCachedGlbModel(mask.modelUrl).then((glbGroup) => {
        if (!glbGroup) return;
        const pool = this.rigs.get(mask.id);
        if (pool?.[slotIndex]) {
          pool[slotIndex].headGroup.clear();
          pool[slotIndex].headGroup.add(glbGroup);
        }
      });
    }

    let pool = this.rigs.get(mask.id);
    if (!pool) {
      pool = [];
      this.rigs.set(mask.id, pool);
    }
    while (pool.length <= slotIndex) {
      const rig = buildThreeMask(mask);
      rig.root.visible = false;
      this.scene.add(rig.root);
      pool.push(rig);
    }
    this.evictOldestIfNeeded(mask.id);
    return pool[slotIndex];
  }

  renderMasks(
    mask: MaskDefinition | null,
    faces: SmoothedExpressionState[],
    customization: MaskCustomization,
    width: number,
    height: number,
    mirrored: boolean,
    timeSec: number
  ): HTMLCanvasElement | null {
    if (!mask || !customization.visible || faces.length === 0) {
      return null;
    }
    if (this.contextLost) {
      if (performance.now() - this.contextLostAt > 1200) {
        try {
          this.rebuildAfterStuckContextLoss();
        } catch {
          return null;
        }
      } else {
        return null;
      }
    }

    this.resize(width, height);

    // Smooth glossy highlight sweep across curved metallic armor during live video & recording
    this.glintLight.position.set(
      Math.sin(timeSec * 1.45) * 3.4,
      1.35 + Math.cos(timeSec * 0.9) * 1.1,
      5.2
    );

    for (const pool of this.rigs.values()) {
      for (const r of pool) r.root.visible = false;
    }

    faces.forEach((face, idx) => {
      const rig = this.getOrCreateRig(mask, idx);
      applyTrackingToThreeMask(rig, mask, face, customization, this.width, this.height, mirrored, timeSec);
    });

    try {
      this.renderer.render(this.scene, this.camera);
      return this.renderer.domElement;
    } catch {
      return null;
    }
  }

  dispose() {
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    for (const pool of this.rigs.values()) {
      for (const r of pool) disposeObject3D(r.root);
    }
    this.rigs.clear();
    this.envTex.dispose();
    this.renderer.dispose();
    try {
      this.renderer.forceContextLoss();
    } catch {
      // ignore if already lost
    }
  }
}
