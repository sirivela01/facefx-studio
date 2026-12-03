import * as THREE from 'three';
import { MaskCustomization, MaskDefinition } from '@/types/studio';
import { SmoothedExpressionState } from '@/animations/expressionSmoother';
import { getPBRTextureBundle } from '@/masks/pbrTextureFactory';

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
}

function makePhysicalMat(
  color: string,
  opts: {
    metalness?: number;
    roughness?: number;
    clearcoat?: number;
    bumpScale?: number;
    map?: THREE.Texture;
    bumpMap?: THREE.Texture;
    roughnessMap?: THREE.Texture;
    emissive?: string;
    emissiveIntensity?: number;
    opacity?: number;
    side?: THREE.Side;
  } = {}
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: opts.metalness ?? 0.35,
    roughness: opts.roughness ?? 0.4,
    clearcoat: opts.clearcoat ?? 0.2,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.25,
    map: opts.map ?? null,
    bumpMap: opts.bumpMap ?? null,
    bumpScale: opts.bumpScale ?? 0.03,
    roughnessMap: opts.roughnessMap ?? null,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: true,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
}

function curveGeometryToFace(geo: THREE.BufferGeometry, curveStrengthX = 0.38, curveStrengthY = 0.1) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * curveStrengthX - y * y * curveStrengthY);
  }
  geo.computeVertexNormals();
}

/**
 * Sculpts a high-resolution anatomical wearable helmet/mask shell contoured to
 * cranial, orbital, brow, nose bridge, cheekbone, and jawline proportions.
 */
function buildAnatomicalShellGeometry(
  mask: MaskDefinition,
  overrideThetaStart?: number,
  overrideThetaLen?: number
): THREE.BufferGeometry {
  const f = mask.features;
  const isLowerOnly =
    f.silhouette === 'ninja-hood' ||
    f.silhouette === 'cyber-half' ||
    f.silhouette === 'cool-bandana' ||
    f.silhouette === 'king-royal';

  const thetaStart = overrideThetaStart ?? (isLowerOnly ? Math.PI * 0.45 : Math.PI * 0.08);
  const thetaLen = overrideThetaLen ?? (isLowerOnly ? Math.PI * 0.44 : Math.PI * 0.84);

  const geo = new THREE.SphereGeometry(1.0, 56, 44, -Math.PI * 0.08, Math.PI * 1.16, thetaStart, thetaLen);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    if (y < -0.05) {
      const jawT = Math.min(1, (-0.05 - y) / 0.9);
      x *= 1 - jawT * 0.28;
      z *= 1 - jawT * 0.12;
      y -= jawT * 0.12;
    }

    x *= 1.02;
    y *= 1.24;
    z *= 0.88;

    if (z > 0.05) {
      const eyeDist = Math.min(Math.hypot(x + 0.34, y - 0.16), Math.hypot(x - 0.34, y - 0.16));
      if (eyeDist < 0.28 && !isLowerOnly) {
        const dent = Math.cos((eyeDist / 0.28) * (Math.PI / 2)) * 0.14;
        z -= dent;
      }

      if (y > 0.22 && y < 0.44 && Math.abs(x) < 0.65 && !isLowerOnly) {
        const browFactor = Math.sin(((y - 0.22) / 0.22) * Math.PI) * (1 - Math.abs(x) / 0.65);
        z += browFactor * 0.12;
      }

      if (Math.abs(x) < 0.22 && y > -0.22 && y < 0.26) {
        const nx = 1 - Math.abs(x) / 0.22;
        const ny = y > -0.1 ? 1 - Math.abs(y - 0.02) / 0.24 : 0.5;
        const nosePush = f.hasSnout ? 0.32 : 0.18;
        z += nx * Math.max(0, ny) * nosePush;
      }

      const cheekDist = Math.min(Math.hypot(x + 0.52, y + 0.04), Math.hypot(x - 0.52, y + 0.04));
      if (cheekDist < 0.32) {
        z += (1 - cheekDist / 0.32) * 0.08;
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds Venetian / King sculpted domino upper mask with real open eye cutouts so
 * the user's real eyes show cleanly through on live camera.
 */
function buildVenetianDominoMask(
  isRoyal: boolean,
  primaryMat: THREE.Material,
  goldMat: THREE.Material
): THREE.Group {
  const grp = new THREE.Group();

  const outer = new THREE.Shape();
  outer.moveTo(-0.78, 0.04);
  outer.quadraticCurveTo(-0.74, 0.44, -0.34, 0.48);
  outer.quadraticCurveTo(0, 0.58, 0.34, 0.48);
  outer.quadraticCurveTo(0.74, 0.44, 0.78, 0.04);
  outer.quadraticCurveTo(0.68, -0.18, 0.3, -0.14);
  outer.quadraticCurveTo(0, -0.28, -0.3, -0.14);
  outer.quadraticCurveTo(-0.68, -0.18, -0.78, 0.04);

  [-1, 1].forEach((dir) => {
    const hole = new THREE.Path();
    hole.moveTo(dir * 0.14, 0.12);
    hole.quadraticCurveTo(dir * 0.34, 0.29, dir * 0.56, 0.15);
    hole.quadraticCurveTo(dir * 0.35, -0.02, dir * 0.14, 0.12);
    outer.holes.push(hole);
  });

  const maskGeo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 3,
  });
  curveGeometryToFace(maskGeo, 0.52, 0.08);
  const mesh = new THREE.Mesh(maskGeo, primaryMat);
  mesh.position.set(0, 0.05, 0.88);
  grp.add(mesh);

  // Sculpted forehead crown crest filigree + eye bezel trims
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 1), goldMat);
  crest.scale.set(0.9, 1.55, 0.5);
  crest.position.set(0, 0.46, 0.92);
  grp.add(crest);

  if (isRoyal) {
    [-1, 1].forEach((dir) => {
      const eyeTrim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 10, 24), goldMat);
      eyeTrim.scale.set(1.08, 0.68, 0.6);
      eyeTrim.position.set(dir * 0.35, 0.17, 0.85);
      eyeTrim.rotation.y = dir * 0.24;
      grp.add(eyeTrim);
    });

    // Delicate layered white temple feather plumes on viewer-left side (-X)
    const featherMat = primaryMat;
    for (let fIdx = 0; fIdx < 4; fIdx++) {
      const fGeo = new THREE.ConeGeometry(0.11, 0.82 - fIdx * 0.1, 8);
      fGeo.scale(0.85, 1, 0.18);
      const feather = new THREE.Mesh(fGeo, featherMat);
      feather.position.set(-0.78 - fIdx * 0.04, 0.42 + fIdx * 0.09, 0.52 - fIdx * 0.05);
      feather.rotation.z = 0.48 + fIdx * 0.14;
      feather.rotation.y = -0.3;
      grp.add(feather);
    }
  }

  return grp;
}

