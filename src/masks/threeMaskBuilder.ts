import * as THREE from 'three';
import { MaskCustomization, MaskDefinition } from '@/types/studio';
import { SmoothedExpressionState } from '@/animations/expressionSmoother';

export interface RiggedMaskInstance {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftEyePivot: THREE.Group;
  rightEyePivot: THREE.Group;
  leftPupil: THREE.Group;
  rightPupil: THREE.Group;
  leftUpperLid: THREE.Mesh;
  leftLowerLid: THREE.Mesh;
  rightUpperLid: THREE.Mesh;
  rightLowerLid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  jawGroup: THREE.Group;
  leftEar?: THREE.Group;
  rightEar?: THREE.Group;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  tintableMaterials: THREE.MeshStandardMaterial[];
  allMaterials: THREE.Material[];
  basePrimaryColor: THREE.Color;
  baseEyeGlowColor: THREE.Color;
  imageMaterials?: Array<THREE.MeshPhysicalMaterial | THREE.MeshBasicMaterial>;
  deformableGeo?: THREE.BufferGeometry;
  basePositions?: Float32Array;
  uvArray?: Float32Array;
  jawDeformableGeo?: THREE.BufferGeometry;
  jawBasePositions?: Float32Array;
  jawUvArray?: Float32Array;
  cyberLeftUpperShutter?: THREE.Group;
  cyberLeftLowerShutter?: THREE.Group;
  cyberRightUpperShutter?: THREE.Group;
  cyberRightLowerShutter?: THREE.Group;
  cyberLeftEyeCard?: THREE.Mesh;
  cyberRightEyeCard?: THREE.Mesh;
  jawBackingMesh?: THREE.Mesh;
  innerMouthMesh?: THREE.Mesh;
  upperTeethGroup?: THREE.Group;
  lowerTeethGroup?: THREE.Group;
  mouthLocalY?: number;
  mouthV?: number;
  jawRestY?: number;
  isWarriorMask?: boolean;
}

const WARRIOR_ASPECT = 806 / 875;
const WARRIOR_EYE_SPAN_NORM = 0.7245657 - 0.2698511; // 0.4547146
const WARRIOR_EYE_Y_FROM_TOP = 0.4165714;

const CYBER_ASPECT = 976 / 1024;
const CYBER_EYE_SPAN_NORM = 0.689959 - 0.301742; // 0.388217
const CYBER_EYE_Y_FROM_TOP = 410 / 1024; // 0.40039
const CYBER_MOUTH_V = 1.0 - 796 / 1024; // 0.22266

const GOLDEN_CYBER_ASPECT = 983 / 1024;
const GOLDEN_CYBER_EYE_SPAN_NORM = (659.17 - 319.97) / 983; // 0.34507
const GOLDEN_CYBER_EYE_Y_FROM_TOP = 402 / 1024; // 0.39258
const GOLDEN_CYBER_MOUTH_V = 1.0 - 730 / 1024; // 0.28711

const RED_DEMON_ASPECT = 1024 / 1024;
const RED_DEMON_EYE_SPAN_NORM = (702 - 315) / 1024; // 0.37793
const RED_DEMON_EYE_Y_FROM_TOP = 440 / 1024; // 0.42969
const RED_DEMON_MOUTH_V = 1.0 - 772 / 1024; // 0.24609

const FARMER_GUARDIAN_ASPECT = 1024 / 935;
const FARMER_EYE_SPAN_NORM = (692 - 330) / 1024; // 0.3535156
const FARMER_EYE_Y_FROM_TOP = 404 / 935; // 0.4320855
const FARMER_MOUTH_V = 1.0 - 668 / 935; // 0.2855615

function isCyberRigSilhouette(silhouette: string): boolean {
  return (
    silhouette === 'cyber-ai-image' ||
    silhouette === 'golden-cyber-ai-image' ||
    silhouette === 'red-demon-cyber-ai-image' ||
    silhouette === 'farmer-guardian-cyber-ai-image'
  );
}

interface CyberRigSpec {
  aspect: number;
  eyeSpanNorm: number;
  eyeYFromTop: number;
  mouthV: number;
  eyeRatioW: number;
  eyeRatioH: number;
  eyeCenterXOffset: number;
  shutterYOffset: number;
  jawRestOffset: number;
  fitFactor: number;
  eyeLUrl: string;
  eyeRUrl: string;
  upperUrl: string;
  jawUrl: string;
  rimColor: string;
}

function getCyberRigSpec(silhouette: string): CyberRigSpec {
  if (silhouette === 'farmer-guardian-cyber-ai-image') {
    return {
      aspect: FARMER_GUARDIAN_ASPECT,
      eyeSpanNorm: FARMER_EYE_SPAN_NORM,
      eyeYFromTop: FARMER_EYE_Y_FROM_TOP,
      mouthV: FARMER_MOUTH_V,
      eyeRatioW: 260 / 1024,
      eyeRatioH: 110 / 935,
      eyeCenterXOffset: 0.5,
      shutterYOffset: 0.135,
      jawRestOffset: 0.038,
      fitFactor: 0.96,
      eyeLUrl: './masks/farmer-guardian-cyber-ai-eye-l.png',
      eyeRUrl: './masks/farmer-guardian-cyber-ai-eye-r.png',
      upperUrl: './masks/farmer-guardian-cyber-ai-upper.png',
      jawUrl: './masks/farmer-guardian-cyber-ai-jaw.png',
      rimColor: '#22c55e',
    };
  }
  if (silhouette === 'red-demon-cyber-ai-image') {
    return {
      aspect: RED_DEMON_ASPECT,
      eyeSpanNorm: RED_DEMON_EYE_SPAN_NORM,
      eyeYFromTop: RED_DEMON_EYE_Y_FROM_TOP,
      mouthV: RED_DEMON_MOUTH_V,
      eyeRatioW: 260 / 1024,
      eyeRatioH: 110 / 1024,
      eyeCenterXOffset: 0.5,
      shutterYOffset: 0.14,
      jawRestOffset: 0.04,
      fitFactor: 0.97,
      eyeLUrl: './masks/red-demon-cyber-ai-eye-l.png',
      eyeRUrl: './masks/red-demon-cyber-ai-eye-r.png',
      upperUrl: './masks/red-demon-cyber-ai-upper.png',
      jawUrl: './masks/red-demon-cyber-ai-jaw.png',
      rimColor: '#38bdf8',
    };
  }
  if (silhouette === 'golden-cyber-ai-image') {
    return {
      aspect: GOLDEN_CYBER_ASPECT,
      eyeSpanNorm: GOLDEN_CYBER_EYE_SPAN_NORM,
      eyeYFromTop: GOLDEN_CYBER_EYE_Y_FROM_TOP,
      mouthV: GOLDEN_CYBER_MOUTH_V,
      eyeRatioW: 280 / 983,
      eyeRatioH: 130 / 1024,
      eyeCenterXOffset: 0.5,
      shutterYOffset: 0.145,
      jawRestOffset: 0.04,
      fitFactor: 0.96,
      eyeLUrl: './masks/golden-cyber-ai-eye-l.png',
      eyeRUrl: './masks/golden-cyber-ai-eye-r.png',
      upperUrl: './masks/golden-cyber-ai-upper.png',
      jawUrl: './masks/golden-cyber-ai-jaw.png',
      rimColor: '#38bdf8',
    };
  }
  return {
    aspect: CYBER_ASPECT,
    eyeSpanNorm: CYBER_EYE_SPAN_NORM,
    eyeYFromTop: CYBER_EYE_Y_FROM_TOP,
    mouthV: CYBER_MOUTH_V,
    eyeRatioW: 280 / 976,
    eyeRatioH: 130 / 1024,
    eyeCenterXOffset: 0.5,
    shutterYOffset: 0.14,
    jawRestOffset: 0.05,
    fitFactor: 0.98,
    eyeLUrl: './masks/cyber-ai-eye-l.png',
    eyeRUrl: './masks/cyber-ai-eye-r.png',
    upperUrl: './masks/cyber-ai-upper.png',
    jawUrl: './masks/cyber-ai-jaw.png',
    rimColor: '#22d3ee',
  };
}

