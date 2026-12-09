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
  cyberLeftUpperShutter?: THREE.Group;
  cyberLeftLowerShutter?: THREE.Group;
  cyberRightUpperShutter?: THREE.Group;
  cyberRightLowerShutter?: THREE.Group;
  cyberLeftEyeCard?: THREE.Mesh;
  cyberRightEyeCard?: THREE.Mesh;
  jawRestY?: number;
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

function isCyberRigSilhouette(silhouette: string): boolean {
  return (
    silhouette === 'cyber-ai-image' ||
    silhouette === 'golden-cyber-ai-image' ||
    silhouette === 'red-demon-cyber-ai-image'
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
      fitFactor: 1.05,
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
      fitFactor: 1.04,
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
    fitFactor: 1.08,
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

function displaceCyberFaceVertex(u: number, v: number, mouthV = CYBER_MOUTH_V): number {
  const ux = (u - 0.5) * 2.0;
  // Center the eye plane near z = 0 so head pitch/yaw pivots directly around the facial surface
  let z = 0.36 - 0.56 * (ux * ux) - 0.32;

  if (v > 0.66) {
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
  pivotYOffset = 0
): {
  geo: THREE.BufferGeometry;
  basePositions: Float32Array;
  uvArray: Float32Array;
} {
  const geo = new THREE.PlaneGeometry(W, H, 64, 56);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = uv.getX(i);
    const v = uv.getY(i);
    const z = displaceCyberFaceVertex(u, v, mouthV);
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
  occluderMesh.position.set(0, -0.34, -0.96);
  occluderMesh.scale.set(0.95, 1.32, 0.70);
  occluderMesh.renderOrder = 0;
  headGroup.add(occluderMesh);

  let deformableGeo: THREE.BufferGeometry | undefined;
  let basePositions: Float32Array | undefined;
  let uvArray: Float32Array | undefined;
  let cyberLeftUpperShutter: THREE.Group | undefined;
  let cyberLeftLowerShutter: THREE.Group | undefined;
  let cyberRightUpperShutter: THREE.Group | undefined;
  let cyberRightLowerShutter: THREE.Group | undefined;
  let cyberLeftEyeCard: THREE.Mesh | undefined;
  let cyberRightEyeCard: THREE.Mesh | undefined;
  let jawRestY = 0;

  const jawGroup = new THREE.Group();

  if (isCyberAi) {
    const spec = getCyberRigSpec(mask.features.silhouette);
    const W = 1.0 / spec.eyeSpanNorm;
    const H = W / spec.aspect;
    const shiftY = (spec.eyeYFromTop - 0.5) * H;
    const mouthLocalY = (spec.mouthV - 0.5) * H + shiftY;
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

    // 3. Tapered elliptical mechanical inner mouth cavity & grille behind lip seam (fits inside V-shaped jaw)
    const innerMouthMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#040b18'),
      transparent: true,
      opacity: 0.98,
    });
    const grilleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(spec.rimColor),
      transparent: true,
      opacity: 0.55,
    });
    allMaterials.push(innerMouthMat, grilleMat);
    const innerMouth = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28), innerMouthMat);
    innerMouth.position.set(0, mouthLocalY - 0.05, -0.16);
    innerMouth.scale.set(1.02, 0.54, 1);
    innerMouth.renderOrder = 1;
    headGroup.add(innerMouth);

    for (let g = -3; g <= 3; g++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.24, 0.01), grilleMat);
      vent.position.set(g * 0.09, mouthLocalY - 0.05, -0.15);
      vent.renderOrder = 1;
      headGroup.add(vent);
    }

    // 4. Front Upper Cyber AI Armor (outer border shiny metallic clearcoat, normal center)
    const upperTex = getOrLoadMaskTexture(spec.upperUrl);
    const upperMat = createBorderShinyArmorMaterial(upperTex, mask, borderMaskTex);
    allMaterials.push(upperMat);
    imageMaterials.push(upperMat);

    const upperBuilt = buildCyberPartGeometry(W, H, shiftY, spec.mouthV, 0);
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

    const jawBuilt = buildCyberPartGeometry(W, H, shiftY, spec.mouthV, jawRestY);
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
    cyberLeftUpperShutter,
    cyberLeftLowerShutter,
    cyberRightUpperShutter,
    cyberRightLowerShutter,
    cyberLeftEyeCard,
    cyberRightEyeCard,
    jawRestY,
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
  const cosYaw = Math.max(0.65, Math.cos(face.yaw));
  const trueEyeDist = projEyeDist / cosYaw;

  const fitFactor = isCyberAi ? getCyberRigSpec(mask.features.silhouette).fitFactor : 1.04;
  const anchorProfile = align.anchorProfile;

  // Anatomical proportion fitting: adapt X to cheek width & Y to eye-to-mouth distance
  let propScaleX = trueEyeDist;
  let propScaleY = trueEyeDist;

  if (anchorProfile) {
    const maskEyeSpan = Math.max(0.15, anchorProfile.eyeRightU - anchorProfile.eyeLeftU);
    if (face.faceWidth && face.faceWidth > 0.05) {
      const userCheekWorld = (face.faceWidth * frustumH) / cosYaw;
      const cheekRatioScale = userCheekWorld * (maskEyeSpan / anchorProfile.faceWidthNorm);
      const clampedCheek = Math.max(trueEyeDist * 0.88, Math.min(trueEyeDist * 1.18, cheekRatioScale));
      propScaleX = trueEyeDist * 0.72 + clampedCheek * 0.28;
    }

    if (face.eyeToMouthDist && face.eyeToMouthDist > 0.03) {
      const cosPitch = Math.max(0.68, Math.cos(face.pitch));
      const userEyeToMouthWorld = (face.eyeToMouthDist * frustumH) / cosPitch;
      const eyeMidV = (anchorProfile.eyeLeftVFromTop + anchorProfile.eyeRightVFromTop) * 0.5;
      const maskEyeToMouthRatio = (anchorProfile.mouthVFromTop - eyeMidV) / (maskEyeSpan * anchorProfile.aspect);
      const desiredY = userEyeToMouthWorld / Math.max(0.4, maskEyeToMouthRatio);
      const blendedY = propScaleX * 0.35 + desiredY * 0.65;
      propScaleY = Math.max(propScaleX * 0.84, Math.min(propScaleX * 1.24, blendedY));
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
    const visualLeftOpen = mirrored ? face.rightEyeOpen : face.leftEyeOpen;
    const visualRightOpen = mirrored ? face.leftEyeOpen : face.rightEyeOpen;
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
    const gx = (mirrored ? -face.pupilX : face.pupilX) * 0.048 * eyeAmt;
    const gy = face.pupilY * 0.028 * eyeAmt;
    if (rig.cyberLeftEyeCard) {
      rig.cyberLeftEyeCard.position.x = -0.5 + gx;
      rig.cyberLeftEyeCard.position.y = gy;
    }
    if (rig.cyberRightEyeCard) {
      rig.cyberRightEyeCard.position.x = 0.5 + gx;
      rig.cyberRightEyeCard.position.y = gy;
    }

    // 3. Articulated Mechanical Jaw Opening + Upper Lip/Cheek Smile Lift
    const jawAmt = Math.min(1.15, face.jawOpen * custom.mouthIntensity);
    const restY = rig.jawRestY ?? -0.78;
    rig.jawGroup.position.y = restY - jawAmt * 0.28;
    rig.jawGroup.position.z = -jawAmt * 0.04;
    rig.jawGroup.rotation.x = jawAmt * 0.22;

    // 4. Forehead Eyebrow Wave Flex on Upper Armor Mesh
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

        let by = base[idx + 1];
        if (v > 0.62 && v < 0.85) {
          const bWeight = Math.sin(((v - 0.62) / 0.23) * Math.PI);
          by += (u < 0.5 ? browL : browR) * bWeight;
        }
        posArr[idx] = base[idx];
        posArr[idx + 1] = by;
        posArr[idx + 2] = base[idx + 2];
      }
      posAttr.needsUpdate = true;
      rig.deformableGeo.computeVertexNormals();
    }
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
