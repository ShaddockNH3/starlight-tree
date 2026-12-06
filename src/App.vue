<script setup lang="ts">
import {
  Camera,
  CameraOff,
  ChevronDown,
  Github,
  Heart,
  HelpCircle,
  Mic,
  MicOff,
  RotateCcw,
  RotateCw,
  Snowflake,
  Sparkles,
  Square,
  Star,
  Video,
  X
} from 'lucide-vue-next';
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import OnboardingCard from './components/OnboardingCard.vue';
import ThemePopover from './components/ThemePopover.vue';
import { TREE_THEMES, type BeaconShape, type ThemeId } from './config/themes';
import { SceneApp } from './engine/SceneApp';
import { AudioReactive } from './input/AudioReactive';
import { HandTracker } from './input/HandTracker';
import { PointerController } from './input/PointerController';
import { CanvasRecorder } from './utils/canvasRecorder';

const ONBOARDING_STORAGE_KEY = 'starlight-tree-onboarded-v1';

const canvasRef = ref<HTMLCanvasElement | null>(null);
const videoRef = ref<HTMLVideoElement | null>(null);
const pipCanvasRef = ref<HTMLCanvasElement | null>(null);
const themeBtnRef = ref<HTMLButtonElement | null>(null);

const currentTheme = ref<ThemeId>('ice');
const currentShape = ref<BeaconShape>('star');
const showOnboarding = ref(false);
const themeMenuOpen = ref(false);
const themeAnchorRect = ref<{ left: number; bottom: number } | null>(null);

const cameraState = ref<'off' | 'loading' | 'active' | 'error'>('off');
const handDetected = ref(false);
const handCount = ref(0);
const handRatio = ref(0);
const handAngleDeg = ref(0);
const explodePct = ref(0);
const audioActive = ref(false);
const autoRotate = ref(true);
const recording = ref(false);
const noticeMessage = ref<string | null>(null);
const webglError = ref<string | null>(null);
const pipCollapsed = ref(false);

let sceneApp: SceneApp | null = null;
let handTracker: HandTracker | null = null;
let pointerController: PointerController | null = null;
let audioReactive: AudioReactive | null = null;
let noticeTimer: number | null = null;
const recorder = new CanvasRecorder();

const canRecord = CanvasRecorder.isSupported();
const activeThemeMeta = computed(() => TREE_THEMES[currentTheme.value]);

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
  if (audioActive.value) return '音乐律动中 · 支持拖拽缩放';
  if (cameraState.value === 'error') return '触控 / 鼠标交互模式';
  return '待机呼吸 · 可拖拽缩放';
});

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

