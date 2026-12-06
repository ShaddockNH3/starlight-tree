import type { BeaconShape } from '../../config/themes';

export interface SamplePoint2D {
  x: number;
  y: number;
  mist?: boolean;
}

function drawStar(ctx: CanvasRenderingContext2D, size: number): void {
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.44;
  const innerR = size * 0.19;

  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const outerAngle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    const innerAngle = (Math.PI * 2 * (i + 0.5)) / 5 - Math.PI / 2;
    const ox = cx + Math.cos(outerAngle) * outerR;
    const oy = cy + Math.sin(outerAngle) * outerR;
    const ix = cx + Math.cos(innerAngle) * innerR;
    const iy = cy + Math.sin(innerAngle) * innerR;
    if (i === 0) ctx.moveTo(ox, oy);
    else ctx.lineTo(ox, oy);
    ctx.lineTo(ix, iy);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHeart(ctx: CanvasRenderingContext2D, size: number): void {
  const cx = size / 2;
  const cy = size * 0.52;
  const scale = size * 0.024;

  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    const px = cx + hx * scale;
    const py = cy + hy * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawSnowflake(ctx: CanvasRenderingContext2D, size: number): void {
  const cx = size / 2;
  const cy = size / 2;
  const armR = size * 0.42;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = size * 0.048;

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((Math.PI / 3) * i);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -armR);
    ctx.stroke();

    for (const [dist, len] of [
      [armR * 0.48, armR * 0.24],
      [armR * 0.74, armR * 0.16]
    ]) {
      ctx.beginPath();
      ctx.moveTo(0, -dist);
      ctx.lineTo(-len * 0.7, -dist - len * 0.7);
      ctx.moveTo(0, -dist);
      ctx.lineTo(len * 0.7, -dist - len * 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, size * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTextMask(ctx: CanvasRenderingContext2D, width: number, height: number, text: string): void {
  const clean = text.trim().slice(0, 14) || '2026';
  let fontSize = Math.round(height * 0.56);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Add gentle letter spacing so adjacent strokes never bleed into each other
  const spacedCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in spacedCtx) {
    spacedCtx.letterSpacing = '6px';
  }

  while (fontSize > 28) {
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, "PingFang SC", "Segoe UI", sans-serif`;
    if (ctx.measureText(clean).width <= width * 0.88) break;
    fontSize -= 4;
  }

  ctx.fillText(clean, width / 2, height / 2);
}

/**
 * Generates normalized 2D points in [-1, 1] inside the chosen silhouette mask.
 * Text masks use stratified sampling across active glyph pixels for crisp legibility.
 */
export function sampleShapeMask(
  shape: BeaconShape,
  count: number,
  customText = '2026'
): SamplePoint2D[] {
  const width = shape === 'text' ? 768 : 256;
  const height = shape === 'text' ? 224 : 256;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return Array.from({ length: count }, () => ({ x: 0, y: 0 }));
  }

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#ffffff';

  if (shape === 'star') drawStar(ctx, width);
  else if (shape === 'heart') drawHeart(ctx, width);
  else if (shape === 'snow') drawSnowflake(ctx, width);
  else drawTextMask(ctx, width, height, customText);

  const imgData = ctx.getImageData(0, 0, width, height).data;

  if (shape === 'text') {
    const activeCoords: number[] = [];
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        if (imgData[(py * width + px) * 4 + 3] > 140) {
          activeCoords.push(px, py);
        }
      }
    }
    const totalPixels = activeCoords.length / 2;
    if (totalPixels === 0) {
      return Array.from({ length: count }, () => ({ x: 0, y: 0 }));
    }

    // 62% stratified glyph core + 38% wider mist aura so text glows dreamily yet stays readable
    const points: SamplePoint2D[] = new Array(count);
    const coreCount = Math.floor(count * 0.62);
    const coreStep = totalPixels / Math.max(1, coreCount);
    const mistStep = totalPixels / Math.max(1, count - coreCount);

    for (let i = 0; i < count; i++) {
      const isMist = i >= coreCount;
      const localIdx = isMist ? i - coreCount : i;
      const step = isMist ? mistStep : coreStep;
      const pickIdx = Math.min(totalPixels - 1, Math.floor((localIdx + Math.random() * 0.85) * step));
      const base = pickIdx * 2;
      const spread = isMist ? 9.5 : 0.7;
      const jitterX = (Math.random() - 0.5) * spread;
      const jitterY = (Math.random() - 0.5) * spread;
      const rx = ((activeCoords[base] + 0.5 + jitterX) / width) * 2 - 1;
      const ry = 1 - ((activeCoords[base + 1] + 0.5 + jitterY) / height) * 2;
      points[i] = { x: rx, y: ry, mist: isMist };
    }
    return points;
  }

  const points: SamplePoint2D[] = new Array(count);
  for (let i = 0; i < count; i++) {
    let sampled: SamplePoint2D = { x: 0, y: 0 };
    for (let attempt = 0; attempt < 2000; attempt++) {
      const rx = Math.random() * 2 - 1;
      const ry = Math.random() * 2 - 1;
      const px = Math.floor((rx * 0.5 + 0.5) * (width - 1));
      const py = Math.floor((1 - (ry * 0.5 + 0.5)) * (height - 1));
      const alpha = imgData[(py * width + px) * 4 + 3];
      if (alpha > 120) {
        sampled = { x: rx, y: ry };
        break;
      }
    }
    points[i] = sampled;
  }

  return points;
}
