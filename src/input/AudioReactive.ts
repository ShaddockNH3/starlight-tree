export interface AudioCallbacks {
  onLevel: (level: number) => void;
  onError: (message: string) => void;
}

/**
 * Captures microphone audio energy (low-mid frequencies) to drive subtle particle pulses.
 */
export class AudioReactive {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private data: Uint8Array<ArrayBuffer> | null = null;
  private rafId = 0;
  private running = false;
  private callbacks: AudioCallbacks;

  constructor(callbacks: AudioCallbacks) {
    this.callbacks = callbacks;
  }

  async start(): Promise<boolean> {
    this.stop();
    if (!window.isSecureContext) {
      this.callbacks.onError('当前为非 HTTPS 页面，浏览器会禁用麦克风；请改用 HTTPS 或 localhost 访问');
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onError('当前浏览器不支持麦克风音频采集');
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      const source = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.78;
      source.connect(this.analyser);

      this.data = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.running = true;
      this.loop();
      return true;
    } catch {
      this.callbacks.onError('麦克风未授权或不可用，无法启用音乐律动');
      this.stop();
      return false;
    }
  }

  private loop = (): void => {
    if (!this.running || !this.analyser || !this.data) return;
    this.rafId = requestAnimationFrame(this.loop);

    this.analyser.getByteFrequencyData(this.data);
    // Average lower 24 bins (~0-2kHz) for beat & vocal warmth
    const bins = Math.min(24, this.data.length);
    let sum = 0;
    for (let i = 0; i < bins; i++) {
      sum += this.data[i];
    }
    const level = Math.min(1, (sum / (bins * 255)) * 1.65);
    this.callbacks.onLevel(level);
  };

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.analyser = null;
    this.data = null;
    this.callbacks.onLevel(0);
  }
}
