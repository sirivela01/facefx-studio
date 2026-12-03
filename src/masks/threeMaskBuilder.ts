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
  imageMaterials?: THREE.MeshBasicMaterial[];
  deformableGeo?: THREE.BufferGeometry;
  basePositions?: Float32Array;
  uvArray?: Float32Array;
  cyberLeftShutter?: THREE.Group;
  cyberRightShutter?: THREE.Group;
}

const WARRIOR_ASPECT = 806 / 875;
const WARRIOR_EYE_SPAN_NORM = 0.7245657 - 0.2698511; // 0.4547146
const WARRIOR_EYE_Y_FROM_TOP = 0.4165714;

const CYBER_ASPECT = 976 / 1024;
const CYBER_EYE_SPAN_NORM = 0.689959 - 0.301742; // 0.388217
const CYBER_EYE_Y_FROM_TOP = 0.396533;
const CYBER_MOUTH_V = 1.0 - 0.7734375; // 0.2265625 from bottom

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

function buildCyberAiCurvedGeometry(): {
  geo: THREE.BufferGeometry;
  basePositions: Float32Array;
  uvArray: Float32Array;
  mouthLocalY: number;
} {
  const W = 1.0 / CYBER_EYE_SPAN_NORM; // ~2.5759 => eye centers at x = ±0.500
  const H = W / CYBER_ASPECT; // ~2.7026
  const shiftY = (CYBER_EYE_Y_FROM_TOP - 0.5) * H; // puts AI eye centers on y = 0

  const geo = new THREE.PlaneGeometry(W, H, 72, 64);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = uv.getX(i);
    const v = uv.getY(i);
    const ux = (u - 0.5) * 2.0;

    // 1. Cranial + jawline wrap around head sides
    let z = 0.36 - 0.56 * (ux * ux);

    // 2. Forehead crest / twin cyber horn arch curve
    if (v > 0.66) {
      const topT = (v - 0.66) / 0.34;
      z -= 0.16 * topT * topT;
    }

    // 3. Lower chin & jaw contour curve
    if (v < 0.24) {
      const botT = (0.24 - v) / 0.24;
      z -= 0.18 * botT * botT;
    }

    // 4. Mechanical nose bridge & nose tip relief
    const noseRelief = Math.exp(-Math.pow((u - 0.5) / 0.08, 2) - Math.pow((v - 0.44) / 0.13, 2));
    z += noseRelief * 0.18;

    // 5. Defined upper & lower mechanical lip protrusion
    const lipRelief = Math.exp(-Math.pow((u - 0.5) / 0.12, 2) - Math.pow((v - CYBER_MOUTH_V) / 0.06, 2));
    z += lipRelief * 0.08;

    // 6. Subtle orbital eye-socket recess under brow
    const eyeRecess = Math.max(
      Math.exp(-Math.pow((u - 0.302) / 0.1, 2) - Math.pow((v - 0.603) / 0.06, 2)),
      Math.exp(-Math.pow((u - 0.69) / 0.1, 2) - Math.pow((v - 0.603) / 0.06, 2))
    );
    z -= eyeRecess * 0.05;

    pos.setXYZ(i, x, y + shiftY, z);
  }

  geo.computeVertexNormals();
  const basePositions = new Float32Array(pos.array as Float32Array);
  const uvArray = new Float32Array(uv.array as Float32Array);
  const mouthLocalY = (CYBER_MOUTH_V - 0.5) * H + shiftY;
  return { geo, basePositions, uvArray, mouthLocalY };
}

function createCyberEyeShutter(allMats: THREE.Material[]): THREE.Group {
  const pivot = new THREE.Group();

  const plateMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#060b16'),
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8'),
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
  });
  allMats.push(plateMat, rimMat);

  // Pivot sits at top of eye socket so scaling Y drops the robotic eyelid smoothly down over the eye
  const lid = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.32), plateMat);
  lid.position.set(0, -0.16, 0);
  const cyanEdge = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.025), rimMat);
  cyanEdge.position.set(0, -0.31, 0.004);
  pivot.add(lid, cyanEdge);
  pivot.scale.y = 0.001;
  pivot.visible = false;
  return pivot;
}

