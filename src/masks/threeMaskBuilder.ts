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
  eyeGlossMaterials?: THREE.MeshPhysicalMaterial[];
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

const textureCache = new Map<string, THREE.Texture>();

function getOrLoadMaskTexture(url: string): THREE.Texture {
  const cached = textureCache.get(url);
  if (cached) return cached;

  const loader = new THREE.TextureLoader();
  const tex = loader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  textureCache.set(url, tex);
  return tex;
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

  const geo = new THREE.PlaneGeometry(W, H, 64, 56);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = uv.getX(i);
    const v = uv.getY(i);
    const ux = (u - 0.5) * 2.0;

    let z = 0.34 - 0.54 * (ux * ux);
    if (v > 0.62) {
      const topT = (v - 0.62) / 0.38;
      z -= 0.14 * topT * topT;
    }
    const noseV = 1.0 - 0.537;
    const noseRidge = Math.exp(-Math.pow((u - 0.5) / 0.085, 2) - Math.pow((v - noseV) / 0.14, 2));
    z += noseRidge * 0.15;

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
  let z = 0.36 - 0.56 * (ux * ux);

  if (v > 0.66) {
    const topT = (v - 0.66) / 0.34;
    z -= 0.16 * topT * topT;
  }
  if (v < 0.24) {
    const botT = (0.24 - v) / 0.24;
    z -= 0.18 * botT * botT;
  }

  const noseRelief = Math.exp(-Math.pow((u - 0.5) / 0.08, 2) - Math.pow((v - 0.44) / 0.13, 2));
  z += noseRelief * 0.18;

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

function createShinyArmorMaterial(tex: THREE.Texture, mask: MaskDefinition): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.56,
    metalness: Math.max(0.58, mask.features.metalness ?? 0.58),
    roughness: Math.min(0.14, mask.features.roughness ?? 0.14),
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0,
    ior: 1.75,
    envMapIntensity: 2.75,
    transparent: true,
    alphaTest: 0.03,
    side: THREE.DoubleSide,
    depthWrite: true,
  });
}

