import * as THREE from 'three';
import { SmoothedExpressionState } from '@/animations/expressionSmoother';
import { SpectaclesConfig, SpectaclesStyleId } from '@/types/studio';
import { createStudioEnvironmentTexture } from '@/masks/pbrTextureFactory';
import { disposeObject3D } from '@/masks/glbAssetLoader';
import {
  getSpectaclesById,
  LENS_TINT_SPECS,
  LensShapeKind,
  SpectaclesStyleSpec,
} from './spectaclesCatalog';

interface SpectaclesRig {
  styleId: SpectaclesStyleId;
  root: THREE.Group;
  glassesGroup: THREE.Group;
  occlusionGroup: THREE.Group;
  frameMat: THREE.MeshPhysicalMaterial;
  accentMetalMat: THREE.MeshStandardMaterial;
  lensMat: THREE.MeshPhysicalMaterial;
  thicknessParts: THREE.Mesh[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createLensContourPoints(
  shape: LensShapeKind,
  halfW: number,
  halfH: number,
  isRightEye: boolean
): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  const segs = 36;

  if (shape === 'round') {
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector2(Math.cos(a) * halfW, Math.sin(a) * halfH));
    }
    return pts;
  }

  const mirrorX = isRightEye ? 1 : -1;

  if (shape === 'aviator') {
    const raw: Array<[number, number]> = [
      [-0.95, 0.72],
      [-0.25, 0.92],
      [0.65, 0.85],
      [1.0, 0.42],
      [0.92, -0.35],
      [0.45, -0.95],
      [-0.28, -0.92],
      [-0.88, -0.4],
      [-1.02, 0.2],
    ];
    for (const [rx, ry] of raw) {
      pts.push(new THREE.Vector2(rx * mirrorX * halfW, ry * halfH));
    }
    return isRightEye ? pts : pts.reverse();
  }

  if (shape === 'wayfarer' || shape === 'browline') {
    const raw: Array<[number, number]> = [
      [-0.98, 0.78],
      [0.0, 0.88],
      [0.96, 0.95],
      [1.04, 0.45],
      [0.86, -0.62],
      [0.35, -0.92],
      [-0.42, -0.9],
      [-0.9, -0.52],
      [-1.02, 0.2],
    ];
    for (const [rx, ry] of raw) {
      pts.push(new THREE.Vector2(rx * mirrorX * halfW, ry * halfH));
    }
    return isRightEye ? pts : pts.reverse();
  }

  if (shape === 'geometric') {
    const raw: Array<[number, number]> = [
      [-0.92, 0.72],
      [0.0, 0.9],
      [0.96, 0.92],
      [1.02, 0.25],
      [0.75, -0.78],
      [0.0, -0.94],
      [-0.78, -0.75],
      [-1.0, 0.15],
    ];
    for (const [rx, ry] of raw) {
      pts.push(new THREE.Vector2(rx * mirrorX * halfW, ry * halfH));
    }
    return isRightEye ? pts : pts.reverse();
  }

  // rectangular / square rounded box
  const r = shape === 'square' ? 0.34 : 0.26;
  const corners: Array<[number, number]> = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ];
  const stepsPerCorner = 6;
  for (let c = 0; c < 4; c++) {
    const [sx, sy] = corners[c];
    const startA = Math.PI - c * (Math.PI / 2);
    for (let s = 0; s <= stepsPerCorner; s++) {
      const a = startA - (s / stepsPerCorner) * (Math.PI / 2);
      const px = (sx * (1 - r) + Math.cos(a) * r) * halfW;
      const py = (sy * (1 - r) + Math.sin(a) * r) * halfH;
      pts.push(new THREE.Vector2(px, py));
    }
  }
  return pts;
}

function buildLensShapeFromPoints(pts: THREE.Vector2[]): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    s.lineTo(pts[i].x, pts[i].y);
  }
  s.closePath();
  return s;
}