/**
 * Builds either the 3D Golden Warrior Mask or 3D Articulated CYBER AI MASK.
 */
export function buildThreeMask(mask: MaskDefinition): RiggedMaskInstance {
  const root = new THREE.Group();
  const headGroup = new THREE.Group();
  root.add(headGroup);

  const allMaterials: THREE.Material[] = [];
  const imageMaterials: THREE.MeshBasicMaterial[] = [];
  const isCyberAi = mask.features.silhouette === 'cyber-ai-image';

  const textureUrl =
    mask.textureUrl ||
    (isCyberAi ? './masks/cyber-ai-mask.png' : './masks/golden-warrior-mask.png');
  const tex = getOrLoadMaskTexture(textureUrl);

  const imgMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.03,
    side: THREE.DoubleSide,
    depthWrite: true,
  });
  allMaterials.push(imgMat);
  imageMaterials.push(imgMat);

  let deformableGeo: THREE.BufferGeometry | undefined;
  let basePositions: Float32Array | undefined;
  let uvArray: Float32Array | undefined;
  let cyberLeftShutter: THREE.Group | undefined;
  let cyberRightShutter: THREE.Group | undefined;

  if (isCyberAi) {
    const built = buildCyberAiCurvedGeometry();
    deformableGeo = built.geo;
    basePositions = built.basePositions;
    uvArray = built.uvArray;
    const mesh = new THREE.Mesh(built.geo, imgMat);
    headGroup.add(mesh);

    // Subtle dark cyan-lit mechanical cavity behind lips when mouth opens
    const innerMouthMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#061a30'),
      transparent: true,
      opacity: 0.92,
    });
    allMaterials.push(innerMouthMat);
    const innerMouth = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.34), innerMouthMat);
    innerMouth.position.set(0, built.mouthLocalY - 0.04, 0.32);
    headGroup.add(innerMouth);

    // Cyber eyelid shutters placed right over left/right glowing AI eye sockets (x = ±0.500, y = 0)
    cyberLeftShutter = createCyberEyeShutter(allMaterials);
    cyberLeftShutter.position.set(-0.5, 0.16, 0.24);
    cyberLeftShutter.rotation.y = -0.22;

    cyberRightShutter = createCyberEyeShutter(allMaterials);
    cyberRightShutter.position.set(0.5, 0.16, 0.24);
    cyberRightShutter.rotation.y = 0.22;
    headGroup.add(cyberLeftShutter, cyberRightShutter);
  } else {
    const geo = buildGoldenWarriorCurvedGeometry();
    const maskMesh = new THREE.Mesh(geo, imgMat);
    headGroup.add(maskMesh);
  }

  const emptyPivotL = new THREE.Group();
  const emptyPivotR = new THREE.Group();
  const emptyPupilL = new THREE.Group();
  const emptyPupilR = new THREE.Group();
  const dummyGeo = new THREE.BoxGeometry(0.001, 0.001, 0.001);
  const dummyMat = new THREE.MeshBasicMaterial({ visible: false });
  allMaterials.push(dummyMat);
  const dummyMesh = new THREE.Mesh(dummyGeo, dummyMat);
  const jawGroup = new THREE.Group();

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
    cyberLeftShutter,
    cyberRightShutter,
  };
}

