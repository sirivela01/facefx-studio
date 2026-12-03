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

/**
 * Sculpts a high-resolution anatomical wearable helmet/mask shell by displacing
 * vertices to match real cranial, orbital socket, brow, nose bridge, cheek & jaw contours.
 */
function buildAnatomicalShellGeometry(mask: MaskDefinition): THREE.BufferGeometry {
  const f = mask.features;
  const isHalfCowl = Boolean(f.hasHalfCowlCutout);
  const isShinobi = f.silhouette === 'shinobi-mask' || f.silhouette === 'oni-half';

  const thetaStart = isHalfCowl ? Math.PI * 0.06 : isShinobi ? Math.PI * 0.44 : Math.PI * 0.08;
  const thetaLen = isHalfCowl ? Math.PI * 0.52 : isShinobi ? Math.PI * 0.44 : Math.PI * 0.84;

  const geo = new THREE.SphereGeometry(1.0, 56, 44, -Math.PI * 0.08, Math.PI * 1.16, thetaStart, thetaLen);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // SphereGeometry with phi in [-0.08π, 1.08π] already faces +Z symmetrically (x ∈ [-1, 1], z > 0 front).
    // Taper jawline naturally below y < -0.05
    if (y < -0.05) {
      const jawT = Math.min(1, (-0.05 - y) / 0.9);
      const jawTaper = f.silhouette === 'iron-helm' || f.silhouette === 'robot-chassis' ? 0.22 : 0.30;
      x *= 1 - jawT * jawTaper;
      z *= 1 - jawT * 0.12;
      y -= jawT * 0.12;
    }

    // Full-face wearable anatomical proportions (covers entire forehead, cheeks, jaw & chin)
    x *= f.silhouette === 'venom-symbiote' ? 1.04 : 1.02;
    y *= 1.24;
    z *= 0.88;

    if (z > 0.05) {
      // Recessed orbital eye sockets around (|x| ~ 0.34, y ~ 0.16)
      const eyeDistL = Math.hypot(x + 0.34, y - 0.16);
      const eyeDistR = Math.hypot(x - 0.34, y - 0.16);
      const eyeDist = Math.min(eyeDistL, eyeDistR);
      if (eyeDist < 0.28) {
        const dent = Math.cos((eyeDist / 0.28) * (Math.PI / 2)) * 0.14;
        z -= dent;
      }

      // Sculpted brow ridge above eyes
      if (y > 0.22 && y < 0.44 && Math.abs(x) < 0.65) {
        const browFactor = Math.sin(((y - 0.22) / 0.22) * Math.PI) * (1 - Math.abs(x) / 0.65);
        z += browFactor * 0.12;
      }

      // Pronounced nose bridge / snout
      if (Math.abs(x) < 0.22 && y > -0.22 && y < 0.26) {
        const nx = 1 - Math.abs(x) / 0.22;
        const ny = y > -0.1 ? 1 - Math.abs(y - 0.02) / 0.24 : 0.5;
        const nosePush = f.hasSnout ? 0.34 : f.silhouette === 'iron-helm' ? 0.1 : 0.18;
        z += nx * Math.max(0, ny) * nosePush;
      }

      // Zygomatic cheekbone bevels
      const cheekDist = Math.min(Math.hypot(x + 0.52, y + 0.04), Math.hypot(x - 0.52, y + 0.04));
      if (cheekDist < 0.32) {
        z += (1 - cheekDist / 0.32) * 0.09;
      }

      // Angular armor bevels for helmets
      if (f.silhouette === 'iron-helm' || f.silhouette === 'armored-helm' || f.silhouette === 'robot-chassis') {
        if (Math.abs(x) > 0.55 && y < 0.2) {
          z -= 0.06;
        }
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sculpted Spider-Man / Deadpool expressive superhero eye frame & animated shutter lens.
 */
function buildSuperheroLensEye(
  side: -1 | 1,
  mask: MaskDefinition,
  emissiveMats: THREE.MeshStandardMaterial[],
  allMats: THREE.Material[]
) {
  const f = mask.features;
  const isVenom = f.silhouette === 'venom-symbiote';
  const isIron = f.silhouette === 'iron-helm' || mask.eyeAnimation.mode === 'iron-slit';
  const isPanther = mask.eyeAnimation.mode === 'panther-glow';

  const pivot = new THREE.Group();

  // Outer sculpted teardrop/angular eye shape
  const frameShape = new THREE.Shape();
  if (isIron) {
    frameShape.moveTo(-0.22, -0.02);
    frameShape.lineTo(-0.14, 0.06);
    frameShape.lineTo(0.18, 0.08);
    frameShape.lineTo(0.22, -0.01);
    frameShape.lineTo(0.14, -0.06);
    frameShape.lineTo(-0.16, -0.06);
    frameShape.closePath();
  } else if (isVenom) {
    frameShape.moveTo(-0.24 * side, -0.08);
    frameShape.quadraticCurveTo(-0.12 * side, 0.16, 0.24 * side, 0.24);
    frameShape.quadraticCurveTo(0.14 * side, 0.02, 0.2 * side, -0.1);
    frameShape.quadraticCurveTo(0, -0.14, -0.24 * side, -0.08);
  } else if (isPanther) {
    frameShape.moveTo(-0.21 * side, -0.03);
    frameShape.lineTo(-0.08 * side, 0.08);
    frameShape.lineTo(0.22 * side, 0.11);
    frameShape.lineTo(0.16 * side, -0.05);
    frameShape.lineTo(-0.12 * side, -0.07);
    frameShape.closePath();
  } else {
    // Classic Spider-Man / Deadpool expressive almond-teardrop lens
    frameShape.moveTo(-0.22 * side, -0.04);
    frameShape.quadraticCurveTo(-0.08 * side, 0.16, 0.23 * side, 0.15);
    frameShape.quadraticCurveTo(0.18 * side, -0.11, -0.06 * side, -0.12);
    frameShape.quadraticCurveTo(-0.18 * side, -0.11, -0.22 * side, -0.04);
  }

  // Dark outer rubber/carbon bezel
  const bezelGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.018,
    bevelSegments: 3,
  });
  const bezelMat = makePhysicalMat(isIron ? '#111116' : '#09090d', {
    metalness: 0.45,
    roughness: 0.28,
    clearcoat: 0.5,
  });
  allMats.push(bezelMat);
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.position.z = -0.02;
  pivot.add(bezelMesh);

  // Inner luminous / white tactical lens
  const lensGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  lensGeo.scale(0.8, 0.78, 1);

  const isGlowing = mask.eyeAnimation.glowResponsive;
  const lensMat = makePhysicalMat(f.eyeColor, {
    metalness: isGlowing ? 0.15 : 0.08,
    roughness: isGlowing ? 0.12 : 0.22,
    clearcoat: 0.85,
    emissive: f.glowColor,
    emissiveIntensity: isGlowing ? 1.35 : 0.28,
  });
  emissiveMats.push(lensMat);
  allMats.push(lensMat);

  const lensMesh = new THREE.Mesh(lensGeo, lensMat);
  lensMesh.position.z = 0.015;
  pivot.add(lensMesh);

  // Subtle iris / pupil dot inside lens for pupil gaze tracking
  const pupilGroup = new THREE.Group();
  pupilGroup.position.z = 0.052;
  const pupilMat = makePhysicalMat(isGlowing ? '#ffffff' : '#0f172a', {
    roughness: 0.15,
    emissive: isGlowing ? '#ffffff' : undefined,
    emissiveIntensity: isGlowing ? 0.8 : 0,
    opacity: isVenom || f.silhouette === 'spider-cowl' || f.silhouette === 'deadpool-cowl' ? 0.18 : 0.82,
  });
  allMats.push(pupilMat);
  const pupilDisc = new THREE.Mesh(
    new THREE.CircleGeometry(isIron ? 0.032 : 0.045, 20),
    pupilMat
  );
  pupilGroup.add(pupilDisc);
  pivot.add(pupilGroup);

  // Mechanical shutter / eyelid blades for crisp independent blink & wink!
  const lidMat = makePhysicalMat(isIron ? f.secondaryColor : '#0b0b10', {
    metalness: f.metalness * 0.8,
    roughness: 0.35,
  });
  allMats.push(lidMat);

  const lidGeo = new THREE.BoxGeometry(0.46, 0.16, 0.06);
  const upperLid = new THREE.Mesh(lidGeo, lidMat);
  upperLid.position.set(0, 0.14, 0.04);
  upperLid.scale.y = 0.02; // open

  const lowerLid = new THREE.Mesh(lidGeo, lidMat);
  lowerLid.position.set(0, -0.12, 0.04);
  lowerLid.scale.y = 0.02; // open

  pivot.add(upperLid, lowerLid);

  return { pivot, pupilGroup, upperLid, lowerLid };
}

/**
 * Builds realistic recessed cornea-clearcoat anatomical eyes for Anime, Animals, Robots & Horror.
 */
function buildRealisticOrbitalEye(
  mask: MaskDefinition,
  emissiveMats: THREE.MeshStandardMaterial[],
  allMats: THREE.Material[]
) {
  const f = mask.features;
  const isPredator = mask.eyeAnimation.mode === 'predator-slit';
  const isAnime = mask.eyeAnimation.mode === 'anime-iris';
  const isCyber = mask.eyeAnimation.mode === 'cyber-aperture';

  const pivot = new THREE.Group();
  const radius = isAnime ? 0.2 : 0.175;

  // Sclera / dark socket
  const scleraColor = isCyber || f.silhouette === 'skull-cranium' ? '#09090d' : '#f1f5f9';
  const scleraMat = makePhysicalMat(scleraColor, {
    roughness: 0.18,
    clearcoat: 0.9,
  });
  allMats.push(scleraMat);
  const scleraGeo = new THREE.SphereGeometry(radius, 28, 24);
  scleraGeo.scale(1.12, isAnime ? 1.15 : 0.88, 0.6);
  pivot.add(new THREE.Mesh(scleraGeo, scleraMat));

  // Iris & Pupil Group
  const pupilGroup = new THREE.Group();
  pupilGroup.position.z = radius * 0.56;

  const irisMat = makePhysicalMat(f.eyeColor, {
    metalness: isCyber ? 0.6 : 0.15,
    roughness: 0.15,
    clearcoat: 1.0,
    emissive: f.glowColor,
    emissiveIntensity: mask.eyeAnimation.glowResponsive ? 1.1 : 0.45,
  });
  emissiveMats.push(irisMat);
  allMats.push(irisMat);

  const irisGeo = new THREE.SphereGeometry(radius * (isAnime ? 0.65 : 0.56), 24, 24);
  irisGeo.scale(1, isAnime ? 1.15 : 1, 0.28);
  pupilGroup.add(new THREE.Mesh(irisGeo, irisMat));

  const pupilMat = makePhysicalMat('#040407', { roughness: 0.1, clearcoat: 1 });
  allMats.push(pupilMat);
  const pupilGeo = isPredator
    ? new THREE.BoxGeometry(radius * 0.16, radius * 0.72, 0.03)
    : isCyber
      ? new THREE.TorusGeometry(radius * 0.3, 0.018, 12, 24)
      : new THREE.SphereGeometry(radius * 0.3, 18, 18);
  if (!isPredator && !isCyber) pupilGeo.scale(1, 1, 0.3);
  const pupilCore = new THREE.Mesh(pupilGeo, pupilMat);
  pupilCore.position.z = 0.024;
  pupilGroup.add(pupilCore);

  // Specular corneal catchlight
  const catchMat = makePhysicalMat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 1.3 });
  allMats.push(catchMat);
  const catchMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.11, 10, 10), catchMat);
  catchMesh.position.set(radius * 0.18, radius * 0.2, 0.035);
  pupilGroup.add(catchMesh);

  pivot.add(pupilGroup);

  // Contoured eyelids
  const lidMat = makePhysicalMat(f.primaryColor, {
    metalness: f.metalness,
    roughness: f.roughness,
  });
  allMats.push(lidMat);

  const upperGeo = new THREE.SphereGeometry(radius * 1.18, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
  upperGeo.scale(1.14, 1.1, 0.65);
  const upperLid = new THREE.Mesh(upperGeo, lidMat);
  upperLid.position.z = 0.015;
  upperLid.rotation.x = -1.2;

  const lowerGeo = new THREE.SphereGeometry(radius * 1.16, 24, 16, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  lowerGeo.scale(1.14, 1.08, 0.64);
  const lowerLid = new THREE.Mesh(lowerGeo, lidMat);
  lowerLid.position.z = 0.015;
  lowerLid.rotation.x = 1.08;

  pivot.add(upperLid, lowerLid);

  // Orbital rim
  const rimMat = makePhysicalMat(f.accentColor, { metalness: 0.4, roughness: 0.35 });
  allMats.push(rimMat);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.05, 0.02, 10, 28), rimMat);
  rim.scale.set(1.12, isAnime ? 1.15 : 0.9, 0.5);
  rim.position.z = 0.025;
  pivot.add(rim);

  return { pivot, pupilGroup, upperLid, lowerLid };
}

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
  });
  const secondaryMat = makePhysicalMat(f.secondaryColor, {
    metalness: Math.min(0.95, f.metalness + 0.1),
    roughness: Math.max(0.14, f.roughness - 0.06),
    clearcoat: f.clearcoat,
    bumpScale: f.bumpScale * 0.7,
    bumpMap: pbr.bumpMap,
  });
  const accentMat = makePhysicalMat(f.accentColor, {
    metalness: Math.min(0.95, f.metalness + 0.25),
    roughness: 0.26,
    clearcoat: 0.45,
  });
  const glowMat = makePhysicalMat(f.accentColor, {
    metalness: 0.3,
    roughness: 0.2,
    emissive: f.glowColor,
    emissiveIntensity: 0.85,
  });

  tintableMaterials.push(primaryMat);
  emissiveMaterials.push(glowMat);
  allMaterials.push(primaryMat, secondaryMat, accentMat, glowMat);

  // 1. Sculpted Anatomical Full-Face Cowl / Helmet Shell (already centered on +Z)
  const shellGeo = buildAnatomicalShellGeometry(mask);
  const shellMesh = new THREE.Mesh(shellGeo, primaryMat);
  shellMesh.position.set(0, f.silhouette === 'shinobi-mask' ? -0.1 : 0.02, 0.0);
  headGroup.add(shellMesh);

  // 2. Character-Specific Hero Armor / Mask Layering
  if (f.silhouette === 'iron-helm') {
    // Iconic sculpted metallic gold faceplate over crimson helmet
    const plateShape = new THREE.Shape();
    plateShape.moveTo(-0.56, 0.42);
    plateShape.lineTo(-0.22, 0.52);
    plateShape.lineTo(0.22, 0.52);
    plateShape.lineTo(0.56, 0.42);
    plateShape.lineTo(0.62, 0.02);
    plateShape.lineTo(0.46, -0.58);
    plateShape.lineTo(0.22, -0.82);
    plateShape.lineTo(-0.22, -0.82);
    plateShape.lineTo(-0.46, -0.58);
    plateShape.lineTo(-0.62, 0.02);
    plateShape.closePath();

    const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.04,
      bevelSegments: 4,
    });
    // Curve faceplate slightly around face cylinder
    const pPos = plateGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const py = pPos.getY(i);
      const pz = pPos.getZ(i);
      const curveZ = -px * px * 0.36 - Math.max(0, py - 0.15) * 0.12;
      pPos.setZ(i, pz + curveZ);
    }
    plateGeo.computeVertexNormals();
    const faceplate = new THREE.Mesh(plateGeo, secondaryMat);
    faceplate.position.set(0, 0.08, 0.72);
    headGroup.add(faceplate);
  } else if (f.silhouette === 'spider-cowl') {
    // Sleek contoured cobalt neck/jawline collar wings that hug the lower cowl seamlessly
    [-1, 1].forEach((dir) => {
      const sideGeo = new THREE.SphereGeometry(
        1.015,
        20,
        20,
        dir < 0 ? -Math.PI * 0.08 : Math.PI * 0.88,
        Math.PI * 0.2,
        Math.PI * 0.42,
        Math.PI * 0.46
      );
      sideGeo.scale(1.02, 1.24, 0.88);
      const sideMesh = new THREE.Mesh(sideGeo, secondaryMat);
      sideMesh.position.set(0, 0.02, 0.0);
      headGroup.add(sideMesh);
    });
  } else if (f.silhouette === 'deadpool-cowl') {
    // Iconic sculpted dark charcoal eye patches wrapping each eye
    [-1, 1].forEach((dir) => {
      const patchGeo = new THREE.SphereGeometry(0.32, 20, 16);
      patchGeo.scale(0.95, 1.45, 0.35);
      const patch = new THREE.Mesh(patchGeo, secondaryMat);
      patch.position.set(dir * 0.34, 0.18, 0.76);
      patch.rotation.z = dir * -0.22;
      patch.rotation.y = dir * 0.25;
      headGroup.add(patch);
    });
  } else if (f.silhouette === 'panther-cowl') {
    // Silver vibranium brow crest & cheekbone trim lines
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.1), accentMat);
    crest.position.set(0, 0.56, 0.74);
    crest.rotation.x = -0.35;
    headGroup.add(crest);
    [-1, 1].forEach((dir) => {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.03, 0.06), f.hasCircuitGlow ? glowMat : accentMat);
      trim.position.set(dir * 0.46, 0.02, 0.74);
      trim.rotation.z = dir * 0.28;
      trim.rotation.y = dir * 0.38;
      headGroup.add(trim);
    });
  } else if (f.silhouette === 'samurai-kabuto') {
    // Kabuto flared helmet brim + golden crescent maedate crest
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.24, 0.28, 32, 1, true, Math.PI * 0.6, Math.PI * 0.8), secondaryMat);
    brim.position.set(0, 0.65, -0.04);
    brim.rotation.x = -0.18;
    headGroup.add(brim);

    const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 10, 28, Math.PI * 1.1), accentMat);
    crescent.position.set(0, 0.96, 0.68);
    crescent.rotation.z = -Math.PI * 0.05;
    headGroup.add(crescent);
  } else if (f.silhouette === 'shinobi-mask') {
    // Brushed metal forehead plate headband
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.18, 28, 1, true, -Math.PI * 0.42, Math.PI * 0.84), secondaryMat);
    band.position.set(0, 0.58, 0.02);
    headGroup.add(band);
  }

  if (f.hasVisorShield) {
    const shieldMat = makePhysicalMat(f.accentColor, {
      metalness: 0.3,
      roughness: 0.08,
      clearcoat: 1,
      emissive: f.glowColor,
      emissiveIntensity: 0.45,
      opacity: 0.34,
    });
    allMaterials.push(shieldMat);
    emissiveMaterials.push(shieldMat);
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.92, 0.32, 32, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
      shieldMat
    );
    shield.position.set(0, 0.18, 0.06);
    headGroup.add(shield);
  }

  // 3. Sculpted Ears, Horns, Antlers & Wing Crests
  let leftEar: THREE.Group | undefined;
  let rightEar: THREE.Group | undefined;
  if (f.ears && f.ears !== 'none') {
    leftEar = new THREE.Group();
    rightEar = new THREE.Group();

    if (f.ears === 'bat-pointed') {
      const earGeo = new THREE.ConeGeometry(0.14, 0.78, 4);
      earGeo.scale(0.6, 1, 1.3);
      const l = new THREE.Mesh(earGeo, primaryMat);
      const r = new THREE.Mesh(earGeo, primaryMat);
      leftEar.add(l);
      rightEar.add(r);
      leftEar.position.set(-0.62, 1.05, 0.02);
      leftEar.rotation.z = 0.08;
      rightEar.position.set(0.62, 1.05, 0.02);
      rightEar.rotation.z = -0.08;
    } else if (f.ears === 'panther-short' || f.ears === 'cat-pointed' || f.ears === 'wolf-pointed') {
      const h = f.ears === 'panther-short' ? 0.34 : f.ears === 'wolf-pointed' ? 0.62 : 0.48;
      const earGeo = new THREE.ConeGeometry(0.19, h, 8);
      earGeo.scale(1, 1, 0.6);
      leftEar.add(new THREE.Mesh(earGeo, primaryMat));
      rightEar.add(new THREE.Mesh(earGeo, primaryMat));
      leftEar.position.set(-0.64, 0.94, 0.04);
      leftEar.rotation.z = 0.32;
      rightEar.position.set(0.64, 0.94, 0.04);
      rightEar.rotation.z = -0.32;
    } else if (f.ears === 'lion-mane') {
      // Sculpted layered fur mane collar around cranium
      const tuftGeo = new THREE.ConeGeometry(0.28, 0.72, 7);
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        const tuft = new THREE.Mesh(tuftGeo, i % 2 === 0 ? primaryMat : accentMat);
        tuft.position.set(Math.cos(ang) * 1.02, Math.sin(ang) * 1.12 + 0.04, -0.08);
        tuft.rotation.z = ang - Math.PI / 2;
        headGroup.add(tuft);
      }
    } else if (f.ears === 'oni-horns' || f.ears === 'dragon-horns') {
      const hornGeo = new THREE.ConeGeometry(0.13, 0.76, 12);
      const l = new THREE.Mesh(hornGeo, accentMat);
      l.rotation.z = 0.52;
      l.rotation.x = -0.22;
      const r = new THREE.Mesh(hornGeo, accentMat);
      r.rotation.z = -0.52;
      r.rotation.x = -0.22;
      leftEar.add(l);
      rightEar.add(r);
      leftEar.position.set(-0.56, 0.98, 0.14);
      rightEar.position.set(0.56, 0.98, 0.14);
    } else if (f.ears === 'antlers') {
      const branchGeo = new THREE.CylinderGeometry(0.035, 0.06, 0.85, 8);
      leftEar.add(new THREE.Mesh(branchGeo, secondaryMat));
      rightEar.add(new THREE.Mesh(branchGeo, secondaryMat));
      leftEar.position.set(-0.58, 1.08, 0.04);
      leftEar.rotation.z = 0.4;
      rightEar.position.set(0.58, 1.08, 0.04);
      rightEar.rotation.z = -0.4;
    } else if (f.ears === 'mech-fins' || f.ears === 'wing-crest') {
      const finGeo = new THREE.BoxGeometry(0.1, 0.48, 0.34);
      leftEar.add(new THREE.Mesh(finGeo, secondaryMat));
      rightEar.add(new THREE.Mesh(finGeo, secondaryMat));
      leftEar.position.set(-0.92, 0.16, 0.04);
      rightEar.position.set(0.92, 0.16, 0.04);
    } else if (f.ears === 'bear-round') {
      const bEar = new THREE.SphereGeometry(0.22, 16, 14);
      bEar.scale(1, 1, 0.55);
      leftEar.add(new THREE.Mesh(bEar, primaryMat));
      rightEar.add(new THREE.Mesh(bEar, primaryMat));
      leftEar.position.set(-0.72, 0.84, 0.02);
      rightEar.position.set(0.72, 0.84, 0.02);
    }

    headGroup.add(leftEar, rightEar);
  }

  // 4. Eye Rigs (Superhero Lenses vs Realistic Orbital Eyes)
  const useHeroLens =
    mask.eyeAnimation.mode === 'spider-lens' ||
    mask.eyeAnimation.mode === 'iron-slit' ||
    mask.eyeAnimation.mode === 'panther-glow' ||
    mask.eyeAnimation.mode === 'venom-organic';

  const leftRig = useHeroLens
    ? buildSuperheroLensEye(-1, mask, emissiveMaterials, allMaterials)
    : buildRealisticOrbitalEye(mask, emissiveMaterials, allMaterials);
  const rightRig = useHeroLens
    ? buildSuperheroLensEye(1, mask, emissiveMaterials, allMaterials)
    : buildRealisticOrbitalEye(mask, emissiveMaterials, allMaterials);

  const eyeX = mask.alignment.eyeSpacing;
  const eyeY = mask.alignment.eyeY;
  const eyeZ = 0.81;
  leftRig.pivot.position.set(-eyeX, eyeY, eyeZ);
  leftRig.pivot.rotation.y = -0.18;
  rightRig.pivot.position.set(eyeX, eyeY, eyeZ);
  rightRig.pivot.rotation.y = 0.18;
  if (f.silhouette === 'spider-cowl' || f.silhouette === 'deadpool-cowl') {
    leftRig.pivot.scale.setScalar(1.16);
    rightRig.pivot.scale.setScalar(1.16);
  }
  headGroup.add(leftRig.pivot, rightRig.pivot);

  // 5. Sculpted Eyebrow Ridges (hidden on fabric cowls like Spider-Man/Deadpool where lenses express brows)
  const showBrowBar = f.silhouette !== 'spider-cowl' && f.silhouette !== 'deadpool-cowl';
  const browGeo = new THREE.BoxGeometry(0.38, 0.065, 0.1);
  const leftBrow = new THREE.Mesh(browGeo, f.hasCircuitGlow ? glowMat : accentMat);
  leftBrow.position.set(-eyeX, eyeY + 0.2, 0.83);
  leftBrow.rotation.z = -0.16;
  leftBrow.visible = showBrowBar;

  const rightBrow = new THREE.Mesh(browGeo, f.hasCircuitGlow ? glowMat : accentMat);
  rightBrow.position.set(eyeX, eyeY + 0.2, 0.83);
  rightBrow.rotation.z = 0.16;
  rightBrow.visible = showBrowBar;
  headGroup.add(leftBrow, rightBrow);

  // 6. Snout / Beak / Respirator
  if (f.hasBeak) {
    const beakGeo = new THREE.ConeGeometry(0.18, 0.58, 6);
    beakGeo.rotateX(Math.PI * 0.56);
    const beak = new THREE.Mesh(beakGeo, accentMat);
    beak.position.set(0, -0.04, 0.96);
    headGroup.add(beak);
  } else if (f.hasSnout) {
    const snoutGeo = new THREE.SphereGeometry(0.28, 22, 18);
    snoutGeo.scale(1.06, 0.68, 1.12);
    const snout = new THREE.Mesh(snoutGeo, secondaryMat);
    snout.position.set(0, -0.16, 0.86);
    headGroup.add(snout);

    const noseMesh = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), accentMat);
    noseMesh.scale.set(1.25, 0.8, 0.8);
    noseMesh.position.set(0, -0.07, 1.12);
    headGroup.add(noseMesh);
  }

  // 7. Articulated Lower Jaw (Venom Fangs & Tongue, Samurai Menpo, Predator Jaws, Armored Vents)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, mask.alignment.jawPivotY, 0.54);

  if (mask.mouthAnimation.mode !== 'none' && !f.hasHalfCowlCutout) {
    const jawShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 24, 16, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.45),
      f.silhouette === 'venom-symbiote' ? primaryMat : secondaryMat
    );
    jawShell.scale.set(1.02, 0.82, 0.95);
    jawShell.position.set(0, -0.06, 0.12);
    jawGroup.add(jawShell);

    if (f.hasFangs) {
      const fangMat = makePhysicalMat('#f8fafc', { roughness: 0.16, clearcoat: 0.85 });
      allMaterials.push(fangMat);
      const fangGeo = new THREE.ConeGeometry(0.034, 0.14, 8);
      for (let t = -3; t <= 3; t++) {
        const angle = (t / 3) * 0.65;
        const lowerTooth = new THREE.Mesh(fangGeo, fangMat);
        lowerTooth.position.set(Math.sin(angle) * 0.28, 0.04, Math.cos(angle) * 0.36);
        lowerTooth.rotation.x = 0.15;
        jawGroup.add(lowerTooth);

        const upperTooth = new THREE.Mesh(fangGeo, fangMat);
        upperTooth.position.set(Math.sin(angle) * 0.28, mask.alignment.jawPivotY + 0.06, 0.56 + Math.cos(angle) * 0.34);
        upperTooth.rotation.x = Math.PI;
        headGroup.add(upperTooth);
      }
    }

    if (f.hasTongue) {
      const tongueMat = makePhysicalMat('#be123c', { roughness: 0.18, clearcoat: 0.95 });
      allMaterials.push(tongueMat);
      const tongueGeo = new THREE.ConeGeometry(0.11, 0.42, 12);
      tongueGeo.scale(1, 1, 0.35);
      tongueGeo.rotateX(Math.PI * 0.55);
      const tongue = new THREE.Mesh(tongueGeo, tongueMat);
      tongue.position.set(0, -0.02, 0.42);
      jawGroup.add(tongue);
    }

    if (mask.mouthAnimation.mode === 'armored-vent') {
      for (let v = -1; v <= 1; v++) {
        const vent = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.028, 0.05),
          f.hasCircuitGlow ? glowMat : accentMat
        );
        vent.position.set(0, v * 0.055 - 0.04, 0.44);
        jawGroup.add(vent);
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
  const useHeroLens =
    mask.eyeAnimation.mode === 'spider-lens' ||
    mask.eyeAnimation.mode === 'iron-slit' ||
    mask.eyeAnimation.mode === 'panther-glow' ||
    mask.eyeAnimation.mode === 'venom-organic';

  const visualLeftOpen = mirrored ? face.rightEyeOpen : face.leftEyeOpen;
  const visualRightOpen = mirrored ? face.leftEyeOpen : face.rightEyeOpen;
  const eyeFactor = custom.eyeIntensity;

  const lClosed = Math.max(0, Math.min(1, (1 - visualLeftOpen) * eyeFactor));
  const rClosed = Math.max(0, Math.min(1, (1 - visualRightOpen) * eyeFactor));

  if (mask.supportsEyeSync) {
    if (useHeroLens) {
      // Shutter blades close inward over lens + lens narrows vertically when squinting/winking
      rig.leftUpperLid.scale.y = 0.02 + lClosed * 1.15;
      rig.leftLowerLid.scale.y = 0.02 + lClosed * 0.95;
      rig.rightUpperLid.scale.y = 0.02 + rClosed * 1.15;
      rig.rightLowerLid.scale.y = 0.02 + rClosed * 0.95;

      // Expressive Spider-Man / Deadpool lens squint on brow furrow or blink
      const lScaleY = Math.max(mask.eyeAnimation.blinkScaleY, 1 - lClosed * 0.72 - face.browFurrow * 0.18);
      const rScaleY = Math.max(mask.eyeAnimation.blinkScaleY, 1 - rClosed * 0.72 - face.browFurrow * 0.18);
      rig.leftEyePivot.scale.y = lScaleY;
      rig.rightEyePivot.scale.y = rScaleY;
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

  // ================= EYEBROWS =================
  if (mask.supportsBrowSync) {
    const lBrow = mirrored ? face.browRaiseRight : face.browRaiseLeft;
    const rBrow = mirrored ? face.browRaiseLeft : face.browRaiseRight;
    rig.leftBrow.position.y = mask.alignment.eyeY + 0.2 + lBrow * 0.09 - face.browFurrow * 0.05;
    rig.rightBrow.position.y = mask.alignment.eyeY + 0.2 + rBrow * 0.09 - face.browFurrow * 0.05;
  }

  // ================= ARTICULATED MOUTH & JAW =================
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

  // ================= CUSTOMIZATION & EYE GLOW BLINK RESPONSE =================
  const tint = new THREE.Color(custom.tintColor || '#ffffff');
  const isNeutralTint = custom.tintColor.toLowerCase() === '#ffffff';

  for (const m of rig.allMaterials) {
    if (m instanceof THREE.MeshStandardMaterial) {
      m.opacity = custom.opacity;
    }
  }
  for (const tm of rig.tintableMaterials) {
    const c = rig.basePrimaryColor.clone();
    if (!isNeutralTint) c.lerp(tint, 0.55);
    c.multiplyScalar(custom.brightness);
    tm.color.copy(c);
  }

  const avgEyeOpen = (visualLeftOpen + visualRightOpen) * 0.5;
  const blinkDim = mask.eyeAnimation.glowResponsive ? 0.25 + avgEyeOpen * 0.95 : 1.0;

  for (const em of rig.emissiveMaterials) {
    em.emissiveIntensity = (0.35 + custom.eyeGlow * 1.2) * blinkDim;
    if (!isNeutralTint) {
      em.emissive.copy(rig.baseEyeGlowColor).lerp(tint, 0.45);
    } else {
      em.emissive.copy(rig.baseEyeGlowColor);
    }
  }
}
