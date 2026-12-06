import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  SCENE_CONFIG,
  TREE_THEMES,
  type BeaconShape,
  type TreeTheme
} from '../config/themes';
import { OrnamentsLayer } from './layers/OrnamentsLayer';
import {
  createAmbientSnowLayer,
  createBeaconLayer,
  createCanopyLayer,
  createGroundSnowLayer,
  createTrunkLayer,
  type ParticleLayer
} from './layers/particleBuilders';

export interface SceneInputState {
  hasInput: boolean;
  handActive: boolean;
  targetZoom: number;
  targetExplode: number;
  targetPanX: number;
  targetPanY: number;
  handYaw: number;
  handPitch: number;
  orbitYawOffset: number;
  orbitPitchOffset: number;
  audioLevel: number;
}

export interface SceneTelemetry {
  explodePct: number;
  zoom: number;
}

function isMobileDevice(): boolean {
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse || window.innerWidth < 520;
}

function getDeviceDensityScale(): number {
  if (isMobileDevice()) return 0.58;
  const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  if (lowCores) return 0.78;
  return 1.0;
}

export class SceneApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer | null = null;
  private readonly bloomPass: UnrealBloomPass | null = null;
  private readonly usePostProcessing: boolean;
  private readonly densityScale: number;
  private readonly clock = new THREE.Clock();

  private readonly tiltGroup = new THREE.Group();
  private readonly treeGroup = new THREE.Group();
  private readonly beaconGroup = new THREE.Group();
  private readonly coreLight: THREE.PointLight;

  private canopyLayer: ParticleLayer;
  private trunkLayer: ParticleLayer;
  private groundSnowLayer: ParticleLayer;
  private ambientSnowLayer: ParticleLayer;
  private beaconLayer: ParticleLayer;
  private ornamentsLayer: OrnamentsLayer;

  private currentTheme: TreeTheme;
  private backdropTexture: THREE.CanvasTexture | null = null;
  private currentShape: BeaconShape;
  private currentText = '2026';
  private pixelRatio: number;
  private maxDprCap: number;
  private cachedCameraDist: number = SCENE_CONFIG.camera.desktopPos.z;
  private rafId = 0;
  private paused = false;

  private currentZoom = 1.0;
  private currentExplode = 0.0;
  private currentPanX = 0.0;
  private currentPanY = 0.0;
  private currentAudio = 0.0;
  private currentYaw = 0.0;
  private currentPitch = 0.0;
  private currentHandYaw = 0.0;
  private currentHandPitch = 0.0;
  private autoRotate = true;
  private spinAngle = 0.0;
  private lastElapsed = 0.0;
  private lastHandActiveTime = -10;

  private fpsSampleStart = 0;
  private fpsFrames = 0;
  private downscaledForFps = false;

  private inputState: SceneInputState = {
    hasInput: false,
    handActive: false,
    targetZoom: 1.0,
    targetExplode: 0.0,
    targetPanX: 0.0,
    targetPanY: 0.0,
    handYaw: 0.0,
    handPitch: 0.0,
    orbitYawOffset: 0.0,
    orbitPitchOffset: 0.0,
    audioLevel: 0.0
  };

  private onTelemetry?: (telemetry: SceneTelemetry) => void;
  private lastTelemetryTime = 0;

  constructor(
    canvas: HTMLCanvasElement,
    initialTheme: TreeTheme = TREE_THEMES.ice,
    initialShape: BeaconShape = 'star',
    initialText = '2026',
    onTelemetry?: (telemetry: SceneTelemetry) => void
  ) {
    this.canvas = canvas;
    this.currentTheme = initialTheme;
    this.currentShape = initialShape;
    this.currentText = initialText;
    this.onTelemetry = onTelemetry;
    const mobile = isMobileDevice();
    this.usePostProcessing = !mobile;
    this.densityScale = getDeviceDensityScale();
    this.maxDprCap = mobile ? 1.5 : 1.75;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.maxDprCap);

    this.scene = new THREE.Scene();
    this.updateSkyBackdrop(this.currentTheme);

    const width = window.innerWidth;
    const height = window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(
      SCENE_CONFIG.camera.fov,
      width / Math.max(1, height),
      SCENE_CONFIG.camera.near,
      SCENE_CONFIG.camera.far
    );
    this.recomputeCameraProjection(width, height);
    this.updateCameraPose(0, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    const hemi = new THREE.HemisphereLight(0xa0c8ff, 0x101018, 1.1);
    this.scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.8);
    dirLight.position.set(4, 9, 7);
    this.scene.add(dirLight);

    this.coreLight = new THREE.PointLight(this.currentTheme.coreLightColor, 3.2, 12);
    this.coreLight.position.set(0, 3.0, 0);
    this.treeGroup.add(this.coreLight);

    this.tiltGroup.add(this.treeGroup);
    this.scene.add(this.tiltGroup);

    const density = this.densityScale;
    this.canopyLayer = createCanopyLayer(this.currentTheme, this.pixelRatio, density);
    this.trunkLayer = createTrunkLayer(this.currentTheme, this.pixelRatio);
    this.groundSnowLayer = createGroundSnowLayer(this.currentTheme, this.pixelRatio, density);
    this.ambientSnowLayer = createAmbientSnowLayer(this.currentTheme, this.pixelRatio, density);
    this.beaconLayer = createBeaconLayer(
      this.currentShape,
      this.currentTheme,
      this.pixelRatio,
      this.currentText,
      mobile ? 0.78 : density
    );
    this.ornamentsLayer = new OrnamentsLayer(this.currentTheme);

    // Boost shader soft halo directly when post-processing Bloom is bypassed on mobile GPUs
    const glowBoost = this.usePostProcessing ? 1.08 : 1.48;
    for (const layer of [
      this.canopyLayer,
      this.trunkLayer,
      this.groundSnowLayer,
      this.ambientSnowLayer,
      this.beaconLayer
    ]) {
      layer.material.uniforms.uGlowBoost.value = glowBoost;
    }

    this.beaconGroup.position.set(
      0,
      SCENE_CONFIG.tree.yMax + SCENE_CONFIG.tree.beaconOffsetY,
      0
    );
    this.beaconGroup.add(this.beaconLayer.points);

    this.treeGroup.add(
      this.trunkLayer.points,
      this.canopyLayer.points,
      this.groundSnowLayer.points,
      this.ornamentsLayer.mesh,
      this.beaconGroup
    );
    this.scene.add(this.ambientSnowLayer.points);

    // Desktop uses half-resolution UnrealBloomPass; mobile renders in 1 fast direct pass (0 FBO switches)
    if (this.usePostProcessing) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
        this.currentTheme.bloomStrength,
        this.currentTheme.bloomRadius,
        this.currentTheme.bloomThreshold
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    window.addEventListener('resize', this.handleResize);
    this.animate();
  }

  setInputState(next: Partial<SceneInputState>): void {
    Object.assign(this.inputState, next);
  }

  setTheme(next: TreeTheme): void {
    this.currentTheme = next;
    this.updateSkyBackdrop(next);
    this.coreLight.color.setHex(next.coreLightColor);

    if (this.bloomPass) {
      this.bloomPass.strength = next.bloomStrength;
      this.bloomPass.radius = next.bloomRadius;
      this.bloomPass.threshold = next.bloomThreshold;
    }

    this.canopyLayer.recolor(next);
    this.trunkLayer.recolor(next);
    this.groundSnowLayer.recolor(next);
    this.ambientSnowLayer.recolor(next);
    this.beaconLayer.recolor(next);
    this.ornamentsLayer.recolor(next);
  }

  setHaze(haze: number): void {
    const baseBoost = this.usePostProcessing ? 1.08 : 1.48;
    const boost = baseBoost * Math.max(0.65, Math.min(1.45, haze));
    for (const layer of [
      this.canopyLayer,
      this.trunkLayer,
      this.groundSnowLayer,
      this.ambientSnowLayer,
      this.beaconLayer
    ]) {
      layer.material.uniforms.uGlowBoost.value = boost;
    }
  }

  setBeaconShape(shape: BeaconShape, customText?: string): void {
    const nextText = customText ?? this.currentText;
    if (this.currentShape === shape && (shape !== 'text' || nextText === this.currentText)) {
      return;
    }
    this.currentShape = shape;
    this.currentText = nextText;
    this.beaconGroup.remove(this.beaconLayer.points);
    this.beaconLayer.dispose();
    this.beaconLayer = createBeaconLayer(
      shape,
      this.currentTheme,
      this.pixelRatio,
      this.currentText,
      isMobileDevice() ? 0.78 : this.densityScale
    );
    this.beaconLayer.material.uniforms.uGlowBoost.value = this.usePostProcessing ? 1.08 : 1.48;
    this.beaconGroup.add(this.beaconLayer.points);
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.rafId);
      this.clock.stop();
    } else {
      this.clock.start();
      this.lastElapsed = this.clock.getElapsedTime();
      this.fpsSampleStart = performance.now();
      this.fpsFrames = 0;
      this.animate();
    }
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  private updateSkyBackdrop(theme: TreeTheme): void {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.scene.background = new THREE.Color(theme.backgroundHex);
      return;
    }

    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.44,
      size * 0.04,
      size * 0.5,
      size * 0.5,
      size * 0.72
    );
    grad.addColorStop(0, theme.skyCenterCss);
    grad.addColorStop(1, theme.skyEdgeCss);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const nextTex = new THREE.CanvasTexture(canvas);
    nextTex.colorSpace = THREE.SRGBColorSpace;
    this.backdropTexture?.dispose();
    this.backdropTexture = nextTex;
    this.scene.background = nextTex;
  }

  private recomputeCameraProjection(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const baseZ = SCENE_CONFIG.camera.desktopPos.z;
    const radiusDist = aspect < 0.9 ? baseZ / Math.max(0.56, aspect * 1.15) : baseZ;
    this.cachedCameraDist = Math.min(18.5, radiusDist);
  }

  private updateCameraPose(yaw: number, pitch: number): void {
    const baseY = SCENE_CONFIG.camera.desktopPos.y;
    const x = Math.sin(yaw) * this.cachedCameraDist;
    const z = Math.cos(yaw) * this.cachedCameraDist;
    const y = THREE.MathUtils.clamp(baseY + pitch * 2.5, 1.4, 7.2);

    this.camera.position.set(x, y, z);
    this.camera.lookAt(0, SCENE_CONFIG.camera.targetY, 0);
  }

  private applyPixelRatio(width: number, height: number): void {
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.maxDprCap);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height);
    if (this.composer && this.bloomPass) {
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(width, height);
      this.bloomPass.setSize(
        Math.max(1, Math.floor(width / 2)),
        Math.max(1, Math.floor(height / 2))
      );
    }

    for (const layer of [
      this.canopyLayer,
      this.trunkLayer,
      this.groundSnowLayer,
      this.ambientSnowLayer,
      this.beaconLayer
    ]) {
      layer.material.uniforms.uPixelRatio.value = this.pixelRatio;
    }
  }

  private handleResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.recomputeCameraProjection(width, height);
    this.applyPixelRatio(width, height);
    this.updateCameraPose(this.currentYaw, this.currentPitch);
  };

  private monitorPerformance(nowMs: number): void {
    if (this.downscaledForFps) return;
    if (this.fpsSampleStart === 0) {
      this.fpsSampleStart = nowMs;
      return;
    }
    this.fpsFrames++;
    const elapsed = nowMs - this.fpsSampleStart;
    if (elapsed >= 2500) {
      const fps = (this.fpsFrames * 1000) / elapsed;
      if (fps < 34 && this.pixelRatio > 1.15) {
        // Step down DPR automatically on GPU-bound devices to keep motion smooth
        this.downscaledForFps = true;
        this.maxDprCap = 1.0;
        this.applyPixelRatio(window.innerWidth, window.innerHeight);
      }
      this.fpsSampleStart = nowMs;
      this.fpsFrames = 0;
    }
  }

  private animate = (): void => {
    if (this.paused) return;
    this.rafId = requestAnimationFrame(this.animate);
    this.monitorPerformance(performance.now());

    const t = this.clock.getElapsedTime();
    const dt = Math.min(0.05, Math.max(0, t - this.lastElapsed));
    this.lastElapsed = t;

    const inp = this.inputState;
    let goalZoom = inp.targetZoom;
    let goalExplode = inp.targetExplode;
    let goalPanX = inp.targetPanX;
    let goalPanY = inp.targetPanY;

    if (!inp.hasInput) {
      const breathe = 0.5 + 0.5 * Math.sin(t * 0.42);
      goalZoom = 1.0 + 0.045 * Math.sin(t * 0.55);
      goalExplode = Math.max(goalExplode, 0.09 * Math.pow(breathe, 5));
      goalPanX = 0;
      goalPanY = 0;
    }

    this.currentZoom += 0.16 * (goalZoom - this.currentZoom);
    this.currentExplode += 0.14 * (goalExplode - this.currentExplode);
    this.currentExplode = THREE.MathUtils.clamp(this.currentExplode, 0, 1);
    this.currentPanX += 0.16 * (goalPanX - this.currentPanX);
    this.currentPanY += 0.16 * (goalPanY - this.currentPanY);
    this.currentAudio += 0.25 * (inp.audioLevel - this.currentAudio);

    if (inp.handActive) {
      this.lastHandActiveTime = t;
    }
    const handGracePeriod = t - this.lastHandActiveTime < 1.5;

    if (this.autoRotate && !inp.handActive && !handGracePeriod) {
      this.spinAngle += dt * 0.22;
    }

    const goalHandYaw = inp.handActive || handGracePeriod ? inp.handYaw : 0;
    const goalHandPitch = inp.handActive || handGracePeriod ? inp.handPitch : 0;
    this.currentHandYaw += 0.14 * (goalHandYaw - this.currentHandYaw);
    this.currentHandPitch += 0.14 * (goalHandPitch - this.currentHandPitch);

    const idleYaw =
      this.autoRotate && !inp.handActive && !handGracePeriod ? Math.sin(t * 0.22) * 0.12 : 0;
    this.currentYaw += 0.12 * (idleYaw + inp.orbitYawOffset - this.currentYaw);
    this.currentPitch += 0.12 * (inp.orbitPitchOffset - this.currentPitch);

    this.updateCameraPose(this.currentYaw, this.currentPitch);

    this.tiltGroup.position.set(this.currentPanX, this.currentPanY, 0);
    this.tiltGroup.scale.setScalar(this.currentZoom);
    this.tiltGroup.rotation.x = this.currentHandPitch;
    this.treeGroup.rotation.y = this.spinAngle + this.currentHandYaw;
    this.tiltGroup.updateWorldMatrix(false, true);

    for (const layer of [
      this.canopyLayer,
      this.trunkLayer,
      this.groundSnowLayer,
      this.ambientSnowLayer,
      this.beaconLayer
    ]) {
      const u = layer.material.uniforms;
      u.uTime.value = t;
      u.uExplode.value = this.currentExplode;
      u.uAudio.value = this.currentAudio;
    }

    this.ornamentsLayer.update(t, this.currentExplode, this.currentAudio);

    this.beaconGroup.lookAt(this.camera.position);
    const beaconPulse = 1 + 0.065 * Math.sin(t * 2.4) + this.currentAudio * 0.18;
    this.beaconGroup.scale.setScalar(beaconPulse);

    this.coreLight.intensity = 2.8 + this.currentAudio * 3.0 + this.currentExplode * 1.4;

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.onTelemetry && t - this.lastTelemetryTime > 0.12) {
      this.lastTelemetryTime = t;
      this.onTelemetry({
        explodePct: Math.round(this.currentExplode * 100),
        zoom: Number(this.currentZoom.toFixed(2))
      });
    }
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);

    this.canopyLayer.dispose();
    this.trunkLayer.dispose();
    this.groundSnowLayer.dispose();
    this.ambientSnowLayer.dispose();
    this.beaconLayer.dispose();
    this.ornamentsLayer.dispose();
    this.backdropTexture?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