/**
 * Updates the 3D mask rig in real time using MediaPipe face landmarks,
 * accurate eye-line & nose alignment, yaw-compensated scaling, and
 * real-time blink / brow / mouth vertex articulation for CYBER AI MASK.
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

  const isCyberAi = mask.features.silhouette === 'cyber-ai-image';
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
  const trueEyeDist = projEyeDist / Math.max(0.65, Math.cos(face.yaw));

  // Scale slightly wider (1.08) for full-face Cyber AI helmet so temples & jaw enclose face completely
  const fitFactor = isCyberAi ? 1.08 : 1.04;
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

  // ================= CYBER AI BLINK, BROW & MOUTH ARTICULATION =================
  if (isCyberAi && rig.deformableGeo && rig.basePositions && rig.uvArray) {
    const visualLeftOpen = mirrored ? face.rightEyeOpen : face.leftEyeOpen;
    const visualRightOpen = mirrored ? face.leftEyeOpen : face.rightEyeOpen;
    const eyeAmt = custom.eyeIntensity;

    const lClosed = Math.max(0, Math.min(1, (1 - visualLeftOpen) * eyeAmt));
    const rClosed = Math.max(0, Math.min(1, (1 - visualRightOpen) * eyeAmt));

    if (rig.cyberLeftShutter) {
      rig.cyberLeftShutter.visible = lClosed > 0.06;
      rig.cyberLeftShutter.scale.y = Math.max(0.01, lClosed);
    }
    if (rig.cyberRightShutter) {
      rig.cyberRightShutter.visible = rClosed > 0.06;
      rig.cyberRightShutter.scale.y = Math.max(0.01, rClosed);
    }

    const posAttr = rig.deformableGeo.attributes.position;
    const posArr = posAttr.array as Float32Array;
    const base = rig.basePositions;
    const uvs = rig.uvArray;

    const browL = (mirrored ? face.browRaiseRight : face.browRaiseLeft) * 0.065 - face.browFurrow * 0.045;
    const browR = (mirrored ? face.browRaiseLeft : face.browRaiseRight) * 0.065 - face.browFurrow * 0.045;
    const jawDrop = Math.min(1.1, face.jawOpen * custom.mouthIntensity) * 0.24;
    const smileW = face.smile * custom.mouthIntensity * 0.045;

    const count = posAttr.count;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const u = uvs[i * 2];
      const v = uvs[i * 2 + 1];

      let bx = base[idx];
      let by = base[idx + 1];
      let bz = base[idx + 2];

      // Eyebrow raise / furrow wave above eye sockets (v around 0.65..0.80)
      if (v > 0.62 && v < 0.84) {
        const bWeight = Math.sin(((v - 0.62) / 0.22) * Math.PI);
        const browShift = u < 0.5 ? browL : browR;
        by += browShift * bWeight;
      }

      // Lower lip & chin articulation when user opens/closes mouth
      if (v < CYBER_MOUTH_V && Math.abs(u - 0.5) < 0.34) {
        const uxW = 1 - Math.abs(u - 0.5) / 0.34;
        const vyW = Math.min(1, (CYBER_MOUTH_V - v) / 0.09) * Math.min(1, v / 0.06 + 0.35);
        const mWeight = uxW * vyW;
        by -= jawDrop * mWeight;
        bz -= jawDrop * 0.25 * mWeight;
      }

      // Subtle cheek & lip corner spread on smile
      if (v > 0.14 && v < 0.34 && Math.abs(u - 0.5) > 0.06 && Math.abs(u - 0.5) < 0.3) {
        const dir = u < 0.5 ? -1 : 1;
        bx += dir * smileW * (1 - Math.abs(v - CYBER_MOUTH_V) / 0.12);
      }

      posArr[idx] = bx;
      posArr[idx + 1] = by;
      posArr[idx + 2] = bz;
    }
    posAttr.needsUpdate = true;
  }

  // Color / Brightness / Opacity customization preserving original neon & metallic look
  const tint = new THREE.Color(custom.tintColor || '#ffffff');
  const isNeutralTint = custom.tintColor.toLowerCase() === '#ffffff';
  const colorOut = new THREE.Color('#ffffff');
  if (!isNeutralTint) colorOut.lerp(tint, 0.5);
  colorOut.multiplyScalar(custom.brightness);

  for (const mat of rig.imageMaterials ?? []) {
    mat.opacity = custom.opacity;
    mat.color.copy(colorOut);
  }
}