const BASE = import.meta.env.BASE_URL || '/';
const textureCache = new Map<string, THREE.Texture>();
const borderMaskCache = new Map<string, THREE.DataTexture>();

function resolveMaskAssetUrl(url: string): string {
  if (!url.startsWith('./masks/')) return url;
  return `${BASE}${url.slice(2)}`;
}

export function refreshCachedMaskTextures() {
  for (const tex of textureCache.values()) {
    if (tex.image) tex.needsUpdate = true;
  }
  for (const maskTex of borderMaskCache.values()) {
    if (maskTex.image?.data) maskTex.needsUpdate = true;
  }
}

function getOrLoadMaskTexture(url: string): THREE.Texture {
  const resolved = resolveMaskAssetUrl(url);
  const cached = textureCache.get(resolved);
  if (cached) return cached;

  const loader = new THREE.TextureLoader();
  const tex = loader.load(
    resolved,
    (loaded) => {
      loaded.needsUpdate = true;
    },
    undefined,
    () => {
      // Allow future retry if a transient network glitch interrupted texture fetch
      textureCache.delete(resolved);
    }
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  textureCache.set(resolved, tex);
  return tex;
}

/**
 * Generates an edge-only distance mask from the mask's OUTER silhouette boundary:
 * - Outer border (horns, spiky side armor, crown rim, jaw edge) -> 1.0 (glossy shiny clearcoat)
 * - Middle of the mask (eyes, nose, cheeks, center forehead, lips) -> 0.0 (unchanged original look)
 */
function getOrCreateBorderShineMask(fullMaskUrl: string): THREE.DataTexture {
  const resolved = resolveMaskAssetUrl(fullMaskUrl);
  const cached = borderMaskCache.get(resolved);
  if (cached) return cached;

  const dataTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
  dataTex.minFilter = THREE.LinearFilter;
  dataTex.magFilter = THREE.LinearFilter;
  dataTex.flipY = true;
  dataTex.needsUpdate = true;
  borderMaskCache.set(resolved, dataTex);

  if (typeof window === 'undefined') return dataTex;

  const populateFromImage = (img: HTMLImageElement) => {
    const S = 256;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, S, S);
    const rgba = ctx.getImageData(0, 0, S, S).data;

    // 1. Identify ONLY the exterior transparent background connected to canvas edges
    //    (ignores interior eye holes so inner eye rims stay untouched)
    const exterior = new Uint8Array(S * S);
    const dist = new Int16Array(S * S).fill(-1);
    const queue = new Int32Array(S * S);
    let head = 0;
    let tail = 0;

    const pushIfExt = (x: number, y: number) => {
      const idx = y * S + x;
      if (exterior[idx] === 0 && rgba[idx * 4 + 3] <= 28) {
        exterior[idx] = 1;
        dist[idx] = 0;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < S; x++) {
      pushIfExt(x, 0);
      pushIfExt(x, S - 1);
    }
    for (let y = 0; y < S; y++) {
      pushIfExt(0, y);
      pushIfExt(S - 1, y);
    }

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % S;
      const cy = (cur - cx) / S;
      if (cx > 0) pushIfExt(cx - 1, cy);
      if (cx + 1 < S) pushIfExt(cx + 1, cy);
      if (cy > 0) pushIfExt(cx, cy - 1);
      if (cy + 1 < S) pushIfExt(cx, cy + 1);
    }

    // 2. Multi-source BFS inward from exterior boundary up to MAX_DIST pixels
    const MAX_DIST = 26; // ~10% outer border band
    const SOLID_RIM = 12; // ~4.7% outer rim at full 1.0 shine
    head = 0;
    while (head < tail) {
      const cur = queue[head++];
      const d = dist[cur];
      if (d >= MAX_DIST) continue;
      const cx = cur % S;
      const cy = (cur - cx) / S;
      const neighbors = [
        cx > 0 ? cur - 1 : -1,
        cx + 1 < S ? cur + 1 : -1,
        cy > 0 ? cur - S : -1,
        cy + 1 < S ? cur + S : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && dist[n] === -1) {
          dist[n] = d + 1;
          queue[tail++] = n;
        }
      }
    }

    const out = new Uint8Array(S * S * 4);
    for (let i = 0; i < S * S; i++) {
      const d = dist[i];
      let w = 0;
      if (d > 0 && d <= SOLID_RIM) {
        w = 1;
      } else if (d > SOLID_RIM && d < MAX_DIST) {
        const t = 1 - (d - SOLID_RIM) / (MAX_DIST - SOLID_RIM);
        w = t * t * (3 - 2 * t); // smooth hermite feather toward middle
      } else if (d === 0) {
        w = 1; // outer edge AA pixels keep border shine
      }
      const val = Math.round(w * 255);
      out[i * 4] = val;
      out[i * 4 + 1] = val;
      out[i * 4 + 2] = val;
      out[i * 4 + 3] = 255;
    }

    dataTex.image = { data: out, width: S, height: S };
    dataTex.needsUpdate = true;
  };

  const probeImg = new Image();
  probeImg.crossOrigin = 'anonymous';
  probeImg.onload = () => populateFromImage(probeImg);
  probeImg.src = resolved;
  if (probeImg.complete && probeImg.naturalWidth > 0) {
    populateFromImage(probeImg);
  }

  return dataTex;
}

if (typeof window !== 'undefined') {
  getOrLoadMaskTexture('./masks/golden-warrior-mask.png');
  getOrLoadMaskTexture('./masks/cyber-ai-mask.png');
  getOrLoadMaskTexture('./masks/cyber-ai-upper.png');
  getOrLoadMaskTexture('./masks/cyber-ai-jaw.png');
  getOrLoadMaskTexture('./masks/cyber-ai-eye-l.png');
  getOrLoadMaskTexture('./masks/cyber-ai-eye-r.png');
  getOrLoadMaskTexture('./masks/golden-cyber-ai-mask.png');
  getOrLoadMaskTexture('./masks/golden-cyber-ai-upper.png');
  getOrLoadMaskTexture('./masks/golden-cyber-ai-jaw.png');
  getOrLoadMaskTexture('./masks/golden-cyber-ai-eye-l.png');
  getOrLoadMaskTexture('./masks/golden-cyber-ai-eye-r.png');
  getOrLoadMaskTexture('./masks/red-demon-cyber-ai-mask.png');
  getOrLoadMaskTexture('./masks/red-demon-cyber-ai-upper.png');
  getOrLoadMaskTexture('./masks/red-demon-cyber-ai-jaw.png');
  getOrLoadMaskTexture('./masks/red-demon-cyber-ai-eye-l.png');
  getOrLoadMaskTexture('./masks/red-demon-cyber-ai-eye-r.png');
  getOrLoadMaskTexture('./masks/farmer-guardian-cyber-ai-mask.png');
  getOrLoadMaskTexture('./masks/farmer-guardian-cyber-ai-upper.png');
  getOrLoadMaskTexture('./masks/farmer-guardian-cyber-ai-jaw.png');
  getOrLoadMaskTexture('./masks/farmer-guardian-cyber-ai-eye-l.png');
  getOrLoadMaskTexture('./masks/farmer-guardian-cyber-ai-eye-r.png');
}

