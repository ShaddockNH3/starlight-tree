import {
  FilesetResolver,
  HandLandmarker,
  type Landmark,
  type NormalizedLandmark
} from '@mediapipe/tasks-vision';
import { SCENE_CONFIG } from '../config/themes';

export interface HandTrackingFrame {
  handCount: number;
  ratio: number;
  zoom: number;
  explode: number;
  panX: number;
  panY: number;
  treeYaw: number;
  treePitch: number;
  angleDeg: number;
}

export interface HandTrackerCallbacks {
  onFrame: (data: HandTrackingFrame) => void;
  onStatus: (status: 'loading' | 'ready' | 'error', message?: string) => void;
}

const REMOTE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const INFERENCE_INTERVAL_MS = 38; // ~26Hz saves GPU/CPU headroom for 60fps WebGL bloom
const MODEL_LOAD_TIMEOUT_MS = 12000;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function applyDeadzone(value: number, deadzone: number): number {
  if (Math.abs(value) <= deadzone) return 0;
  return value - Math.sign(value) * deadzone;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label}超时`));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function computeRawOrientation(
  world: Landmark[] | undefined,
  handednessLabel: string | undefined
): { yaw: number; pitch: number } {
  if (!world || world.length < 18) return { yaw: 0, pitch: 0 };

  const wrist = world[0];
  const indexMcp = world[5];
  const midMcp = world[9];
  const pinkyMcp = world[17];

  const ux = midMcp.x - wrist.x;
  const uy = midMcp.y - wrist.y;
  const uz = midMcp.z - wrist.z;

  const ax = pinkyMcp.x - indexMcp.x;
  const ay = pinkyMcp.y - indexMcp.y;
  const az = pinkyMcp.z - indexMcp.z;

  const sign = handednessLabel === 'Left' ? -1 : 1;
  const nx = sign * (ay * uz - az * uy);
  const nz = sign * (ax * uy - ay * ux);

  const yaw = Math.atan2(-nx, Math.max(0.0001, -nz));
  const horizLen = Math.hypot(ux, uy) || 0.0001;
  const pitch = Math.atan2(-uz, horizLen);
  return { yaw, pitch };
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
  private paused = false;
  private lastVideoTime = -1;
  private lastInferTs = 0;
  private smoothYaw = 0;
  private smoothPitch = 0;
  private lastRawYaw = 0;
  private lastRawPitch = 0;
  private neutralYaw = 0;
  private neutralPitch = 0;
  private pitchCalibrated = false;
  private callbacks: HandTrackerCallbacks;

  constructor(callbacks: HandTrackerCallbacks) {
    this.callbacks = callbacks;
  }

  setPreviewCanvas(canvas: HTMLCanvasElement | null): void {
    this.previewCanvas = canvas;
  }

  /**
   * Sets the user's current resting hand pose as the neutral (0°, 0°) center.
   */
  recenter(): void {
    this.neutralYaw = Math.max(-0.6, Math.min(0.6, this.lastRawYaw));
    this.neutralPitch = Math.max(-0.5, Math.min(0.5, this.lastRawPitch));
    this.pitchCalibrated = true;
    this.smoothYaw = 0;
    this.smoothPitch = 0;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (!this.running) return;
    if (paused) {
      cancelAnimationFrame(this.rafId);
    } else {
      this.lastInferTs = 0;
      this.loop();
    }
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
        const vision = await withTimeout(
          FilesetResolver.forVisionTasks(wasmBase),
          MODEL_LOAD_TIMEOUT_MS,
          'WASM 运行时加载'
        );
        this.landmarker = await this.createLandmarkerWithFallback(vision);
      }

      this.running = true;
      this.paused = false;
      this.lastVideoTime = -1;
      this.lastInferTs = 0;
      this.pitchCalibrated = false;
      this.neutralYaw = 0;
      this.neutralPitch = 0;
      this.callbacks.onStatus('ready');
      this.loop();
      return true;
    } catch (err) {
      console.warn('HandLandmarker initialization failed:', err);
      const isTimeout = err instanceof Error && err.message.includes('超时');
      this.callbacks.onStatus(
        'error',
        isTimeout
          ? '手势模型加载超时，已自动切换为触控 / 鼠标交互'
          : '手势模型加载失败，已切换为触控 / 鼠标交互'
      );
      this.stop();
      return false;
    }
  }

  private async createLandmarkerWithFallback(
    vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>
  ): Promise<HandLandmarker> {
    const localModelUrl = `${import.meta.env.BASE_URL}mediapipe/hand_landmarker.task`;
    const candidates = [localModelUrl, REMOTE_MODEL_URL];
    let lastError: unknown;

    for (const modelAssetPath of candidates) {
      for (const delegate of ['GPU', 'CPU'] as const) {
        try {
          return await withTimeout(
            HandLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath, delegate },
              runningMode: 'VIDEO',
              numHands: 2,
              minHandDetectionConfidence: 0.5,
              minHandPresenceConfidence: 0.5,
              minTrackingConfidence: 0.5
            }),
            MODEL_LOAD_TIMEOUT_MS,
            '手势模型加载'
          );
        } catch (err) {
          lastError = err;
        }
      }
    }
    throw lastError;
  }

  private loop = (): void => {
    if (!this.running || this.paused || !this.video || !this.landmarker) return;
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    if (now - this.lastInferTs < INFERENCE_INTERVAL_MS) return;

    const video = this.video;
    if (video.readyState < 2 || video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = video.currentTime;
    this.lastInferTs = now;

    const result = this.landmarker.detectForVideo(video, now);
    const hands = result.landmarks ?? [];
    const worldHands = result.worldLandmarks ?? [];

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
        panX: 0,
        panY: 0,
        treeYaw: this.smoothYaw,
        treePitch: this.smoothPitch,
        angleDeg: Math.round((this.smoothYaw * 180) / Math.PI)
      });
      return;
    }

    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    const g = SCENE_CONFIG.gesture;

    const primaryLabel = result.handedness?.[0]?.[0]?.categoryName;
    const raw = computeRawOrientation(worldHands[0], primaryLabel);
    this.lastRawYaw = raw.yaw;
    this.lastRawPitch = raw.pitch;

    // Auto-capture comfortable resting camera angle on first entry for pitch
    if (!this.pitchCalibrated) {
      this.neutralPitch = Math.max(-0.35, Math.min(0.35, raw.pitch));
      this.pitchCalibrated = true;
    }

    const yaw = Math.max(
      -2.8,
      Math.min(2.8, applyDeadzone(raw.yaw - this.neutralYaw, 0.14) * 2.2)
    );
    const pitch = Math.max(
      -0.42,
      Math.min(0.42, applyDeadzone(raw.pitch - this.neutralPitch, 0.1) * 0.78)
    );

    this.smoothYaw += 0.24 * (yaw - this.smoothYaw);
    this.smoothPitch += 0.22 * (pitch - this.smoothPitch);

    if (hands.length >= 2) {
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

      const midX = 1 - (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5;

      this.callbacks.onFrame({
        handCount: 2,
        ratio: Number(normalizedRatio.toFixed(2)),
        zoom,
        explode,
        panX: (midX - 0.5) * 2 * g.panRangeX,
        panY: (0.5 - midY) * 2 * g.panRangeY,
        treeYaw: this.smoothYaw,
        treePitch: this.smoothPitch,
        angleDeg: Math.round((this.smoothYaw * 180) / Math.PI)
      });
      return;
    }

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

    this.callbacks.onFrame({
      handCount: 1,
      ratio: Number(ratio.toFixed(2)),
      zoom,
      explode,
      panX: (mirroredX - 0.5) * 2 * g.panRangeX,
      panY: (0.5 - midMcp.y) * 2 * g.panRangeY,
      treeYaw: this.smoothYaw,
      treePitch: this.smoothPitch,
      angleDeg: Math.round((this.smoothYaw * 180) / Math.PI)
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
    this.paused = false;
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
