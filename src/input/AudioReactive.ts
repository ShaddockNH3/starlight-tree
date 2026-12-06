export type AudioSourceMode = 'none' | 'mic' | 'file';

export interface AudioCallbacks {
  onLevel: (level: number) => void;
  onError: (message: string) => void;
  onModeChange?: (mode: AudioSourceMode, trackName?: string) => void;
}

/**
 * Drives particle pulses from either live microphone input or a user-selected audio file.
 */
export class AudioReactive {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private data: Uint8Array<ArrayBuffer> | null = null;
  private rafId = 0;
  private running = false;
  private pausedForVisibility = false;
  private mode: AudioSourceMode = 'none';
  private callbacks: AudioCallbacks;

  constructor(callbacks: AudioCallbacks) {
    this.callbacks = callbacks;
  }

  setPaused(paused: boolean): void {
    if (!this.running) return;
    this.pausedForVisibility = paused;
    if (paused) {
      cancelAnimationFrame(this.rafId);
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend();
      }
      this.callbacks.onLevel(0);
    } else {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.loop();
    }
  }

  async startMic(): Promise<boolean> {
    this.stop();
    if (!window.isSecureContext) {
      this.callbacks.onError('当前为非 HTTPS 页面，浏览器会禁用麦克风；请改用「本地音乐文件」或通过 HTTPS 访问');
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onError('当前浏览器不支持麦克风音频采集');
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      const source = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.78;
      source.connect(this.analyser);

      this.data = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.mode = 'mic';
      this.running = true;
      this.pausedForVisibility = false;
      this.callbacks.onModeChange?.('mic');
      this.loop();
      return true;
    } catch {
      this.callbacks.onError('麦克风未授权或不可用，无法启用收音律动');
      this.stop();
      return false;
    }
  }

  async startFile(file: File): Promise<boolean> {
    this.stop();
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.objectUrl = URL.createObjectURL(file);

      const audio = new Audio(this.objectUrl);
      audio.loop = true;
      audio.crossOrigin = 'anonymous';
      this.audioEl = audio;

      const source = this.ctx.createMediaElementSource(audio);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.76;
      source.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.data = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      await audio.play();

      this.mode = 'file';
      this.running = true;
      this.pausedForVisibility = false;
      this.callbacks.onModeChange?.('file', file.name);
      this.loop();
      return true;
    } catch {
      this.callbacks.onError('音频文件播放失败，请更换 MP3 / WAV / OGG 文件重试');
      this.stop();
      return false;
    }
  }

  private loop = (): void => {
    if (!this.running || this.pausedForVisibility || !this.analyser || !this.data) return;
    this.rafId = requestAnimationFrame(this.loop);

    this.analyser.getByteFrequencyData(this.data);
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
    this.pausedForVisibility = false;
    cancelAnimationFrame(this.rafId);

    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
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
    if (this.mode !== 'none') {
      this.mode = 'none';
      this.callbacks.onModeChange?.('none');
    }
    this.callbacks.onLevel(0);
  }
}
