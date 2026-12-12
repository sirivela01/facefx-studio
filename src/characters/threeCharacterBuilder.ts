import * as THREE from 'three';
import { CharacterHeadCustomization, CharacterHeadDefinition } from '@/types/studio';
import { SmoothedExpressionState } from '@/animations/expressionSmoother';
import { getCharacterPbrTextures } from '@/characters/characterTextureFactory';
import { loadCachedGlbModel } from '@/characters/glbAssetLoader';

export interface RiggedCharacterInstance {
  root: THREE.Group;
  headGroup: THREE.Group;
  neckGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftPupil: THREE.Group;
  rightPupil: THREE.Group;
  leftUpperLid: THREE.Mesh;
  leftLowerLid: THREE.Mesh;
  rightUpperLid: THREE.Mesh;
  rightLowerLid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  upperLipGroup?: THREE.Group;
  mouthEqBars: THREE.Mesh[];
  haloGroup?: THREE.Group;
  allMaterials: THREE.Material[];
  standardMaterials: THREE.MeshStandardMaterial[];
  emissiveMaterials: THREE.MeshStandardMaterial[];
  jawRestY: number;
  jawRestZ: number;
}

export function buildThreeCharacter(def: CharacterHeadDefinition): RiggedCharacterInstance {
  const root = new THREE.Group();
  const headGroup = new THREE.Group();
  const neckGroup = new THREE.Group();
  const jawGroup = new THREE.Group();
  root.add(headGroup);
  headGroup.add(neckGroup);

  const f = def.features;
  const pbr = getCharacterPbrTextures(def.id, f);

  const allMaterials: THREE.Material[] = [];
  const standardMaterials: THREE.MeshStandardMaterial[] = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];

  const mainMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: pbr.map,
    bumpMap: pbr.bumpMap,
    bumpScale: f.hasMane || f.hasSnout ? 0.035 : 0.022,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: pbr.emissiveMap,
    emissiveIntensity: 0.85,
    metalness: f.metalness,
    roughness: f.roughness,
    clearcoat: f.clearcoat,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.9,
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(f.secondaryColor),
    metalness: Math.min(0.85, f.metalness + 0.1),
    roughness: Math.max(0.2, f.roughness),
    envMapIntensity: 1.6,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(f.accentColor),
    metalness: f.isRobotic || f.hasCrown || f.hasCrest ? 0.78 : 0.2,
    roughness: f.isRobotic || f.hasCrown ? 0.22 : 0.55,
    envMapIntensity: 2.0,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(f.glowColor),
    emissive: new THREE.Color(f.glowColor),
    emissiveIntensity: 1.5,
    metalness: 0.2,
    roughness: 0.2,
  });

  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(f.eyeColor),
    emissive: new THREE.Color(f.eyeColor),
    emissiveIntensity: 1.35,
    metalness: 0.1,
    roughness: 0.15,
  });

  const scleraMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(f.isRobotic ? '#090f1c' : '#f8fafc'),
    emissive: new THREE.Color(f.isRobotic ? f.eyeColor : '#000000'),
    emissiveIntensity: f.isRobotic ? 0.25 : 0,
    roughness: 0.2,
  });

  const pupilMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#020617') });
  const oralMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#090306'), side: THREE.DoubleSide });
  const toothMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f8fafc'),
    roughness: 0.25,
    metalness: 0.05,
  });

  allMaterials.push(mainMat, secondaryMat, accentMat, glowMat, eyeGlowMat, scleraMat, pupilMat, oralMat, toothMat);
  standardMaterials.push(mainMat as unknown as THREE.MeshStandardMaterial, secondaryMat, accentMat, toothMat);
  emissiveMaterials.push(glowMat, eyeGlowMat);

  // Optional custom GLB override if provided
  if (def.modelUrl) {
    void loadCachedGlbModel(def.modelUrl).then((glb) => {
      if (glb) {
        headGroup.add(glb);
      }
    });
  }

  // 1. Sculpted 3D Cranium & Full Head Silhouette (replaces 100% of real head, hair & ears)
  const craniumGeo = new THREE.SphereGeometry(1, 42, 34);
  const cPos = craniumGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    let x = cPos.getX(i) * 1.10;
    let y = cPos.getY(i) * 1.28 + 0.08;
    let z = cPos.getZ(i) * 1.12 - 0.36;

    const nx = cPos.getX(i);
    const ny = cPos.getY(i);
    const nz = cPos.getZ(i);

    // Sculpted brow ridge & temple taper
    if (ny > 0.15 && ny < 0.55 && nz > 0.35) {
      z += 0.09 * Math.sin(((ny - 0.15) / 0.4) * Math.PI);
    }
    // Recessed eye sockets so 3D eyes & lids sit naturally inside
    if (nz > 0.4) {
      const eyeDistL = Math.hypot(x + 0.44, y - 0.04);
      const eyeDistR = Math.hypot(x - 0.44, y - 0.04);
      const socket = Math.max(Math.exp(-eyeDistL * eyeDistL * 14), Math.exp(-eyeDistR * eyeDistR * 14));
      z -= socket * 0.20;
    }
    // Cheekbone projection
    if (nz > 0.15 && Math.abs(nx) > 0.38 && Math.abs(nx) < 0.85 && ny > -0.35 && ny < 0.08) {
      z += 0.08;
      x *= 1.04;
    }
    // Narrow lower jaw section slightly so articulated jawGroup blends seamlessly
    if (ny < -0.35) {
      const botT = (-0.35 - ny) / 0.65;
      x *= 1.0 - 0.24 * botT;
      if (nz > 0.15) z -= 0.12 * botT;
    }
    // Snout/Muzzle protrusion for animal & dragon characters
    if (f.hasSnout && nz > 0.35 && Math.abs(nx) < 0.45 && ny > -0.32 && ny < 0.05) {
      const snoutW = Math.exp(-Math.pow(nx / 0.32, 2)) * Math.exp(-Math.pow((ny + 0.14) / 0.22, 2));
      z += snoutW * 0.42;
    }

    cPos.setXYZ(i, x, y, z);
  }
  craniumGeo.computeVertexNormals();
  const craniumMesh = new THREE.Mesh(craniumGeo, mainMat);
  headGroup.add(craniumMesh);

  // 2. Sculpted Nose / Snout Tip / Hooked Beak
  const upperLipGroup = new THREE.Group();
  headGroup.add(upperLipGroup);

  if (f.hasBeak) {
    const beakGeo = new THREE.ConeGeometry(0.24, 0.56, 16);
    const beak = new THREE.Mesh(beakGeo, accentMat);
    beak.position.set(0, -0.22, 0.92);
    beak.rotation.x = Math.PI * 0.58;
    upperLipGroup.add(beak);
  } else if (f.hasSnout) {
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), secondaryMat);
    noseTip.scale.set(1.25, 0.85, 0.9);
    noseTip.position.set(0, -0.14, 1.12);
    upperLipGroup.add(noseTip);
  } else {
    const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.24), mainMat);
    noseBridge.position.set(0, -0.06, 0.78);
    noseBridge.rotation.x = -0.22;
    upperLipGroup.add(noseBridge);
  }

  // 3. 3D Animated Eyeballs, Pupils & Independent Blinking Eyelids
  const buildEye = (side: -1 | 1) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.44, 0.04, 0.64);
    eyeGroup.rotation.y = side * 0.16;

    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.18, 22, 18), scleraMat);
    eyeball.scale.set(1.0, 0.92, 0.85);
    eyeGroup.add(eyeball);

    const pupilGroup = new THREE.Group();
    pupilGroup.position.set(0, 0, 0.14);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.095, 20), eyeGlowMat);
    const pupil = new THREE.Mesh(
      f.hasSnout || f.hasBeak
        ? new THREE.PlaneGeometry(0.032, 0.11)
        : new THREE.CircleGeometry(0.048, 16),
      pupilMat
    );
    pupil.position.z = 0.004;
    pupilGroup.add(iris, pupil);
    eyeGroup.add(pupilGroup);

    const lidGeo = new THREE.SphereGeometry(0.194, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const upperLid = new THREE.Mesh(lidGeo, secondaryMat);
    upperLid.rotation.x = -Math.PI * 0.36;
    upperLid.scale.set(1.02, 0.96, 0.92);

    const lowerLid = new THREE.Mesh(lidGeo, secondaryMat);
    lowerLid.rotation.x = Math.PI * 0.68;
    lowerLid.scale.set(1.02, 0.96, 0.92);

    eyeGroup.add(upperLid, lowerLid);
    headGroup.add(eyeGroup);
    return { pupilGroup, upperLid, lowerLid };
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);

  // 4. Expressive 3D Brows
  const browGeo = new THREE.BoxGeometry(0.36, 0.075, 0.14);
  const leftBrow = new THREE.Mesh(browGeo, secondaryMat);
  leftBrow.position.set(-0.44, 0.25, 0.76);
  leftBrow.rotation.z = -0.14;
  const rightBrow = new THREE.Mesh(browGeo, secondaryMat);
  rightBrow.position.set(0.44, 0.25, 0.76);
  rightBrow.rotation.z = 0.14;
  headGroup.add(leftBrow, rightBrow);

  // 5. Articulated 3D Lower Jaw, Oral Cavity, Fangs / Speech Equalizer
  const jawRestY = -0.44;
  const jawRestZ = -0.08;
  jawGroup.position.set(0, jawRestY, jawRestZ);
  headGroup.add(jawGroup);

  const jawGeo = new THREE.SphereGeometry(0.74, 28, 20);
  const jPos = jawGeo.attributes.position;
  for (let i = 0; i < jPos.count; i++) {
    const jx = jPos.getX(i) * 1.04;
    const jy = jPos.getY(i) * 0.68 - 0.12;
    const jz = jPos.getZ(i) * (f.hasSnout ? 1.28 : 0.96) + (f.hasSnout ? 0.34 : 0.14);
    jPos.setXYZ(i, jx, jy, jz);
  }
  jawGeo.computeVertexNormals();
  const jawMesh = new THREE.Mesh(jawGeo, mainMat);
  jawGroup.add(jawMesh);

  if (f.hasBeak) {
    const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 14), accentMat);
    lowerBeak.position.set(0, 0.02, 0.88);
    lowerBeak.rotation.x = Math.PI * 0.48;
    jawGroup.add(lowerBeak);
  }

  // Dark oral cavity inside mouth (prevents real lips from ever showing)
  const cavity = new THREE.Mesh(new THREE.SphereGeometry(0.48, 20, 14), oralMat);
  cavity.scale.set(1.05, 0.55, 0.85);
  cavity.position.set(0, 0.08, 0.34);
  jawGroup.add(cavity);

  // Fangs / Teeth / Robotic Speech Equalizer Bars
  const mouthEqBars: THREE.Mesh[] = [];
  if (f.hasFangs) {
    for (const side of [-1, 1] as const) {
      const upperFang = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 10), toothMat);
      upperFang.position.set(side * 0.22, -0.34, f.hasSnout ? 0.95 : 0.72);
      upperFang.rotation.x = Math.PI;
      upperLipGroup.add(upperFang);

      const lowerFang = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 10), toothMat);
      lowerFang.position.set(side * 0.18, 0.08, f.hasSnout ? 0.88 : 0.68);
      jawGroup.add(lowerFang);
    }
  } else if (f.isRobotic) {
    for (let i = -3; i <= 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.04), glowMat);
      bar.position.set(i * 0.09, -0.02, 0.80);
      jawGroup.add(bar);
      mouthEqBars.push(bar);
    }
  }

  // 6. Signature 360° Silhouettes (Mane, Horns, Crest, Crown, Halo, Ears, Antennae)
  if (f.hasMane) {
    const tuftCount = 18;
    for (let i = 0; i < tuftCount; i++) {
      const ang = (i / tuftCount) * Math.PI * 2;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.92, 8), secondaryMat);
      tuft.position.set(Math.sin(ang) * 1.15, Math.cos(ang) * 1.24 + 0.06, -0.35);
      tuft.rotation.z = -ang;
      tuft.rotation.x = -0.22;
      headGroup.add(tuft);
    }
    const backMane = new THREE.Mesh(new THREE.SphereGeometry(1.36, 24, 20), secondaryMat);
    backMane.position.set(0, 0.06, -0.68);
    headGroup.add(backMane);
  }

  if (f.hasCrest) {
    const crest = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.18, 12, 28, Math.PI * 1.15),
      accentMat
    );
    crest.rotation.y = Math.PI / 2;
    crest.rotation.z = -0.15;
    crest.position.set(0, 0.25, -0.32);
    headGroup.add(crest);
  }

  if (f.hasHorns) {
    for (const side of [-1, 1] as const) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.95, 12), accentMat);
      horn.position.set(side * 0.62, 1.18, -0.15);
      horn.rotation.z = side * -0.42;
      horn.rotation.x = -0.18;
      headGroup.add(horn);
    }
  }

  let haloGroup: THREE.Group | undefined;
  if (f.hasCrown) {
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.92, 0.42, 24), accentMat);
    crownBase.position.set(0, 1.18, -0.32);
    headGroup.add(crownBase);

    const crownSpire = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.78, 16), accentMat);
    crownSpire.position.set(0, 1.66, -0.32);
    headGroup.add(crownSpire);

    if (f.archetype === 'surya-deva') {
      haloGroup = new THREE.Group();
      haloGroup.position.set(0, 0.35, -1.25);
      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.06, 12, 48), glowMat);
      haloGroup.add(haloRing);
      headGroup.add(haloGroup);

      const thirdEye = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), eyeGlowMat);
      thirdEye.position.set(0, 0.34, 0.80);
      headGroup.add(thirdEye);
    }
  }

  if (f.hasPointedEars) {
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.64, 12), mainMat);
      ear.position.set(side * 0.78, 1.12, -0.22);
      ear.rotation.z = side * -0.32;
      headGroup.add(ear);

      const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 10), accentMat);
      innerEar.position.set(side * 0.77, 1.10, -0.16);
      innerEar.rotation.z = side * -0.32;
      headGroup.add(innerEar);
    }
  }

  if (f.hasVisor) {
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.28, 24, 1, true, -Math.PI * 0.32, Math.PI * 0.64),
      glowMat
    );
    visor.position.set(0, 0.06, -0.08);
    headGroup.add(visor);
  }

  if (f.hasAntennae) {
    for (const side of [-1, 1] as const) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 20), accentMat);
      pod.rotation.z = Math.PI / 2;
      pod.position.set(side * 1.12, 0.02, -0.36);
      headGroup.add(pod);

      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.72, 10), glowMat);
      ant.position.set(side * 1.14, 0.52, -0.36);
      headGroup.add(ant);
    }
  }

  // 7. Smooth Neck & Shoulder-Collar Integration
  const neckCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 0.85, 28), secondaryMat);
  neckCyl.position.set(0, -1.24, -0.42);
  neckGroup.add(neckCyl);

  const collarMantle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 1.05, 0.34, 32, 1, false),
    accentMat
  );
  collarMantle.position.set(0, -1.62, -0.42);
  neckGroup.add(collarMantle);

  return {
    root,
    headGroup,
    neckGroup,
    jawGroup,
    leftPupil: leftEye.pupilGroup,
    rightPupil: rightEye.pupilGroup,
    leftUpperLid: leftEye.upperLid,
    leftLowerLid: leftEye.lowerLid,
    rightUpperLid: rightEye.upperLid,
    rightLowerLid: rightEye.lowerLid,
    leftBrow,
    rightBrow,
    upperLipGroup,
    mouthEqBars,
    haloGroup,
    allMaterials,
    standardMaterials,
    emissiveMaterials,
    jawRestY,
    jawRestZ,
  };
}