function buildGoldenWarriorCurvedGeometry(): THREE.BufferGeometry {
  const W = 1.0 / WARRIOR_EYE_SPAN_NORM;
  const H = W / WARRIOR_ASPECT;
  const shiftY = (WARRIOR_EYE_Y_FROM_TOP - 0.5) * H;
  const Z_PIVOT = -0.32;

  const geo = new THREE.PlaneGeometry(W, H, 64, 56);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = uv.getX(i);
    const v = uv.getY(i);
    const ux = (u - 0.5) * 2.0;

    let z = 0.34 - 0.54 * (ux * ux) + Z_PIVOT;
    if (v > 0.62) {
      const topT = (v - 0.62) / 0.38;
      z -= 0.14 * topT * topT;
    }
    const noseV = 1.0 - 0.537;
    const noseRidge = Math.exp(-Math.pow((u - 0.5) / 0.085, 2) - Math.pow((v - noseV) / 0.14, 2));
    z += noseRidge * 0.16;

    const cheekWave =
      Math.exp(-Math.pow((Math.abs(u - 0.5) - 0.28) / 0.14, 2) - Math.pow((v - 0.24) / 0.18, 2));
    z += cheekWave * 0.045;

    pos.setXYZ(i, x, y + shiftY, z);
  }

  geo.computeVertexNormals();
  return geo;
}

function displaceCyberFaceVertex(
  u: number,
  v: number,
  mouthV = CYBER_MOUTH_V,
  isFarmerHat = false
): number {
  const ux = (u - 0.5) * 2.0;
  // Center the eye plane near z = 0 so head pitch/yaw pivots directly around the facial surface
  let z = 0.36 - 0.56 * (ux * ux) - 0.32;

  if (isFarmerHat) {
    // Wide-brimmed farmer hat crown & 3D flared brim above forehead (v > 0.62)
    if (v > 0.62) {
      const brimWeight = Math.exp(-Math.pow((v - 0.675) / 0.055, 2));
      const lateralCurve = Math.max(0.22, 1.0 - 0.68 * ux * ux);
      z += brimWeight * 0.28 * lateralCurve;
      if (v > 0.74) {
        const crownT = (v - 0.74) / 0.26;
        z -= 0.08 * crownT * crownT;
      }
    }
  } else if (v > 0.66) {
    const topT = (v - 0.66) / 0.34;
    z -= 0.16 * topT * topT;
  }
  if (v < 0.24) {
    const botT = (0.24 - v) / 0.24;
    z -= 0.18 * botT * botT;
  }

  const noseRelief = Math.exp(-Math.pow((u - 0.5) / 0.08, 2) - Math.pow((v - 0.44) / 0.13, 2));
  z += noseRelief * 0.19;

  const lipRelief = Math.exp(-Math.pow((u - 0.5) / 0.12, 2) - Math.pow((v - mouthV) / 0.06, 2));
  z += lipRelief * 0.08;

  const eyeRecess = Math.max(
    Math.exp(-Math.pow((u - 0.302) / 0.1, 2) - Math.pow((v - 0.6) / 0.06, 2)),
    Math.exp(-Math.pow((u - 0.69) / 0.1, 2) - Math.pow((v - 0.6) / 0.06, 2))
  );
  z -= eyeRecess * 0.04;
  return z;
}

function buildCyberPartGeometry(
  W: number,
  H: number,
  shiftY: number,
  mouthV = CYBER_MOUTH_V,
  pivotYOffset = 0,
  isFarmerHat = false
): {
  geo: THREE.BufferGeometry;
  basePositions: Float32Array;
  uvArray: Float32Array;
} {
  const geo = new THREE.PlaneGeometry(W, H, 72, 72);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = uv.getX(i);
    const v = uv.getY(i);
    const z = displaceCyberFaceVertex(u, v, mouthV, isFarmerHat);
    pos.setXYZ(i, x, y + shiftY - pivotYOffset, z);
  }

  geo.computeVertexNormals();
  return {
    geo,
    basePositions: new Float32Array(pos.array as Float32Array),
    uvArray: new Float32Array(uv.array as Float32Array),
  };
}

function createBorderShinyArmorMaterial(
  tex: THREE.Texture,
  mask: MaskDefinition,
  borderMaskTex: THREE.DataTexture
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.42,
    metalness: Math.max(0.62, mask.features.metalness ?? 0.62),
    roughness: Math.min(0.11, mask.features.roughness ?? 0.11),
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    ior: 1.8,
    envMapIntensity: 2.9,
    transparent: true,
    alphaTest: 0.03,
    side: THREE.DoubleSide,
    depthWrite: true,
  });

  mat.customProgramCacheKey = () => 'facefx-border-only-shine-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBorderMask = { value: borderMaskTex };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_pars_fragment>',
        '#include <map_pars_fragment>\nuniform sampler2D uBorderMask;'
      )
      .replace(
        '#include <opaque_fragment>',
        'float fxBorderWeight = texture2D(uBorderMask, vMapUv).r;\noutgoingLight = mix(diffuseColor.rgb, outgoingLight, fxBorderWeight);\n#include <opaque_fragment>'
      );
  };

  return mat;
}

function createCyberShutterBlade(direction: 'upper' | 'lower', allMats: THREE.Material[]): THREE.Group {
  const pivot = new THREE.Group();

  const plateMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#0b1324'),
    metalness: 0.85,
    roughness: 0.16,
    envMapIntensity: 2.4,
    transparent: true,
    opacity: 0.98,
    side: THREE.DoubleSide,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#22d3ee'),
    transparent: true,
    opacity: 1.0,
    side: THREE.DoubleSide,
  });
  allMats.push(plateMat, rimMat);

  const bladeH = 0.24;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.68, bladeH), plateMat);
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.022), rimMat);

  if (direction === 'upper') {
    plate.position.set(0, -bladeH * 0.5, 0);
    rim.position.set(0, -bladeH + 0.011, 0.004);
  } else {
    plate.position.set(0, bladeH * 0.5, 0);
    rim.position.set(0, bladeH - 0.011, 0.004);
  }

  pivot.add(plate, rim);
  pivot.scale.y = 0.01;
  pivot.visible = false;
  return pivot;
}

/**
 * Builds either the 3D Golden Warrior Mask or 3D Articulated CYBER AI MASK
 * (with real interior eyeballs, metallic cyber eyelids, brow articulation & detachable robotic jaw).
 */
