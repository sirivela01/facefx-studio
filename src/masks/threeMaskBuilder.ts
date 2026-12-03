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
}

const IMAGE_ASPECT = 806 / 875; // golden-warrior-mask.png exact pixel aspect
const EYE_SPAN_NORM = 0.7245657 - 0.2698511; // 0.4547146 exact normalized eye cutout span
const EYE_Y_FROM_TOP = 0.4165714;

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

// Preload Golden Warrior Mask texture immediately so live tracking shows zero pop-in delay
if (typeof window !== 'undefined') {
  getOrLoadMaskTexture('./masks/golden-warrior-mask.png');
}

/**
 * Sculpts a 64x56 UV-exact anatomical 3D relief surface matching the exact proportions
 * and contours of the Golden Warrior Mask (eye openings centered on y=0, x=±0.5).
 */
function buildGoldenWarriorCurvedGeometry(): THREE.BufferGeometry {
  const W = 1.0 / EYE_SPAN_NORM; // ~2.1992 => left/right eye holes sit at exact x = ±0.500
  const H = W / IMAGE_ASPECT; // ~2.3875 => preserves original image proportions 1:1
  const shiftY = (EYE_Y_FROM_TOP - 0.5) * H; // puts eye cutout centers at local y = 0

  const geo = new THREE.PlaneGeometry(W, H, 64, 56);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = uv.getX(i); // 0..1 left to right
    const v = uv.getY(i); // 0..1 bottom to top

    const ux = (u - 0.5) * 2.0; // -1..+1 across mask width

    // 1. Cylindrical cranial/cheek wrap so sides hug face temples smoothly during yaw turns
    let z = 0.34 - 0.54 * (ux * ux);

    // 2. Gentle forehead crown arch at top
    if (v > 0.62) {
      const topT = (v - 0.62) / 0.38;
      z -= 0.14 * topT * topT;
    }

    // 3. Sculpted central nose guard bridge & raised central brow crest relief
    const noseV = 1.0 - 0.537; // ~0.463 from bottom
    const noseRidge = Math.exp(-Math.pow((u - 0.5) / 0.085, 2) - Math.pow((v - noseV) / 0.14, 2));
    z += noseRidge * 0.15;

    // 4. Subtle cheekbone armor bevel curvature
    const cheekWave =
      Math.exp(-Math.pow((Math.abs(u - 0.5) - 0.28) / 0.14, 2) - Math.pow((v - 0.24) / 0.18, 2));
    z += cheekWave * 0.045;

    pos.setXYZ(i, x, y + shiftY, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the rigged 3D Golden Warrior Mask preserving 100% of its exact PNG texture & metallic finish.
 */
export function buildThreeMask(mask: MaskDefinition): RiggedMaskInstance {
  const root = new THREE.Group();
  const headGroup = new THREE.Group();
  root.add(headGroup);

  const textureUrl = mask.textureUrl || './masks/golden-warrior-mask.png';
  const tex = getOrLoadMaskTexture(textureUrl);

  const imgMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.03,
    side: THREE.DoubleSide,
    depthWrite: true,
  });

  const geo = buildGoldenWarriorCurvedGeometry();
  const maskMesh = new THREE.Mesh(geo, imgMat);
  headGroup.add(maskMesh);

  const emptyPivotL = new THREE.Group();
  const emptyPivotR = new THREE.Group();
  const emptyPupilL = new THREE.Group();
  const emptyPupilR = new THREE.Group();
  const dummyGeo = new THREE.BoxGeometry(0.001, 0.001, 0.001);
  const dummyMat = new THREE.MeshBasicMaterial({ visible: false });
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
    allMaterials: [imgMat, dummyMat],
    basePrimaryColor: new THREE.Color('#ffffff'),
    baseEyeGlowColor: new THREE.Color('#f59e0b'),
    imageMaterials: [imgMat],
  };
}

/**
 * Updates the 3D Golden Warrior Mask in real time using MediaPipe eye & head-pose tracking,
 * locking eye openings directly over the user's real eyes with zero distortion or drift.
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

  const aspect = viewportW / Math.max(1, viewportH);
  const frustumH = 4.0;
  const frustumW = frustumH * aspect;

  // Anchor precisely to detected eye-line midpoint so eye holes track user eyes directly
  const anchorX = face.eyeMidX ?? face.centerX;
  const anchorY = face.eyeMidY ?? face.centerY;
  const normX = mirrored ? 1 - anchorX : anchorX;
  const normY = anchorY;

  const align = mask.alignment;
  const worldX = (normX - 0.5) * frustumW + (custom.offsetX + align.offsetX) * frustumW * 0.4;
  const worldY = (0.5 - normY) * frustumH - (custom.offsetY - align.offsetY) * frustumH * 0.4;

  rig.root.position.set(worldX, worldY, align.offsetZ);

  // Aspect-corrected inter-ocular scale + yaw foreshortening compensation
  const worldEyeDx = (face.eyeSpanX ?? face.faceScale) * frustumW;
  const worldEyeDy = (face.eyeSpanY ?? 0) * frustumH;
  const projEyeDist = Math.hypot(worldEyeDx, worldEyeDy);
  const trueEyeDist = projEyeDist / Math.max(0.65, Math.cos(face.yaw));

  // Mesh eye cutout spacing is 1.000 at scale=1.0 -> 1.04 provides natural rim framing around both eyes
  const baseScale = Math.max(0.28, trueEyeDist * 1.04 * align.scaleMultiplier) * custom.size;
  rig.root.scale.setScalar(baseScale);

  const yawSign = mirrored ? 1 : -1;
  const rollSign = mirrored ? 1 : -1;
  const customRollRad = (custom.rotation * Math.PI) / 180;
  rig.headGroup.rotation.set(
    face.pitch * 0.85,
    face.yaw * 0.92 * yawSign,
    face.roll * rollSign + customRollRad
  );

  // Preserve original gold & bronze tones with optional brightness/tint customization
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