/**
 * Builds royal jeweled gold crown with pointed peaks, ruby & emerald gems.
 */
function buildRoyalCrown(goldMat: THREE.Material, allMats: THREE.Material[]): THREE.Group {
  const crown = new THREE.Group();
  const baseBand = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.78, 0.18, 32, 1, true), goldMat);
  crown.add(baseBand);

  const rubyMat = makePhysicalMat('#dc2626', { metalness: 0.2, roughness: 0.08, clearcoat: 1, emissive: '#991b1b', emissiveIntensity: 0.4 });
  const emeraldMat = makePhysicalMat('#10b981', { metalness: 0.2, roughness: 0.08, clearcoat: 1, emissive: '#065f46', emissiveIntensity: 0.35 });
  allMats.push(rubyMat, emeraldMat);

  const numPeaks = 8;
  for (let i = 0; i < numPeaks; i++) {
    const ang = (i / numPeaks) * Math.PI * 2;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.44, 6), goldMat);
    peak.position.set(Math.sin(ang) * 0.8, 0.28, Math.cos(ang) * 0.78);
    peak.rotation.x = Math.cos(ang) * 0.14;
    peak.rotation.z = -Math.sin(ang) * 0.14;
    crown.add(peak);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), goldMat);
    orb.position.set(Math.sin(ang) * 0.83, 0.51, Math.cos(ang) * 0.81);
    crown.add(orb);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), i % 2 === 0 ? rubyMat : emeraldMat);
    gem.position.set(Math.sin(ang) * 0.81, 0.01, Math.cos(ang) * 0.8);
    crown.add(gem);
  }

  crown.position.set(0, 0.96, 0.04);
  crown.rotation.x = 0.08;
  return crown;
}

/**
 * Builds dark hooded fabric frame overarching forehead and sides (Ninja & Mystery).
 */
function buildStealthHood(hoodMat: THREE.Material): THREE.Group {
  const hood = new THREE.Group();
  const topArch = new THREE.Mesh(
    new THREE.SphereGeometry(1.16, 36, 24, -Math.PI * 0.15, Math.PI * 1.3, 0, Math.PI * 0.54),
    hoodMat
  );
  topArch.scale.set(1.06, 1.28, 1.02);
  topArch.position.set(0, 0.14, -0.08);
  hood.add(topArch);

  [-1, 1].forEach((dir) => {
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.45, 14), hoodMat);
    drape.scale.set(0.65, 1, 1.15);
    drape.position.set(dir * 0.95, -0.08, 0.14);
    drape.rotation.z = dir * 0.12;
    hood.add(drape);
  });

  return hood;
}

/**
 * Builds Spider-Man expressive shutter lens or glowing neon X-eye rig.
 */
