import * as THREE from 'three';
import { CharacterGeometryFeatures } from '@/types/studio';

export interface CharacterPbrMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

const texCache = new Map<string, CharacterPbrMaps>();

export function getCharacterPbrTextures(
  id: string,
  features: CharacterGeometryFeatures
): CharacterPbrMaps {
  const cached = texCache.get(id);
  if (cached) return cached;

  const S = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = S;
  colCanvas.height = S;
  const cCtx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = S;
  bumpCanvas.height = S;
  const bCtx = bumpCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = S;
  emCanvas.height = S;
  const eCtx = emCanvas.getContext('2d')!;

  // Base gradient fill
  const grad = cCtx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, features.primaryColor);
  grad.addColorStop(0.65, features.primaryColor);
  grad.addColorStop(1, features.secondaryColor);
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, S, S);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, S, S);

  const kind = features.textureKind;

  if (kind === 'tiger-stripes') {
    cCtx.fillStyle = features.secondaryColor;
    bCtx.fillStyle = '#909090';
    for (let i = 0; i < 16; i++) {
      const y = (i / 16) * S;
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.quadraticCurveTo(S * 0.28, y + 18, S * 0.45, y - 6);
      cCtx.quadraticCurveTo(S * 0.25, y + 32, 0, y + 22);
      cCtx.fill();

      cCtx.beginPath();
      cCtx.moveTo(S, y + 12);
      cCtx.quadraticCurveTo(S * 0.72, y + 28, S * 0.55, y + 4);
      cCtx.quadraticCurveTo(S * 0.75, y + 40, S, y + 32);
      cCtx.fill();
    }
    // Fine directional fur strokes
    cCtx.strokeStyle = 'rgba(255,255,255,0.08)';
    bCtx.strokeStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 420; i++) {
      const fx = ((i * 73) % S);
      const fy = ((i * 137) % S);
      cCtx.beginPath();
      cCtx.moveTo(fx, fy);
      cCtx.lineTo(fx + (fx < S / 2 ? -6 : 6), fy + 14);
      cCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(fx, fy);
      bCtx.lineTo(fx + (fx < S / 2 ? -6 : 6), fy + 14);
      bCtx.stroke();
    }
  } else if (kind === 'lion-fur' || kind === 'wolf-fur' || kind === 'feathered-gold') {
    for (let i = 0; i < 650; i++) {
      const fx = (i * 97) % S;
      const fy = (i * 193) % S;
      const bright = i % 2 === 0;
      cCtx.strokeStyle = bright ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.16)';
      cCtx.lineWidth = kind === 'feathered-gold' ? 2.6 : 1.8;
      cCtx.beginPath();
      cCtx.moveTo(fx, fy);
      cCtx.lineTo(fx + (fx < S / 2 ? -8 : 8), fy + 18);
      cCtx.stroke();

      bCtx.strokeStyle = bright ? '#b8b8b8' : '#585858';
      bCtx.lineWidth = 2;
      bCtx.beginPath();
      bCtx.moveTo(fx, fy);
      bCtx.lineTo(fx + (fx < S / 2 ? -8 : 8), fy + 18);
      bCtx.stroke();
    }
  } else if (kind === 'dragon-scales') {
    const r = 22;
    for (let row = 0; row < S / (r * 0.85) + 2; row++) {
      for (let col = 0; col < S / (r * 1.4) + 2; col++) {
        const cx = col * r * 1.4 + (row % 2 === 0 ? 0 : r * 0.7);
        const cy = row * r * 0.85;
        cCtx.strokeStyle = 'rgba(0,0,0,0.35)';
        cCtx.lineWidth = 2;
        cCtx.beginPath();
        cCtx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
        cCtx.stroke();

        bCtx.fillStyle = '#c8c8c8';
        bCtx.beginPath();
        bCtx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  } else if (kind === 'titanium-mecha' || kind === 'cyber-carbon' || kind === 'super-alloy') {
    // Panel lines & glowing circuit seams
    cCtx.strokeStyle = 'rgba(255,255,255,0.14)';
    bCtx.strokeStyle = '#383838';
    cCtx.lineWidth = 2.5;
    bCtx.lineWidth = 3;
    for (let g = 64; g < S; g += 64) {
      cCtx.beginPath();
      cCtx.moveTo(0, g);
      cCtx.lineTo(S, g);
      cCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, g);
      bCtx.lineTo(S, g);
      bCtx.stroke();
    }
    if (kind !== 'super-alloy') {
      eCtx.strokeStyle = features.glowColor;
      eCtx.lineWidth = 3;
      for (let y = 96; y < S; y += 128) {
        eCtx.beginPath();
        eCtx.moveTo(0, y);
        eCtx.lineTo(140, y + 20);
        eCtx.lineTo(372, y + 20);
        eCtx.lineTo(S, y);
        eCtx.stroke();
      }
    }
  } else if (kind === 'bronze-armor' || kind === 'samurai-lacquer' || kind === 'celestial-gold') {
    // Engraved filigree bands & brushed metal grain
    cCtx.strokeStyle = 'rgba(255,235,180,0.16)';
    for (let y = 0; y < S; y += 6) {
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(S, y);
      cCtx.stroke();
    }
    cCtx.strokeStyle = features.accentColor;
    cCtx.lineWidth = 4;
    cCtx.strokeRect(24, 24, S - 48, S - 48);
  } else if (kind === 'anime-cel') {
    // Crisp cel-shaded cheek & temple accent markings
    cCtx.fillStyle = features.accentColor;
    cCtx.beginPath();
    cCtx.moveTo(110, 260);
    cCtx.lineTo(185, 290);
    cCtx.lineTo(125, 310);
    cCtx.closePath();
    cCtx.fill();

    cCtx.beginPath();
    cCtx.moveTo(S - 110, 260);
    cCtx.lineTo(S - 185, 290);
    cCtx.lineTo(S - 125, 310);
    cCtx.closePath();
    cCtx.fill();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  const bundle = { map, bumpMap, emissiveMap };
  texCache.set(id, bundle);
  return bundle;
}
