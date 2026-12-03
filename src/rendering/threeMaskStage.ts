import * as THREE from 'three';
import { MaskCustomization, MaskDefinition } from '@/types/studio';
import { SmoothedExpressionState } from '@/animations/expressionSmoother';
import { applyTrackingToThreeMask, buildThreeMask, RiggedMaskInstance } from '@/masks/threeMaskBuilder';

export class ThreeMaskStage {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private rigs = new Map<string, RiggedMaskInstance[]>();
  private width = 1280;
  private height = 720;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.width, this.height, false);

    this.scene = new THREE.Scene();
    const aspect = this.width / this.height;
    this.camera = new THREE.OrthographicCamera(-2 * aspect, 2 * aspect, 2, -2, 0.1, 100);
    this.camera.position.set(0, 0, 10);

    // 3-Point Studio Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(2.5, 4, 6);
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    fillLight.position.set(-4, -1, 4);
    const rimLight = new THREE.DirectionalLight(0xc084fc, 0.85);
    rimLight.position.set(0, 3, -5);

    this.scene.add(ambient, keyLight, fillLight, rimLight);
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

  private getOrCreateRig(mask: MaskDefinition, slotIndex: number): RiggedMaskInstance {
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

    this.resize(width, height);

    // Hide all rigs first
    for (const pool of this.rigs.values()) {
      for (const r of pool) r.root.visible = false;
    }

    faces.forEach((face, idx) => {
      const rig = this.getOrCreateRig(mask, idx);
      applyTrackingToThreeMask(rig, mask, face, customization, this.width, this.height, mirrored, timeSec);
    });

    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }

  dispose() {
    this.renderer.dispose();
    this.rigs.clear();
  }
}
