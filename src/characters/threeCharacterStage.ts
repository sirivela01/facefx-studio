import * as THREE from 'three';
import {
  CharacterHeadCustomization,
  CharacterHeadDefinition,
  CharacterRenderQuality,
} from '@/types/studio';
import { SmoothedExpressionState } from '@/animations/expressionSmoother';
import {
  applyTrackingToThreeCharacter,
  buildThreeCharacter,
  RiggedCharacterInstance,
} from '@/characters/threeCharacterBuilder';
import { createStudioEnvironmentTexture } from '@/characters/pbrTextureFactory';
import { disposeObject3D } from '@/characters/glbAssetLoader';

const MAX_CACHED_CHARACTERS = 8;

const QUALITY_MAX_WIDTH: Record<CharacterRenderQuality, number> = {
  standard: 640,
  high: 960,
  ultra: 1280,
};

export class ThreeCharacterStage {
  private renderer!: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTex!: THREE.Texture;
  private ambientLight: THREE.AmbientLight;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private glintLight: THREE.PointLight;
  private rigs = new Map<string, RiggedCharacterInstance[]>();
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
  }

  constructor() {
    this.scene = new THREE.Scene();
    const aspect = this.width / this.height;
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 100);
    this.camera.position.set(0, 0, 10);

    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
    this.keyLight.position.set(2.8, 4.2, 6);
    this.fillLight = new THREE.DirectionalLight(0xbae6fd, 1.15);
    this.fillLight.position.set(-4.5, -1.0, 5.0);
    this.rimLight = new THREE.DirectionalLight(0xe9d5ff, 1.55);
    this.rimLight.position.set(0, 3.8, -4.5);
    this.glintLight = new THREE.PointLight(0xffffff, 14, 22, 1.4);
    this.glintLight.position.set(0.8, 1.6, 5.2);

    this.scene.add(this.ambientLight, this.keyLight, this.fillLight, this.rimLight, this.glintLight);
    this.createRenderer();
  }

  resize(width: number, height: number, maxW = 960) {
    if (width <= 0 || height <= 0) return;
    const scale = width > maxW ? maxW / width : 1;
    const rw = Math.max(2, Math.round(width * scale));
    const rh = Math.max(2, Math.round(height * scale));
    if (this.width === rw && this.height === rh) return;
    this.width = rw;
    this.height = rh;
    this.renderer.setSize(rw, rh, false);
    this.camera.aspect = rw / rh;
    this.camera.updateProjectionMatrix();
  }

  private evictOldestIfNeeded(activeId: string) {
    if (this.rigs.size <= MAX_CACHED_CHARACTERS) return;
    for (const [id, pool] of this.rigs.entries()) {
      if (id === activeId) continue;
      for (const rig of pool) {
        this.scene.remove(rig.root);
        disposeObject3D(rig.root);
      }
      this.rigs.delete(id);
      if (this.rigs.size <= MAX_CACHED_CHARACTERS) break;
    }
  }

  private getOrCreateRig(def: CharacterHeadDefinition, slotIndex: number): RiggedCharacterInstance {
    let pool = this.rigs.get(def.id);
    if (!pool) {
      pool = [];
      this.rigs.set(def.id, pool);
    }
    while (pool.length <= slotIndex) {
      const rig = buildThreeCharacter(def);
      rig.root.visible = false;
      this.scene.add(rig.root);
      pool.push(rig);
    }
    this.evictOldestIfNeeded(def.id);
    return pool[slotIndex];
  }

  renderCharacters(
    def: CharacterHeadDefinition | null,
    faces: SmoothedExpressionState[],
    customization: CharacterHeadCustomization,
    width: number,
    height: number,
    mirrored: boolean,
    timeSec: number,
    maxRenderW = 960
  ): HTMLCanvasElement | null {
    if (!def || !customization.visible || faces.length === 0) {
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

    const qualityCap = QUALITY_MAX_WIDTH[customization.renderQuality ?? 'high'] ?? 960;
    this.resize(width, height, Math.min(maxRenderW, qualityCap));

    const lScale = customization.lightingIntensity ?? 1.0;
    this.ambientLight.intensity = 0.85 * lScale;
    this.keyLight.intensity = 2.3 * lScale;
    this.fillLight.intensity = 1.15 * lScale;
    this.rimLight.intensity = 1.55 * lScale;
    this.glintLight.position.set(
      Math.sin(timeSec * 1.4) * 3.2,
      1.4 + Math.cos(timeSec * 0.9) * 1.0,
      5.2
    );

    for (const pool of this.rigs.values()) {
      for (const r of pool) r.root.visible = false;
    }

    faces.forEach((face, idx) => {
      const rig = this.getOrCreateRig(def, idx);
      applyTrackingToThreeCharacter(rig, def, face, customization, this.width, this.height, mirrored, timeSec);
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
    this.clearRigs();
    this.envTex.dispose();
    this.renderer.dispose();
    try {
      this.renderer.forceContextLoss();
    } catch {
      // ignore if already lost
    }
  }
}
