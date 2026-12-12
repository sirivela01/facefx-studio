import * as THREE from 'three';

export interface HelmetThemeSpec {
  baseColor: string;
  panelColor: string;
  accentColor: string;
  glowColor: string;
  trimColor: string;
  isFarmerHat: boolean;
  isDemon: boolean;
  isWarrior: boolean;
}

const helmetTextureCache = new Map<
  string,
  { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }
>();

export function getHelmetThemeForSilhouette(silhouette: string): HelmetThemeSpec {
  switch (silhouette) {
    case 'red-demon-cyber-ai-image':
      return {
        baseColor: '#07080c',
        panelColor: '#11131b',
        accentColor: '#ef4444',
        glowColor: '#38bdf8',
        trimColor: '#dc2626',
        isFarmerHat: false,
        isDemon: true,
        isWarrior: false,
      };
    case 'farmer-guardian-cyber-ai-image':
      return {
        baseColor: '#050d08',
        panelColor: '#0b1a11',
        accentColor: '#eab308',
        glowColor: '#22c55e',
        trimColor: '#16a34a',
        isFarmerHat: true,
        isDemon: false,
        isWarrior: false,
      };
    case 'golden-cyber-ai-image':
      return {
        baseColor: '#0d0b07',
        panelColor: '#1c160c',
        accentColor: '#f59e0b',
        glowColor: '#38bdf8',
        trimColor: '#fbbf24',
        isFarmerHat: false,
        isDemon: false,
        isWarrior: false,
      };
    case 'golden-warrior-image':
      return {
        baseColor: '#110d07',
        panelColor: '#241a0a',
        accentColor: '#f59e0b',
        glowColor: '#fbbf24',
        trimColor: '#d97706',
        isFarmerHat: false,
        isDemon: false,
        isWarrior: true,
      };
    case 'cyber-ai-image':
    default:
      return {
        baseColor: '#060a14',
        panelColor: '#0e172a',
        accentColor: '#0ea5e9',
        glowColor: '#22d3ee',
        trimColor: '#38bdf8',
        isFarmerHat: false,
        isDemon: false,
        isWarrior: false,
      };
  }
}

