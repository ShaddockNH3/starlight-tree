<script setup lang="ts">
import {
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Github,
  Heart,
  HelpCircle,
  Mic,
  MicOff,
  Music,
  RotateCcw,
  RotateCw,
  Snowflake,
  Sparkles,
  Square,
  Star,
  Type,
  Video,
  X
} from 'lucide-vue-next';
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import CustomPalettePopover from './components/CustomPalettePopover.vue';
import DockPopovers from './components/DockPopovers.vue';
import OnboardingCard from './components/OnboardingCard.vue';
import ThemePopover from './components/ThemePopover.vue';
import {
  DEFAULT_CUSTOM_PALETTE,
  TREE_THEMES,
  buildCustomTheme,
  themeToCustomPalette,
  type BeaconShape,
  type CustomPaletteInput,
  type ThemeId,
  type TreeTheme
} from './config/themes';
import { SceneApp } from './engine/SceneApp';
import { AudioReactive, type AudioSourceMode } from './input/AudioReactive';
import type { HandTracker } from './input/HandTracker';
import { PointerController } from './input/PointerController';
import { CanvasRecorder } from './utils/canvasRecorder';

const ONBOARDING_STORAGE_KEY = 'starlight-tree-onboarded-v1';
const CUSTOM_PALETTE_KEY = 'starlight-tree-custom-palette-v1';

function loadSavedPalette(): CustomPaletteInput {
  try {
    const raw = localStorage.getItem(CUSTOM_PALETTE_KEY);
    if (!raw) return { ...DEFAULT_CUSTOM_PALETTE };
    const parsed = JSON.parse(raw) as Partial<CustomPaletteInput>;
    return { ...DEFAULT_CUSTOM_PALETTE, ...parsed };
  } catch {
    return { ...DEFAULT_CUSTOM_PALETTE };
  }
}

function readInitialParams(): {
  theme: ThemeId;
  shape: BeaconShape;
  text: string;
  customPalette: CustomPaletteInput;
} {
  const params = new URLSearchParams(window.location.search);
  const rawTheme = params.get('theme') as ThemeId | null;
  const rawShape = params.get('shape') as BeaconShape | null;
  const rawText = params.get('text');

  const savedPalette = loadSavedPalette();
  const customPalette: CustomPaletteInput = {
    leafHex: params.get('leaf') || savedPalette.leafHex,
    ornamentHex: params.get('orn') || savedPalette.ornamentHex,
    coreHex: params.get('core') || savedPalette.coreHex,
    beaconHex: params.get('beacon') || savedPalette.beaconHex,
    skyHex: params.get('sky') || savedPalette.skyHex,
    haze: Number(params.get('haze')) || savedPalette.haze
  };

  const validThemes: ThemeId[] = ['ice', 'gold', 'aurora', 'sakura', 'custom'];
  const theme: ThemeId = rawTheme && validThemes.includes(rawTheme) ? rawTheme : 'gold';
  const validShapes: BeaconShape[] = ['star', 'heart', 'snow', 'text'];
  const shape: BeaconShape = rawShape && validShapes.includes(rawShape) ? rawShape : 'star';
  const text = rawText ? rawText.trim().slice(0, 14) || '2026' : '2026';

  return { theme, shape, text, customPalette };
}

const initialParams = readInitialParams();

const canvasRef = ref<HTMLCanvasElement | null>(null);
const videoRef = ref<HTMLVideoElement | null>(null);
const pipCanvasRef = ref<HTMLCanvasElement | null>(null);
const dockRef = ref<HTMLElement | null>(null);
const themeBtnRef = ref<HTMLButtonElement | null>(null);
const textBtnRef = ref<HTMLButtonElement | null>(null);
const audioBtnRef = ref<HTMLButtonElement | null>(null);

const currentTheme = ref<ThemeId>(initialParams.theme);
const customPalette = ref<CustomPaletteInput>(initialParams.customPalette);
const currentShape = ref<BeaconShape>(initialParams.shape);
const customText = ref(initialParams.text);
const showOnboarding = ref(false);

const themeMenuOpen = ref(false);
const customMenuOpen = ref(false);
const textMenuOpen = ref(false);
const audioMenuOpen = ref(false);
const themeAnchorRect = ref<{ left: number; bottom: number } | null>(null);
const dockAnchorRect = ref<{ left: number; bottom: number } | null>(null);

