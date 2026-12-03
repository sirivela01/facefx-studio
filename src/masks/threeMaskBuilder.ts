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
  haloMesh?: THREE.Mesh;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  allMaterials: THREE.MeshStandardMaterial[];
  basePrimaryColor: THREE.Color;
  baseEyeGlowColor: THREE.Color;
}

function makeMat(
  color: string,
  metalness = 0.2,
  roughness = 0.45,
  emissive?: string,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    metalness,
    roughness,
    emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    emissiveIntensity,
    transparent: true,
    opacity: 1,
  });
}

function buildEyeRig(
  mask: MaskDefinition,
  emissiveMaterials: THREE.MeshStandardMaterial[],
  allMaterials: THREE.MeshStandardMaterial[]
) {
  const f = mask.features;
  const eyePivot = new THREE.Group();

  // Sclera / socket glow
  const isAnime = f.eyeShape === 'anime-large';
  const isGoogly = f.eyeShape === 'googly';
  const isVisorGlow = f.eyeShape === 'visor-glow';

  const eyeRadius = isAnime ? 0.24 : isGoogly ? 0.27 : 0.19;
  const scleraColor = isVisorGlow || f.eyeShape === 'hollow-glow' ? '#09090f' : '#f8fafc';
  const scleraMat = makeMat(
    scleraColor,
    0.05,
    0.2,
    isVisorGlow ? f.glowColor : undefined,
    isVisorGlow ? 0.35 : 0
  );
  allMaterials.push(scleraMat);

  const scleraGeo = new THREE.SphereGeometry(eyeRadius, 24, 24);
  scleraGeo.scale(1.12, isAnime ? 1.25 : isVisorGlow ? 0.68 : 0.95, 0.55);
  const sclera = new THREE.Mesh(scleraGeo, scleraMat);
  eyePivot.add(sclera);

  // Pupil + Iris group
  const pupilGroup = new THREE.Group();
  pupilGroup.position.z = eyeRadius * 0.52;

  const irisMat = makeMat(f.eyeColor, 0.2, 0.15, f.glowColor, 0.85);
  emissiveMaterials.push(irisMat);
  allMaterials.push(irisMat);

  const irisGeo =
    f.eyeShape === 'visor-glow'
      ? new THREE.BoxGeometry(eyeRadius * 1.15, eyeRadius * 0.42, 0.04)
      : new THREE.SphereGeometry(eyeRadius * (isAnime ? 0.68 : 0.58), 20, 20);
  if (f.eyeShape !== 'visor-glow') {
    irisGeo.scale(1, isAnime ? 1.18 : 1, 0.3);
  }
  const iris = new THREE.Mesh(irisGeo, irisMat);
  pupilGroup.add(iris);

  // Dark inner pupil (slit for predators/dragons, round for others, cyber ring for robots)
  const pupilMat = makeMat('#050508', 0.1, 0.1);
  allMaterials.push(pupilMat);
  const pupilGeo =
    f.eyeShape === 'feline-slit'
      ? new THREE.BoxGeometry(eyeRadius * 0.18, eyeRadius * 0.72, 0.04)
      : f.eyeShape === 'cyber-lens'
        ? new THREE.TorusGeometry(eyeRadius * 0.34, 0.022, 10, 24)
        : new THREE.SphereGeometry(eyeRadius * (isAnime ? 0.36 : 0.32), 16, 16);
  if (f.eyeShape !== 'feline-slit' && f.eyeShape !== 'cyber-lens') {
    pupilGeo.scale(1, 1, 0.35);
  }
  const pupilCore = new THREE.Mesh(pupilGeo, pupilMat);
  pupilCore.position.z = 0.025;
  pupilGroup.add(pupilCore);

  // Specular anime/life catchlight
  const catchMat = makeMat('#ffffff', 0, 0.1, '#ffffff', 1.2);
  allMaterials.push(catchMat);
  const catchlight = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius * 0.14, 10, 10), catchMat);
  catchlight.position.set(eyeRadius * 0.2, eyeRadius * 0.22, 0.04);
  pupilGroup.add(catchlight);

  eyePivot.add(pupilGroup);

  // Eyelids for natural blinking & winking
  const lidMat = makeMat(f.primaryColor, f.metalness, f.roughness);
  allMaterials.push(lidMat);
  const upperGeo = new THREE.SphereGeometry(eyeRadius * 1.18, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
  upperGeo.scale(1.14, 1.15, 0.65);
  const upperLid = new THREE.Mesh(upperGeo, lidMat);
  upperLid.position.z = 0.015;
  upperLid.rotation.x = -1.15; // open pose

  const lowerGeo = new THREE.SphereGeometry(eyeRadius * 1.16, 22, 16, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  lowerGeo.scale(1.14, 1.12, 0.63);
  const lowerLid = new THREE.Mesh(lowerGeo, lidMat);
  lowerLid.position.z = 0.015;
  lowerLid.rotation.x = 1.05; // open pose

  eyePivot.add(upperLid);
  eyePivot.add(lowerLid);

  // Eye socket rim
  const rimMat = makeMat(f.accentColor, Math.min(0.85, f.metalness + 0.2), 0.3);
  allMaterials.push(rimMat);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(eyeRadius * 1.08, 0.026, 10, 28), rimMat);
  rim.scale.set(1.12, isAnime ? 1.2 : isVisorGlow ? 0.72 : 0.95, 0.6);
  rim.position.z = 0.03;
  eyePivot.add(rim);

  return { eyePivot, pupilGroup, upperLid, lowerLid };
}

