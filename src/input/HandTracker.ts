import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { SCENE_CONFIG } from '../config/themes';

export interface HandTrackingFrame {
  handCount: number;
  ratio: number;
  zoom: number;
  explode: number;
  yawOffset: number;
  pitchOffset: number;
  angleDeg: number;
}

export interface HandTrackerCallbacks {
  onFrame: (data: HandTrackingFrame) => void;
  onStatus: (status: 'loading' | 'ready' | 'error', message?: string) => void;
}

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function mapRatioToControls(ratio: number): { zoom: number; explode: number } {
  const g = SCENE_CONFIG.gesture;
  const tZoom = clamp01((ratio - g.zoomStartRatio) / g.zoomSpanRatio);
  const zoom = g.zoomMin + Math.pow(tZoom, 0.72) * (g.zoomMax - g.zoomMin);

  const tBoom = clamp01((ratio - g.explodeStartRatio) / g.explodeSpanRatio);
  const explode = Math.pow(tBoom, 1.2);
  return { zoom, explode };
}

function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarksList: NormalizedLandmark[][],
  width: number,
  height: number
): void {
  ctx.clearRect(0, 0, width, height);
  if (landmarksList.length === 0) return;

  ctx.save();
  // Mirror horizontally for natural selfie view
  ctx.translate(width, 0);
  ctx.scale(-1, 1);

  for (const hand of landmarksList) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 1.6;
    for (const conn of HandLandmarker.HAND_CONNECTIONS) {
      const a = hand[conn.start];
      const b = hand[conn.end];
      if (!a || !b) continue;
      ctx.beginPath();
      ctx.moveTo(a.x * width, a.y * height);
      ctx.lineTo(b.x * width, b.y * height);
      ctx.stroke();
    }

    for (let i = 0; i < hand.length; i++) {
      const lm = hand[i];
      const isPinchTip = i === 4 || i === 8;
      ctx.fillStyle = isPinchTip ? '#fcd34d' : '#e0f2fe';
      ctx.beginPath();
      ctx.arc(lm.x * width, lm.y * height, isPinchTip ? 3.2 : 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private previewCanvas: HTMLCanvasElement | null = null;
  private rafId = 0;
  private running = false;
  private lastVideoTime = -1;
  private lastLoopTs = 0;
  private currentYaw = 0;
  private callbacks: HandTrackerCallbacks;

  constructor(callbacks: HandTrackerCallbacks) {
    this.callbacks = callbacks;
  }

  setPreviewCanvas(canvas: HTMLCanvasElement | null): void {
    this.previewCanvas = canvas;
  }

  async start(videoElement: HTMLVideoElement): Promise<boolean> {
    this.stop();
    this.video = videoElement;
    this.callbacks.onStatus('loading', '正在初始化摄像头与手势模型…');

    if (!window.isSecureContext) {
      this.callbacks.onStatus(
        'error',
        '当前为非 HTTPS 页面，浏览器会禁用摄像头；请改用 HTTPS 或 localhost 访问'
      );
      return false;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onStatus('error', '当前浏览器不支持摄像头 API，已切换为触控 / 鼠标模式');
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });

      videoElement.srcObject = this.stream;
      await videoElement.play();
    } catch (err) {
      let reason = '摄像头启动失败，已切换为触控 / 鼠标交互';
      if (err instanceof Error) {
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          reason = '摄像头权限被拒绝（若在 IDE 内嵌页预览，请改用 Chrome / Safari 打开）';
        } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
          reason = '未检测到可用摄像头设备，已切换为触控 / 鼠标交互';
        } else if (err.name === 'NotReadableError') {
          reason = '摄像头正被其他应用占用，已切换为触控 / 鼠标交互';
        } else {
          reason = `摄像头不可用（${err.name}），已切换为触控 / 鼠标交互`;
        }
      }
      this.callbacks.onStatus('error', reason);
      this.stopStreamOnly();
      return false;
    }

    try {
      if (!this.landmarker) {
        const wasmBase = `${import.meta.env.BASE_URL}mediapipe/wasm`;
        const vision = await FilesetResolver.forVisionTasks(wasmBase);
        this.landmarker = await this.createLandmarkerWithFallback(vision);
      }

      this.running = true;
      this.lastVideoTime = -1;
      this.callbacks.onStatus('ready');
      this.loop();
      return true;
    } catch (err) {
      console.warn('HandLandmarker initialization failed:', err);
      this.callbacks.onStatus('error', '手势模型加载失败（请检查网络），已切换为触控 / 鼠标交互');
      this.stop();
      return false;
    }
  }

  private async createLandmarkerWithFallback(
    vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>
  ): Promise<HandLandmarker> {
    let lastError: unknown;
    for (const delegate of ['GPU', 'CPU'] as const) {
      try {
        return await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError;
  }

  private loop = (): void => {
    if (!this.running || !this.video || !this.landmarker) return;
    this.rafId = requestAnimationFrame(this.loop);

    const video = this.video;
    if (video.readyState < 2 || video.currentTime === this.lastVideoTime) {
      return;
    }
    this.lastVideoTime = video.currentTime;

    const now = performance.now();
    const dt = this.lastLoopTs > 0 ? Math.min(0.08, (now - this.lastLoopTs) / 1000) : 0.016;
    this.lastLoopTs = now;

    const result = this.landmarker.detectForVideo(video, now);
    const hands = result.landmarks ?? [];

    if (this.previewCanvas) {
      const ctx = this.previewCanvas.getContext('2d');
      if (ctx) {
        drawSkeleton(ctx, hands, this.previewCanvas.width, this.previewCanvas.height);
      }
    }

    if (hands.length === 0) {
      this.callbacks.onFrame({
        handCount: 0,
        ratio: 0,
        zoom: 1.0,
        explode: 0,
        yawOffset: this.currentYaw,
        pitchOffset: 0,
        angleDeg: Math.round(((this.currentYaw * 180) / Math.PI) % 360)
      });
      return;
    }

    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;

    if (hands.length >= 2) {
      // Two-hand mode: steering-wheel tilt spins 360 continuously, inter-hand span scales and bursts
      const h1 = hands[0];
      const h2 = hands[1];
      const p1 = h1[9];
      const p2 = h2[9];

      const palm1 = Math.hypot((h1[0].x - p1.x) * w, (h1[0].y - p1.y) * h);
      const palm2 = Math.hypot((h2[0].x - p2.x) * w, (h2[0].y - p2.y) * h);
      const avgPalm = Math.max(1, (palm1 + palm2) * 0.5);

      const span = Math.hypot((p1.x - p2.x) * w, (p1.y - p2.y) * h);
      const normalizedRatio = 0.35 + clamp01((span / avgPalm - 1.1) / 3.0) * 0.92;
      const { zoom, explode } = mapRatioToControls(normalizedRatio);

      // Sort left-to-right in mirrored space so steering tilt direction is consistent
      const m1x = 1 - p1.x;
      const m2x = 1 - p2.x;
      const [left, right] = m1x <= m2x ? [{ x: m1x, y: p1.y }, { x: m2x, y: p2.y }] : [{ x: m2x, y: p2.y }, { x: m1x, y: p1.y }];

      const tilt = Math.atan2(right.y - left.y, Math.max(0.08, right.x - left.x));
      const deadzone = 0.11;
      const effectiveTilt = Math.abs(tilt) > deadzone ? tilt - Math.sign(tilt) * deadzone : 0;
      this.currentYaw -= effectiveTilt * dt * 2.4;

      const midY = (p1.y + p2.y) * 0.5;
      const pitchOffset = Math.max(-0.45, Math.min(0.45, (0.5 - midY) * 0.85));

      this.callbacks.onFrame({
        handCount: 2,
        ratio: Number(normalizedRatio.toFixed(2)),
        zoom,
        explode,
        yawOffset: this.currentYaw,
        pitchOffset,
        angleDeg: Math.round((((-this.currentYaw * 180) / Math.PI) % 360 + 360) % 360)
      });
      return;
    }

    // Single-hand mode: palm horizontal sweep rotates 360°, vertical height tilts pitch, pinch zooms & bursts
    const hand = hands[0];
    const thumb = hand[4];
    const index = hand[8];
    const wrist = hand[0];
    const midMcp = hand[9];

    const dist = Math.hypot((thumb.x - index.x) * w, (thumb.y - index.y) * h);
    const palm = Math.hypot((wrist.x - midMcp.x) * w, (wrist.y - midMcp.y) * h) || 1;
    const ratio = dist / palm;

    const { zoom, explode } = mapRatioToControls(ratio);
    const mirroredX = 1 - midMcp.x;
    this.currentYaw = -(mirroredX - 0.5) * Math.PI * 2;
    const pitchOffset = Math.max(-0.45, Math.min(0.45, (0.5 - midMcp.y) * 0.85));

    this.callbacks.onFrame({
      handCount: 1,
      ratio: Number(ratio.toFixed(2)),
      zoom,
      explode,
      yawOffset: this.currentYaw,
      pitchOffset,
      angleDeg: Math.round((((-this.currentYaw * 180) / Math.PI) % 360 + 360) % 360)
    });
  };

  private stopStreamOnly(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.stopStreamOnly();
    if (this.previewCanvas) {
      const ctx = this.previewCanvas.getContext('2d');
      ctx?.clearRect(0, 0, this.previewCanvas.width, this.previewCanvas.height);
    }
  }

  dispose(): void {
    this.stop();
    this.landmarker?.close();
    this.landmarker = null;
  }
}