const cameraState = ref<'off' | 'loading' | 'active' | 'error'>('off');
const handDetected = ref(false);
const handCount = ref(0);
const handRatio = ref(0);
const handAngleDeg = ref(0);
const explodePct = ref(0);

const audioMode = ref<AudioSourceMode>('none');
const audioTrackName = ref('');
const autoRotate = ref(true);
const recording = ref(false);
const noticeMessage = ref<string | null>(null);
const webglError = ref<string | null>(null);
const pipCollapsed = ref(false);
const dockCollapsed = ref(false);

let sceneApp: SceneApp | null = null;
let handTracker: HandTracker | null = null;
let pointerController: PointerController | null = null;
let audioReactive: AudioReactive | null = null;
let noticeTimer: number | null = null;
const recorder = new CanvasRecorder();

const canRecord = CanvasRecorder.isSupported();
const activeThemeMeta = computed<TreeTheme>(() =>
  currentTheme.value === 'custom'
    ? buildCustomTheme(customPalette.value)
    : TREE_THEMES[currentTheme.value]
);
const audioActive = computed(() => audioMode.value !== 'none');

const statusDotClass = computed(() => {
  if (cameraState.value === 'active') {
    return handDetected.value ? 'bg-emerald-400 animate-pulse' : 'bg-sky-400';
  }
  if (cameraState.value === 'loading') return 'bg-amber-300 animate-pulse';
  if (cameraState.value === 'error') return 'bg-amber-400';
  return audioActive.value ? 'bg-fuchsia-400 animate-pulse' : 'bg-sky-400';
});

const statusLabel = computed(() => {
  if (cameraState.value === 'loading') return '正在加载手势模型…';
  if (cameraState.value === 'active') {
    if (!handDetected.value) return '手势已开启 · 请将手掌放入镜头';
    const modeText = handCount.value >= 2 ? '双手锁定' : '手掌锁定';
    return `${modeText} · 绽放 ${explodePct.value}%`;
  }
  if (audioMode.value === 'file') return `音乐律动中 · ${audioTrackName.value || '本地音频'}`;
  if (audioMode.value === 'mic') return '收音律动中 · 支持拖拽缩放';
  if (cameraState.value === 'error') return '触控 / 鼠标交互模式';
  return '待机呼吸 · 可拖拽缩放';
});

function syncUrlParams() {
  const url = new URL(window.location.href);
  url.searchParams.set('theme', currentTheme.value);
  url.searchParams.set('shape', currentShape.value);
  if (currentShape.value === 'text') {
    url.searchParams.set('text', customText.value);
  } else {
    url.searchParams.delete('text');
  }
  if (currentTheme.value === 'custom') {
    const p = customPalette.value;
    url.searchParams.set('leaf', p.leafHex);
    url.searchParams.set('orn', p.ornamentHex);
    url.searchParams.set('core', p.coreHex);
    url.searchParams.set('beacon', p.beaconHex);
    url.searchParams.set('sky', p.skyHex);
    url.searchParams.set('haze', String(p.haze));
  } else {
    for (const k of ['leaf', 'orn', 'core', 'beacon', 'sky', 'haze']) {
      url.searchParams.delete(k);
    }
  }
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

function clearNotice() {
  if (noticeTimer !== null) {
    window.clearTimeout(noticeTimer);
    noticeTimer = null;
  }
  noticeMessage.value = null;
}

function showNotice(msg: string, autoClearMs = 0) {
  if (noticeTimer !== null) {
    window.clearTimeout(noticeTimer);
    noticeTimer = null;
  }
  noticeMessage.value = msg;
  if (autoClearMs > 0) {
    noticeTimer = window.setTimeout(() => {
      noticeMessage.value = null;
      noticeTimer = null;
    }, autoClearMs);
  }
}

function closeAllPopovers() {
  themeMenuOpen.value = false;
  customMenuOpen.value = false;
  textMenuOpen.value = false;
  audioMenuOpen.value = false;
}

function collapseDock() {
  closeAllPopovers();
  dockCollapsed.value = true;
}

function expandDock() {
  dockCollapsed.value = false;
}

function dismissOnboarding() {
  showOnboarding.value = false;
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
  } catch {
    // Ignore storage restrictions
  }
}