export function buildThreeMask(mask: MaskDefinition): RiggedMaskInstance {
  const f = mask.features;
  const root = new THREE.Group();
  const headGroup = new THREE.Group();
  root.add(headGroup);

  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const allMaterials: THREE.MeshStandardMaterial[] = [];

  const primaryMat = makeMat(f.primaryColor, f.metalness, f.roughness);
  const secondaryMat = makeMat(f.secondaryColor, f.metalness * 0.8, Math.min(0.9, f.roughness + 0.1));
  const accentMat = makeMat(f.accentColor, Math.min(0.95, f.metalness + 0.15), 0.3);
  const glowAccentMat = makeMat(f.accentColor, 0.3, 0.2, f.glowColor, 0.65);
  allMaterials.push(primaryMat, secondaryMat, accentMat, glowAccentMat);
  emissiveMaterials.push(glowAccentMat);

  // 1. Faceplate / Cranium (sculpted contoured shell so it wraps the user's face naturally)
  const isVisorOnly = f.baseShape === 'visor';
  if (!isVisorOnly) {
    const faceGeo = new THREE.SphereGeometry(1.0, 32, 28, 0, Math.PI * 2, 0.15, Math.PI * 0.78);
    if (f.baseShape === 'alien') {
      faceGeo.scale(0.96, 1.28, 0.76);
    } else if (f.baseShape === 'feline' || f.baseShape === 'canine') {
      faceGeo.scale(1.04, 1.08, 0.72);
    } else if (f.baseShape === 'armored' || f.baseShape === 'mecha') {
      faceGeo.scale(1.02, 1.14, 0.78);
    } else if (f.baseShape === 'carnival') {
      faceGeo.scale(1.05, 0.62, 0.6);
    } else {
      faceGeo.scale(1.02, 1.12, 0.74);
    }
    const faceMesh = new THREE.Mesh(faceGeo, primaryMat);
    faceMesh.position.set(0, f.baseShape === 'carnival' ? 0.22 : 0.02, -0.22);
    headGroup.add(faceMesh);

    // Cheekbones / facial contour plates
    const cheekGeo = new THREE.SphereGeometry(0.36, 18, 16);
    cheekGeo.scale(1.1, 0.68, 0.55);
    const leftCheek = new THREE.Mesh(cheekGeo, secondaryMat);
    leftCheek.position.set(-0.56, -0.08, 0.22);
    leftCheek.rotation.z = 0.22;
    const rightCheek = new THREE.Mesh(cheekGeo, secondaryMat);
    rightCheek.position.set(0.56, -0.08, 0.22);
    rightCheek.rotation.z = -0.22;
    headGroup.add(leftCheek, rightCheek);
  } else {
    // Sleek cyber/anime visor frame
    const visorBand = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.08, 12, 36, Math.PI * 1.15), primaryMat);
    visorBand.rotation.x = Math.PI * 0.5;
    visorBand.rotation.z = -Math.PI * 0.075;
    visorBand.position.set(0, 0.22, -0.06);
    headGroup.add(visorBand);
  }

  // 2. Forehead crest / crown / stripes / mane
  if (f.hasMane) {
    const maneGroup = new THREE.Group();
    const petalGeo = new THREE.ConeGeometry(0.34, 0.78, 8);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, i % 2 === 0 ? accentMat : primaryMat);
      petal.position.set(Math.cos(angle) * 1.12, Math.sin(angle) * 1.16 + 0.05, -0.24);
      petal.rotation.z = angle - Math.PI / 2;
      maneGroup.add(petal);
    }
    headGroup.add(maneGroup);
  }

  if (f.hasStripes) {
    for (let s = -2; s <= 2; s++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.06), accentMat);
      stripe.position.set(s * 0.16, 0.62 - Math.abs(s) * 0.04, 0.45);
      stripe.rotation.z = s * -0.14;
      headGroup.add(stripe);
    }
  }

  if (f.hasVisor) {
    const visorMat = makeMat(f.accentColor, 0.4, 0.1, f.glowColor, 0.45);
    visorMat.opacity = 0.42;
    allMaterials.push(visorMat);
    emissiveMaterials.push(visorMat);
    const visorGeo = new THREE.CylinderGeometry(0.86, 0.86, 0.34, 28, 1, true, -Math.PI * 0.38, Math.PI * 0.76);
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.2, -0.08);
    headGroup.add(visor);
  }

  // 3. Ears & Horns
  let leftEar: THREE.Group | undefined;
  let rightEar: THREE.Group | undefined;
  if (f.ears && f.ears !== 'none') {
    leftEar = new THREE.Group();
    rightEar = new THREE.Group();

    if (f.ears === 'pointed-cat' || f.ears === 'wolf') {
      const earH = f.ears === 'wolf' ? 0.68 : 0.54;
      const outerGeo = new THREE.ConeGeometry(0.24, earH, 12);
      const innerGeo = new THREE.ConeGeometry(0.14, earH * 0.72, 10);
      const lOut = new THREE.Mesh(outerGeo, primaryMat);
      const lIn = new THREE.Mesh(innerGeo, secondaryMat);
      lIn.position.set(0, -0.02, 0.08);
      leftEar.add(lOut, lIn);
      leftEar.position.set(-0.68, 0.92, -0.12);
      leftEar.rotation.z = 0.34;

      const rOut = new THREE.Mesh(outerGeo, primaryMat);
      const rIn = new THREE.Mesh(innerGeo, secondaryMat);
      rIn.position.set(0, -0.02, 0.08);
      rightEar.add(rOut, rIn);
      rightEar.position.set(0.68, 0.92, -0.12);
      rightEar.rotation.z = -0.34;
    } else if (f.ears === 'lion-round' || f.ears === 'bear') {
      const earGeo = new THREE.SphereGeometry(0.25, 16, 16);
      earGeo.scale(1, 1, 0.55);
      const innerGeo = new THREE.SphereGeometry(0.14, 14, 14);
      innerGeo.scale(1, 1, 0.55);
      leftEar.add(new THREE.Mesh(earGeo, primaryMat), Object.assign(new THREE.Mesh(innerGeo, secondaryMat), { position: new THREE.Vector3(0, 0, 0.08) }));
      leftEar.position.set(-0.74, 0.84, -0.14);
      rightEar.add(new THREE.Mesh(earGeo, primaryMat), Object.assign(new THREE.Mesh(innerGeo, secondaryMat), { position: new THREE.Vector3(0, 0, 0.08) }));
      rightEar.position.set(0.74, 0.84, -0.14);
    } else if (f.ears === 'horn-curved') {
      const hornGeo = new THREE.ConeGeometry(0.16, 0.82, 12);
      const lHorn = new THREE.Mesh(hornGeo, accentMat);
      lHorn.rotation.z = 0.55;
      lHorn.rotation.x = -0.25;
      leftEar.add(lHorn);
      leftEar.position.set(-0.62, 0.96, -0.05);

      const rHorn = new THREE.Mesh(hornGeo, accentMat);
      rHorn.rotation.z = -0.55;
      rHorn.rotation.x = -0.25;
      rightEar.add(rHorn);
      rightEar.position.set(0.62, 0.96, -0.05);
    } else if (f.ears === 'elf') {
      const elfGeo = new THREE.ConeGeometry(0.12, 0.62, 10);
      const lElf = new THREE.Mesh(elfGeo, primaryMat);
      lElf.rotation.z = 1.15;
      leftEar.add(lElf);
      leftEar.position.set(-1.02, 0.25, -0.18);

      const rElf = new THREE.Mesh(elfGeo, primaryMat);
      rElf.rotation.z = -1.15;
      rightEar.add(rElf);
      rightEar.position.set(1.02, 0.25, -0.18);
    } else if (f.ears === 'mech-fin') {
      const finGeo = new THREE.BoxGeometry(0.12, 0.58, 0.34);
      leftEar.add(new THREE.Mesh(finGeo, glowAccentMat));
      leftEar.position.set(-0.98, 0.28, -0.15);
      leftEar.rotation.z = 0.12;
      rightEar.add(new THREE.Mesh(finGeo, glowAccentMat));
      rightEar.position.set(0.98, 0.28, -0.15);
      rightEar.rotation.z = -0.12;
    }

    headGroup.add(leftEar, rightEar);
  }

  // Optional glowing halo / cosmic ring
  let haloMesh: THREE.Mesh | undefined;
  if (f.hasHalo) {
    const haloGeo = new THREE.TorusGeometry(0.95, 0.032, 12, 48);
    haloMesh = new THREE.Mesh(haloGeo, glowAccentMat);
    haloMesh.position.set(0, 1.25, -0.2);
    haloMesh.rotation.x = Math.PI * 0.42;
    headGroup.add(haloMesh);
  }

  // 4. Independent Eye Rigs (Left & Right)
  const leftRig = buildEyeRig(mask, emissiveMaterials, allMaterials);
  leftRig.eyePivot.position.set(-0.37, 0.21, 0.46);
  const rightRig = buildEyeRig(mask, emissiveMaterials, allMaterials);
  rightRig.eyePivot.position.set(0.37, 0.21, 0.46);
  headGroup.add(leftRig.eyePivot, rightRig.eyePivot);

  // 5. Dynamic Eyebrows
  const browGeo =
    f.browStyle === 'armored' || f.browStyle === 'cyber'
      ? new THREE.BoxGeometry(0.38, 0.08, 0.08)
      : new THREE.CapsuleGeometry(0.045, 0.28, 6, 12);
  if (f.browStyle !== 'armored' && f.browStyle !== 'cyber') {
    browGeo.rotateZ(Math.PI / 2);
  }
  const leftBrow = new THREE.Mesh(browGeo, accentMat);
  leftBrow.position.set(-0.37, 0.46, 0.48);
  leftBrow.rotation.z = f.browStyle === 'fierce' ? -0.18 : 0.05;

  const rightBrow = new THREE.Mesh(browGeo, accentMat);
  rightBrow.position.set(0.37, 0.46, 0.48);
  rightBrow.rotation.z = f.browStyle === 'fierce' ? 0.18 : -0.05;
  headGroup.add(leftBrow, rightBrow);

  // 6. Nose / Snout / Beak
  if (f.hasBeak) {
    const beakGeo = new THREE.ConeGeometry(0.22, 0.56, 6);
    beakGeo.rotateX(Math.PI * 0.55);
    const beak = new THREE.Mesh(beakGeo, accentMat);
    beak.position.set(0, -0.02, 0.68);
    headGroup.add(beak);
  } else if (f.hasSnout) {
    const snoutGeo = new THREE.SphereGeometry(0.28, 18, 14);
    snoutGeo.scale(1.12, 0.72, 0.95);
    const snout = new THREE.Mesh(snoutGeo, secondaryMat);
    snout.position.set(0, -0.14, 0.56);
    headGroup.add(snout);

    const noseGeo = new THREE.SphereGeometry(0.11, 14, 12);
    noseGeo.scale(1.2, 0.85, 0.8);
    const noseMesh = new THREE.Mesh(noseGeo, accentMat);
    noseMesh.position.set(0, -0.05, 0.78);
    headGroup.add(noseMesh);
  } else if (!isVisorOnly) {
    const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.14), secondaryMat);
    noseBridge.position.set(0, 0.04, 0.54);
    noseBridge.rotation.x = -0.18;
    headGroup.add(noseBridge);
  }

  // 7. Articulated Lower Jaw / Mouth Group
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.34, 0.36);

  if (f.baseShape !== 'carnival' && !isVisorOnly) {
    const jawGeo = new THREE.SphereGeometry(0.42, 20, 14, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55);
    jawGeo.scale(1.05, 0.85, 0.85);
    const jawMesh = new THREE.Mesh(jawGeo, f.mouthStyle === 'plated' ? accentMat : secondaryMat);
    jawMesh.position.set(0, -0.05, 0.08);
    jawGroup.add(jawMesh);

    if (f.mouthStyle === 'fangs') {
      const fangMat = makeMat('#ffffff', 0.1, 0.2);
      allMaterials.push(fangMat);
      const fangGeo = new THREE.ConeGeometry(0.045, 0.16, 8);
      const lf = new THREE.Mesh(fangGeo, fangMat);
      lf.position.set(-0.14, 0.04, 0.32);
      const rf = new THREE.Mesh(fangGeo, fangMat);
      rf.position.set(0.14, 0.04, 0.32);
      jawGroup.add(lf, rf);
    } else if (f.mouthStyle === 'vent') {
      for (let v = -1; v <= 1; v++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.032, 0.05), glowAccentMat);
        bar.position.set(0, v * 0.06, 0.36);
        jawGroup.add(bar);
      }
    } else if (f.mouthStyle === 'stitched') {
      for (let st = -2; st <= 2; st++) {
        const stitch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.04), glowAccentMat);
        stitch.position.set(st * 0.09, 0.02, 0.36);
        jawGroup.add(stitch);
      }
    }
  }
  headGroup.add(jawGroup);

  return {
    root,
    headGroup,
    leftEyePivot: leftRig.eyePivot,
    rightEyePivot: rightRig.eyePivot,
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
    haloMesh,
    emissiveMaterials,
    allMaterials,
    basePrimaryColor: new THREE.Color(f.primaryColor),
    baseEyeGlowColor: new THREE.Color(f.glowColor),
  };
}

