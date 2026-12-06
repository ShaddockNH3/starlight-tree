import type { BeaconShape } from '../../config/themes';

export interface SamplePoint2D {
  x: number;
  y: number;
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

    // Two pairs of crystal side branches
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

/**
 * Generates normalized 2D points in [-1, 1] inside the chosen silhouette mask.
 * Bounded by maxAttempts per point to avoid stalling on sparse shapes.
 */
export function sampleShapeMask(shape: BeaconShape, count: number, sizePx = 256): SamplePoint2D[] {
  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return Array.from({ length: count }, () => ({ x: 0, y: 0 }));
  }

  ctx.clearRect(0, 0, sizePx, sizePx);
  ctx.fillStyle = '#ffffff';

  if (shape === 'star') drawStar(ctx, sizePx);
  else if (shape === 'heart') drawHeart(ctx, sizePx);
  else drawSnowflake(ctx, sizePx);

  const imgData = ctx.getImageData(0, 0, sizePx, sizePx).data;
  const points: SamplePoint2D[] = new Array(count);

  for (let i = 0; i < count; i++) {
    let sampled: SamplePoint2D = { x: 0, y: 0 };
    for (let attempt = 0; attempt < 2000; attempt++) {
      const rx = Math.random() * 2 - 1;
      const ry = Math.random() * 2 - 1;
      const px = Math.floor((rx * 0.5 + 0.5) * (sizePx - 1));
      const py = Math.floor((1 - (ry * 0.5 + 0.5)) * (sizePx - 1));
      const alpha = imgData[(py * sizePx + px) * 4 + 3];
      if (alpha > 120) {
        sampled = { x: rx, y: ry };
        break;
      }
    }
    points[i] = sampled;
  }

  return points;
}
