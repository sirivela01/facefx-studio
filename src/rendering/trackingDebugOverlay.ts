import { SmoothedExpressionState } from '@/animations/expressionSmoother';
import { CharacterHeadCustomization, CharacterHeadDefinition } from '@/types/studio';

function toScreen(
  nx: number,
  ny: number,
  w: number,
  h: number,
  mirrored: boolean,
  zoom: number
): [number, number] {
  const zx = 0.5 + (nx - 0.5) * zoom;
  const zy = 0.5 + (ny - 0.5) * zoom;
  const sx = (mirrored ? 1 - zx : zx) * w;
  const sy = zy * h;
  return [sx, sy];
}

function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  label: string,
  r = 5
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - r - 3, y);
  ctx.lineTo(x + r + 3, y);
  ctx.moveTo(x, y - r - 3);
  ctx.lineTo(x, y + r + 3);
  ctx.stroke();
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(label, x + r + 5, y + 3);
  ctx.restore();
}

export function drawTrackingDebugOverlay(
  ctx: CanvasRenderingContext2D,
  faces: SmoothedExpressionState[],
  width: number,
  height: number,
  mirrored: boolean,
  zoom: number,
  fps: number,
  activeCharacter: CharacterHeadDefinition | null,
  custom: CharacterHeadCustomization
) {
  ctx.save();

  for (const face of faces) {
    // 1. 478 Facial Landmarks point cloud
    if (face.landmarks && face.landmarks.length > 0) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
      let minX = width;
      let minY = height;
      let maxX = 0;
      let maxY = 0;
      for (let i = 0; i < face.landmarks.length; i++) {
        const pt = face.landmarks[i];
        const [sx, sy] = toScreen(pt.x, pt.y, width, height, mirrored, zoom);
        if (sx < minX) minX = sx;
        if (sy < minY) minY = sy;
        if (sx > maxX) maxX = sx;
        if (sy > maxY) maxY = sy;
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }

      // Face bounding geometry box
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.2;
      ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);
      ctx.setLineDash([]);
    }

    // 2. Jawline contour
    if (face.jawline && face.jawline.length > 1) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      face.jawline.forEach((pt, idx) => {
        const [sx, sy] = toScreen(pt.x, pt.y, width, height, mirrored, zoom);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }

    // 3. Key anatomical anchors
    if (face.leftEyeCenter) {
      const [x, y] = toScreen(face.leftEyeCenter.x, face.leftEyeCenter.y, width, height, mirrored, zoom);
      drawCrosshair(ctx, x, y, '#22d3ee', 'L-Eye');
    }
    if (face.rightEyeCenter) {
      const [x, y] = toScreen(face.rightEyeCenter.x, face.rightEyeCenter.y, width, height, mirrored, zoom);
      drawCrosshair(ctx, x, y, '#22d3ee', 'R-Eye');
    }
    if (face.noseBridge) {
      const [x, y] = toScreen(face.noseBridge.x, face.noseBridge.y, width, height, mirrored, zoom);
      drawCrosshair(ctx, x, y, '#a78bfa', 'Bridge', 4);
    }
    if (face.noseTip) {
      const [x, y] = toScreen(face.noseTip.x, face.noseTip.y, width, height, mirrored, zoom);
      drawCrosshair(ctx, x, y, '#f43f5e', 'NoseTip');
    }
    if (face.mouthCenter) {
      const [x, y] = toScreen(face.mouthCenter.x, face.mouthCenter.y, width, height, mirrored, zoom);
      drawCrosshair(ctx, x, y, '#34d399', 'Mouth');
    }
    if (face.mouthLeft && face.mouthRight && face.mouth) {
      const [lx, ly] = toScreen(face.mouthLeft.x, face.mouthLeft.y, width, height, mirrored, zoom);
      const [rx, ry] = toScreen(face.mouthRight.x, face.mouthRight.y, width, height, mirrored, zoom);
      const [ux, uy] = toScreen(face.mouth.upperLipOuter.x, face.mouth.upperLipOuter.y, width, height, mirrored, zoom);
      const [bx, by] = toScreen(face.mouth.lowerLipOuter.x, face.mouth.lowerLipOuter.y, width, height, mirrored, zoom);
      drawCrosshair(ctx, lx, ly, '#f472b6', 'Corner-L', 3);
      drawCrosshair(ctx, rx, ry, '#f472b6', 'Corner-R', 3);
      drawCrosshair(ctx, ux, uy, '#fb7185', 'UpperLip', 3);
      drawCrosshair(ctx, bx, by, '#38bdf8', 'LowerLip', 3);
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(ux, uy);
      ctx.lineTo(rx, ry);
      ctx.lineTo(bx, by);
      ctx.closePath();
      ctx.stroke();
    }
    if (face.leftCheek && face.rightCheek) {
      const [lx, ly] = toScreen(face.leftCheek.x, face.leftCheek.y, width, height, mirrored, zoom);
      const [rx, ry] = toScreen(face.rightCheek.x, face.rightCheek.y, width, height, mirrored, zoom);
      drawCrosshair(ctx, lx, ly, '#fb923c', 'Cheek-L', 4);
      drawCrosshair(ctx, rx, ry, '#fb923c', 'Cheek-R', 4);
    }
    if (face.foreheadCenter) {
      const [x, y] = toScreen(face.foreheadCenter.x, face.foreheadCenter.y, width, height, mirrored, zoom);
      drawCrosshair(ctx, x, y, '#e879f9', 'Forehead', 4);
    }
    if (face.chin) {
      const [x, y] = toScreen(face.chin.x, face.chin.y, width, height, mirrored, zoom);
      drawCrosshair(ctx, x, y, '#facc15', 'Chin', 4);
    }

    // 4. 3D Head anchor reticle (computed offset target)
    const [mx, my] = toScreen(
      face.eyeMidX + (mirrored ? -custom.offsetX : custom.offsetX) * 0.4,
      face.eyeMidY + custom.offsetY * 0.4,
      width,
      height,
      mirrored,
      zoom
    );
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(mx - 10, my);
    ctx.lineTo(mx + 10, my);
    ctx.moveTo(mx, my - 10);
    ctx.lineTo(mx, my + 10);
    ctx.stroke();
  }

  // 5. Developer telemetry panel (top-right inside canvas)
  const face0 = faces[0];
  const deg = (r: number) => `${((r * 180) / Math.PI).toFixed(1)}°`;
  const lines = [
    `DEBUG MESH | FPS: ${Math.round(fps)} | Faces: ${faces.length}`,
    face0
      ? `LM: ${face0.landmarks?.length ?? 0} | Conf: ${Math.round((face0.confidence ?? 0.9) * 100)}% | Scale: ${face0.faceScale.toFixed(3)}`
      : 'LM: 0 (waiting for face...)',
    face0
      ? `Yaw: ${deg(face0.yaw)} | Pitch: ${deg(face0.pitch)} | Roll: ${deg(face0.roll)}`
      : 'Pose: --',
    face0
      ? `W: ${(face0.faceWidth ?? 0).toFixed(3)} H: ${(face0.faceHeight ?? 0).toFixed(3)} Z: ${(face0.translationZ ?? 0).toFixed(2)}`
      : 'Proportions: --',
    face0?.mouth
      ? `U-Lip: ${Math.round(face0.mouth.upperLipRaise * 100)}% | L-Lip: ${Math.round(face0.mouth.lowerLipDrop * 100)}% | ${face0.mouth.isMouthOpen ? 'OPEN' : 'CLOSED'} (${face0.mouth.viseme})`
      : 'Lips: --',
    face0?.mouth
      ? `Aperture: ${face0.mouth.normalizedAperture.toFixed(3)} | Calib: ${face0.mouth.isCalibrated ? 'LOCKED' : 'AUTO'}`
      : 'Mouth Gate: --',
    `3D Head: ${activeCharacter ? activeCharacter.name : 'None'}`,
  ];

  const boxW = 335;
  const boxH = lines.length * 16 + 14;
  const bx = width - boxW - 14;
  const by = 52;
  ctx.fillStyle = 'rgba(5, 8, 18, 0.82)';
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, boxW, boxH);

  ctx.fillStyle = '#a5f3fc';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  lines.forEach((line, idx) => {
    ctx.fillText(line, bx + 10, by + 18 + idx * 16);
  });

  ctx.restore();
}
