import { SCENE_CONFIG } from '../config/themes';

export interface PointerFrame {
  active: boolean;
  zoom: number;
  explode: number;
  yawOffset: number;
  pitchOffset: number;
}

/**
 * Provides mouse drag/wheel with smooth inertia damping and mobile single/two-finger touch control.
 */
export class PointerController {
  private readonly element: HTMLElement;
  private readonly onChange: (state: PointerFrame) => void;

  private pointers = new Map<number, { x: number; y: number }>();
  private lastCenter: { x: number; y: number } | null = null;
  private lastPinchDist: number | null = null;
  private lastTapTime = 0;
  private lastMoveTs = 0;

  private zoom = 1.0;
  private explode = 0.0;
  private yawOffset = 0.0;
  private pitchOffset = 0.0;
  private yawVelocity = 0.0;
  private inertiaRaf = 0;
  private hasInteracted = false;

  constructor(element: HTMLElement, onChange: (state: PointerFrame) => void) {
    this.element = element;
    this.onChange = onChange;

    this.element.addEventListener('pointerdown', this.handlePointerDown);
    this.element.addEventListener('pointermove', this.handlePointerMove);
    this.element.addEventListener('pointerup', this.handlePointerUp);
    this.element.addEventListener('pointercancel', this.handlePointerUp);
    this.element.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  private emit(): void {
    this.onChange({
      active: this.hasInteracted,
      zoom: this.zoom,
      explode: this.explode,
      yawOffset: this.yawOffset,
      pitchOffset: this.pitchOffset
    });
  }

  private stopInertia(): void {
    cancelAnimationFrame(this.inertiaRaf);
    this.inertiaRaf = 0;
  }

  private startInertia(): void {
    this.stopInertia();
    if (Math.abs(this.yawVelocity) < 0.0008) {
      this.yawVelocity = 0;
      return;
    }

    const step = () => {
      this.yawOffset += this.yawVelocity;
      this.yawVelocity *= 0.93;
      this.emit();
      if (Math.abs(this.yawVelocity) >= 0.0008) {
        this.inertiaRaf = requestAnimationFrame(step);
      } else {
        this.yawVelocity = 0;
        this.inertiaRaf = 0;
      }
    };
    this.inertiaRaf = requestAnimationFrame(step);
  }

  private getPinchMetrics(): { centerX: number; centerY: number; dist: number } | null {
    const list = Array.from(this.pointers.values());
    if (list.length < 2) return null;
    const [a, b] = list;
    return {
      centerX: (a.x + b.x) * 0.5,
      centerY: (a.y + b.y) * 0.5,
      dist: Math.hypot(a.x - b.x, a.y - b.y)
    };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.stopInertia();
    this.yawVelocity = 0;
    this.element.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.hasInteracted = true;

    const now = performance.now();
    this.lastMoveTs = now;
    if (this.pointers.size === 1 && now - this.lastTapTime < 280) {
      this.explode = this.explode > 0.3 ? 0.0 : 0.72;
      this.emit();
    }
    if (this.pointers.size === 1) {
      this.lastTapTime = now;
      this.lastCenter = { x: e.clientX, y: e.clientY };
      this.lastPinchDist = null;
    } else if (this.pointers.size === 2) {
      const pinch = this.getPinchMetrics();
      if (pinch) {
        this.lastCenter = { x: pinch.centerX, y: pinch.centerY };
        this.lastPinchDist = pinch.dist;
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.pointers.size >= 2) {
      const pinch = this.getPinchMetrics();
      if (pinch && this.lastPinchDist !== null) {
        const delta = (pinch.dist - this.lastPinchDist) * 0.004;
        this.applyZoomDelta(delta);
        this.lastPinchDist = pinch.dist;
      }
      return;
    }

    if (this.lastCenter) {
      const dx = e.clientX - this.lastCenter.x;
      const dy = e.clientY - this.lastCenter.y;
      const now = performance.now();
      const dt = Math.max(4, now - this.lastMoveTs);
      this.lastMoveTs = now;
      this.lastCenter = { x: e.clientX, y: e.clientY };

      const deltaYaw = -dx * 0.0055;
      this.yawOffset += deltaYaw;
      // Normalize velocity to ~16ms frame step for smooth fling inertia
      this.yawVelocity = Math.max(-0.14, Math.min(0.14, (deltaYaw / dt) * 16));
      this.pitchOffset = Math.max(-0.55, Math.min(0.55, this.pitchOffset + dy * 0.0032));
      this.emit();
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 1) {
      const [only] = this.pointers.values();
      this.lastCenter = { x: only.x, y: only.y };
      this.lastPinchDist = null;
    } else {
      this.lastCenter = null;
      this.lastPinchDist = null;
      if (performance.now() - this.lastMoveTs < 90) {
        this.startInertia();
      }
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.hasInteracted = true;
    this.applyZoomDelta(-e.deltaY * 0.0009);
  };

  private applyZoomDelta(delta: number): void {
    const g = SCENE_CONFIG.gesture;
    this.zoom = Math.max(g.zoomMin, Math.min(g.zoomMax, this.zoom + delta));
    const boom = Math.max(0, Math.min(1, (this.zoom - 1.15) / (g.zoomMax - 1.15)));
    this.explode = boom;
    this.emit();
  }

  reset(): void {
    this.stopInertia();
    this.zoom = 1.0;
    this.explode = 0.0;
    this.yawOffset = 0.0;
    this.pitchOffset = 0.0;
    this.yawVelocity = 0.0;
    this.hasInteracted = false;
    this.emit();
  }

  dispose(): void {
    this.stopInertia();
    this.element.removeEventListener('pointerdown', this.handlePointerDown);
    this.element.removeEventListener('pointermove', this.handlePointerMove);
    this.element.removeEventListener('pointerup', this.handlePointerUp);
    this.element.removeEventListener('pointercancel', this.handlePointerUp);
    this.element.removeEventListener('wheel', this.handleWheel);
  }
}