function buildSpectaclesRig(spec: SpectaclesStyleSpec): SpectaclesRig {
  const root = new THREE.Group();
  const glassesGroup = new THREE.Group();
  const occlusionGroup = new THREE.Group();
  root.add(occlusionGroup);
  root.add(glassesGroup);

  const isMetal = spec.materialKind === 'metal';
  const isCrystal = spec.materialKind === 'crystal';
  const isFrameless = spec.materialKind === 'frameless';

  const frameMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.defaultColor),
    metalness: isMetal ? 0.88 : isCrystal ? 0.08 : 0.18,
    roughness: isMetal ? 0.18 : isCrystal ? 0.12 : 0.28,
    clearcoat: isCrystal || !isMetal ? 0.72 : 0.25,
    clearcoatRoughness: 0.12,
    transparent: isCrystal,
    opacity: isCrystal ? 0.62 : 1.0,
    envMapIntensity: 1.45,
  });

  const accentMetalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isMetal ? spec.defaultColor : '#cbd5e1'),
    metalness: 0.9,
    roughness: 0.18,
    envMapIntensity: 1.5,
  });

  const lensMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    transparent: true,
    opacity: 0.08,
    roughness: 0.04,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.9,
    envMapIntensity: 1.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const nosePadMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.45,
    roughness: 0.3,
  });

  const eyeOffset = 0.5;
  const halfW = spec.lensWidth;
  const halfH = spec.lensHeight;
  const thicknessParts: THREE.Mesh[] = [];

  // Build Left & Right Lenses + Rims
  for (const side of [-1, 1] as const) {
    const isRight = side > 0;
    const cx = side * eyeOffset;
    const pts = createLensContourPoints(spec.lensShape, halfW, halfH, isRight);

    // 1. Physical Lens Mesh (slightly curved along Z for realistic eyewear optics)
    const lensShape = buildLensShapeFromPoints(pts);
    const lensGeom = new THREE.ShapeGeometry(lensShape, 20);
    const posAttr = lensGeom.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const lx = posAttr.getX(i);
      const ly = posAttr.getY(i);
      const curveZ = -0.05 * (lx * lx + ly * ly * 0.4);
      posAttr.setZ(i, curveZ);
    }
    lensGeom.computeVertexNormals();
    const lensMesh = new THREE.Mesh(lensGeom, lensMat);
    lensMesh.position.set(cx, 0, 0.02);
    lensMesh.renderOrder = 4;
    glassesGroup.add(lensMesh);

    // 2. Frame Rim
    if (!isFrameless) {
      const curve3Pts = pts.map((p) => {
        const cz = -0.05 * (p.x * p.x + p.y * p.y * 0.4);
        return new THREE.Vector3(p.x, p.y, cz + 0.02);
      });
      const closedCurve = new THREE.CatmullRomCurve3(curve3Pts, true, 'catmullrom', 0.25);
      const rimGeom = new THREE.TubeGeometry(closedCurve, 64, spec.rimThickness, 12, true);
      const rimMesh = new THREE.Mesh(
        rimGeom,
        spec.browlineOnly ? accentMetalMat : frameMat
      );
      rimMesh.position.set(cx, 0, 0);
      glassesGroup.add(rimMesh);
      thicknessParts.push(rimMesh);

      // Browline upper accent bar
      if (spec.browlineOnly) {
        const topPts = [
          new THREE.Vector3(-halfW * 0.96, halfH * 0.52, 0.02),
          new THREE.Vector3(0, halfH * 0.88, 0.03),
          new THREE.Vector3(halfW * 0.96, halfH * 0.82, 0.0),
        ];
        const browCurve = new THREE.CatmullRomCurve3(topPts);
        const browGeom = new THREE.TubeGeometry(browCurve, 24, spec.rimThickness * 1.3, 10, false);
        const browMesh = new THREE.Mesh(browGeom, frameMat);
        browMesh.position.set(cx, 0, 0);
        glassesGroup.add(browMesh);
        thicknessParts.push(browMesh);
      }
    } else {
      // Frameless: tiny metallic mounting studs at inner bridge & outer temple
      const studGeom = new THREE.CylinderGeometry(0.024, 0.024, 0.05, 10);
      studGeom.rotateX(Math.PI / 2);
      const innerStud = new THREE.Mesh(studGeom, accentMetalMat);
      innerStud.position.set(cx - side * halfW * 0.86, halfH * 0.12, 0.02);
      const outerStud = new THREE.Mesh(studGeom, accentMetalMat);
      outerStud.position.set(cx + side * halfW * 0.86, halfH * 0.15, 0.0);
      glassesGroup.add(innerStud, outerStud);
    }

    // 3. Hinge & Articulated Temple Arm extending backward toward the ear
    const hingeX = cx + side * (halfW + (isFrameless ? 0.01 : spec.rimThickness * 0.7));
    const hingeY = halfH * 0.28;
    const hingeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.055, 0.07),
      isFrameless || spec.browlineOnly ? accentMetalMat : frameMat
    );
    hingeMesh.position.set(hingeX, hingeY, -0.02);
    glassesGroup.add(hingeMesh);

    const templeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hingeX, hingeY, -0.02),
      new THREE.Vector3(hingeX + side * 0.06, hingeY + 0.01, -0.45),
      new THREE.Vector3(hingeX + side * 0.08, hingeY - 0.02, -1.12),
      new THREE.Vector3(hingeX + side * 0.05, hingeY - 0.22, -1.48),
    ]);
    const templeRadius = isMetal || isFrameless ? 0.02 : spec.rimThickness * 0.65;
    const templeGeom = new THREE.TubeGeometry(templeCurve, 28, templeRadius, 8, false);
    const templeMesh = new THREE.Mesh(templeGeom, frameMat);
    glassesGroup.add(templeMesh);

    // 4. Silicone Nose Pad
    const padGeom = new THREE.SphereGeometry(0.048, 12, 10);
    padGeom.scale(0.65, 1.35, 0.45);
    const padMesh = new THREE.Mesh(padGeom, nosePadMat);
    padMesh.position.set(side * 0.13, 0.04, -0.08);
    padMesh.rotation.z = side * -0.25;
    glassesGroup.add(padMesh);
  }

  // Nose Bridge
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.16, halfH * 0.18, 0.02),
    new THREE.Vector3(0, halfH * 0.28, 0.06),
    new THREE.Vector3(0.16, halfH * 0.18, 0.02),
  ]);
  const bridgeRadius = isMetal || isFrameless ? 0.022 : spec.rimThickness * 0.72;
  const bridgeMesh = new THREE.Mesh(
    new THREE.TubeGeometry(bridgeCurve, 18, bridgeRadius, 10, false),
    isFrameless || spec.browlineOnly ? accentMetalMat : frameMat
  );
  glassesGroup.add(bridgeMesh);

  if (spec.doubleBridge) {
    const topBarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24, halfH * 0.78, 0.01),
      new THREE.Vector3(0, halfH * 0.85, 0.05),
      new THREE.Vector3(0.24, halfH * 0.78, 0.01),
    ]);
    const topBarMesh = new THREE.Mesh(
      new THREE.TubeGeometry(topBarCurve, 18, 0.02, 10, false),
      accentMetalMat
    );
    glassesGroup.add(topBarMesh);
  }

  // Depth-only Face/Head Occlusion Volume (colorWrite: false, depthWrite: true)
  // Ensures far temple arm is naturally occluded behind the head when turning left/right
  const occMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
  });
  const headCore = new THREE.Mesh(new THREE.SphereGeometry(0.84, 24, 18), occMat);
  headCore.scale.set(0.92, 1.12, 1.0);
  headCore.position.set(0, -0.05, -1.08);
  headCore.renderOrder = -10;

  const noseOcc = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.4, 12), occMat);
  noseOcc.position.set(0, -0.14, -0.26);
  noseOcc.rotation.x = 0.22;
  noseOcc.renderOrder = -10;

  occlusionGroup.add(headCore, noseOcc);

  return {
    styleId: spec.id,
    root,
    glassesGroup,
    occlusionGroup,
    frameMat,
    accentMetalMat,
    lensMat,
    thicknessParts,
  };
}

