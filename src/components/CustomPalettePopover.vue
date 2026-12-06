<script setup lang="ts">
import { Dices, X } from 'lucide-vue-next';
import { onBeforeUnmount, onMounted } from 'vue';
import type { CustomPaletteInput } from '../config/themes';

const props = defineProps<{
  open: boolean;
  palette: CustomPaletteInput;
  anchorRect: { left: number; bottom: number } | null;
}>();

const emit = defineEmits<{
  update: [next: CustomPaletteInput];
  close: [];
}>();

const SKY_PRESETS = [
  { label: '深海', hex: '#050c16' },
  { label: '暖夜', hex: '#090704' },
  { label: '暗紫', hex: '#070512' },
  { label: '松墨', hex: '#04110e' }
];

function updateField<K extends keyof CustomPaletteInput>(key: K, val: CustomPaletteInput[K]) {
  emit('update', { ...props.palette, [key]: val });
}

function hslToHex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const color = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function randomizePalette() {
  const baseHue = Math.random();
  const accentHue = (baseHue + 0.35 + Math.random() * 0.25) % 1;
  const coreHue = (baseHue + 0.08) % 1;
  const sky = SKY_PRESETS[Math.floor(Math.random() * SKY_PRESETS.length)].hex;

  emit('update', {
    leafHex: hslToHex(baseHue, 0.85, 0.72),
    ornamentHex: hslToHex(accentHue, 0.92, 0.65),
    coreHex: hslToHex(coreHue, 0.9, 0.62),
    beaconHex: hslToHex((baseHue + 0.14) % 1, 0.9, 0.82),
    skyHex: sky,
    haze: props.palette.haze
  });
}

function getBoundedLeft(): number {
  if (typeof window === 'undefined') return 12;
  const width = 272;
  const target = props.anchorRect?.left ?? 12;
  return Math.max(12, Math.min(window.innerWidth - width - 12, target));
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) {
    emit('close');
  }
}

function handleDocClick() {
  if (props.open) {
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
    <div
      v-if="open && anchorRect"
      class="fixed z-50 w-[272px] hud-glass rounded-2xl p-3 shadow-2xl space-y-2.5 text-xs text-slate-200"
      :style="{
        left: `${getBoundedLeft()}px`,
        bottom: `${anchorRect.bottom}px`
      }"
      @click.stop
    >
      <div class="flex items-center justify-between">
        <span class="font-semibold text-white">自由配色与树芯设置</span>
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            class="hud-chip hover:bg-white/15 px-2 py-1 rounded-lg text-sky-200 flex items-center gap-1 cursor-pointer"
            @click="randomizePalette"
          >
            <Dices class="w-3.5 h-3.5" />
            <span>随机</span>
          </button>
          <button
            type="button"
            class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 cursor-pointer"
            aria-label="关闭配色面板"
            @click="emit('close')"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <label class="hud-chip rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer">
          <span>树身星尘</span>
          <input
            type="color"
            :value="palette.leafHex"
            class="w-6 h-6 rounded-md bg-transparent border-0 p-0 cursor-pointer"
            @input="updateField('leafHex', ($event.target as HTMLInputElement).value)"
          />
        </label>

        <label class="hud-chip rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer">
          <span>中间树芯</span>
          <input
            type="color"
            :value="palette.coreHex"
            class="w-6 h-6 rounded-md bg-transparent border-0 p-0 cursor-pointer"
            @input="updateField('coreHex', ($event.target as HTMLInputElement).value)"
          />
        </label>

        <label class="hud-chip rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer">
          <span>彩球点缀</span>
          <input
            type="color"
            :value="palette.ornamentHex"
            class="w-6 h-6 rounded-md bg-transparent border-0 p-0 cursor-pointer"
            @input="updateField('ornamentHex', ($event.target as HTMLInputElement).value)"
          />
        </label>

        <label class="hud-chip rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer">
          <span>顶部星/字</span>
          <input
            type="color"
            :value="palette.beaconHex"
            class="w-6 h-6 rounded-md bg-transparent border-0 p-0 cursor-pointer"
            @input="updateField('beaconHex', ($event.target as HTMLInputElement).value)"
          />
        </label>
      </div>

      <div class="hud-chip rounded-xl px-2.5 py-2 space-y-1.5">
        <div class="flex items-center justify-between">
          <span>夜空底色</span>
          <div class="flex items-center gap-1.5">
            <button
              v-for="sky in SKY_PRESETS"
              :key="sky.hex"
              type="button"
              class="w-5 h-5 rounded-full border cursor-pointer transition"
              :class="palette.skyHex === sky.hex ? 'border-sky-300 scale-110' : 'border-white/25'"
              :style="{ backgroundColor: sky.hex }"
              :title="sky.label"
              @click="updateField('skyHex', sky.hex)"
            />
            <input
              type="color"
              :value="palette.skyHex"
              class="w-5 h-5 rounded-full bg-transparent border-0 p-0 cursor-pointer"
              title="自定义夜空颜色"
              @input="updateField('skyHex', ($event.target as HTMLInputElement).value)"
            />
          </div>
        </div>
      </div>

      <label class="hud-chip rounded-xl px-2.5 py-2 block space-y-1">
        <div class="flex items-center justify-between">
          <span>朦胧光晕强度</span>
          <span class="font-mono text-sky-300">{{ palette.haze.toFixed(2) }}×</span>
        </div>
        <input
          type="range"
          min="0.6"
          max="1.45"
          step="0.05"
          :value="palette.haze"
          class="w-full accent-sky-400 cursor-pointer"
          @input="updateField('haze', Number(($event.target as HTMLInputElement).value))"
        />
      </label>
    </div>
  </Teleport>
</template>