async function ensureHandTracker(): Promise<HandTracker> {
  if (handTracker) return handTracker;
  const { HandTracker: LazyHandTracker } = await import('./input/HandTracker');
  handTracker = new LazyHandTracker({
    onStatus(status, message) {
      if (status === 'error') {
        cameraState.value = 'error';
        handDetected.value = false;
        sceneApp?.setInputState({ handActive: false });
        if (message) showNotice(message);
      } else if (status === 'ready') {
        cameraState.value = 'active';
      }
    },
    onFrame(frame) {
      handDetected.value = frame.handCount > 0;
      handCount.value = frame.handCount;
      handRatio.value = frame.ratio;
      handAngleDeg.value = frame.angleDeg;

      if (frame.handCount > 0) {
        sceneApp?.setInputState({
          hasInput: true,
          handActive: true,
          targetZoom: frame.zoom,
          targetExplode: frame.explode,
          targetPanX: frame.panX,
          targetPanY: frame.panY,
          handYaw: frame.treeYaw,
          handPitch: frame.treePitch
        });
      } else {
        sceneApp?.setInputState({
          hasInput: false,
          handActive: false,
          targetZoom: 1.0,
          targetExplode: 0.0,
          targetPanX: 0,
          targetPanY: 0
        });
      }
    }
  });
  return handTracker;
}

async function enableCamera() {
  dismissOnboarding();
  if (!videoRef.value) return;

  cameraState.value = 'loading';
  noticeMessage.value = null;

  try {
    const tracker = await ensureHandTracker();
    const ok = await tracker.start(videoRef.value);
    if (ok) {
      cameraState.value = 'active';
      await nextTick();
      if (pipCanvasRef.value) {
        tracker.setPreviewCanvas(pipCanvasRef.value);
      }
    }
  } catch (err) {
    console.warn('Failed to load HandTracker:', err);
    cameraState.value = 'error';
    showNotice('手势模块加载失败，已切换为触控 / 鼠标交互');
  }
}

function disableCamera() {
  handTracker?.stop();
  cameraState.value = 'off';
  handDetected.value = false;
  handCount.value = 0;
  handAngleDeg.value = 0;
  sceneApp?.setInputState({
    hasInput: false,
    handActive: false,
    handYaw: 0,
    handPitch: 0,
    targetPanX: 0,
    targetPanY: 0,
    targetZoom: 1,
    targetExplode: 0
  });
}

function recenterHandPose() {
  handTracker?.recenter();
  showNotice('已将当前手掌姿态设为中心零点', 2000);
}

function toggleCamera() {
  closeAllPopovers();
  if (cameraState.value === 'active' || cameraState.value === 'loading') {
    disableCamera();
  } else {
    void enableCamera();
  }
}

function toggleAudioMenu() {
  if (!audioBtnRef.value) return;
  const wasOpen = audioMenuOpen.value;
  closeAllPopovers();
  if (!wasOpen) {
    const rect = audioBtnRef.value.getBoundingClientRect();
    dockAnchorRect.value = { left: rect.left, bottom: window.innerHeight - rect.top + 10 };
    audioMenuOpen.value = true;
  }
}

async function handleStartMic() {
  closeAllPopovers();
  if (!audioReactive) return;
  await audioReactive.startMic();
}

async function handlePickAudioFile(file: File) {
  closeAllPopovers();
  if (!audioReactive) return;
  await audioReactive.startFile(file);
}

function handleStopAudio() {
  closeAllPopovers();
  audioReactive?.stop();
}

function toggleRecording() {
  if (!sceneApp) return;
  if (recording.value) {
    recorder.stop();
    recording.value = false;
    showNotice('录制已结束，正在导出 WebM 视频', 2500);
    return;
  }
  const started = recorder.start(sceneApp.getCanvas(), () => {
    recording.value = false;
    if (noticeMessage.value?.startsWith('正在录制')) {
      clearNotice();
    }
  });
  if (started) {
    recording.value = true;
    showNotice('正在录制 WebM 视频，再次点击顶部录制按钮即可保存下载');
  } else {
    showNotice('当前浏览器暂不支持画布视频录制', 3500);
  }
}

function selectTheme(id: Exclude<ThemeId, 'custom'>) {
  currentTheme.value = id;
  themeMenuOpen.value = false;
  sceneApp?.setTheme(TREE_THEMES[id]);
  sceneApp?.setHaze(1.0);
  syncUrlParams();
}

