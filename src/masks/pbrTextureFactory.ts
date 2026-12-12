import * as THREE from 'three';
import { MaskTextureKind } from '@/types/studio';

export interface PBRTextureBundle {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const bundleCache = new Map<string, PBRTextureBundle>();

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, isColor: boolean, repeat = 2): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-detail 512x512 procedural PBR maps (diffuse, bump, roughness)
 * tailored for superhero suits, brushed titanium helmets, vibranium weave,
 * symbiote skin, carbon cowls, reptile scales, fur pelts, and weathered bone.
 */
export function getPBRTextureBundle(
  kind: MaskTextureKind,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string
): PBRTextureBundle {
  const key = `${kind}|${primaryHex}|${secondaryHex}|${accentHex}`;
  const existing = bundleCache.get(key);
  if (existing) return existing;

  const S = 512;
  const [diffC, diff] = createCanvas(S);
  const [bumpC, bump] = createCanvas(S);
  const [roughC, rough] = createCanvas(S);

  // Base fills
  diff.fillStyle = primaryHex;
  diff.fillRect(0, 0, S, S);
  bump.fillStyle = '#808080';
  bump.fillRect(0, 0, S, S);
  rough.fillStyle = '#909090';
  rough.fillRect(0, 0, S, S);

  if (kind === 'web-hex') {
    // Micro honeycomb suit fabric + raised dark web lines
    diff.strokeStyle = 'rgba(0,0,0,0.22)';
    bump.strokeStyle = '#606060';
    rough.strokeStyle = '#c0c0c0';
    const r = 10;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    for (let y = -dy; y < S + dy; y += dy) {
      for (let x = -dx, col = 0; x < S + dx; x += dx, col++) {
        const cy = y + (col % 2 === 0 ? 0 : dy / 2);
        diff.beginPath();
        bump.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const px = x + Math.cos(a) * (r * 0.85);
          const py = cy + Math.sin(a) * (r * 0.85);
          if (i === 0) {
            diff.moveTo(px, py);
            bump.moveTo(px, py);
          } else {
            diff.lineTo(px, py);
            bump.lineTo(px, py);
          }
        }
        diff.closePath();
        bump.closePath();
        diff.lineWidth = 1.2;
        bump.lineWidth = 1.6;
        diff.stroke();
        bump.stroke();
      }
    }

    // Raised radial + concentric tactical web pattern
    const cx = S / 2;
    const cy = S / 2;
    diff.strokeStyle = accentHex;
    diff.lineWidth = 4.2;
    bump.strokeStyle = '#ffffff';
    bump.lineWidth = 5;
    rough.strokeStyle = '#404040';
    rough.lineWidth = 4.5;

    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      [diff, bump, rough].forEach((c2d) => {
        c2d.beginPath();
        c2d.moveTo(cx, cy);
        c2d.lineTo(cx + Math.cos(ang) * S, cy + Math.sin(ang) * S);
        c2d.stroke();
      });
    }
    for (let ring = 44; ring < S * 0.72; ring += 46) {
      [diff, bump, rough].forEach((c2d) => {
        c2d.beginPath();
        for (let a = 0; a <= 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          const nextAng = ((a + 1) / 16) * Math.PI * 2;
          const midAng = (ang + nextAng) * 0.5;
          const x1 = cx + Math.cos(ang) * ring;
          const y1 = cy + Math.sin(ang) * ring;
          const mx = cx + Math.cos(midAng) * (ring * 0.9);
          const my = cy + Math.sin(midAng) * (ring * 0.9);
          const x2 = cx + Math.cos(nextAng) * ring;
          const y2 = cy + Math.sin(nextAng) * ring;
          if (a === 0) c2d.moveTo(x1, y1);
          c2d.quadraticCurveTo(mx, my, x2, y2);
        }
        c2d.stroke();
      });
    }
  } else if (kind === 'brushed-alloy' || kind === 'chrome-panel') {
    // Anisotropic brushed metal grain + panel seams + micro-rivets
    for (let y = 0; y < S; y += 2) {
      const shade = 215 + ((Math.sin(y * 1.7) * 20) | 0);
      diff.fillStyle = `rgba(${shade},${shade},${shade},0.06)`;
      diff.fillRect(0, y, S, 1);
      bump.fillStyle = y % 4 === 0 ? '#929292' : '#747474';
      bump.fillRect(0, y, S, 1);
    }
    // Armor panel seam lines
    diff.strokeStyle = 'rgba(0,0,0,0.45)';
    diff.lineWidth = 2.5;
    bump.strokeStyle = '#202020';
    bump.lineWidth = 3;
    [128, 256, 384].forEach((pos) => {
      diff.beginPath();
      diff.moveTo(0, pos);
      diff.lineTo(S, pos);
      diff.stroke();
      bump.beginPath();
      bump.moveTo(0, pos);
      bump.lineTo(S, pos);
      bump.stroke();
    });
    rough.fillStyle = kind === 'chrome-panel' ? '#303030' : '#4a4a4a';
    rough.fillRect(0, 0, S, S);
  } else if (kind === 'vibranium-weave' || kind === 'tactical-kevlar' || kind === 'carbon-cowl') {
    // Interlocking ballistic / carbon fiber diagonal weave
    const step = kind === 'vibranium-weave' ? 14 : 10;
    for (let y = 0; y < S; y += step) {
      for (let x = 0; x < S; x += step) {
        const alt = ((x / step + y / step) | 0) % 2 === 0;
        diff.fillStyle = alt ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.22)';
        diff.fillRect(x, y, step - 1, step - 1);
        bump.fillStyle = alt ? '#a8a8a8' : '#585858';
        bump.fillRect(x, y, step - 1, step - 1);
        rough.fillStyle = alt ? '#666666' : '#a8a8a8';
        rough.fillRect(x, y, step - 1, step - 1);
      }
    }
    if (kind === 'vibranium-weave') {
      // Subtle etched silver/purple geometric accent lines
      diff.strokeStyle = accentHex;
      diff.globalAlpha = 0.28;
      diff.lineWidth = 2;
      for (let i = 64; i < S; i += 128) {
        diff.beginPath();
        diff.moveTo(0, i);
        diff.lineTo(S / 2, i - 36);
        diff.lineTo(S, i);
        diff.stroke();
      }
      diff.globalAlpha = 1;
    }
  } else if (kind === 'symbiote-organic') {
    // Wet glossy organic symbiote muscle tendrils & veins
    rough.fillStyle = '#242424'; // wet specular sheen
    rough.fillRect(0, 0, S, S);
    for (let v = 0; v < 48; v++) {
      const x0 = (v * 53) % S;
      const y0 = (v * 97) % S;
      diff.strokeStyle = v % 3 === 0 ? secondaryHex : 'rgba(255,255,255,0.09)';
      diff.lineWidth = 2 + (v % 4);
      bump.strokeStyle = v % 2 === 0 ? '#e5e5e5' : '#404040';
      bump.lineWidth = 3 + (v % 4);
      [diff, bump].forEach((c2d) => {
        c2d.beginPath();
        c2d.moveTo(x0, y0);
        c2d.bezierCurveTo(x0 + 60, y0 - 40, x0 - 40, y0 + 80, x0 + 90, y0 + 110);
        c2d.stroke();
      });
    }
  } else if (kind === 'scale-armor') {
    const r = 24;
    for (let row = 0; row < S / (r * 0.75) + 2; row++) {
      for (let col = 0; col < S / r + 2; col++) {
        const cx = col * r + (row % 2 === 0 ? 0 : r * 0.5);
        const cy = row * r * 0.75;
        diff.fillStyle = row % 2 === 0 ? primaryHex : secondaryHex;
        diff.strokeStyle = 'rgba(0,0,0,0.55)';
        diff.lineWidth = 2;
        diff.beginPath();
        diff.arc(cx, cy, r * 0.58, 0, Math.PI * 2);
        diff.fill();
        diff.stroke();

        const bGrad = bump.createRadialGradient(cx, cy - 4, 2, cx, cy, r * 0.6);
        bGrad.addColorStop(0, '#ffffff');
        bGrad.addColorStop(1, '#303030');
        bump.fillStyle = bGrad;
        bump.beginPath();
        bump.arc(cx, cy, r * 0.58, 0, Math.PI * 2);
        bump.fill();
      }
    }
  } else if (kind === 'fur-pelt') {
    // Directional realistic fur fibers + natural shading
    for (let i = 0; i < 4200; i++) {
      const fx = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * S;
      const fy = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1) * S;
      const len = 10 + (i % 14);
      diff.strokeStyle = i % 5 === 0 ? secondaryHex : i % 7 === 0 ? accentHex : 'rgba(0,0,0,0.18)';
      diff.globalAlpha = i % 5 === 0 ? 0.22 : 0.28;
      diff.lineWidth = 1.4;
      diff.beginPath();
      diff.moveTo(fx, fy);
      diff.lineTo(fx + ((i % 3) - 1) * 2, fy + len);
      diff.stroke();

      bump.strokeStyle = i % 2 === 0 ? '#c8c8c8' : '#525252';
      bump.lineWidth = 1.3;
      bump.beginPath();
      bump.moveTo(fx, fy);
      bump.lineTo(fx, fy + len);
      bump.stroke();
    }
    diff.globalAlpha = 1;
    rough.fillStyle = '#c8c8c8';
    rough.fillRect(0, 0, S, S);
  } else if (kind === 'lacquer-oni' || kind === 'bone-weathered') {
    // Hammered lacquer or weathered bone cracks & pores
    for (let i = 0; i < 900; i++) {
      const px = Math.abs((Math.sin(i * 31.7) * 43758.5) % 1) * S;
      const py = Math.abs((Math.sin(i * 91.3) * 43758.5) % 1) * S;
      diff.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
      diff.fillRect(px, py, 3, 3);
      bump.fillStyle = i % 2 === 0 ? '#656565' : '#9a9a9a';
      bump.fillRect(px, py, 3, 3);
    }
    if (kind === 'bone-weathered') {
      diff.strokeStyle = 'rgba(25,20,18,0.45)';
      diff.lineWidth = 1.5;
      for (let c = 0; c < 12; c++) {
        const sx = (c * 79) % S;
        const sy = (c * 113) % S;
        diff.beginPath();
        diff.moveTo(sx, sy);
        diff.lineTo(sx + 34, sy + 22);
        diff.lineTo(sx + 58, sy + 8);
        diff.stroke();
      }
    }
    rough.fillStyle = kind === 'lacquer-oni' ? '#383838' : '#b8b8b8';
    rough.fillRect(0, 0, S, S);
  } else if (kind === 'paisley-bandana') {
    // Rich black cotton weave + crisp white paisley & floral scroll art
    diff.fillStyle = '#0c0d12';
    diff.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 4) {
      diff.fillStyle = 'rgba(255,255,255,0.03)';
      diff.fillRect(0, y, S, 1);
      bump.fillStyle = y % 8 === 0 ? '#989898' : '#6c6c6c';
      bump.fillRect(0, y, S, 2);
    }
    diff.strokeStyle = '#f1f5f9';
    diff.fillStyle = '#e2e8f0';
    for (let gy = 48; gy < S; gy += 96) {
      for (let gx = 48; gx < S; gx += 96) {
        diff.lineWidth = 2.2;
        diff.beginPath();
        diff.ellipse(gx, gy, 18, 10, 0.55, 0, Math.PI * 2);
        diff.stroke();
        diff.beginPath();
        diff.arc(gx + 14, gy - 12, 6, 0, Math.PI * 2);
        diff.stroke();
        diff.beginPath();
        diff.arc(gx - 18, gy + 14, 3.5, 0, Math.PI * 2);
        diff.fill();
      }
    }
    rough.fillStyle = '#cccccc';
    rough.fillRect(0, 0, S, S);
  } else if (kind === 'gold-filigree' || kind === 'bronze-engraved') {
    const isBronze = kind === 'bronze-engraved';
    for (let y = 0; y < S; y += 3) {
      diff.fillStyle = isBronze ? 'rgba(0,0,0,0.08)' : 'rgba(255,248,210,0.08)';
      diff.fillRect(0, y, S, 1);
    }
    diff.strokeStyle = isBronze ? 'rgba(35,22,8,0.45)' : 'rgba(120,75,10,0.42)';
    bump.strokeStyle = '#ffffff';
    diff.lineWidth = 2.4;
    bump.lineWidth = 3.2;
    for (let gy = 32; gy < S; gy += 64) {
      for (let gx = 32; gx < S; gx += 64) {
        [diff, bump].forEach((c2d) => {
          c2d.beginPath();
          c2d.arc(gx, gy, 20, 0, Math.PI * 1.4);
          c2d.stroke();
          c2d.beginPath();
          c2d.arc(gx + 10, gy + 10, 12, Math.PI, Math.PI * 2.4);
          c2d.stroke();
        });
      }
    }
    rough.fillStyle = isBronze ? '#525252' : '#2e2e2e';
    rough.fillRect(0, 0, S, S);
  } else if (kind === 'fox-kitsune' || kind === 'porcelain-gloss' || kind === 'joker-paint' || kind === 'divine-blue') {
    // Smooth glossy porcelain / stylized paint grain
    for (let i = 0; i < 400; i++) {
      const px = Math.abs((Math.sin(i * 41.3) * 43758.5) % 1) * S;
      const py = Math.abs((Math.sin(i * 67.1) * 43758.5) % 1) * S;
      diff.fillStyle = 'rgba(255,255,255,0.04)';
      diff.fillRect(px, py, 4, 4);
    }
    rough.fillStyle = kind === 'divine-blue' ? '#9e9e9e' : '#303030';
    rough.fillRect(0, 0, S, S);
  }

  const singleRepeatKinds: MaskTextureKind[] = ['web-hex', 'fox-kitsune', 'joker-paint', 'divine-blue'];
  const repeat = singleRepeatKinds.includes(kind) ? 1 : 2;
  const bundle: PBRTextureBundle = {
    map: finalizeTexture(diffC, true, repeat),
    bumpMap: finalizeTexture(bumpC, false, repeat),
    roughnessMap: finalizeTexture(roughC, false, repeat),
  };
  bundleCache.set(key, bundle);
  return bundle;
}