export interface SpectaclesAlignmentDebug {
  leftEyePx: [number, number];
  rightEyePx: [number, number];
  noseBridgePx: [number, number];
  leftLensPx: [number, number];
  rightLensPx: [number, number];
  bridgePx: [number, number];
  scale: number;
  pitchDeg: number;
  yawDeg: number;
  rollDeg: number;
}

export class ThreeSpectaclesStage {
  private renderer!: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTex!: THREE.Texture;
  private rigs = new Map<SpectaclesStyleId, SpectaclesRig[]>();
  private width = 960;
  private height = 540;
  private contextLost = false;
  private contextLostAt = 0;
  private lastDebugInfo: SpectaclesAlignmentDebug | null = null;

  private handleContextLost = (ev: Event) => {
    ev.preventDefault();
    this.contextLost = true;
    this.contextLostAt = performance.now();
  };

  private handleContextRestored = () => {
    this.contextLost = false;
    this.contextLostAt = 0;
    this.renderer.setClearColor(0x000000, 0);
    this.envTex?.dispose();
    this.envTex = createStudioEnvironmentTexture(this.renderer);
    this.scene.environment = this.envTex;
    this.clearRigs();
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

  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, this.width / this.height, 0.1, 100);
    this.camera.position.set(0, 0, 10);