function openCustomPalette() {
  const anchorEl = dockRef.value ?? themeBtnRef.value;
  if (anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    themeAnchorRect.value = {
      left: rect.left,
      bottom: window.innerHeight - rect.top + 10
    };
  }
  closeAllPopovers();
  // Seed the palette studio from the current preset so opening it preserves the active look for micro-tweaks
  if (currentTheme.value !== 'custom') {
    customPalette.value = themeToCustomPalette(TREE_THEMES[currentTheme.value]);
  }
  customMenuOpen.value = true;
}

function updateCustomPalette(next: CustomPaletteInput) {
  customPalette.value = next;
  currentTheme.value = 'custom';
  const built = buildCustomTheme(next);
  sceneApp?.setTheme(built);
  sceneApp?.setHaze(next.haze);
  try {
    localStorage.setItem(CUSTOM_PALETTE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  syncUrlParams();
}

async function copyShareLink() {
  syncUrlParams();
  closeAllPopovers();
  try {
    await navigator.clipboard.writeText(window.location.href);
    showNotice('已复制当前搭配链接，发给朋友即可打开同款星光树', 2600);
  } catch {
    showNotice(`当前链接：${window.location.href}`, 4000);
  }
}

function selectShape(shape: BeaconShape) {
  currentShape.value = shape;
  if (shape === 'text') {
    if (textBtnRef.value) {
      const rect = textBtnRef.value.getBoundingClientRect();
      dockAnchorRect.value = { left: rect.left, bottom: window.innerHeight - rect.top + 10 };
    }
    const wasTextOpen = textMenuOpen.value;
    closeAllPopovers();
    textMenuOpen.value = !wasTextOpen;
    sceneApp?.setBeaconShape('text', customText.value);
  } else {
    closeAllPopovers();
    sceneApp?.setBeaconShape(shape);
  }
  syncUrlParams();
}

function applyCustomText(nextText: string) {
  customText.value = nextText;
  currentShape.value = 'text';
  textMenuOpen.value = false;
  sceneApp?.setBeaconShape('text', nextText);
  syncUrlParams();
}

function toggleThemeMenu() {
  const anchorEl = dockRef.value ?? themeBtnRef.value;
  if (!anchorEl) return;
  const wasOpen = themeMenuOpen.value;
  closeAllPopovers();
  if (!wasOpen) {
    const rect = anchorEl.getBoundingClientRect();
    themeAnchorRect.value = {
      left: rect.left,
      bottom: window.innerHeight - rect.top + 10
    };
    themeMenuOpen.value = true;
  }
}

function toggleAutoRotate() {
  autoRotate.value = !autoRotate.value;
  sceneApp?.setAutoRotate(autoRotate.value);
}

function resetView() {
  pointerController?.reset();
  if (cameraState.value !== 'active') {
    sceneApp?.setInputState({
      hasInput: false,
      handActive: false,
      targetZoom: 1,
      targetExplode: 0,
      targetPanX: 0,
      targetPanY: 0,
      handYaw: 0,
      handPitch: 0,
      orbitYawOffset: 0,
      orbitPitchOffset: 0
    });
  }
}

function handleVisibilityChange() {
  const hidden = document.hidden;
  sceneApp?.setPaused(hidden);
  handTracker?.setPaused(hidden);
  audioReactive?.setPaused(hidden);
}

onMounted(() => {
  const canvas = canvasRef.value;
  if (!canvas) return;

  try {
    sceneApp = new SceneApp(
      canvas,
      activeThemeMeta.value,
      currentShape.value,
      customText.value,
      (telemetry) => {
        explodePct.value = telemetry.explodePct;
      }
    );
    if (currentTheme.value === 'custom') {
      sceneApp.setHaze(customPalette.value.haze);
    }
  } catch (err) {
    console.error('WebGL initialization failed:', err);
    webglError.value = '当前设备或浏览器未开启 WebGL，无法渲染星光粒子场景。';
    return;
  }

  pointerController = new PointerController(canvas, (p) => {
    if (cameraState.value === 'active' && handDetected.value) return;
    sceneApp?.setInputState({
      hasInput: p.active,
      handActive: false,
      targetZoom: p.zoom,
      targetExplode: p.explode,
      orbitYawOffset: p.yawOffset,
      orbitPitchOffset: p.pitchOffset,
      targetPanX: 0,
      targetPanY: 0
    });
  });

  audioReactive = new AudioReactive({
    onLevel(level) {
      sceneApp?.setInputState({ audioLevel: level });
    },
    onModeChange(mode, trackName) {
      audioMode.value = mode;
      audioTrackName.value = trackName ?? '';
    },
    onError(message) {
      audioMode.value = 'none';
      audioTrackName.value = '';
      showNotice(message, 4000);
    }
  });

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('resize', closeAllPopovers);

  try {
    showOnboarding.value = localStorage.getItem(ONBOARDING_STORAGE_KEY) !== '1';
  } catch {
    showOnboarding.value = true;
  }
});

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('resize', closeAllPopovers);
  if (noticeTimer !== null) window.clearTimeout(noticeTimer);
  recorder.stop();
  audioReactive?.stop();
  handTracker?.dispose();
  pointerController?.dispose();
  sceneApp?.dispose();
});
</script>