function createShinyEyeMaterial(tex: THREE.Texture): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.92,
    metalness: 0.15,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.2,
    transparent: true,
    side: THREE.DoubleSide,
  });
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
  root.add(headGroup);

  const allMaterials: THREE.Material[] = [];
  const imageMaterials: Array<THREE.MeshPhysicalMaterial | THREE.MeshBasicMaterial> = [];
  const eyeGlossMaterials: THREE.MeshPhysicalMaterial[] = [];
  const isCyberAi = isCyberRigSilhouette(mask.features.silhouette);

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
    const matEyeL = createShinyEyeMaterial(texEyeL);
    const matEyeR = createShinyEyeMaterial(texEyeR);
    allMaterials.push(matEyeL, matEyeR);
    imageMaterials.push(matEyeL, matEyeR);
    eyeGlossMaterials.push(matEyeL, matEyeR);

    cyberLeftEyeCard = new THREE.Mesh(eyeGeo, matEyeL);
    cyberLeftEyeCard.position.set(-spec.eyeCenterXOffset, 0, 0.15);
    cyberLeftEyeCard.rotation.y = -0.22;

    cyberRightEyeCard = new THREE.Mesh(eyeGeo, matEyeR);
    cyberRightEyeCard.position.set(spec.eyeCenterXOffset, 0, 0.15);
    cyberRightEyeCard.rotation.y = 0.22;
    headGroup.add(cyberLeftEyeCard, cyberRightEyeCard);

    // 2. Curved metallic cyber eyelids at z = 0.215 (between z=0.15 eyeball and z=0.27..0.30 front cyan eye rim)
    cyberLeftUpperShutter = createCyberShutterBlade('upper', allMaterials);
    cyberLeftUpperShutter.position.set(-spec.eyeCenterXOffset, spec.shutterYOffset, 0.215);
    cyberLeftUpperShutter.rotation.y = -0.22;

    cyberLeftLowerShutter = createCyberShutterBlade('lower', allMaterials);
    cyberLeftLowerShutter.position.set(-spec.eyeCenterXOffset, -spec.shutterYOffset, 0.215);
    cyberLeftLowerShutter.rotation.y = -0.22;

    cyberRightUpperShutter = createCyberShutterBlade('upper', allMaterials);
    cyberRightUpperShutter.position.set(spec.eyeCenterXOffset, spec.shutterYOffset, 0.215);
    cyberRightUpperShutter.rotation.y = 0.22;

    cyberRightLowerShutter = createCyberShutterBlade('lower', allMaterials);
    cyberRightLowerShutter.position.set(spec.eyeCenterXOffset, -spec.shutterYOffset, 0.215);
    cyberRightLowerShutter.rotation.y = 0.22;

    headGroup.add(
      cyberLeftUpperShutter,
      cyberLeftLowerShutter,
      cyberRightUpperShutter,
      cyberRightLowerShutter
    );

    // 3. Dark cyan mechanical inner mouth cavity & grille behind lip seam (z = 0.16..0.17)
    const innerMouthMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#040b18'),
      transparent: true,
      opacity: 0.96,
    });
    const grilleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(spec.rimColor),
      transparent: true,
      opacity: 0.55,
    });
    allMaterials.push(innerMouthMat, grilleMat);
    const innerMouth = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.48), innerMouthMat);
    innerMouth.position.set(0, mouthLocalY - 0.08, 0.16);
    headGroup.add(innerMouth);

    for (let g = -3; g <= 3; g++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.26, 0.01), grilleMat);
      vent.position.set(g * 0.095, mouthLocalY - 0.08, 0.17);
      headGroup.add(vent);
    }

    // 4. Front Upper Cyber AI Armor (cut eye holes + curved upper lip seam + glossy metallic clearcoat)
    const upperTex = getOrLoadMaskTexture(spec.upperUrl);
    const upperMat = createShinyArmorMaterial(upperTex, mask);
    allMaterials.push(upperMat);
    imageMaterials.push(upperMat);

    const upperBuilt = buildCyberPartGeometry(W, H, shiftY, spec.mouthV, 0);
    deformableGeo = upperBuilt.geo;
    basePositions = upperBuilt.basePositions;
    uvArray = upperBuilt.uvArray;
    headGroup.add(new THREE.Mesh(upperBuilt.geo, upperMat));

    // 5. Articulated Lower Mechanical Jaw & Chin (drops cleanly when user opens mouth)
    const jawTex = getOrLoadMaskTexture(spec.jawUrl);
    const jawMat = createShinyArmorMaterial(jawTex, mask);
    allMaterials.push(jawMat);
    imageMaterials.push(jawMat);

    const jawBuilt = buildCyberPartGeometry(W, H, shiftY, spec.mouthV, jawRestY);
    jawGroup.position.set(0, jawRestY, 0);
    jawGroup.add(new THREE.Mesh(jawBuilt.geo, jawMat));
    headGroup.add(jawGroup);
  } else {
    const textureUrl = mask.textureUrl || './masks/golden-warrior-mask.png';
    const tex = getOrLoadMaskTexture(textureUrl);
    const imgMat = createShinyArmorMaterial(tex, mask);
    allMaterials.push(imgMat);
    imageMaterials.push(imgMat);

    const geo = buildGoldenWarriorCurvedGeometry();
    headGroup.add(new THREE.Mesh(geo, imgMat));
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
    eyeGlossMaterials,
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
  const frustumH = 4.0;
  const frustumW = frustumH * aspect;

  const anchorX = face.eyeMidX ?? face.centerX;
  const anchorY = face.eyeMidY ?? face.centerY;
  const normX = mirrored ? 1 - anchorX : anchorX;
  const normY = anchorY;

  const align = mask.alignment;
  const worldX = (normX - 0.5) * frustumW + (custom.offsetX + align.offsetX) * frustumW * 0.4;
  const worldY = (0.5 - normY) * frustumH - (custom.offsetY - align.offsetY) * frustumH * 0.4;

  rig.root.position.set(worldX, worldY, align.offsetZ);

  const worldEyeDx = (face.eyeSpanX ?? face.faceScale) * frustumW;
  const worldEyeDy = (face.eyeSpanY ?? 0) * frustumH;
  const projEyeDist = Math.hypot(worldEyeDx, worldEyeDy);
  const trueEyeDist = projEyeDist / Math.max(0.72, Math.cos(face.yaw));

  const fitFactor = isCyberAi ? getCyberRigSpec(mask.features.silhouette).fitFactor : 1.04;
  const baseScale = Math.max(0.28, trueEyeDist * fitFactor * align.scaleMultiplier) * custom.size;
  rig.root.scale.setScalar(baseScale);

  const yawSign = mirrored ? 1 : -1;
  const rollSign = mirrored ? 1 : -1;
  const customRollRad = (custom.rotation * Math.PI) / 180;
  rig.headGroup.rotation.set(
    face.pitch * 0.85,
    face.yaw * 0.92 * yawSign,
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

  const eyeSet = new Set<THREE.Material>(rig.eyeGlossMaterials ?? []);
  for (const mat of rig.imageMaterials ?? []) {
    mat.opacity = custom.opacity;
    mat.color.copy(colorOut);
    if ('emissiveIntensity' in mat) {
      mat.emissive.copy(colorOut);
      mat.emissiveIntensity = (eyeSet.has(mat) ? 0.92 : 0.56) * custom.brightness;
    }
  }
}
