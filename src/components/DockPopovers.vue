<script setup lang="ts">
import { Check, Mic, MicOff, Upload } from 'lucide-vue-next';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { AudioSourceMode } from '../input/AudioReactive';

const props = defineProps<{
  textOpen: boolean;
  audioOpen: boolean;
  anchorRect: { left: number; bottom: number } | null;
  customText: string;
  audioMode: AudioSourceMode;
  audioTrackName: string;
}>();

const emit = defineEmits<{
  applyText: [text: string];
  startMic: [];
  pickFile: [file: File];
  stopAudio: [];
  close: [];
}>();

const draftText = ref(props.customText);
const fileInputRef = ref<HTMLInputElement | null>(null);

watch(
  () => props.customText,
  (val) => {
    draftText.value = val;
  }
);

function getBoundedLeft(width: number): number {
  if (typeof window === 'undefined') return 12;
  const target = props.anchorRect?.left ?? 12;
  return Math.max(12, Math.min(window.innerWidth - width - 12, target));
}

function submitText() {
  const trimmed = draftText.value.trim().slice(0, 14) || '2026';
  draftText.value = trimmed;
  emit('applyText', trimmed);
}

function triggerFilePicker() {
  fileInputRef.value?.click();
}

function handleFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    emit('pickFile', file);
  }
  input.value = '';
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && (props.textOpen || props.audioOpen)) {
    emit('close');
  }
}

function handleDocClick() {
  if (props.textOpen || props.audioOpen) {
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('click', handleDocClick);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('click', handleDocClick);
});
</script>

<template>
  <Teleport to="body">
    <!-- 顶部粒子文字输入浮层 -->
    <div
      v-if="textOpen && anchorRect"
      class="fixed z-50 w-60 hud-glass rounded-2xl p-2.5 shadow-2xl space-y-2 text-xs"
      :style="{
        left: `${getBoundedLeft(240)}px`,
        bottom: `${anchorRect.bottom}px`
      }"
      @click.stop
    >
      <div class="text-slate-200 font-medium">自定义顶部粒子文字</div>
      <form class="flex items-center gap-1.5" @submit.prevent="submitText">
        <input
          v-model="draftText"
          type="text"
          maxlength="14"
          placeholder="2026 / Merry Xmas"
          class="flex-1 min-w-0 bg-white/10 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-sky-400"
        />
        <button
          type="submit"
          class="bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold px-2.5 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Check class="w-3.5 h-3.5" />
          <span>应用</span>
        </button>
      </form>
      <div class="flex flex-wrap gap-1">
        <button
          v-for="preset in ['2026', 'Merry Xmas', 'Starlight']"
          :key="preset"
          type="button"
          class="hud-chip hover:bg-white/15 text-slate-200 px-2 py-1 rounded-lg cursor-pointer"
          @click="
            draftText = preset;
            submitText();
          "
        >
          {{ preset }}
        </button>
      </div>
    </div>

    <!-- 音乐律动源选择浮层 -->
    <div
      v-if="audioOpen && anchorRect"
      class="fixed z-50 w-56 hud-glass rounded-2xl p-1.5 shadow-2xl space-y-1 text-xs"
      :style="{
        left: `${getBoundedLeft(224)}px`,
        bottom: `${anchorRect.bottom}px`
      }"
      @click.stop
    >
      <button
        type="button"
        class="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 transition cursor-pointer"
        :class="audioMode === 'mic' ? 'bg-amber-400/20 text-amber-200 font-semibold' : 'text-slate-200 hover:bg-white/10'"
        @click="emit('startMic')"
      >
        <Mic class="w-3.5 h-3.5 shrink-0" />
        <span>麦克风实时收音</span>
      </button>

      <button
        type="button"
        class="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 transition cursor-pointer"
        :class="audioMode === 'file' ? 'bg-amber-400/20 text-amber-200 font-semibold' : 'text-slate-200 hover:bg-white/10'"
        @click="triggerFilePicker"
      >
        <Upload class="w-3.5 h-3.5 shrink-0" />
        <span class="truncate">
          {{ audioMode === 'file' && audioTrackName ? audioTrackName : '选择本地音乐 (MP3/WAV)' }}
        </span>
      </button>

      <button
        v-if="audioMode !== 'none'"
        type="button"
        class="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-rose-300 hover:bg-white/10 transition cursor-pointer border-t border-white/10"
        @click="emit('stopAudio')"
      >
        <MicOff class="w-3.5 h-3.5 shrink-0" />
        <span>停止律动</span>
      </button>

      <input
        ref="fileInputRef"
        type="file"
        accept="audio/*"
        class="hidden"
        @change="handleFileChange"
      />
    </div>
  </Teleport>
</template>