<template>
  <div class="relative w-full h-dvh overflow-hidden" :style="{ background: activeThemeMeta.backdropCss }">
    <canvas
      ref="canvasRef"
      id="webgl"
      class="block w-full h-full touch-none"
    />
    <video ref="videoRef" class="hidden" autoplay playsinline muted />

    <!-- WebGL 不可用兜底 -->
    <div
      v-if="webglError"
      class="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-950/90 text-center"
    >
      <div class="hud-glass rounded-2xl p-6 max-w-sm space-y-2">
        <div class="text-base font-semibold text-white">无法启动 3D 画布</div>
        <p class="text-xs text-slate-300 leading-relaxed">{{ webglError }}</p>
      </div>
    </div>

    <!-- 1. 顶部极简状态栏 -->
    <header class="fixed top-0 inset-x-0 z-20 p-3 sm:p-4 flex items-center justify-between gap-2 pointer-events-none">
      <div class="flex items-center gap-2 min-w-0 pointer-events-auto">
        <div class="flex items-center gap-1.5 text-white font-semibold text-sm tracking-tight shrink-0">
          <Sparkles class="w-4 h-4 text-amber-300" />
          <span>Starlight Tree</span>
        </div>

        <div class="hud-glass px-2.5 py-1.5 rounded-full text-xs text-slate-200 flex items-center gap-1.5 min-w-0 max-w-[165px] sm:max-w-xs">
          <span class="w-2 h-2 rounded-full shrink-0" :class="statusDotClass" />
          <span class="truncate">{{ statusLabel }}</span>
        </div>
      </div>

      <div class="flex items-center gap-1.5 pointer-events-auto shrink-0">
        <button
          v-if="canRecord"
          type="button"
          class="hud-glass hover:bg-white/15 text-xs px-2.5 py-1.5 rounded-full transition cursor-pointer flex items-center gap-1.5"
          :class="recording ? 'text-rose-300 border-rose-400/40' : 'text-slate-100'"
          :title="recording ? '停止并保存视频' : '录制 WebM 视频'"
          @click="toggleRecording"
        >
          <Square v-if="recording" class="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
          <Video v-else class="w-3.5 h-3.5 text-rose-300" />
          <span class="hidden sm:inline">{{ recording ? '停止录制' : '录制' }}</span>
        </button>

        <button
          type="button"
          class="hud-glass hover:bg-white/15 text-slate-100 w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer"
          title="重置视角"
          aria-label="重置视角"
          @click="resetView"
        >
          <RotateCcw class="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          class="hud-glass hover:bg-white/15 text-slate-100 w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer"
          title="操作说明"
          aria-label="操作说明"
          @click="showOnboarding = !showOnboarding"
        >
          <HelpCircle class="w-4 h-4" />
        </button>

        <a
          href="https://github.com/ShaddockNH3/starlight-tree"
          target="_blank"
          rel="noopener noreferrer"
          class="hud-glass hover:bg-white/15 text-slate-100 w-8 h-8 rounded-full flex items-center justify-center transition"
          title="GitHub 仓库"
          aria-label="GitHub 仓库"
        >
          <Github class="w-4 h-4" />
        </a>
      </div>
    </header>

    <!-- 状态提示条 -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div
        v-if="noticeMessage"
        class="fixed top-14 left-1/2 -translate-x-1/2 z-25 w-[calc(100%-24px)] max-w-md hud-glass rounded-xl px-3.5 py-2 text-xs text-amber-200 flex items-center justify-between gap-2"
      >
        <span>{{ noticeMessage }}</span>
        <button
          type="button"
          class="text-slate-300 hover:text-white p-0.5 cursor-pointer shrink-0"
          aria-label="关闭提示"
          @click="clearNotice"
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>
    </Transition>

    <!-- 2. 首次进入网页交互引导 -->
    <OnboardingCard
      :visible="showOnboarding"
      @enable-camera="enableCamera"
      @use-pointer="dismissOnboarding"
      @dismiss="dismissOnboarding"
    />

    <!-- 3. 角落迷你手势骨架监视窗 -->
    <div
      v-if="cameraState === 'active'"
      class="fixed right-3 bottom-18 sm:right-4 sm:bottom-20 z-20 hud-glass rounded-2xl p-2 text-xs text-slate-200 transition-all"
      :class="pipCollapsed ? 'w-auto' : 'w-36 sm:w-44'"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="font-medium text-slate-200">手势视野</span>
        <div class="flex items-center gap-1.5">
          <button
            v-if="!pipCollapsed && handDetected"
            type="button"
            title="将当前手姿设为零点"
            class="text-sky-300 hover:text-sky-200 cursor-pointer flex items-center gap-0.5"
            @click="recenterHandPose"
          >
            <Crosshair class="w-3 h-3" />
            <span>归零</span>
          </button>
          <button
            type="button"
            class="text-slate-400 hover:text-white cursor-pointer"
            @click="pipCollapsed = !pipCollapsed"
          >
            {{ pipCollapsed ? '展开' : '收起' }}
          </button>
        </div>
      </div>

      <template v-if="!pipCollapsed">
        <div class="mt-1.5 relative h-20 rounded-xl bg-slate-950/75 border border-white/10 overflow-hidden">
          <canvas ref="pipCanvasRef" width="160" height="96" class="w-full h-full block" />
          <span
            v-if="!handDetected"
            class="absolute inset-0 flex items-center justify-center text-xs text-slate-400"
          >
            等待手掌…
          </span>
        </div>
        <div class="mt-1.5 flex items-center justify-between text-xs text-slate-400">
          <span>张合 {{ handRatio.toFixed(2) }}</span>
          <span class="font-mono text-sky-300">{{ handAngleDeg }}°</span>
        </div>
      </template>
    </div>

    <!-- 4. 底部控制坞（可点击向下收起） -->
    <footer class="fixed bottom-3 inset-x-0 z-20 px-2 sm:px-3 flex justify-center pointer-events-none">
      <button
        v-if="dockCollapsed"
        type="button"
        title="展开控制栏"
        aria-label="展开控制栏"
        class="hud-glass hover:bg-white/15 text-slate-200 hover:text-white text-xs px-3 py-1.5 rounded-full flex items-center gap-1 transition cursor-pointer pointer-events-auto shadow-lg"
        @click="expandDock"
      >
        <ChevronUp class="w-3.5 h-3.5" />
        <span>控制栏</span>
      </button>

      <div
        v-else
        ref="dockRef"
        class="hud-glass rounded-2xl px-1.5 py-1.5 sm:px-2 flex items-center gap-0.5 sm:gap-1.5 max-w-full overflow-x-auto no-scrollbar pointer-events-auto"
      >
        <!-- 主题选择（自定义 Popover） -->
        <button
          ref="themeBtnRef"
          type="button"
          class="hud-chip hover:bg-white/15 text-white text-xs px-2 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 sm:gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
          @click.stop="toggleThemeMenu"
        >
          <span
            class="w-2.5 h-2.5 rounded-full shrink-0"
            :style="{ backgroundColor: activeThemeMeta.swatch }"
          />
          <span>{{ activeThemeMeta.name }}</span>
          <ChevronDown class="w-3.5 h-3.5 text-slate-400" />
        </button>

        <div class="w-px h-4 bg-white/15 shrink-0" />

        <!-- 顶部信标切换：星 / 心 / 雪 / 字 -->
        <div class="inline-flex items-center gap-0.5 sm:gap-1 shrink-0" role="group" aria-label="顶部图形">
          <button
            type="button"
            title="五角星"
            aria-label="五角星"
            class="text-xs px-1.5 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
            :class="
              currentShape === 'star'
                ? 'bg-white/20 text-white font-semibold'
                : 'text-slate-300 hover:bg-white/10'
            "
            @click="selectShape('star')"
          >
            <Star class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">星</span>
          </button>
          <button
            type="button"
            title="爱心"
            aria-label="爱心"
            class="text-xs px-1.5 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
            :class="
              currentShape === 'heart'
                ? 'bg-white/20 text-white font-semibold'
                : 'text-slate-300 hover:bg-white/10'
            "
            @click="selectShape('heart')"
          >
            <Heart class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">心</span>
          </button>
          <button
            type="button"
            title="雪花"
            aria-label="雪花"
            class="text-xs px-1.5 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
            :class="
              currentShape === 'snow'
                ? 'bg-white/20 text-white font-semibold'
                : 'text-slate-300 hover:bg-white/10'
            "
            @click="selectShape('snow')"
          >
            <Snowflake class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">雪</span>
          </button>
          <button
            ref="textBtnRef"
            type="button"
            title="自定义文字"
            aria-label="自定义文字"
            class="text-xs px-1.5 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
            :class="
              currentShape === 'text'
                ? 'bg-white/20 text-white font-semibold'
                : 'text-slate-300 hover:bg-white/10'
            "
            @click.stop="selectShape('text')"
          >
            <Type class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">字</span>
          </button>
        </div>

        <div class="w-px h-4 bg-white/15 shrink-0" />

        <!-- 自转、手势 & 音乐律动 -->
        <button
          type="button"
          :title="autoRotate ? '暂停自动旋转' : '开启自动旋转'"
          :aria-label="autoRotate ? '暂停自动旋转' : '开启自动旋转'"
          class="text-xs px-1.5 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
          :class="
            autoRotate
              ? 'bg-sky-400/20 text-sky-200 border border-sky-400/30 font-semibold'
              : 'hud-chip text-slate-300 hover:bg-white/15'
          "
          @click="toggleAutoRotate"
        >
          <RotateCw class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">自转</span>
        </button>

        <button
          type="button"
          :title="cameraState === 'active' ? '关闭手势' : '开启手势'"
          :aria-label="cameraState === 'active' ? '关闭手势' : '开启手势'"
          class="text-xs px-1.5 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
          :class="
            cameraState === 'active'
              ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/35 font-semibold'
              : 'hud-chip text-slate-100 hover:bg-white/15'
          "
          @click="toggleCamera"
        >
          <CameraOff v-if="cameraState === 'active'" class="w-3.5 h-3.5" />
          <Camera v-else class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">{{ cameraState === 'active' ? '关闭' : '手势' }}</span>
        </button>

        <button
          ref="audioBtnRef"
          type="button"
          :title="audioActive ? '切换或停止律动' : '音乐 / 收音律动'"
          :aria-label="audioActive ? '切换或停止律动' : '音乐 / 收音律动'"
          class="text-xs px-1.5 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
          :class="
            audioActive
              ? 'bg-amber-400/20 text-amber-200 border border-amber-300/35 font-semibold'
              : 'hud-chip text-slate-100 hover:bg-white/15'
          "
          @click.stop="toggleAudioMenu"
        >
          <Music v-if="audioMode === 'file'" class="w-3.5 h-3.5" />
          <MicOff v-else-if="audioMode === 'mic'" class="w-3.5 h-3.5" />
          <Mic v-else class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">律动</span>
        </button>

        <div class="w-px h-4 bg-white/15 shrink-0" />

        <button
          type="button"
          title="收起控制栏"
          aria-label="收起控制栏"
          class="text-xs px-1.5 py-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0 flex items-center justify-center"
          @click="collapseDock"
        >
          <ChevronDown class="w-3.5 h-3.5" />
        </button>
      </div>
    </footer>

    <ThemePopover
      :open="themeMenuOpen"
      :current-theme="currentTheme"
      :custom-swatch="customPalette.coreHex"
      :anchor-rect="themeAnchorRect"
      @select="selectTheme"
      @open-custom="openCustomPalette"
      @copy-share="copyShareLink"
      @close="themeMenuOpen = false"
    />

    <CustomPalettePopover
      :open="customMenuOpen"
      :palette="customPalette"
      :anchor-rect="themeAnchorRect"
      @update="updateCustomPalette"
      @close="customMenuOpen = false"
    />

    <DockPopovers
      :text-open="textMenuOpen"
      :audio-open="audioMenuOpen"
      :anchor-rect="dockAnchorRect"
      :custom-text="customText"
      :audio-mode="audioMode"
      :audio-track-name="audioTrackName"
      @apply-text="applyCustomText"
      @start-mic="handleStartMic"
      @pick-file="handlePickAudioFile"
      @stop-audio="handleStopAudio"
      @close="closeAllPopovers"
    />
  </div>
</template>