    const ambient = new THREE.AmbientLight(0xffffff, 0.8);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
    keyLight.position.set(2.5, 4.0, 6.0);
    const fillLight = new THREE.DirectionalLight(0xdbeafe, 1.15);
    fillLight.position.set(-4.0, -1.0, 5.0);
    const rimLight = new THREE.DirectionalLight(0xf3e8ff, 1.2);
    rimLight.position.set(0, 3.5, -4.5);
    this.scene.add(ambient, keyLight, fillLight, rimLight);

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

  private getOrCreateRig(styleId: SpectaclesStyleId, slotIndex: number): SpectaclesRig {
    let pool = this.rigs.get(styleId);
    if (!pool) {
      pool = [];
      this.rigs.set(styleId, pool);
    }
    const spec = getSpectaclesById(styleId);
    while (pool.length <= slotIndex) {
      const rig = buildSpectaclesRig(spec);
      rig.root.visible = false;
      this.scene.add(rig.root);
      pool.push(rig);
    }
    return pool[slotIndex];
  }

  getLastDebugInfo(): SpectaclesAlignmentDebug | null {
    return this.lastDebugInfo;
  }

  renderSpectacles(
    config: SpectaclesConfig,
    faces: SmoothedExpressionState[],
    width: number,
    height: number,
    mirrored: boolean,
    maxRenderW = 960
  ): HTMLCanvasElement | null {
    if (!config.enabled || faces.length === 0) {
      this.lastDebugInfo = null;
      return null;
    }
    if (this.contextLost) {
      if (performance.now() - this.contextLostAt > 1200) {
        try {
          this.renderer.dispose();
          this.contextLost = false;
          this.createRenderer();
        } catch {
          return null;
        }
      } else {
        return null;
      }
    }

    this.resize(width, height, maxRenderW);

    for (const pool of this.rigs.values()) {
      for (const r of pool) r.root.visible = false;
    }

    const tintSpec = LENS_TINT_SPECS.find((t) => t.id === config.lensTint) ?? LENS_TINT_SPECS[0];
    const clarity = clamp(config.lensTransparency / 100, 0.25, 1.0);
    // Keep eyes & iris clearly visible even with tinted lenses
    const lensOpacity = clamp(tintSpec.baseOpacity + (1 - clarity) * 0.55, 0.03, 0.72);

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const aspect = this.width / Math.max(1, this.height);

    faces.forEach((face, idx) => {
      const rig = this.getOrCreateRig(config.styleId, idx);
      rig.root.visible = true;

      // Update live frame color, thickness & lens tint/transparency
      rig.frameMat.color.set(config.frameColor);
      rig.lensMat.color.set(tintSpec.color);
      rig.lensMat.sheenColor?.set(tintSpec.sheenColor);
      rig.lensMat.opacity = lensOpacity;

      const thickZ = clamp(config.thicknessScale ?? 1.0, 0.6, 1.8);
      for (const part of rig.thicknessParts) {
        part.scale.set(1, 1, thickZ);
      }

      // Compute frustum AT the exact worldZ of the spectacles so 2D screen projection is exact
      const worldZ =
        -4.2 +
        clamp((face.translationZ ?? 0) * 0.015, -0.45, 0.45) +
        config.depthOffset * 1.4;
      const cameraDist = Math.max(2.0, this.camera.position.z - worldZ);
      const viewH = 2 * Math.tan(fovRad / 2) * cameraDist;
      const viewW = viewH * aspect;

      // Use zoomed left/right eye centers when available for exact lens-to-eye registration
      const hasBothEyes = Boolean(face.leftEyeCenter && face.rightEyeCenter);
      const rawLeftX = face.leftEyeCenter ? face.leftEyeCenter.x : face.eyeMidX - face.eyeSpanX * 0.5;
      const rawLeftY = face.leftEyeCenter ? face.leftEyeCenter.y : face.eyeMidY - face.eyeSpanY * 0.5;
      const rawRightX = face.rightEyeCenter ? face.rightEyeCenter.x : face.eyeMidX + face.eyeSpanX * 0.5;
      const rawRightY = face.rightEyeCenter ? face.rightEyeCenter.y : face.eyeMidY + face.eyeSpanY * 0.5;

      const anchorX = (rawLeftX + rawRightX) * 0.5;
      const anchorY = (rawLeftY + rawRightY) * 0.5;
      const eyeSpanX = Math.abs(rawRightX - rawLeftX);
      const eyeSpanY = rawRightY - rawLeftY;

      const screenX = mirrored ? 1 - anchorX : anchorX;
      const worldX = (screenX - 0.5) * viewW + config.offsetX * viewW * 0.35;
      const worldY =
        (0.5 - anchorY) * viewH -
        (config.offsetY + (config.bridgeOffsetY ?? 0) * 0.5) * viewH * 0.35;

      rig.root.position.set(worldX, worldY, worldZ);

      // Scale spectacles directly from true foreshortening-compensated eye-to-eye distance
      // (local eyeOffset = 0.5 -> lens-to-lens distance = 1.0 local unit)
      const worldEyeDx = eyeSpanX * viewW;
      const worldEyeDy = eyeSpanY * viewH;
      const projEyeDist = Math.hypot(worldEyeDx, worldEyeDy);
      const cosYaw = Math.max(0.72, Math.cos(face.yaw));
      const trueEyeDist = projEyeDist / cosYaw;
      const finalScale = clamp(trueEyeDist * config.sizeScale, 0.25, 4.5);
      const widthScale = clamp(config.widthScale ?? 1.0, 0.8, 1.25);
      const heightScale = clamp(config.heightScale ?? 1.0, 0.75, 1.35);
      rig.root.scale.set(finalScale * widthScale, finalScale * heightScale, finalScale);

      // Apply 3D head orientation matching ThreeMaskStage ('YXZ', same yaw/roll mirror signs)
      const yawSign = mirrored ? -1 : 1;
      const rollSign = mirrored ? -1 : 1;
      const rotOffsetRad = THREE.MathUtils.degToRad(config.rotationOffsetDeg ?? 0);
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.set(face.pitch, face.yaw * yawSign, face.roll * rollSign + rotOffsetRad);

      if (idx === 0) {
        rig.root.updateMatrixWorld(true);
        const projectPt = (lx: number, ly: number, lz: number): [number, number] => {
          const v = new THREE.Vector3(lx, ly, lz).applyMatrix4(rig.root.matrixWorld).project(this.camera);
          return [((v.x + 1) * 0.5) * width, ((1 - v.y) * 0.5) * height];
        };
        const sxLeft = (mirrored ? 1 - rawLeftX : rawLeftX) * width;
        const syLeft = rawLeftY * height;
        const sxRight = (mirrored ? 1 - rawRightX : rawRightX) * width;
        const syRight = rawRightY * height;
        const nbX = face.noseBridge ? face.noseBridge.x : anchorX;
        const nbY = face.noseBridge ? face.noseBridge.y : anchorY;
        const sxNb = (mirrored ? 1 - nbX : nbX) * width;
        const syNb = nbY * height;
        this.lastDebugInfo = {
          leftEyePx: mirrored && hasBothEyes ? [sxRight, syRight] : [sxLeft, syLeft],
          rightEyePx: mirrored && hasBothEyes ? [sxLeft, syLeft] : [sxRight, syRight],
          noseBridgePx: [sxNb, syNb],
          leftLensPx: projectPt(-0.5, 0, 0.02),
          rightLensPx: projectPt(0.5, 0, 0.02),
          bridgePx: projectPt(0, 0.08, 0.04),
          scale: finalScale,
          pitchDeg: THREE.MathUtils.radToDeg(face.pitch),
          yawDeg: THREE.MathUtils.radToDeg(face.yaw * yawSign),
          rollDeg: THREE.MathUtils.radToDeg(face.roll * rollSign + rotOffsetRad),
        };
      }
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
      // ignore
    }
  }
}