/**
 * Creates a studio lighting PMREM environment map so metallic helmets,
 * carbon weave, and clearcoat symbiotes reflect crisp specular highlights.
 */
export function createStudioEnvironmentTexture(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0d101c);

  const panelMat1 = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const panelMat2 = new THREE.MeshBasicMaterial({ color: 0xbae6fd });
  const panelMat3 = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const panelMat4 = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const overhead = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), panelMat1);
  overhead.position.set(0, 8.5, 3);
  overhead.rotation.x = Math.PI / 2;

  const leftStrip = new THREE.Mesh(new THREE.PlaneGeometry(5, 13), panelMat2);
  leftStrip.position.set(-7.5, 2.5, 4.5);
  leftStrip.rotation.y = Math.PI / 2.4;

  const rightStrip = new THREE.Mesh(new THREE.PlaneGeometry(5, 13), panelMat3);
  rightStrip.position.set(7.5, 2.5, 4.5);
  rightStrip.rotation.y = -Math.PI / 2.4;

  const frontFill = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), panelMat4);
  frontFill.position.set(0, 3.8, 8.5);
  frontFill.rotation.y = Math.PI;

  const lowerRim = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), panelMat2);
  lowerRim.position.set(0, -6.5, 6);
  lowerRim.rotation.x = -Math.PI / 3;

  envScene.add(overhead, leftStrip, rightStrip, frontFill, lowerRim);

  const target = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  panelMat1.dispose();
  panelMat2.dispose();
  panelMat3.dispose();
  panelMat4.dispose();
  return target.texture;
}
