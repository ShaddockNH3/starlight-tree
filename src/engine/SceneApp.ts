import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  SCENE_CONFIG,
  TREE_THEMES,
  type BeaconShape,
  type ThemeId,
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

export class SceneApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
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
  private currentShape: BeaconShape;
  private pixelRatio: number;
  private rafId = 0;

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
    initialTheme: ThemeId = 'ice',
    initialShape: BeaconShape = 'star',
    onTelemetry?: (telemetry: SceneTelemetry) => void
  ) {
    this.canvas = canvas;
    this.currentTheme = TREE_THEMES[initialTheme];
    this.currentShape = initialShape;
    this.onTelemetry = onTelemetry;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.currentTheme.backgroundHex);

    const width = window.innerWidth;
    const height = window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(
      SCENE_CONFIG.camera.fov,
      width / height,
      SCENE_CONFIG.camera.near,
      SCENE_CONFIG.camera.far
    );
    this.updateCameraFraming(width, height, 0, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    // Lights for metallic ornaments
    const hemi = new THREE.HemisphereLight(0xa0c8ff, 0x101018, 1.1);
    this.scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.8);
    dirLight.position.set(4, 9, 7);
    this.scene.add(dirLight);

    this.coreLight = new THREE.PointLight(this.currentTheme.swatch, 3.2, 12);
    this.coreLight.position.set(0, 3.0, 0);
    this.treeGroup.add(this.coreLight);

    this.tiltGroup.add(this.treeGroup);
    this.scene.add(this.tiltGroup);

    // Build all layers
    this.canopyLayer = createCanopyLayer(this.currentTheme, this.pixelRatio);
    this.trunkLayer = createTrunkLayer(this.currentTheme, this.pixelRatio);
    this.groundSnowLayer = createGroundSnowLayer(this.currentTheme, this.pixelRatio);
    this.ambientSnowLayer = createAmbientSnowLayer(this.currentTheme, this.pixelRatio);
    this.beaconLayer = createBeaconLayer(this.currentShape, this.currentTheme, this.pixelRatio);
    this.ornamentsLayer = new OrnamentsLayer(this.currentTheme);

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

    // Post-processing with UnrealBloomPass
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.currentTheme.bloomStrength,
      this.currentTheme.bloomRadius,
      this.currentTheme.bloomThreshold
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    window.addEventListener('resize', this.handleResize);
    this.animate();
  }

  setInputState(next: Partial<SceneInputState>): void {
    Object.assign(this.inputState, next);
  }

  setTheme(themeId: ThemeId): void {
    const next = TREE_THEMES[themeId];
    this.currentTheme = next;
    this.scene.background = new THREE.Color(next.backgroundHex);
    this.coreLight.color.set(next.swatch);

    this.bloomPass.strength = next.bloomStrength;
    this.bloomPass.radius = next.bloomRadius;
    this.bloomPass.threshold = next.bloomThreshold;

    this.canopyLayer.recolor(next);
    this.trunkLayer.recolor(next);
    this.groundSnowLayer.recolor(next);
    this.ambientSnowLayer.recolor(next);
    this.beaconLayer.recolor(next);
    this.ornamentsLayer.recolor(next);
  }

  setBeaconShape(shape: BeaconShape): void {
    if (this.currentShape === shape) return;
    this.currentShape = shape;
    this.beaconGroup.remove(this.beaconLayer.points);
    this.beaconLayer.dispose();
    this.beaconLayer = createBeaconLayer(shape, this.currentTheme, this.pixelRatio);
    this.beaconGroup.add(this.beaconLayer.points);
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  private updateCameraFraming(width: number, height: number, yaw: number, pitch: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const base = SCENE_CONFIG.camera.desktopPos;
    // Widen distance gracefully on narrow portrait viewports so full tree + snow ring stay unclipped
    const radiusDist = aspect < 0.9 ? base.z / Math.max(0.56, aspect * 1.15) : base.z;
    const clampedDist = Math.min(18.5, radiusDist);

    const x = Math.sin(yaw) * clampedDist;
    const z = Math.cos(yaw) * clampedDist;
    const y = THREE.MathUtils.clamp(base.y + pitch * 2.5, 1.4, 7.2);

    this.camera.position.set(x, y, z);
    this.camera.lookAt(0, SCENE_CONFIG.camera.targetY, 0);
  }

  private handleResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);

    for (const layer of [
      this.canopyLayer,
      this.trunkLayer,
      this.groundSnowLayer,
      this.ambientSnowLayer,
      this.beaconLayer
    ]) {
      layer.material.uniforms.uPixelRatio.value = this.pixelRatio;
    }

    this.updateCameraFraming(width, height, this.currentYaw, this.currentPitch);
  };

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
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

    // Camera orbit (from mouse/touch drag + subtle idle sway) stays independent of hand pan & wrist tilt
    const idleYaw = this.autoRotate && !inp.handActive && !handGracePeriod ? Math.sin(t * 0.22) * 0.12 : 0;
    this.currentYaw += 0.12 * (idleYaw + inp.orbitYawOffset - this.currentYaw);
    this.currentPitch += 0.12 * (inp.orbitPitchOffset - this.currentPitch);

    this.updateCameraFraming(
      window.innerWidth,
      window.innerHeight,
      this.currentYaw,
      this.currentPitch
    );

    this.tiltGroup.position.set(this.currentPanX, this.currentPanY, 0);
    this.tiltGroup.scale.setScalar(this.currentZoom);
    this.tiltGroup.rotation.x = this.currentHandPitch;
    this.treeGroup.rotation.y = this.spinAngle + this.currentHandYaw;
    this.tiltGroup.updateMatrixWorld();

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

    // Billboard beacon faces camera cleanly around its own center
    this.beaconGroup.lookAt(this.camera.position);
    const beaconPulse = 1 + 0.065 * Math.sin(t * 2.4) + this.currentAudio * 0.18;
    this.beaconGroup.scale.setScalar(beaconPulse);

    this.coreLight.intensity = 2.8 + this.currentAudio * 3.0 + this.currentExplode * 1.4;

    this.composer.render();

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
    this.composer.dispose();
    this.renderer.dispose();
  }
}