function dismissOnboarding() {
  showOnboarding.value = false;
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

async function enableCamera() {
  dismissOnboarding();
  if (!videoRef.value || !handTracker) return;

  cameraState.value = 'loading';
  noticeMessage.value = null;

  const ok = await handTracker.start(videoRef.value);
  if (ok) {
    cameraState.value = 'active';
    await nextTick();
    if (pipCanvasRef.value) {
      handTracker.setPreviewCanvas(pipCanvasRef.value);
    }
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

function toggleCamera() {
  if (cameraState.value === 'active' || cameraState.value === 'loading') {
    disableCamera();
  } else {
    void enableCamera();
  }
}

async function toggleAudio() {
  if (!audioReactive) return;
  if (audioActive.value) {
    audioReactive.stop();
    audioActive.value = false;
    sceneApp?.setInputState({ audioLevel: 0 });
    return;
  }

  const ok = await audioReactive.start();
  audioActive.value = ok;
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

function selectTheme(id: ThemeId) {
  currentTheme.value = id;
  themeMenuOpen.value = false;
  sceneApp?.setTheme(id);
}

function selectShape(shape: BeaconShape) {
  currentShape.value = shape;
  sceneApp?.setBeaconShape(shape);
}

function toggleThemeMenu() {
  if (!themeBtnRef.value) return;
  const rect = themeBtnRef.value.getBoundingClientRect();
  themeAnchorRect.value = {
    left: rect.left,
    bottom: window.innerHeight - rect.top + 10
  };
  themeMenuOpen.value = !themeMenuOpen.value;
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
      targetZoom: 1,
      targetExplode: 0,
      targetPanX: 0,
      targetPanY: 0,
      orbitYawOffset: 0,
      orbitPitchOffset: 0
    });
  }
}

onMounted(() => {
  const canvas = canvasRef.value;
  if (!canvas) return;

  try {
    sceneApp = new SceneApp(
      canvas,
      currentTheme.value,
      currentShape.value,
      (telemetry) => {
        explodePct.value = telemetry.explodePct;
      }
    );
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

  handTracker = new HandTracker({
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

  audioReactive = new AudioReactive({
    onLevel(level) {
      sceneApp?.setInputState({ audioLevel: level });
    },
    onError(message) {
      audioActive.value = false;
      showNotice(message);
    }
  });

  try {
    showOnboarding.value = localStorage.getItem(ONBOARDING_STORAGE_KEY) !== '1';
  } catch {
    showOnboarding.value = true;
  }
});

onBeforeUnmount(() => {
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

        <div class="hud-glass px-2.5 py-1.5 rounded-full text-xs text-slate-200 flex items-center gap-1.5 min-w-0 max-w-[200px] sm:max-w-xs">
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

    <!-- 状态提示条（拒权 / 模型加载失败 / 录制提示） -->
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
      :class="pipCollapsed ? 'w-auto' : 'w-34 sm:w-40'"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="font-medium text-slate-200">手势视野</span>
        <button
          type="button"
          class="text-slate-400 hover:text-white cursor-pointer"
          @click="pipCollapsed = !pipCollapsed"
        >
          {{ pipCollapsed ? '展开' : '收起' }}
        </button>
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

    <!-- 4. 底部控制坞 -->
    <footer class="fixed bottom-3 inset-x-0 z-20 px-2.5 sm:px-3 flex justify-center pointer-events-none">
      <div class="hud-glass rounded-2xl px-1.5 py-1.5 sm:px-2 flex items-center gap-1 sm:gap-2 max-w-full overflow-x-auto no-scrollbar pointer-events-auto">
        <!-- 主题选择（自定义 Popover） -->
        <button
          ref="themeBtnRef"
          type="button"
          class="hud-chip hover:bg-white/15 text-white text-xs px-2 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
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

        <!-- 顶部信标切换 -->
        <div class="inline-flex items-center gap-0.5 sm:gap-1 shrink-0" role="group" aria-label="顶部图形">
          <button
            type="button"
            title="五角星"
            aria-label="五角星"
            class="text-xs px-2 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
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
            class="text-xs px-2 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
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
            class="text-xs px-2 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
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
        </div>

        <div class="w-px h-4 bg-white/15 shrink-0" />

        <!-- 手势、自转 & 音乐律动 -->
        <button
          type="button"
          :title="autoRotate ? '暂停自动旋转' : '开启自动旋转'"
          :aria-label="autoRotate ? '暂停自动旋转' : '开启自动旋转'"
          class="text-xs px-2 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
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
          class="text-xs px-2 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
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
          type="button"
          :title="audioActive ? '关闭律动' : '开启音乐律动'"
          :aria-label="audioActive ? '关闭律动' : '开启音乐律动'"
          class="text-xs px-2 sm:px-2.5 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
          :class="
            audioActive
              ? 'bg-amber-400/20 text-amber-200 border border-amber-300/35 font-semibold'
              : 'hud-chip text-slate-100 hover:bg-white/15'
          "
          @click="toggleAudio"
        >
          <MicOff v-if="audioActive" class="w-3.5 h-3.5" />
          <Mic v-else class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">律动</span>
        </button>
      </div>
    </footer>

    <ThemePopover
      :open="themeMenuOpen"
      :current-theme="currentTheme"
      :anchor-rect="themeAnchorRect"
      @select="selectTheme"
      @close="themeMenuOpen = false"
    />
  </div>
</template>