export function buildThreeMask(mask: MaskDefinition): RiggedMaskInstance {
  const root = new THREE.Group();
  const headGroup = new THREE.Group();
  headGroup.rotation.order = 'YXZ';
  root.add(headGroup);

  const allMaterials: THREE.Material[] = [];
  const imageMaterials: Array<THREE.MeshPhysicalMaterial | THREE.MeshBasicMaterial> = [];
  const isCyberAi = isCyberRigSilhouette(mask.features.silhouette);
  const isFarmerHat = mask.features.silhouette === 'farmer-guardian-cyber-ai-image';
  const fullMaskUrl = mask.textureUrl || './masks/golden-warrior-mask.png';
  const borderMaskTex = getOrCreateBorderShineMask(fullMaskUrl);

  // Depth-only cranial occlusion shell: prevents back-edge / far-horn floating when head turns sharply
  const occluderMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    side: THREE.FrontSide,
  });
  allMaterials.push(occluderMat);
  const occluderGeo = new THREE.SphereGeometry(1, 24, 18);
  const occluderMesh = new THREE.Mesh(occluderGeo, occluderMat);
  occluderMesh.position.set(0, -0.34, isFarmerHat ? -1.12 : -0.96);
  occluderMesh.scale.set(0.95, 1.32, 0.70);
  occluderMesh.renderOrder = 0;
  headGroup.add(occluderMesh);

  let deformableGeo: THREE.BufferGeometry | undefined;
  let basePositions: Float32Array | undefined;
  let uvArray: Float32Array | undefined;
  let jawDeformableGeo: THREE.BufferGeometry | undefined;
  let jawBasePositions: Float32Array | undefined;
  let jawUvArray: Float32Array | undefined;
  let cyberLeftUpperShutter: THREE.Group | undefined;
  let cyberLeftLowerShutter: THREE.Group | undefined;
  let cyberRightUpperShutter: THREE.Group | undefined;
  let cyberRightLowerShutter: THREE.Group | undefined;
  let cyberLeftEyeCard: THREE.Mesh | undefined;
  let cyberRightEyeCard: THREE.Mesh | undefined;
  let jawBackingMesh: THREE.Mesh | undefined;
  let innerMouthMesh: THREE.Mesh | undefined;
  let upperTeethGroup: THREE.Group | undefined;
  let lowerTeethGroup: THREE.Group | undefined;
  let mouthLocalY = 0;
  let mouthV: number | undefined;
  let jawRestY = 0;

  const jawGroup = new THREE.Group();

  if (isCyberAi) {
    const spec = getCyberRigSpec(mask.features.silhouette);
    const W = 1.0 / spec.eyeSpanNorm;
    const H = W / spec.aspect;
    const shiftY = (spec.eyeYFromTop - 0.5) * H;
    mouthV = spec.mouthV;
    mouthLocalY = (spec.mouthV - 0.5) * H + shiftY;
    jawRestY = mouthLocalY + spec.jawRestOffset;

    // 1. Back glowing AI eyeballs (z = 0.15, inside the eye cutout behind z_mask ~0.27)
    const eyeW = spec.eyeRatioW * W;
    const eyeH = spec.eyeRatioH * H;
    const eyeGeo = new THREE.PlaneGeometry(eyeW, eyeH);

    const texEyeL = getOrLoadMaskTexture(spec.eyeLUrl);
    const texEyeR = getOrLoadMaskTexture(spec.eyeRUrl);
    const matEyeL = new THREE.MeshBasicMaterial({ map: texEyeL, transparent: true, side: THREE.DoubleSide });
    const matEyeR = new THREE.MeshBasicMaterial({ map: texEyeR, transparent: true, side: THREE.DoubleSide });
    allMaterials.push(matEyeL, matEyeR);
    imageMaterials.push(matEyeL, matEyeR);

    cyberLeftEyeCard = new THREE.Mesh(eyeGeo, matEyeL);
    cyberLeftEyeCard.position.set(-spec.eyeCenterXOffset, 0, -0.17);
    cyberLeftEyeCard.rotation.y = -0.22;
    cyberLeftEyeCard.renderOrder = 1;

    cyberRightEyeCard = new THREE.Mesh(eyeGeo, matEyeR);
    cyberRightEyeCard.position.set(spec.eyeCenterXOffset, 0, -0.17);
    cyberRightEyeCard.rotation.y = 0.22;
    cyberRightEyeCard.renderOrder = 1;
    headGroup.add(cyberLeftEyeCard, cyberRightEyeCard);

    // 2. Curved metallic cyber eyelids (between eye card -0.17 and front rim -0.04)
    cyberLeftUpperShutter = createCyberShutterBlade('upper', allMaterials);
    cyberLeftUpperShutter.position.set(-spec.eyeCenterXOffset, spec.shutterYOffset, -0.105);
    cyberLeftUpperShutter.rotation.y = -0.22;
    cyberLeftUpperShutter.renderOrder = 2;

    cyberLeftLowerShutter = createCyberShutterBlade('lower', allMaterials);
    cyberLeftLowerShutter.position.set(-spec.eyeCenterXOffset, -spec.shutterYOffset, -0.105);
    cyberLeftLowerShutter.rotation.y = -0.22;
    cyberLeftLowerShutter.renderOrder = 2;

    cyberRightUpperShutter = createCyberShutterBlade('upper', allMaterials);
    cyberRightUpperShutter.position.set(spec.eyeCenterXOffset, spec.shutterYOffset, -0.105);
    cyberRightUpperShutter.rotation.y = 0.22;
    cyberRightUpperShutter.renderOrder = 2;

    cyberRightLowerShutter = createCyberShutterBlade('lower', allMaterials);
    cyberRightLowerShutter.position.set(spec.eyeCenterXOffset, -spec.shutterYOffset, -0.105);
    cyberRightLowerShutter.rotation.y = 0.22;
    cyberRightLowerShutter.renderOrder = 2;

    headGroup.add(
      cyberLeftUpperShutter,
      cyberLeftLowerShutter,
      cyberRightUpperShutter,
      cyberRightLowerShutter
    );

    // 3. Full-width contoured opaque obsidian backing (seals 100% of cheek/jaw seam so real skin never shows)
    //    + centered mechanical inner mouth cavity & cybernetic grille behind lip seam
    const backingGeo = new THREE.CircleGeometry(0.66, 36);
    const bPos = backingGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const bx = bPos.getX(i);
      const by = bPos.getY(i) * 0.5;
      const u = Math.max(0, Math.min(1, bx / W + 0.5));
      const v = Math.max(0, Math.min(1, (by + mouthLocalY - 0.035 - shiftY) / H + 0.5));
      const bz = displaceCyberFaceVertex(u, v, spec.mouthV, isFarmerHat) - 0.042;
      bPos.setXYZ(i, bx, by, bz);
    }
    backingGeo.computeVertexNormals();
    const backingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#02050c'),
      side: THREE.DoubleSide,
    });
    allMaterials.push(backingMat);
    jawBackingMesh = new THREE.Mesh(backingGeo, backingMat);
    jawBackingMesh.position.set(0, mouthLocalY - 0.035, 0);
    jawBackingMesh.renderOrder = 1;
    headGroup.add(jawBackingMesh);

    const innerMouthMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#120408'),
      transparent: true,
      opacity: 0.98,
    });
    const gumMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5a1a26'),
      roughness: 0.42,
      metalness: 0.12,
    });
    const tongueMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6e2330'),
      roughness: 0.48,
      metalness: 0.08,
    });
    const isWarmMask =
      mask.features.silhouette === 'farmer-guardian-cyber-ai-image' ||
      mask.features.silhouette === 'golden-cyber-ai-image';
    const toothMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(isWarmMask ? '#f2efe8' : '#e4ecf5'),
      emissive: new THREE.Color(spec.rimColor),
      emissiveIntensity: 0.08,
      roughness: 0.22,
      metalness: 0.16,
      envMapIntensity: 1.5,
    });
    allMaterials.push(innerMouthMat, gumMat, tongueMat, toothMat);

    innerMouthMesh = new THREE.Mesh(new THREE.CircleGeometry(0.36, 28), innerMouthMat);
    innerMouthMesh.position.set(0, mouthLocalY - 0.03, 0.015);
    innerMouthMesh.scale.set(0.92, 0.36, 1);
    innerMouthMesh.renderOrder = 2;
    headGroup.add(innerMouthMesh);

    // Realistic parabolic Upper Teeth Arch (attached to upper jaw / headGroup)
    upperTeethGroup = new THREE.Group();
    upperTeethGroup.position.set(0, mouthLocalY + 0.012, 0.042);
    const upperGum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.25, 0.048, 22, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      gumMat
    );
    upperGum.position.set(0, 0.036, -0.02);
    upperGum.scale.set(1.0, 1.0, 0.48);
    upperGum.renderOrder = 2;
    upperTeethGroup.add(upperGum);

    const upperToothSpecs = [
      { x: -0.034, w: 0.056, h: 0.068, d: 0.038, z: 0.046 },
      { x: 0.034, w: 0.056, h: 0.068, d: 0.038, z: 0.046 },
      { x: -0.094, w: 0.048, h: 0.062, d: 0.036, z: 0.038 },
      { x: 0.094, w: 0.048, h: 0.062, d: 0.036, z: 0.038 },
      { x: -0.152, w: 0.050, h: 0.068, d: 0.038, z: 0.022 },
      { x: 0.152, w: 0.050, h: 0.068, d: 0.038, z: 0.022 },
      { x: -0.208, w: 0.052, h: 0.058, d: 0.042, z: -0.002 },
      { x: 0.208, w: 0.052, h: 0.058, d: 0.042, z: -0.002 },
    ];
    for (const t of upperToothSpecs) {
      const geo = new THREE.CapsuleGeometry(t.w * 0.44, Math.max(0.01, t.h - t.w * 0.88), 4, 8);
      const tooth = new THREE.Mesh(geo, toothMat);
      tooth.scale.set(1.0, 1.0, t.d / t.w);
      tooth.position.set(t.x, -t.h * 0.16, t.z);
      tooth.rotation.y = -t.x * 1.4;
      tooth.renderOrder = 2;
      upperTeethGroup.add(tooth);
    }
    upperTeethGroup.visible = false;
    headGroup.add(upperTeethGroup);

    // Realistic parabolic Lower Teeth Arch + Tongue (attached directly to articulated jawGroup)
    lowerTeethGroup = new THREE.Group();
    lowerTeethGroup.position.set(0, mouthLocalY - jawRestY - 0.048, 0.040);
    const lowerGum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.22, 0.045, 22, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      gumMat
    );
    lowerGum.position.set(0, -0.034, -0.02);
    lowerGum.scale.set(1.0, 1.0, 0.48);
    lowerGum.renderOrder = 2;
    lowerTeethGroup.add(lowerGum);

    const tongueMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), tongueMat);
    tongueMesh.scale.set(1.05, 0.36, 0.9);
    tongueMesh.position.set(0, -0.008, -0.03);
    tongueMesh.renderOrder = 2;
    lowerTeethGroup.add(tongueMesh);

    const lowerToothSpecs = [
      { x: -0.028, w: 0.046, h: 0.058, d: 0.034, z: 0.044 },
      { x: 0.028, w: 0.046, h: 0.058, d: 0.034, z: 0.044 },
      { x: -0.080, w: 0.046, h: 0.058, d: 0.034, z: 0.036 },
      { x: 0.080, w: 0.046, h: 0.058, d: 0.034, z: 0.036 },
      { x: -0.136, w: 0.048, h: 0.064, d: 0.036, z: 0.020 },
      { x: 0.136, w: 0.048, h: 0.064, d: 0.036, z: 0.020 },
      { x: -0.192, w: 0.050, h: 0.054, d: 0.040, z: -0.004 },
      { x: 0.192, w: 0.050, h: 0.054, d: 0.040, z: -0.004 },
    ];
    for (const t of lowerToothSpecs) {
      const geo = new THREE.CapsuleGeometry(t.w * 0.44, Math.max(0.01, t.h - t.w * 0.88), 4, 8);
      const tooth = new THREE.Mesh(geo, toothMat);
      tooth.scale.set(1.0, 1.0, t.d / t.w);
      tooth.position.set(t.x, t.h * 0.16, t.z);
      tooth.rotation.y = -t.x * 1.4;
      tooth.renderOrder = 2;
      lowerTeethGroup.add(tooth);
    }
    lowerTeethGroup.visible = false;
    jawGroup.add(lowerTeethGroup);

    // 4. Front Upper Cyber AI Armor (outer border shiny metallic clearcoat, normal center)
    const upperTex = getOrLoadMaskTexture(spec.upperUrl);
    const upperMat = createBorderShinyArmorMaterial(upperTex, mask, borderMaskTex);
    allMaterials.push(upperMat);
    imageMaterials.push(upperMat);

    const upperBuilt = buildCyberPartGeometry(W, H, shiftY, spec.mouthV, 0, isFarmerHat);
    deformableGeo = upperBuilt.geo;
    basePositions = upperBuilt.basePositions;
    uvArray = upperBuilt.uvArray;
    const upperMesh = new THREE.Mesh(upperBuilt.geo, upperMat);
    upperMesh.renderOrder = 3;
    headGroup.add(upperMesh);

    // 5. Articulated Lower Mechanical Jaw & Chin (outer border shiny, center normal)
    const jawTex = getOrLoadMaskTexture(spec.jawUrl);
    const jawMat = createBorderShinyArmorMaterial(jawTex, mask, borderMaskTex);
    allMaterials.push(jawMat);
    imageMaterials.push(jawMat);

    const jawBuilt = buildCyberPartGeometry(W, H, shiftY, spec.mouthV, jawRestY, isFarmerHat);
    jawDeformableGeo = jawBuilt.geo;
    jawBasePositions = jawBuilt.basePositions;
    jawUvArray = jawBuilt.uvArray;
    const jawMesh = new THREE.Mesh(jawBuilt.geo, jawMat);
    jawMesh.renderOrder = 3;
    jawGroup.position.set(0, jawRestY, 0);
    jawGroup.add(jawMesh);
    headGroup.add(jawGroup);
  } else {
    const tex = getOrLoadMaskTexture(fullMaskUrl);
    const imgMat = createBorderShinyArmorMaterial(tex, mask, borderMaskTex);
    allMaterials.push(imgMat);
    imageMaterials.push(imgMat);

    const geo = buildGoldenWarriorCurvedGeometry();
    deformableGeo = geo;
    basePositions = new Float32Array(geo.attributes.position.array as Float32Array);
    uvArray = new Float32Array(geo.attributes.uv.array as Float32Array);
    const warriorMesh = new THREE.Mesh(geo, imgMat);
    warriorMesh.renderOrder = 3;
    headGroup.add(warriorMesh);
  }

  const emptyPivotL = new THREE.Group();
  const emptyPivotR = new THREE.Group();
  const emptyPupilL = new THREE.Group();
  const emptyPupilR = new THREE.Group();
  const dummyGeo = new THREE.BoxGeometry(0.001, 0.001, 0.001);
  const dummyMat = new THREE.MeshBasicMaterial({ visible: false });
  allMaterials.push(dummyMat);
  const dummyMesh = new THREE.Mesh(dummyGeo, dummyMat);

  return {
    root,
    headGroup,
    leftEyePivot: emptyPivotL,
    rightEyePivot: emptyPivotR,
    leftPupil: emptyPupilL,
    rightPupil: emptyPupilR,
    leftUpperLid: dummyMesh,
    leftLowerLid: dummyMesh,
    rightUpperLid: dummyMesh,
    rightLowerLid: dummyMesh,
    leftBrow: dummyMesh,
    rightBrow: dummyMesh,
    jawGroup,
    emissiveMaterials: [],
    tintableMaterials: [],
    allMaterials,
    basePrimaryColor: new THREE.Color('#ffffff'),
    baseEyeGlowColor: new THREE.Color('#38bdf8'),
    imageMaterials,
    deformableGeo,
    basePositions,
    uvArray,
    jawDeformableGeo,
    jawBasePositions,
    jawUvArray,
    cyberLeftUpperShutter,
    cyberLeftLowerShutter,
    cyberRightUpperShutter,
    cyberRightLowerShutter,
    cyberLeftEyeCard,
    cyberRightEyeCard,
    jawBackingMesh,
    innerMouthMesh,
    upperTeethGroup,
    lowerTeethGroup,
    mouthLocalY,
    mouthV,
    jawRestY,
    isWarriorMask: !isCyberAi,
  };
}