export function applyTrackingToThreeCharacter(
  rig: RiggedCharacterInstance,
  def: CharacterHeadDefinition,
  face: SmoothedExpressionState,
  custom: CharacterHeadCustomization,
  viewportW: number,
  viewportH: number,
  mirrored: boolean,
  timeSec: number
) {
  rig.root.visible = custom.visible;
  if (!custom.visible) return;

  const aspect = viewportW / Math.max(1, viewportH);
  const worldZ = def.offsetZ + custom.depthOffset * 1.4;
  const cameraDist = Math.max(2.0, 10.0 - worldZ);
  const frustumH = 2.0 * cameraDist * Math.tan((42 * Math.PI) / 360);
  const frustumW = frustumH * aspect;

  const anchorX = face.eyeMidX ?? face.centerX;
  const anchorY = face.eyeMidY ?? face.centerY;
  const normX = mirrored ? 1 - anchorX : anchorX;
  const normY = anchorY;

  const worldX = (normX - 0.5) * frustumW + custom.offsetX * frustumW * 0.4;
  const worldY = (0.5 - normY) * frustumH - (custom.offsetY - def.offsetY) * frustumH * 0.4;

  rig.root.position.set(worldX, worldY, worldZ);

  const worldEyeDx = (face.eyeSpanX ?? face.faceScale) * frustumW;
  const worldEyeDy = (face.eyeSpanY ?? 0) * frustumH;
  const projEyeDist = Math.hypot(worldEyeDx, worldEyeDy);
  const cosYaw = Math.max(0.65, Math.cos(face.yaw));
  const trueEyeDist = projEyeDist / cosYaw;

  const scaleBase = Math.max(0.32, trueEyeDist * def.scaleMultiplier * custom.size * 1.15);
  rig.root.scale.set(scaleBase, scaleBase, scaleBase);

  const yawSign = mirrored ? -1 : 1;
  const rollSign = mirrored ? -1 : 1;
  rig.headGroup.rotation.order = 'YXZ';
  rig.headGroup.rotation.set(
    face.pitch + (custom.rotationX * Math.PI) / 180,
    face.yaw * yawSign + (custom.rotationY * Math.PI) / 180,
    face.roll * rollSign + (custom.rotationZ * Math.PI) / 180
  );

  // Neck alignment offset
  rig.neckGroup.position.set(0, custom.neckAlignment * 0.85, 0);

  // Eye blinking & gaze tracking
  const visualLeftOpen = mirrored ? face.rightEyeOpen : face.leftEyeOpen;
  const visualRightOpen = mirrored ? face.leftEyeOpen : face.rightEyeOpen;
  const eyeAmt = custom.eyeIntensity;
  const lClosed = Math.max(0, Math.min(1, (1 - visualLeftOpen) * eyeAmt));
  const rClosed = Math.max(0, Math.min(1, (1 - visualRightOpen) * eyeAmt));

  rig.leftUpperLid.rotation.x = -Math.PI * (0.36 - lClosed * 0.36);
  rig.leftLowerLid.rotation.x = Math.PI * (0.68 - lClosed * 0.28);
  rig.rightUpperLid.rotation.x = -Math.PI * (0.36 - rClosed * 0.36);
  rig.rightLowerLid.rotation.x = Math.PI * (0.68 - rClosed * 0.28);

  const gx = (mirrored ? -face.pupilX : face.pupilX) * 0.045 * eyeAmt;
  const gy = face.pupilY * 0.03 * eyeAmt;
  rig.leftPupil.position.set(gx, gy, 0.14);
  rig.rightPupil.position.set(gx, gy, 0.14);

  // Brows
  const expr = custom.expressionIntensity;
  const browL = (mirrored ? face.browRaiseRight : face.browRaiseLeft) * 0.08 * expr - face.browFurrow * 0.05 * expr;
  const browR = (mirrored ? face.browRaiseLeft : face.browRaiseRight) * 0.08 * expr - face.browFurrow * 0.05 * expr;
  rig.leftBrow.position.y = 0.25 + browL;
  rig.rightBrow.position.y = 0.25 + browR;
  rig.leftBrow.rotation.z = -0.14 + face.browFurrow * 0.22 * expr;
  rig.rightBrow.rotation.z = 0.14 - face.browFurrow * 0.22 * expr;

  // Articulated 3D Lower Jaw & Speech Synchronization
  const m = face.mouth;
  const jawAmt = custom.mouthEnabled ? Math.min(1.25, face.jawOpen * expr) : 0;
  const closedSeal = !custom.mouthEnabled || (m ? !m.isMouthOpen && jawAmt <= 0.01 : jawAmt <= 0.01);
  const openSpan = closedSeal ? 0 : Math.max(jawAmt, ((m?.upperLipRaise ?? 0) * 0.4 + (m?.lowerLipDrop ?? 0) * 0.6) * expr);

  rig.jawGroup.position.y = rig.jawRestY - openSpan * 0.18;
  rig.jawGroup.position.z = rig.jawRestZ - openSpan * 0.04;
  rig.jawGroup.rotation.x = openSpan * 0.42;

  if (rig.upperLipGroup) {
    const upLift = closedSeal ? 0 : (m?.upperLipRaise ?? 0) * 0.04 * expr;
    rig.upperLipGroup.position.y = upLift;
  }

  if (rig.mouthEqBars.length > 0) {
    rig.mouthEqBars.forEach((bar, idx) => {
      const pulse = 0.4 + Math.abs(Math.sin(timeSec * 14 + idx * 0.9)) * openSpan * 1.4;
      bar.scale.y = closedSeal ? 0.28 : pulse;
    });
  }

  if (rig.haloGroup) {
    rig.haloGroup.rotation.z = timeSec * 0.35;
  }
}