function getOrCreateHelmetTextures(silhouette: string, theme: HelmetThemeSpec) {
  const cached = helmetTextureCache.get(silhouette);
  if (cached) return cached;

  const S = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = S;
  colorCanvas.height = S;
  const cCtx = colorCanvas.getContext('2d');

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = S;
  glowCanvas.height = S;
  const gCtx = glowCanvas.getContext('2d');

  if (cCtx && gCtx) {
    // Base metallic armor fill
    const bgGrad = cCtx.createLinearGradient(0, 0, 0, S);
    bgGrad.addColorStop(0, theme.panelColor);
    bgGrad.addColorStop(0.5, theme.baseColor);
    bgGrad.addColorStop(1, '#04060b');
    cCtx.fillStyle = bgGrad;
    cCtx.fillRect(0, 0, S, S);

    gCtx.fillStyle = '#000000';
    gCtx.fillRect(0, 0, S, S);

    // Armored hexagonal / paneled plate grid
    cCtx.strokeStyle = 'rgba(255,255,255,0.08)';
    cCtx.lineWidth = 2;
    const step = 64;
    for (let y = 0; y <= S; y += step) {
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(S, y);
      cCtx.stroke();
    }
    for (let x = 0; x <= S; x += step) {
      cCtx.beginPath();
      cCtx.moveTo(x, 0);
      cCtx.lineTo(x, S);
      cCtx.stroke();
    }

    // Diagonal cybernetic armor seams & glowing circuit traces
    const drawTrace = (x1: number, y1: number, x2: number, y2: number, col: string, w: number) => {
      for (const targetCtx of [cCtx, gCtx]) {
        targetCtx.strokeStyle = col;
        targetCtx.lineWidth = w;
        targetCtx.beginPath();
        targetCtx.moveTo(x1, y1);
        targetCtx.lineTo(x2, y2);
        targetCtx.stroke();
      }
    };

    const drawNode = (x: number, y: number, r: number, col: string) => {
      for (const targetCtx of [cCtx, gCtx]) {
        targetCtx.fillStyle = col;
        targetCtx.beginPath();
        targetCtx.arc(x, y, r, 0, Math.PI * 2);
        targetCtx.fill();
      }
    };

    // Symmetrical cranial circuit ribs & metallic accent bands
    for (let row = 0; row < 8; row++) {
      const y = row * 64 + 32;
      drawTrace(0, y, 160, y + 24, theme.glowColor, 2.2);
      drawTrace(160, y + 24, 352, y + 24, theme.accentColor, 2.6);
      drawTrace(352, y + 24, S, y, theme.glowColor, 2.2);
      drawNode(160, y + 24, 4.5, theme.glowColor);
      drawNode(352, y + 24, 4.5, theme.glowColor);
    }

    // Central occipital dorsal spine highlight
    drawTrace(S * 0.5, 0, S * 0.5, S, theme.accentColor, 5);
    drawTrace(S * 0.5 - 18, 0, S * 0.5 - 18, S, theme.glowColor, 2);
    drawTrace(S * 0.5 + 18, 0, S * 0.5 + 18, S, theme.glowColor, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(glowCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.needsUpdate = true;

  const bundle = { map, emissiveMap };
  helmetTextureCache.set(silhouette, bundle);
  return bundle;
}

/**
 * Builds a complete 360-degree 3D character helmet shell (cranium, scalp, temples,
 * cybernetic ear pods, back occipital armor, and neck collar) that wraps behind
 * and around the preserved front character mask.
 */
export function buildFullHeadHelmetGroup(
  silhouette: string,
  W: number,
  H: number,
  shiftY: number,
  allMaterials: THREE.Material[],
  tintableMaterials: THREE.MeshStandardMaterial[],
  emissiveMaterials: THREE.MeshStandardMaterial[]
): THREE.Group {
  const group = new THREE.Group();
  const theme = getHelmetThemeForSilhouette(silhouette);
  const { map, emissiveMap } = getOrCreateHelmetTextures(silhouette, theme);

  const shellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap,
    emissiveIntensity: 0.72,
    metalness: 0.76,
    roughness: 0.24,
    envMapIntensity: 2.1,
    side: THREE.DoubleSide,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(theme.trimColor),
    emissive: new THREE.Color(theme.accentColor),
    emissiveIntensity: 0.45,
    metalness: 0.85,
    roughness: 0.18,
    envMapIntensity: 2.4,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(theme.glowColor),
    emissive: new THREE.Color(theme.glowColor),
    emissiveIntensity: 1.35,
    metalness: 0.3,
    roughness: 0.2,
  });

  const darkSealMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#04070e'),
    metalness: 0.65,
    roughness: 0.38,
    side: THREE.DoubleSide,
  });

  allMaterials.push(shellMat, trimMat, glowMat, darkSealMat);
  tintableMaterials.push(shellMat, trimMat);
  emissiveMaterials.push(shellMat, glowMat);

  // 1. Sculpted 3D Cranium, Scalp & Back-of-Head Dome (extends cleanly down to nape/neck collar)
  const craniumGeo = new THREE.SphereGeometry(1, 36, 28);
  const cPos = craniumGeo.attributes.position;
  const rx = W * 0.385;
  const ry = theme.isFarmerHat ? H * 0.44 : H * 0.50;
  const rz = 0.98;
  const centerY = theme.isFarmerHat ? H * -0.02 + shiftY * 0.12 : H * 0.04 + shiftY * 0.12;
  const centerZ = -0.80;

  for (let i = 0; i < cPos.count; i++) {
    const nx = cPos.getX(i);
    const ny = cPos.getY(i);
    const nz = cPos.getZ(i);

    let x = nx * rx;
    let y = ny * ry + centerY;
    let z = nz * rz + centerZ;

    // Taper temples slightly narrower than parietal side walls
    if (ny > 0.15 && Math.abs(nx) > 0.4) {
      x *= 1.0 - 0.08 * ny;
    }
    // Keep occipital back & lower jaw-base full enough to seal cleanly into neck collar
    if (ny < -0.25) {
      const botT = (-0.25 - ny) / 0.75;
      x *= 1.0 - 0.12 * botT;
      if (nz < 0) {
        z -= 0.12 * botT;
      }
    }
    // Recess front hemisphere behind the front character face mask so it never clips forward
    if (nz > 0.25 && Math.abs(nx) < 0.78 && ny > -0.82 && ny < 0.72) {
      z = Math.min(z, -0.14);
    }
    // On Farmer Guardian, keep upper crown cleanly underneath the wide-brimmed hat dome
    if (theme.isFarmerHat && y > H * 0.30) {
      y = H * 0.30 + (y - H * 0.30) * 0.20;
    }

    cPos.setXYZ(i, x, y, z);
  }
  craniumGeo.computeVertexNormals();
  const craniumMesh = new THREE.Mesh(craniumGeo, shellMat);
  craniumMesh.renderOrder = 0;
  group.add(craniumMesh);

  // 1b. Solid 360° Rear Occipital, Side-Jaw & Nape Armor Wrap (seals lower-back & under-ear gap into neck collar)
  const napeGeo = new THREE.CylinderGeometry(rx * 0.94, rx * 0.72, H * 0.50, 32, 4, false);
  const nPos = napeGeo.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const nx = nPos.getX(i);
    const ny = nPos.getY(i);
    let nz = nPos.getZ(i) - 0.80;
    // Clamp front of nape cylinder cleanly behind the front mask face plane
    if (nz > -0.16 && Math.abs(nx) < rx * 0.76) {
      nz = -0.16;
    }
    nPos.setXYZ(i, nx, ny - H * 0.28, nz);
  }
  napeGeo.computeVertexNormals();
  const napeMesh = new THREE.Mesh(napeGeo, shellMat);
  napeMesh.renderOrder = 0;
  group.add(napeMesh);

  // 2. Left & Right Cybernetic Ear Pods + Glowing Audio Rings
  const earX = rx * 0.99;
  const earY = -0.06 * H;
  const earZ = -0.68;
  for (const side of [-1, 1] as const) {
    const earPod = new THREE.Group();
    earPod.position.set(side * earX, earY, earZ);
    earPod.rotation.z = Math.PI / 2;

    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.15, 24), shellMat);
    housing.renderOrder = 0;
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.024, 12, 24), trimMat);
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.y = side * -0.075;
    outerRim.renderOrder = 0;

    const neonRing = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 10, 24), glowMat);
    neonRing.rotation.x = Math.PI / 2;
    neonRing.position.y = side * -0.082;
    neonRing.renderOrder = 0;

    earPod.add(housing, outerRim, neonRing);
    group.add(earPod);
  }

  // 3. Occipital Dorsal Spine Ridge (visible on Side & Back 180° views)
  const spineGeo = new THREE.BoxGeometry(0.16, ry * 1.15, 0.14);
  const spineMesh = new THREE.Mesh(spineGeo, trimMat);
  spineMesh.position.set(0, centerY + 0.05, centerZ - rz * 0.92);
  spineMesh.rotation.x = 0.18;
  spineMesh.renderOrder = 0;
  group.add(spineMesh);

  const spineGlow = new THREE.Mesh(new THREE.BoxGeometry(0.05, ry * 1.05, 0.16), glowMat);
  spineGlow.position.copy(spineMesh.position);
  spineGlow.rotation.copy(spineMesh.rotation);
  spineGlow.renderOrder = 0;
  group.add(spineGlow);

  // 4. Smooth Neck Collar Seal (connects chin/jawline and back skull toward neck)
  const neckCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(rx * 0.72, rx * 0.76, H * 0.28, 28, 1, false),
    darkSealMat
  );
  neckCollar.position.set(0, -H * 0.47, -0.78);
  neckCollar.renderOrder = 0;
  group.add(neckCollar);

  const collarRim = new THREE.Mesh(
    new THREE.TorusGeometry(rx * 0.74, 0.022, 10, 32),
    glowMat
  );
  collarRim.rotation.x = Math.PI / 2;
  collarRim.position.set(0, -H * 0.50, -0.78);
  collarRim.renderOrder = 0;
  group.add(collarRim);

  // 5. Character-Specific 3D Side/Back Accents
  if (theme.isDemon) {
    for (const side of [-1, 1] as const) {
      const finGeo = new THREE.ConeGeometry(0.12, 0.72, 6);
      const fin = new THREE.Mesh(finGeo, trimMat);
      fin.position.set(side * rx * 0.76, centerY + ry * 0.48, -0.52);
      fin.rotation.set(-0.62, 0, side * -0.42);
      fin.renderOrder = 0;
      group.add(fin);
    }
  }

  return group;
}