/**
 * Updates the rigged 3D mask in real time from smoothed face tracking + eye sync + customization.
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

  // Map normalized [0..1] face coordinates into Three.js orthographic/perspective plane
  const aspect = viewportW / Math.max(1, viewportH);
  const frustumH = 4.0;
  const frustumW = frustumH * aspect;

  const normX = mirrored ? 1 - face.centerX : face.centerX;
  const normY = face.centerY;

  const worldX = (normX - 0.5) * frustumW + custom.offsetX * frustumW * 0.4;
  const worldY = (0.5 - normY) * frustumH - custom.offsetY * frustumH * 0.4;

  rig.root.position.set(worldX, worldY, 0);

  // Scale mask accurately to inter-ocular distance
  const baseScale = Math.max(0.28, face.faceScale * frustumW * 1.18) * custom.size;
  rig.root.scale.setScalar(baseScale);

  // Head rotation (mirror yaw & roll if camera preview is mirrored)
  const yawSign = mirrored ? 1 : -1;
  const rollSign = mirrored ? 1 : -1;
  const customRollRad = (custom.rotation * Math.PI) / 180;
  rig.headGroup.rotation.set(
    face.pitch * 0.85,
    face.yaw * 0.9 * yawSign,
    face.roll * rollSign + customRollRad
  );

  // ================= REAL-TIME EYE SYNCHRONIZATION =================
  if (mask.supportsEyeSync) {
    // Independent left/right eye openness (remember mirrored mapping for viewer perspective)
    const visualLeftOpen = mirrored ? face.rightEyeOpen : face.leftEyeOpen;
    const visualRightOpen = mirrored ? face.leftEyeOpen : face.rightEyeOpen;

    const eyeFactor = custom.eyeIntensity;
    const lClosedAmt = Math.max(0, Math.min(1, (1 - visualLeftOpen) * eyeFactor));
    const rClosedAmt = Math.max(0, Math.min(1, (1 - visualRightOpen) * eyeFactor));

    // Eyelids smoothly close from open (-1.15) to shut (-0.05)
    rig.leftUpperLid.rotation.x = -1.18 + lClosedAmt * 1.15;
    rig.leftLowerLid.rotation.x = 1.08 - lClosedAmt * 0.95;

    rig.rightUpperLid.rotation.x = -1.18 + rClosedAmt * 1.15;
    rig.rightLowerLid.rotation.x = 1.08 - rClosedAmt * 0.95;

    // Gaze / pupil movement inside sockets
    const px = (mirrored ? -face.pupilX : face.pupilX) * 0.068 * eyeFactor;
    const py = face.pupilY * 0.052 * eyeFactor;
    rig.leftPupil.position.x = px;
    rig.leftPupil.position.y = py;
    rig.rightPupil.position.x = px;
    rig.rightPupil.position.y = py;
  }

  // ================= EYEBROW ANIMATION =================
  if (mask.supportsBrowSync) {
    const lBrowRaise = mirrored ? face.browRaiseRight : face.browRaiseLeft;
    const rBrowRaise = mirrored ? face.browRaiseLeft : face.browRaiseRight;
    const furrow = face.browFurrow;
    rig.leftBrow.position.y = 0.46 + lBrowRaise * 0.1 - furrow * 0.06;
    rig.rightBrow.position.y = 0.46 + rBrowRaise * 0.1 - furrow * 0.06;
  }

  // ================= MOUTH & SMILE ANIMATION =================
  if (mask.supportsMouthSync) {
    const jawAmt = Math.min(1.2, face.jawOpen * custom.mouthIntensity);
    rig.jawGroup.position.y = -0.34 - jawAmt * 0.18;
    rig.jawGroup.rotation.x = jawAmt * 0.36;
    const smileScale = 1 + face.smile * 0.14 * custom.mouthIntensity;
    rig.jawGroup.scale.set(smileScale, 1, 1);
  }

  // Subtle ambient animation for ears & halo
  if (rig.leftEar && rig.rightEar) {
    const earTwitch = Math.sin(timeSec * 3.1) * 0.03 + face.browRaiseLeft * 0.08;
    rig.leftEar.rotation.x = earTwitch;
    rig.rightEar.rotation.x = -earTwitch * 0.6;
  }
  if (rig.haloMesh) {
    rig.haloMesh.rotation.z = timeSec * 0.8;
  }

  // ================= CUSTOMIZATION (Opacity, Brightness, Tint, Eye Glow) =================
  const tint = new THREE.Color(custom.tintColor || '#ffffff');
  const isNeutralTint = custom.tintColor.toLowerCase() === '#ffffff';
  for (const mat of rig.allMaterials) {
    mat.opacity = custom.opacity;
  }
  if (rig.allMaterials[0]) {
    const c = rig.basePrimaryColor.clone();
    if (!isNeutralTint) c.lerp(tint, 0.55);
    c.multiplyScalar(custom.brightness);
    rig.allMaterials[0].color.copy(c);
  }
  for (const em of rig.emissiveMaterials) {
    em.emissiveIntensity = 0.35 + custom.eyeGlow * 1.15;
    if (!isNeutralTint) {
      em.emissive.copy(rig.baseEyeGlowColor).lerp(tint, 0.45);
    } else {
      em.emissive.copy(rig.baseEyeGlowColor);
    }
  }
}