function buildMaskEyeRig(
  side: -1 | 1,
  mask: MaskDefinition,
  emissiveMats: THREE.MeshStandardMaterial[],
  allMats: THREE.Material[]
) {
  const f = mask.features;
  const pivot = new THREE.Group();
  const pupilGroup = new THREE.Group();
  const dummyGeo = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const dummyMat = new THREE.MeshBasicMaterial({ visible: false });
  allMats.push(dummyMat);
  const upperLid = new THREE.Mesh(dummyGeo, dummyMat);
  const lowerLid = new THREE.Mesh(dummyGeo, dummyMat);

  // Open-eye cutout masks keep the center unobstructed so user's real eyes remain live!
  if (f.openEyes) {
    if (f.silhouette === 'cyber-half') {
      const glowFrameMat = makePhysicalMat(f.accentColor, {
        emissive: f.glowColor,
        emissiveIntensity: 1.45,
        roughness: 0.15,
      });
      emissiveMats.push(glowFrameMat);
      allMats.push(glowFrameMat);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 10, 24), glowFrameMat);
      rim.scale.set(1.2, 0.68, 0.6);
      pivot.add(rim);
    } else if (f.silhouette === 'cool-bandana') {
      const lensMat = makePhysicalMat('#09090d', {
        metalness: 0.6,
        roughness: 0.06,
        clearcoat: 1.0,
        opacity: 0.92,
      });
      const frameMat = makePhysicalMat('#d4af37', {
        metalness: 0.92,
        roughness: 0.18,
      });
      allMats.push(lensMat, frameMat);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), lensMat);
      lens.scale.set(1.18, 0.88, 1);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 10, 28), frameMat);
      rim.scale.set(1.18, 0.88, 0.5);
      pivot.add(lens, rim);
    }
    pivot.add(pupilGroup, upperLid, lowerLid);
    return { pivot, pupilGroup, upperLid, lowerLid };
  }

  // Glowing Neon X-Eyes (LED Mask & Mystery Mask)
  if (f.silhouette === 'led-purge' || f.silhouette === 'mystery-hood') {
    const xMat = makePhysicalMat(f.eyeColor, {
      emissive: f.glowColor,
      emissiveIntensity: 1.8,
      roughness: 0.1,
    });
    emissiveMats.push(xMat);
    allMats.push(xMat);

    const barGeo = new THREE.BoxGeometry(0.32, 0.042, 0.04);
    const bar1 = new THREE.Mesh(barGeo, xMat);
    bar1.rotation.z = Math.PI * 0.25;
    const bar2 = new THREE.Mesh(barGeo, xMat);
    bar2.rotation.z = -Math.PI * 0.25;
    pivot.add(bar1, bar2, pupilGroup, upperLid, lowerLid);
    return { pivot, pupilGroup, upperLid, lowerLid };
  }

  // Spider-Man Expressive Lenses
  if (mask.eyeAnimation.mode === 'spider-lens') {
    const frameShape = new THREE.Shape();
    frameShape.moveTo(-0.22 * side, -0.04);
    frameShape.quadraticCurveTo(-0.08 * side, 0.17, 0.23 * side, 0.16);
    frameShape.quadraticCurveTo(0.18 * side, -0.12, -0.06 * side, -0.13);
    frameShape.quadraticCurveTo(-0.18 * side, -0.12, -0.22 * side, -0.04);

    const bezelGeo = new THREE.ExtrudeGeometry(frameShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.02,
      bevelSegments: 3,
    });
    const bezelMat = makePhysicalMat('#09090d', { metalness: 0.4, roughness: 0.28, clearcoat: 0.5 });
    allMats.push(bezelMat);
    const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
    bezelMesh.position.z = -0.02;
    pivot.add(bezelMesh);

    const lensGeo = new THREE.ExtrudeGeometry(frameShape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    lensGeo.scale(0.8, 0.78, 1);
    const lensMat = makePhysicalMat(f.eyeColor, {
      metalness: 0.06,
      roughness: 0.2,
      clearcoat: 0.85,
      emissive: f.glowColor,
      emissiveIntensity: 0.25,
    });
    emissiveMats.push(lensMat);
    allMats.push(lensMat);
    const lensMesh = new THREE.Mesh(lensGeo, lensMat);
    lensMesh.position.z = 0.015;
    pivot.add(lensMesh);

    const lidMat = makePhysicalMat('#0b0b10', { roughness: 0.35 });
    allMats.push(lidMat);
    const lidGeo = new THREE.BoxGeometry(0.48, 0.16, 0.06);
    const sUpper = new THREE.Mesh(lidGeo, lidMat);
    sUpper.position.set(0, 0.14, 0.04);
    sUpper.scale.y = 0.02;
    const sLower = new THREE.Mesh(lidGeo, lidMat);
    sLower.position.set(0, -0.12, 0.04);
    sLower.scale.y = 0.02;
    pivot.add(pupilGroup, sUpper, sLower);
    return { pivot, pupilGroup, upperLid: sUpper, lowerLid: sLower };
  }

  // Realistic Orbital Eyes (Lion, Fox, Skull, Demon, Anonymous, Joker)
  const radius = f.silhouette === 'fox-kitsune' || f.silhouette === 'joker-clown' ? 0.17 : 0.18;
  const isDarkSocket = f.silhouette === 'skull-cranium' || f.silhouette === 'fox-kitsune' || f.silhouette === 'anonymous-guy';
  const scleraMat = makePhysicalMat(isDarkSocket ? '#09090d' : '#f1f5f9', {
    roughness: 0.18,
    clearcoat: 0.9,
  });
  allMats.push(scleraMat);
  const scleraGeo = new THREE.SphereGeometry(radius, 24, 20);
  scleraGeo.scale(1.12, isDarkSocket ? 0.65 : 0.88, 0.6);
  pivot.add(new THREE.Mesh(scleraGeo, scleraMat));

  pupilGroup.position.z = radius * 0.56;
  const irisMat = makePhysicalMat(f.eyeColor, {
    roughness: 0.15,
    clearcoat: 1.0,
    emissive: f.glowColor,
    emissiveIntensity: mask.eyeAnimation.glowResponsive ? 1.15 : 0.35,
  });
  emissiveMats.push(irisMat);
  allMats.push(irisMat);

  const irisGeo = new THREE.SphereGeometry(radius * 0.56, 20, 20);
  irisGeo.scale(1, 1, 0.28);
  pupilGroup.add(new THREE.Mesh(irisGeo, irisMat));

  const pupilMat = makePhysicalMat('#040407', { roughness: 0.1, clearcoat: 1 });
  allMats.push(pupilMat);
  const isPredator = mask.eyeAnimation.mode === 'predator-slit';
  const pGeo = isPredator ? new THREE.BoxGeometry(radius * 0.16, radius * 0.72, 0.03) : new THREE.SphereGeometry(radius * 0.3, 14, 14);
  if (!isPredator) pGeo.scale(1, 1, 0.3);
  const pCore = new THREE.Mesh(pGeo, pupilMat);
  pCore.position.z = 0.024;
  pupilGroup.add(pCore);
  pivot.add(pupilGroup);

  const lidMat = makePhysicalMat(f.primaryColor, { metalness: f.metalness, roughness: f.roughness });
  allMats.push(lidMat);
  const uGeo = new THREE.SphereGeometry(radius * 1.18, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
  uGeo.scale(1.14, 1.1, 0.65);
  const oUpper = new THREE.Mesh(uGeo, lidMat);
  oUpper.position.z = 0.015;
  oUpper.rotation.x = -1.2;

  const lGeo = new THREE.SphereGeometry(radius * 1.16, 20, 14, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  lGeo.scale(1.14, 1.08, 0.64);
  const oLower = new THREE.Mesh(lGeo, lidMat);
  oLower.position.z = 0.015;
  oLower.rotation.x = 1.08;
  pivot.add(oUpper, oLower);

  return { pivot, pupilGroup, upperLid: oUpper, lowerLid: oLower };
}

/**
 * Builds the 3D rigged mask mesh for any of the 16 masks in MASK_CATALOG.
 */
export function buildThreeMask(mask: MaskDefinition): RiggedMaskInstance {
  const f = mask.features;
  const root = new THREE.Group();
  const headGroup = new THREE.Group();
  root.add(headGroup);

  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const tintableMaterials: THREE.MeshStandardMaterial[] = [];
  const allMaterials: THREE.Material[] = [];

  const pbr = getPBRTextureBundle(f.textureKind, f.primaryColor, f.secondaryColor, f.accentColor);

  const primaryMat = makePhysicalMat(f.primaryColor, {
    metalness: f.metalness,
    roughness: f.roughness,
    clearcoat: f.clearcoat,
    bumpScale: f.bumpScale,
    map: pbr.map,
    bumpMap: pbr.bumpMap,
    roughnessMap: pbr.roughnessMap,
    opacity: f.silhouette === 'shiva-divine' ? 0.52 : f.silhouette === 'joker-clown' ? 0.88 : 1.0,
  });
  const secondaryMat = makePhysicalMat(f.secondaryColor, {
    metalness: Math.min(0.95, f.metalness + 0.1),
    roughness: Math.max(0.14, f.roughness - 0.06),
    clearcoat: f.clearcoat,
    bumpScale: f.bumpScale * 0.7,
    bumpMap: pbr.bumpMap,
  });
  const accentMat = makePhysicalMat(f.accentColor, {
    metalness: Math.min(0.95, f.metalness + 0.2),
    roughness: 0.24,
    clearcoat: 0.5,
  });
  const glowMat = makePhysicalMat(f.accentColor, {
    metalness: 0.25,
    roughness: 0.18,
    emissive: f.glowColor,
    emissiveIntensity: 1.3,
  });

  tintableMaterials.push(primaryMat);
  emissiveMaterials.push(glowMat);
  allMaterials.push(primaryMat, secondaryMat, accentMat, glowMat);

  // 1. Primary Shell Construction (Skipped for open-face Warrior/Royal where custom sculpted half-masks apply)
  const skipBaseShell = f.silhouette === 'warrior-helm' || f.silhouette === 'royal-venetian';
  if (!skipBaseShell) {
    const shellMat = f.silhouette === 'king-royal' ? secondaryMat : primaryMat;
    const shellGeo = buildAnatomicalShellGeometry(mask);
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    shellMesh.position.set(0, 0.02, 0);
    headGroup.add(shellMesh);
  }

  // 2. Bespoke 3D Features per Mask
  if (f.silhouette === 'king-royal') {
    const goldMat = makePhysicalMat('#eab308', {
      metalness: 0.92,
      roughness: 0.18,
      clearcoat: 0.85,
      map: pbr.map,
      bumpMap: pbr.bumpMap,
    });
    allMaterials.push(goldMat);
    headGroup.add(buildVenetianDominoMask(false, goldMat, goldMat));
    headGroup.add(buildRoyalCrown(goldMat, allMaterials));
  } else if (f.silhouette === 'royal-venetian') {
    const goldMat = makePhysicalMat('#d4af37', { metalness: 0.92, roughness: 0.18, clearcoat: 0.85 });
    allMaterials.push(goldMat);
    headGroup.add(buildVenetianDominoMask(true, primaryMat, goldMat));
  } else if (f.silhouette === 'ninja-hood') {
    headGroup.add(buildStealthHood(primaryMat));
  } else if (f.silhouette === 'mystery-hood') {
    const hoodMat = makePhysicalMat('#111827', { metalness: 0.15, roughness: 0.78 });
    allMaterials.push(hoodMat);
    headGroup.add(buildStealthHood(hoodMat));
    // Glowing purple jagged neon grin
    for (let z = -3; z <= 3; z++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.04), glowMat);
      seg.position.set(z * 0.095, -0.34 + Math.abs(z) * 0.028, 0.82 - Math.abs(z) * 0.04);
      seg.rotation.z = (z % 2 === 0 ? 1 : -1) * 0.45;
      headGroup.add(seg);
    }
  } else if (f.silhouette === 'cyber-half') {
    // 6 bright cyan glowing angled neon respirator fins on lower mask
    [-1, 1].forEach((dir) => {
      for (let r = 0; r < 3; r++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.34 - r * 0.05, 0.06), glowMat);
        rib.position.set(dir * (0.12 + r * 0.14), -0.32 + r * 0.03, 0.84 - r * 0.06);
        rib.rotation.z = dir * -0.18;
        headGroup.add(rib);
      }
    });
  } else if (f.silhouette === 'cool-bandana') {
    // Gold nose bridge connecting aviator sunglasses
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.04), secondaryMat);
    bridge.position.set(0, 0.22, 0.86);
    const browBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.04), secondaryMat);
    browBar.position.set(0, 0.3, 0.86);
    headGroup.add(bridge, browBar);
  } else if (f.silhouette === 'led-purge') {
    // Glowing cyan stitched smile
    for (let s = -3; s <= 3; s++) {
      const stitch = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.04), glowMat);
      stitch.position.set(s * 0.1, -0.36 + Math.abs(s) * 0.025, 0.82 - Math.abs(s) * 0.045);
      stitch.rotation.z = s * 0.08;
      headGroup.add(stitch);
    }
    const mouthArc = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 8, 24, Math.PI * 0.72), glowMat);
    mouthArc.position.set(0, -0.12, 0.74);
    mouthArc.rotation.z = Math.PI * 1.14;
    headGroup.add(mouthArc);
  } else if (f.silhouette === 'shiva-divine') {
    // Three sacred white Tripundra stripes on forehead + red center tilak
    const whiteMat = makePhysicalMat('#ffffff', { roughness: 0.5, emissive: '#e2e8f0', emissiveIntensity: 0.25 });
    const tilakMat = makePhysicalMat('#dc2626', { roughness: 0.3, emissive: '#b91c1c', emissiveIntensity: 0.3 });
    const moonMat = makePhysicalMat('#fbbf24', { metalness: 0.7, roughness: 0.18, emissive: '#f59e0b', emissiveIntensity: 0.6 });
    allMaterials.push(whiteMat, tilakMat, moonMat);

    for (let s = 0; s < 3; s++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.036, 0.05), whiteMat);
      curveGeometryToFace(bar.geometry, 0.45, 0);
      bar.position.set(0, 0.54 + s * 0.075, 0.76 - s * 0.03);
      headGroup.add(bar);
    }
    const tilak = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), tilakMat);
    tilak.scale.set(0.8, 1.3, 0.5);
    tilak.position.set(0, 0.61, 0.8);
    headGroup.add(tilak);

    // Radiant golden crescent moon on upper temple
    const moon = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 12, 28, Math.PI * 1.25), moonMat);
    moon.position.set(-0.74, 0.92, 0.18);
    moon.rotation.z = 0.65;
    headGroup.add(moon);

    // Ornate golden circular kundal earrings
    [-1, 1].forEach((dir) => {
      const kundal = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.032, 10, 24), moonMat);
      kundal.position.set(dir * 0.98, -0.22, 0.05);
      kundal.rotation.y = Math.PI * 0.35 * dir;
      headGroup.add(kundal);
    });
  } else if (f.silhouette === 'warrior-helm') {
    // Bronze engraved browplate + nose guard + sculpted gladiator cheekplates (open eyes & mouth)
    const browShape = new THREE.Shape();
    browShape.moveTo(-0.82, 0.34);
    browShape.quadraticCurveTo(-0.35, 0.58, 0, 0.68);
    browShape.quadraticCurveTo(0.35, 0.58, 0.82, 0.34);
    browShape.lineTo(0.76, 0.22);
    browShape.quadraticCurveTo(0.36, 0.34, 0.1, 0.26);
    browShape.lineTo(0.07, -0.18);
    browShape.lineTo(-0.07, -0.18);
    browShape.lineTo(-0.1, 0.26);
    browShape.quadraticCurveTo(-0.36, 0.34, -0.76, 0.22);
    browShape.closePath();

    const browGeo = new THREE.ExtrudeGeometry(browShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
    });
    curveGeometryToFace(browGeo, 0.45, 0.06);
    const browMesh = new THREE.Mesh(browGeo, primaryMat);
    browMesh.position.set(0, 0.08, 0.86);
    headGroup.add(browMesh);

    [-1, 1].forEach((dir) => {
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(dir * 0.3, -0.02);
      cheekShape.lineTo(dir * 0.78, 0.08);
      cheekShape.lineTo(dir * 0.72, -0.62);
      cheekShape.lineTo(dir * 0.34, -0.92);
      cheekShape.lineTo(dir * 0.22, -0.66);
      cheekShape.closePath();

      const cGeo = new THREE.ExtrudeGeometry(cheekShape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.015,
        bevelSegments: 2,
      });
      curveGeometryToFace(cGeo, 0.48, 0.05);
      const cheek = new THREE.Mesh(cGeo, primaryMat);
      cheek.position.set(0, 0.02, 0.84);
      headGroup.add(cheek);
    });
  } else if (f.silhouette === 'anonymous-guy') {
    // Sleek black handlebar mustache + pointed goatee
    [-1, 1].forEach((dir) => {
      const stache = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 8, 16, Math.PI * 0.8), accentMat);
      stache.position.set(dir * 0.16, -0.24, 0.82);
      stache.rotation.z = dir > 0 ? Math.PI * 1.15 : Math.PI * 1.05;
      headGroup.add(stache);
    });
    const goatee = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), accentMat);
    goatee.scale.set(1, 1, 0.4);
    goatee.rotation.x = Math.PI;
    goatee.position.set(0, -0.78, 0.76);
    headGroup.add(goatee);
  } else if (f.silhouette === 'joker-clown') {
    // Blue eye makeup diamonds, red nose bulb, forehead diamond, crimson smile
    const blueMat = secondaryMat;
    const redMat = accentMat;
    [-1, 1].forEach((dir) => {
      const topTri = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 4), blueMat);
      topTri.scale.set(1, 1, 0.25);
      topTri.position.set(dir * 0.35, 0.36, 0.82);
      const botTri = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 4), blueMat);
      botTri.scale.set(1, 1, 0.25);
      botTri.rotation.x = Math.PI;
      botTri.position.set(dir * 0.35, -0.02, 0.82);
      headGroup.add(topTri, botTri);
    });
    const redNose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 14), redMat);
    redNose.position.set(0, -0.08, 0.98);
    const fDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), redMat);
    fDiamond.scale.set(0.8, 1.3, 0.3);
    fDiamond.position.set(0, 0.66, 0.8);
    const jokerSmile = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.048, 10, 24, Math.PI * 0.85), redMat);
    jokerSmile.position.set(0, -0.26, 0.74);
    jokerSmile.rotation.z = Math.PI * 1.08;
    headGroup.add(redNose, fDiamond, jokerSmile);
  } else if (f.silhouette === 'fox-kitsune') {
    // Hand-painted crimson swirl cheek & brow markings
    [-1, 1].forEach((dir) => {
      const cheekMark = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.026, 8, 18, Math.PI * 0.65), secondaryMat);
      cheekMark.position.set(dir * 0.42, -0.1, 0.76);
      cheekMark.rotation.y = dir * 0.4;
      cheekMark.rotation.z = dir * -0.4;
      const browMark = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.042, 0.04), secondaryMat);
      browMark.position.set(dir * 0.28, 0.46, 0.82);
      browMark.rotation.z = dir * 0.35;
      headGroup.add(cheekMark, browMark);
    });
  } else if (f.silhouette === 'skull-cranium') {
    // Dark recessed nasal cavity + upper row of bone teeth
    const nasalMat = accentMat;
    const nasal = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 4), nasalMat);
    nasal.scale.set(1, 1, 0.4);
    nasal.position.set(0, -0.12, 0.94);
    headGroup.add(nasal);

    const toothMat = makePhysicalMat('#f8fafc', { roughness: 0.25 });
    allMaterials.push(toothMat);
    for (let t = -3; t <= 3; t++) {
      const ang = (t / 3) * 0.55;
      const uTooth = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.1, 0.05), toothMat);
      uTooth.position.set(Math.sin(ang) * 0.28, -0.38, 0.54 + Math.cos(ang) * 0.36);
      uTooth.rotation.y = ang;
      headGroup.add(uTooth);
    }
  }

  // 3. Ears / Mane / Horns
  let leftEar: THREE.Group | undefined;
  let rightEar: THREE.Group | undefined;
  if (f.ears && f.ears !== 'none') {
    leftEar = new THREE.Group();
    rightEar = new THREE.Group();
    if (f.ears === 'lion-mane') {
      const tuftGeo = new THREE.ConeGeometry(0.32, 0.78, 8);
      for (let ring = 0; ring < 2; ring++) {
        const count = ring === 0 ? 18 : 14;
        const r = ring === 0 ? 1.04 : 1.18;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + ring * 0.18;
          const tuft = new THREE.Mesh(tuftGeo, i % 2 === 0 ? primaryMat : accentMat);
          tuft.position.set(Math.cos(ang) * r, Math.sin(ang) * (r * 1.08) + 0.04, -0.1 - ring * 0.14);
          tuft.rotation.z = ang - Math.PI / 2;
          headGroup.add(tuft);
        }
      }
    } else if (f.ears === 'cat-pointed') {
      const earGeo = new THREE.ConeGeometry(0.22, 0.56, 8);
      earGeo.scale(1, 1, 0.55);
      const l = new THREE.Mesh(earGeo, primaryMat);
      const r = new THREE.Mesh(earGeo, primaryMat);
      const innerGeo = new THREE.ConeGeometry(0.12, 0.38, 6);
      innerGeo.scale(1, 1, 0.4);
      const li = new THREE.Mesh(innerGeo, secondaryMat);
      li.position.z = 0.06;
      const ri = new THREE.Mesh(innerGeo, secondaryMat);
      ri.position.z = 0.06;
      leftEar.add(l, li);
      rightEar.add(r, ri);
      leftEar.position.set(-0.58, 0.98, 0.08);
      leftEar.rotation.z = 0.28;
      rightEar.position.set(0.58, 0.98, 0.08);
      rightEar.rotation.z = -0.28;
    } else if (f.ears === 'oni-horns') {
      const hornGeo = new THREE.ConeGeometry(0.14, 0.82, 12);
      const hornMat = makePhysicalMat('#dc2626', { roughness: 0.28, clearcoat: 0.7 });
      allMaterials.push(hornMat);
      const l = new THREE.Mesh(hornGeo, hornMat);
      l.rotation.z = 0.45;
      l.rotation.x = -0.2;
      const r = new THREE.Mesh(hornGeo, hornMat);
      r.rotation.z = -0.45;
      r.rotation.x = -0.2;
      leftEar.add(l);
      rightEar.add(r);
      leftEar.position.set(-0.54, 0.98, 0.16);
      rightEar.position.set(0.54, 0.98, 0.16);
    }
    headGroup.add(leftEar, rightEar);
  }

  // 4. Eye Rigs
  const leftRig = buildMaskEyeRig(-1, mask, emissiveMaterials, allMaterials);
  const rightRig = buildMaskEyeRig(1, mask, emissiveMaterials, allMaterials);
  const eyeX = mask.alignment.eyeSpacing;
  const eyeY = mask.alignment.eyeY;
  const eyeZ = f.silhouette === 'cool-bandana' ? 0.88 : 0.81;
  leftRig.pivot.position.set(-eyeX, eyeY, eyeZ);
  leftRig.pivot.rotation.y = f.silhouette === 'cool-bandana' ? -0.1 : -0.18;
  rightRig.pivot.position.set(eyeX, eyeY, eyeZ);
  rightRig.pivot.rotation.y = f.silhouette === 'cool-bandana' ? 0.1 : 0.18;
  if (f.silhouette === 'spider-cowl') {
    leftRig.pivot.scale.setScalar(1.16);
    rightRig.pivot.scale.setScalar(1.16);
  }
  headGroup.add(leftRig.pivot, rightRig.pivot);

  // 5. Eyebrow Ridges
  const showBrowBar =
    !f.openEyes &&
    f.silhouette !== 'spider-cowl' &&
    f.silhouette !== 'led-purge' &&
    f.silhouette !== 'mystery-hood' &&
    f.silhouette !== 'fox-kitsune';
  const browGeo = new THREE.BoxGeometry(0.36, 0.055, 0.09);
  const leftBrow = new THREE.Mesh(browGeo, accentMat);
  leftBrow.position.set(-eyeX, eyeY + 0.2, 0.83);
  leftBrow.rotation.z = f.silhouette === 'anonymous-guy' ? 0.14 : -0.16;
  leftBrow.visible = showBrowBar;

  const rightBrow = new THREE.Mesh(browGeo, accentMat);
  rightBrow.position.set(eyeX, eyeY + 0.2, 0.83);
  rightBrow.rotation.z = f.silhouette === 'anonymous-guy' ? -0.14 : 0.16;
  rightBrow.visible = showBrowBar;
  headGroup.add(leftBrow, rightBrow);

  // 6. Snout (Lion & Fox)
  if (f.hasSnout) {
    const snoutGeo = new THREE.SphereGeometry(0.28, 22, 18);
    snoutGeo.scale(1.06, 0.68, 1.12);
    const snout = new THREE.Mesh(snoutGeo, f.silhouette === 'fox-kitsune' ? primaryMat : secondaryMat);
    snout.position.set(0, -0.16, 0.84);
    headGroup.add(snout);

    const noseMesh = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), accentMat);
    noseMesh.scale.set(1.25, 0.8, 0.8);
    noseMesh.position.set(0, -0.07, 1.1);
    headGroup.add(noseMesh);
  }

  // 7. Articulated Lower Jaw (Lion, Demon, Skull)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, mask.alignment.jawPivotY, 0.54);

  if (mask.mouthAnimation.mode !== 'none' && !f.openLowerFace) {
    const jawShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 24, 16, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.45),
      f.silhouette === 'lion-head' ? secondaryMat : primaryMat
    );
    jawShell.scale.set(1.0, 0.82, 0.94);
    jawShell.position.set(0, -0.06, 0.12);
    jawGroup.add(jawShell);

    if (f.hasFangs) {
      const fangMat = makePhysicalMat('#f8fafc', { roughness: 0.16, clearcoat: 0.85 });
      allMaterials.push(fangMat);
      const fangGeo = new THREE.ConeGeometry(0.036, 0.15, 8);
      for (let t = -2; t <= 2; t++) {
        const angle = (t / 2) * 0.55;
        const lowerTooth = new THREE.Mesh(fangGeo, fangMat);
        lowerTooth.position.set(Math.sin(angle) * 0.26, 0.04, Math.cos(angle) * 0.36);
        lowerTooth.rotation.x = 0.15;
        jawGroup.add(lowerTooth);
      }
    } else if (f.silhouette === 'skull-cranium') {
      const lToothMat = makePhysicalMat('#f8fafc', { roughness: 0.25 });
      allMaterials.push(lToothMat);
      for (let t = -3; t <= 3; t++) {
        const angle = (t / 3) * 0.55;
        const lTooth = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.09, 0.05), lToothMat);
        lTooth.position.set(Math.sin(angle) * 0.27, 0.02, Math.cos(angle) * 0.35);
        lTooth.rotation.y = angle;
        jawGroup.add(lTooth);
      }
    }
  }
  headGroup.add(jawGroup);

  return {
    root,
    headGroup,
    leftEyePivot: leftRig.pivot,
    rightEyePivot: rightRig.pivot,
    leftPupil: leftRig.pupilGroup,
    rightPupil: rightRig.pupilGroup,
    leftUpperLid: leftRig.upperLid,
    leftLowerLid: leftRig.lowerLid,
    rightUpperLid: rightRig.upperLid,
    rightLowerLid: rightRig.lowerLid,
    leftBrow,
    rightBrow,
    jawGroup,
    leftEar,
    rightEar,
    emissiveMaterials,
    tintableMaterials,
    allMaterials,
    basePrimaryColor: new THREE.Color(f.primaryColor),
    baseEyeGlowColor: new THREE.Color(f.glowColor),
  };
}