/**
 * Updates the 3D mask rig in real time using MediaPipe face landmarks,
 * accurate eye-line & nose alignment, yaw-compensated scaling, and
 * full articulated eyelids + pupil gaze + brow flex + robotic jaw open/close on CYBER AI MASK.
 */
export function applyTrackingToThreeMask(
  rig: RiggedMaskInstance,
  mask: MaskDefinition,
  face: SmoothedExpressionState,
  custom: MaskCustomization,
  viewportW: number,
  viewportH: number,
  mirrored: boolean,
  _timeSec: number
) {
  rig.root.visible = custom.visible;
  if (!custom.visible) return;

  const isCyberAi = isCyberRigSilhouette(mask.features.silhouette);
  const aspect = viewportW / Math.max(1, viewportH);
  const align = mask.alignment;

  // PerspectiveCamera(42deg, aspect) at z=10: project eye midpoint accurately at face depth Z
  const worldZ = align.offsetZ + (custom.depthOffset ?? 0) * 1.4;
  const cameraDist = Math.max(2.0, 10.0 - worldZ);
  const frustumH = 2.0 * cameraDist * Math.tan((42 * Math.PI) / 360);
  const frustumW = frustumH * aspect;

  const anchorX = face.eyeMidX ?? face.centerX;
  const anchorY = face.eyeMidY ?? face.centerY;
  const normX = mirrored ? 1 - anchorX : anchorX;
  const normY = anchorY;

  const worldX = (normX - 0.5) * frustumW + (custom.offsetX + align.offsetX) * frustumW * 0.4;
  const worldY =
    (0.5 - normY) * frustumH -
    (custom.offsetY - align.offsetY - (custom.eyeAlignY ?? 0) * 0.35) * frustumH * 0.4;

  rig.root.position.set(worldX, worldY, worldZ);

  const worldEyeDx = (face.eyeSpanX ?? face.faceScale) * frustumW;
  const worldEyeDy = (face.eyeSpanY ?? 0) * frustumH;
  const projEyeDist = Math.hypot(worldEyeDx, worldEyeDy);
  const cosYaw = Math.max(0.72, Math.cos(face.yaw));
  const trueEyeDist = projEyeDist / cosYaw;

  const fitFactor = isCyberAi ? getCyberRigSpec(mask.features.silhouette).fitFactor : 0.97;
  const anchorProfile = align.anchorProfile;

  // Anatomical proportion fitting: lock eye-to-eye alignment while adapting gently to cheek width & face height
  let propScaleX = trueEyeDist;
  let propScaleY = trueEyeDist;

  if (anchorProfile) {
    const maskEyeSpan = Math.max(0.15, anchorProfile.eyeRightU - anchorProfile.eyeLeftU);
    if (face.faceWidth && face.faceWidth > 0.05) {
      const userCheekWorld = (face.faceWidth * frustumH) / cosYaw;
      const cheekRatioScale = userCheekWorld * (maskEyeSpan / anchorProfile.faceWidthNorm);
      const clampedCheek = Math.max(trueEyeDist * 0.90, Math.min(trueEyeDist * 1.04, cheekRatioScale));
      propScaleX = trueEyeDist * 0.80 + clampedCheek * 0.20;
    }

    if (face.eyeToMouthDist && face.eyeToMouthDist > 0.03) {
      const cosPitch = Math.max(0.68, Math.cos(face.pitch));
      const userEyeToMouthWorld = (face.eyeToMouthDist * frustumH) / cosPitch;
      const eyeMidV = (anchorProfile.eyeLeftVFromTop + anchorProfile.eyeRightVFromTop) * 0.5;
      const maskEyeToMouthRatio = (anchorProfile.mouthVFromTop - eyeMidV) / (maskEyeSpan * anchorProfile.aspect);
      const desiredY = userEyeToMouthWorld / Math.max(0.4, maskEyeToMouthRatio);
      const blendedY = propScaleX * 0.65 + desiredY * 0.35;
      propScaleY = Math.max(propScaleX * 0.92, Math.min(propScaleX * 1.06, blendedY));
    } else {
      propScaleY = propScaleX;
    }
  }

  const mult = fitFactor * align.scaleMultiplier * custom.size;
  const scaleX = Math.max(0.28, propScaleX * mult);
  const scaleY = Math.max(0.28, propScaleY * mult);
  const scaleZ = (scaleX + scaleY) * 0.5;
  rig.root.scale.set(scaleX, scaleY, scaleZ);

  // Camera-space Euler('YXZ'): horizontal mirror reflects yaw & roll while keeping pitch sign
  const yawSign = mirrored ? -1 : 1;
  const rollSign = mirrored ? -1 : 1;
  const customRollRad = (custom.rotation * Math.PI) / 180;
  rig.headGroup.rotation.order = 'YXZ';
  rig.headGroup.rotation.set(
    face.pitch,
    face.yaw * yawSign,
    face.roll * rollSign + customRollRad
  );

  // ================= CYBER AI BLINK, GAZE, BROW & ARTICULATED JAW =================
  if (isCyberAi) {
    const visualLeftOpen = mirrored ? face.leftEyeOpen : face.rightEyeOpen;
    const visualRightOpen = mirrored ? face.rightEyeOpen : face.leftEyeOpen;
    const eyeAmt = custom.eyeIntensity;

    const lClosed = Math.max(0, Math.min(1, (1 - visualLeftOpen) * eyeAmt));
    const rClosed = Math.max(0, Math.min(1, (1 - visualRightOpen) * eyeAmt));

    // 1. Cybernetic Upper + Lower Eyelid Shutters
    if (rig.cyberLeftUpperShutter && rig.cyberLeftLowerShutter) {
      const showL = lClosed > 0.04;
      rig.cyberLeftUpperShutter.visible = showL;
      rig.cyberLeftLowerShutter.visible = showL;
      rig.cyberLeftUpperShutter.scale.y = Math.max(0.01, lClosed * 0.72);
      rig.cyberLeftLowerShutter.scale.y = Math.max(0.01, lClosed * 0.5);
    }
    if (rig.cyberRightUpperShutter && rig.cyberRightLowerShutter) {
      const showR = rClosed > 0.04;
      rig.cyberRightUpperShutter.visible = showR;
      rig.cyberRightLowerShutter.visible = showR;
      rig.cyberRightUpperShutter.scale.y = Math.max(0.01, rClosed * 0.72);
      rig.cyberRightLowerShutter.scale.y = Math.max(0.01, rClosed * 0.5);
    }

    // 2. Glowing Blue AI Pupil Gaze Shift
    const gx = (mirrored ? face.pupilX : -face.pupilX) * 0.048 * eyeAmt;
    const gy = face.pupilY * 0.028 * eyeAmt;
    if (rig.cyberLeftEyeCard) {
      rig.cyberLeftEyeCard.position.x = -0.5 + gx;
      rig.cyberLeftEyeCard.position.y = gy;
    }
    if (rig.cyberRightEyeCard) {
      rig.cyberRightEyeCard.position.x = 0.5 + gx;
      rig.cyberRightEyeCard.position.y = gy;
    }

    const mouthEnabled = custom.mouthEnabled !== false;
    const mouthIntensity = mouthEnabled ? custom.mouthIntensity : 0;
    const lipScale = mouthIntensity * (custom.lipSensitivity ?? 1.0);
    const jawScale = mouthIntensity * (custom.jawSensitivity ?? 1.0);
    const m = face.mouth;
    const upperL = Math.min(
      1.3,
      (m ? (mirrored ? m.upperLipUpRight : m.upperLipUpLeft) : face.jawOpen * 0.35) * lipScale
    );
    const upperR = Math.min(
      1.3,
      (m ? (mirrored ? m.upperLipUpLeft : m.upperLipUpRight) : face.jawOpen * 0.35) * lipScale
    );
    const upperC = (upperL + upperR) * 0.5;
    const lowerL = Math.min(
      1.3,
      (m ? (mirrored ? m.lowerLipDownRight : m.lowerLipDownLeft) : face.jawOpen * 0.85) * lipScale
    );
    const lowerR = Math.min(
      1.3,
      (m ? (mirrored ? m.lowerLipDownLeft : m.lowerLipDownRight) : face.jawOpen * 0.85) * lipScale
    );
    const lowerC = (lowerL + lowerR) * 0.5;
    const smileL = Math.min(1.1, (m ? (mirrored ? m.smileRight : m.smileLeft) : face.smile) * lipScale);
    const smileR = Math.min(1.1, (m ? (mirrored ? m.smileLeft : m.smileRight) : face.smile) * lipScale);
    const stretchL = Math.min(1.1, (m ? (mirrored ? m.stretchRight : m.stretchLeft) : 0) * lipScale);
    const stretchR = Math.min(1.1, (m ? (mirrored ? m.stretchLeft : m.stretchRight) : 0) * lipScale);
    const stretchAvg = (stretchL + stretchR) * 0.5;
    const pucker = Math.min(1.15, (m?.pucker ?? 0) * lipScale);
    const funnel = Math.min(1.15, (m?.funnel ?? 0) * lipScale);
    const lipCompress = Math.min(1.1, (m?.lipCompress ?? 0) * lipScale);
    const upperShrug = Math.min(1.1, (m?.upperLipShrug ?? 0) * lipScale);
    const lowerTuck = Math.min(1.1, (m?.lowerLipTuck ?? 0) * lipScale);
    const frownAmt = Math.min(1.0, Math.max(0, -(m?.lipCurvature ?? 0)) * lipScale);

    // 3. Articulated Mechanical Jaw Opening + Gated Interior Mouth Cavity (hidden when closed)
    const jawAmt = Math.min(1.2, face.jawOpen * jawScale);
    const restY = rig.jawRestY ?? -0.78;
    const mouthClosedSeal = m ? !m.isMouthOpen && jawAmt <= 0.01 && upperC <= 0.02 : jawAmt <= 0.01 && upperC <= 0.02;
    rig.jawGroup.position.y = mouthClosedSeal
      ? restY + lipCompress * 0.02
      : restY - jawAmt * 0.155 - lowerC * 0.032 + lipCompress * 0.025;
    rig.jawGroup.position.z = mouthClosedSeal
      ? pucker * 0.025 - lowerTuck * 0.025
      : -jawAmt * 0.025 + pucker * 0.03 + funnel * 0.015 - lowerTuck * 0.03;
    rig.jawGroup.rotation.x = mouthClosedSeal
      ? 0
      : Math.max(0, jawAmt * 0.16 + lowerC * 0.025 - lipCompress * 0.035);

    if (rig.jawBackingMesh && rig.mouthLocalY !== undefined) {
      const openSpan = mouthClosedSeal ? 0 : Math.max(jawAmt, upperC * 0.68 + lowerC * 0.45);
      rig.jawBackingMesh.visible = true;
      rig.jawBackingMesh.scale.set(1.0, 0.72 + openSpan * 0.65, 1.0);
    }

    if (rig.innerMouthMesh && rig.mouthLocalY !== undefined) {
      const openSpan = mouthClosedSeal ? 0 : Math.max(jawAmt, upperC * 0.68 + lowerC * 0.45);
      const smileAvg = (smileL + smileR) * 0.5;
      const showMouthInterior = mouthEnabled && (openSpan > 0.02 || smileAvg >= 0.24);
      rig.innerMouthMesh.visible = showMouthInterior;
      const cavCenterY = rig.mouthLocalY - 0.025 + upperC * 0.065 - jawAmt * 0.095;
      const cavScaleX = Math.max(0.62, 0.94 + stretchAvg * 0.16 + smileAvg * 0.12 - pucker * 0.24);
      const cavScaleY = Math.max(0.16, openSpan * 0.72 + smileAvg * 0.08);
      rig.innerMouthMesh.position.y = cavCenterY;
      rig.innerMouthMesh.scale.set(cavScaleX, cavScaleY, 1);

      if (rig.upperTeethGroup) {
        rig.upperTeethGroup.visible = showMouthInterior;
        rig.upperTeethGroup.position.y = rig.mouthLocalY + 0.012 + upperC * 0.018;
        rig.upperTeethGroup.scale.set(cavScaleX, 1, 1);
      }
      if (rig.lowerTeethGroup) {
        rig.lowerTeethGroup.visible = showMouthInterior;
        rig.lowerTeethGroup.scale.set(cavScaleX, 1, 1);
      }
    }

    const smooth01 = (t: number) => {
      const c = Math.max(0, Math.min(1, t));
      return c * c * (3 - 2 * c);
    };
    const mV = rig.mouthV ?? CYBER_MOUTH_V;

    // 4. Independent Upper Lip, Mouth Corners & Eyebrow Deformation on Upper Armor Mesh
    if (rig.deformableGeo && rig.basePositions && rig.uvArray) {
      const posAttr = rig.deformableGeo.attributes.position;
      const posArr = posAttr.array as Float32Array;
      const base = rig.basePositions;
      const uvs = rig.uvArray;

      const browL =
        (mirrored ? face.browRaiseRight : face.browRaiseLeft) * 0.075 - face.browFurrow * 0.05;
      const browR =
        (mirrored ? face.browRaiseLeft : face.browRaiseRight) * 0.075 - face.browFurrow * 0.05;
      const count = posAttr.count;

      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const u = uvs[i * 2];
        const v = uvs[i * 2 + 1];

        let bx = base[idx];
        let by = base[idx + 1];
        let bz = base[idx + 2];

        // Forehead / eyebrow wave flex (isolated below the wide-brimmed hat crown on Farmer Guardian)
        const isFarmer = mask.features.silhouette === 'farmer-guardian-cyber-ai-image';
        const browMinV = isFarmer ? 0.54 : 0.62;
        const browMaxV = isFarmer ? 0.63 : 0.85;
        if (v > browMinV && v < browMaxV) {
          const bWeight = Math.sin(((v - browMinV) / (browMaxV - browMinV)) * Math.PI);
          by += (u < 0.5 ? browL : browR) * bWeight;
        }

        // Independent Upper Lip & Mouth Corner deformation (tapers cleanly below nostrils)
        const du = u - 0.5;
        const absDu = Math.abs(du);
        if (absDu < 0.215 && v > mV - 0.055 && v < mV + 0.105) {
          const hW = smooth01(1 - absDu / 0.215);
          const upFade = smooth01(1 - Math.max(0, v - (mV + 0.008)) / 0.095);
          const botFade = v < mV ? smooth01(1 - (mV - v) / 0.055) : 1;
          const lipW = hW * upFade * botFade;

          if (lipW > 0.001) {
            const centerArch = smooth01(1 - absDu / 0.15);
            const cornerW = smooth01(absDu / 0.145) * smooth01(1 - Math.max(0, absDu - 0.145) / 0.075);
            const sideMix = smooth01(du / 0.06 + 0.5);

            const upSide = upperL * (1 - sideMix) + upperR * sideMix;
            const smileSide = smileL * (1 - sideMix) + smileR * sideMix;
            const stretchSide = stretchL * (1 - sideMix) + stretchR * sideMix;

            bx +=
              lipW *
              (Math.sign(du) * (smileSide * 0.065 + stretchSide * 0.08) * cornerW -
                du * (pucker * 0.42 + funnel * 0.22));
            by +=
              lipW *
              (upSide * (0.155 + 0.065 * centerArch) +
                smileSide * 0.095 * cornerW -
                frownAmt * 0.065 * cornerW +
                (pucker * 0.03 + funnel * 0.075) * centerArch -
                lipCompress * 0.048 * centerArch -
                upperShrug * 0.025 * centerArch);
            bz +=
              lipW *
              (upSide * 0.032 * centerArch +
                (pucker * 0.11 + funnel * 0.06) * centerArch -
                smileSide * 0.022 * cornerW -
                lipCompress * 0.028 * centerArch);
          }
        }

        posArr[idx] = bx;
        posArr[idx + 1] = by;
        posArr[idx + 2] = bz;
      }
      posAttr.needsUpdate = true;
      rig.deformableGeo.computeVertexNormals();
    }

    // 5. Independent Lower Lip, Pucker, Stretch, Compression & Hinge Seam Compensation on Lower Jaw Mesh
    if (rig.jawDeformableGeo && rig.jawBasePositions && rig.jawUvArray) {
      const posAttr = rig.jawDeformableGeo.attributes.position;
      const posArr = posAttr.array as Float32Array;
      const base = rig.jawBasePositions;
      const uvs = rig.jawUvArray;
      const count = posAttr.count;
      const jawDropTotal = mouthClosedSeal ? 0 : Math.max(0, jawAmt * 0.155 + lowerC * 0.032 - lipCompress * 0.025);

      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const u = uvs[i * 2];
        const v = uvs[i * 2 + 1];

        let bx = base[idx];
        let by = base[idx + 1];
        let bz = base[idx + 2];

        const du = u - 0.5;
        const absDu = Math.abs(du);

        // Seal outer cheek-jaw wings to TMJ condyle seam so wide mouth opening never creates horizontal side slits
        if (absDu > 0.125 && v < mV + 0.05) {
          const wingHinge = smooth01((absDu - 0.125) / 0.105);
          const wingVertFade = smooth01(1 - Math.max(0, mV - 0.02 - v) / 0.15);
          by += jawDropTotal * 1.03 * wingHinge * wingVertFade;
        }

        // Smooth center lower chin follow-through
        if (absDu < 0.17 && v <= mV - 0.04) {
          const chinW = smooth01(1 - absDu / 0.17) * smooth01((mV - 0.04 - v) / 0.08);
          by -= jawAmt * 0.06 * chinW;
        }

        if (absDu < 0.195 && v > mV - 0.095 && v < mV + 0.035) {
          const hW = smooth01(1 - absDu / 0.195);
          const rimTop = v > mV ? smooth01(1 - (v - mV) / 0.035) : 1;
          const rimBot = v < mV - 0.012 ? smooth01(1 - ((mV - 0.012) - v) / 0.082) : 1;
          const lowW = hW * rimTop * rimBot;

          if (lowW > 0.001) {
            const centerArch = smooth01(1 - absDu / 0.145);
            const cornerW = smooth01(absDu / 0.14) * smooth01(1 - Math.max(0, absDu - 0.14) / 0.06);
            const sideMix = smooth01(du / 0.06 + 0.5);

            const lowSide = lowerL * (1 - sideMix) + lowerR * sideMix;
            const smileSide = smileL * (1 - sideMix) + smileR * sideMix;
            const stretchSide = stretchL * (1 - sideMix) + stretchR * sideMix;

            bx +=
              lowW *
              (Math.sign(du) * (smileSide * 0.065 + stretchSide * 0.08) * cornerW -
                du * (pucker * 0.42 + funnel * 0.22));
            by +=
              lowW *
              (-lowSide * 0.145 * centerArch -
                jawAmt * 0.055 * centerArch +
                smileSide * 0.095 * cornerW -
                frownAmt * 0.055 * cornerW -
                funnel * 0.045 * centerArch +
                lipCompress * 0.052 * centerArch +
                lowerTuck * 0.048 * centerArch);
            bz +=
              lowW *
              (lowSide * 0.025 * centerArch +
                (pucker * 0.105 + funnel * 0.055) * centerArch -
                lowerTuck * 0.095 * centerArch -
                smileSide * 0.02 * cornerW -
                lipCompress * 0.022 * centerArch);
          }
        }

        posArr[idx] = bx;
        posArr[idx + 1] = by;
        posArr[idx + 2] = bz;
      }
      posAttr.needsUpdate = true;
      rig.jawDeformableGeo.computeVertexNormals();
    }
  } else if (rig.isWarriorMask && rig.deformableGeo && rig.basePositions && rig.uvArray) {
    // Open-lower-face Golden Warrior: subtle zygomatic cheek-corner flex synced with smile/speech
    const posAttr = rig.deformableGeo.attributes.position;
    const posArr = posAttr.array as Float32Array;
    const base = rig.basePositions;
    const uvs = rig.uvArray;
    const m = face.mouth;
    const mouthIntensity = custom.mouthIntensity;
    const smileL = Math.min(1.1, (m ? (mirrored ? m.smileRight : m.smileLeft) : face.smile) * mouthIntensity);
    const smileR = Math.min(1.1, (m ? (mirrored ? m.smileLeft : m.smileRight) : face.smile) * mouthIntensity);
    const stretchAvg = Math.min(1.1, ((m ? (m.stretchLeft + m.stretchRight) * 0.5 : 0)) * mouthIntensity);

    for (let i = 0; i < posAttr.count; i++) {
      const idx = i * 3;
      const u = uvs[i * 2];
      const v = uvs[i * 2 + 1];
      let bx = base[idx];
      let by = base[idx + 1];
      const absDu = Math.abs(u - 0.5);
      if (v > 0.14 && v < 0.39 && absDu > 0.12 && absDu < 0.4) {
        const vw = Math.sin(((v - 0.14) / 0.25) * Math.PI);
        const uw = Math.sin(((absDu - 0.12) / 0.28) * Math.PI);
        const w = vw * uw;
        const s = u < 0.5 ? smileL : smileR;
        bx += Math.sign(u - 0.5) * (s * 0.024 + stretchAvg * 0.022) * w;
        by += s * 0.048 * w;
      }
      posArr[idx] = bx;
      posArr[idx + 1] = by;
      posArr[idx + 2] = base[idx + 2];
    }
    posAttr.needsUpdate = true;
    rig.deformableGeo.computeVertexNormals();
  }

  // Color / Brightness / Opacity & Glossy Emissive Glow customization
  const tint = new THREE.Color(custom.tintColor || '#ffffff');
  const isNeutralTint = custom.tintColor.toLowerCase() === '#ffffff';
  const colorOut = new THREE.Color('#ffffff');
  if (!isNeutralTint) colorOut.lerp(tint, 0.5);
  colorOut.multiplyScalar(custom.brightness);

  for (const mat of rig.imageMaterials ?? []) {
    mat.opacity = custom.opacity;
    mat.color.copy(colorOut);
    if ('emissiveIntensity' in mat) {
      mat.emissive.copy(colorOut);
      mat.emissiveIntensity = 0.42 * custom.brightness;
    }
  }
}