/**
 * Optional dark obsidian mannequin bust used ONLY inside gallery thumbnails and 3D modal previews
 * so open-face / half-face masks (King, Ninja, Cyber, Shiva, Warrior, Cool, Royal) read cleanly.
 */
export function buildPreviewMannequinBust(): THREE.Group {
  const bust = new THREE.Group();
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#272734'),
    roughness: 0.72,
    metalness: 0.12,
  });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 24), skinMat);
  head.scale.set(0.98, 1.2, 0.84);
  head.position.set(0, 0.02, -0.02);
  bust.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 0.9, 24), skinMat);
  neck.position.set(0, -1.25, -0.14);
  bust.add(neck);

  // Subtle ambient eye glints behind open mask cutouts in preview
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  [-1, 1].forEach((dir) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), eyeMat);
    e.position.set(dir * 0.34, 0.16, 0.74);
    bust.add(e);
  });

  return bust;
}

/**
 * Updates the 3D mask rig in real time using MediaPipe face landmarks,
 * independent eye blink/wink blendshapes, pupil gaze, brows, mouth, and customization.
 */
export function applyTrackingToThreeMask(
  rig: RiggedMaskInstance,
  mask: MaskDefinition,
  face: SmoothedExpressionState,
  custom: MaskCustomization,
  viewportW: number,
  viewportH: number,
  mirrored: boolean,
  timeSec: number
) {
  rig.root.visible = custom.visible;
  if (!custom.visible) return;

  const aspect = viewportW / Math.max(1, viewportH);
  const frustumH = 4.0;
  const frustumW = frustumH * aspect;

  const normX = mirrored ? 1 - face.centerX : face.centerX;
  const normY = face.centerY;

  const align = mask.alignment;
  const worldX = (normX - 0.5) * frustumW + (custom.offsetX + align.offsetX) * frustumW * 0.4;
  const worldY = (0.5 - normY) * frustumH - (custom.offsetY - align.offsetY) * frustumH * 0.4;

  rig.root.position.set(worldX, worldY, align.offsetZ);

  const baseScale =
    Math.max(0.32, face.faceScale * frustumW * 1.48 * align.scaleMultiplier) * custom.size;
  rig.root.scale.setScalar(baseScale);

  const yawSign = mirrored ? 1 : -1;
  const rollSign = mirrored ? 1 : -1;
  const customRollRad = (custom.rotation * Math.PI) / 180;
  rig.headGroup.rotation.set(
    face.pitch * 0.85,
    face.yaw * 0.92 * yawSign,
    face.roll * rollSign + customRollRad
  );

  // ================= REAL-TIME EYE SYNCHRONIZATION =================
  const f = mask.features;
  const visualLeftOpen = mirrored ? face.rightEyeOpen : face.leftEyeOpen;
  const visualRightOpen = mirrored ? face.leftEyeOpen : face.rightEyeOpen;
  const eyeFactor = custom.eyeIntensity;

  const lClosed = Math.max(0, Math.min(1, (1 - visualLeftOpen) * eyeFactor));
  const rClosed = Math.max(0, Math.min(1, (1 - visualRightOpen) * eyeFactor));

  if (mask.supportsEyeSync && !f.openEyes) {
    if (mask.eyeAnimation.mode === 'spider-lens') {
      rig.leftUpperLid.scale.y = 0.02 + lClosed * 1.15;
      rig.leftLowerLid.scale.y = 0.02 + lClosed * 0.95;
      rig.rightUpperLid.scale.y = 0.02 + rClosed * 1.15;
      rig.rightLowerLid.scale.y = 0.02 + rClosed * 0.95;

      const lScaleY = Math.max(mask.eyeAnimation.blinkScaleY, 1 - lClosed * 0.72 - face.browFurrow * 0.18);
      const rScaleY = Math.max(mask.eyeAnimation.blinkScaleY, 1 - rClosed * 0.72 - face.browFurrow * 0.18);
      rig.leftEyePivot.scale.y = lScaleY;
      rig.rightEyePivot.scale.y = rScaleY;
    } else if (f.silhouette === 'led-purge' || f.silhouette === 'mystery-hood') {
      rig.leftEyePivot.scale.y = Math.max(0.14, 1 - lClosed * 0.82);
      rig.rightEyePivot.scale.y = Math.max(0.14, 1 - rClosed * 0.82);
    } else {
      rig.leftUpperLid.rotation.x = -1.2 + lClosed * 1.15;
      rig.leftLowerLid.rotation.x = 1.08 - lClosed * 0.95;
      rig.rightUpperLid.rotation.x = -1.2 + rClosed * 1.15;
      rig.rightLowerLid.rotation.x = 1.08 - rClosed * 0.95;
    }

    if (mask.eyeAnimation.trackPupil) {
      const px = (mirrored ? -face.pupilX : face.pupilX) * 0.055 * eyeFactor;
      const py = face.pupilY * 0.042 * eyeFactor;
      rig.leftPupil.position.x = px;
      rig.leftPupil.position.y = py;
      rig.rightPupil.position.x = px;
      rig.rightPupil.position.y = py;
    }
  }

  if (mask.supportsBrowSync) {
    const lBrow = mirrored ? face.browRaiseRight : face.browRaiseLeft;
    const rBrow = mirrored ? face.browRaiseLeft : face.browRaiseRight;
    rig.leftBrow.position.y = mask.alignment.eyeY + 0.2 + lBrow * 0.09 - face.browFurrow * 0.05;
    rig.rightBrow.position.y = mask.alignment.eyeY + 0.2 + rBrow * 0.09 - face.browFurrow * 0.05;
  }

  if (mask.supportsMouthSync && mask.mouthAnimation.mode !== 'none') {
    const jawAmt = Math.min(1.15, face.jawOpen * custom.mouthIntensity);
    rig.jawGroup.position.y = mask.alignment.jawPivotY - jawAmt * 0.16;
    rig.jawGroup.rotation.x = jawAmt * mask.mouthAnimation.maxJawAngle;
    const smileW = 1 + face.smile * mask.mouthAnimation.smileSpread * custom.mouthIntensity;
    rig.jawGroup.scale.set(smileW, 1, 1);
  }

  if (rig.leftEar && rig.rightEar) {
    const twitch = Math.sin(timeSec * 2.5) * 0.015;
    rig.leftEar.rotation.x = twitch;
    rig.rightEar.rotation.x = -twitch;
  }

  const tint = new THREE.Color(custom.tintColor || '#ffffff');
  const isNeutralTint = custom.tintColor.toLowerCase() === '#ffffff';

  for (const m of rig.allMaterials) {
    if (m instanceof THREE.MeshStandardMaterial) {
      const baseOp = f.silhouette === 'shiva-divine' ? 0.52 : f.silhouette === 'joker-clown' ? 0.88 : 1.0;
      m.opacity = custom.opacity * baseOp;
    }
  }
  for (const tm of rig.tintableMaterials) {
    const c = rig.basePrimaryColor.clone();
    if (!isNeutralTint) c.lerp(tint, 0.55);
    c.multiplyScalar(custom.brightness);
    tm.color.copy(c);
  }

  const blinkAvg = (lClosed + rClosed) * 0.5;
  const glowPulse = 0.7 + custom.eyeGlow * 0.85 + (mask.eyeAnimation.glowResponsive ? (1 - blinkAvg) * 0.45 : 0);
  for (const em of rig.emissiveMaterials) {
    em.emissiveIntensity = glowPulse * custom.brightness;
  }
}
