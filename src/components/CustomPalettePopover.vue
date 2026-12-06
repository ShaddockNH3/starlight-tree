<script setup lang="ts">
import { Dices, X } from 'lucide-vue-next';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { CustomPaletteInput } from '../config/themes';

type ColorField = 'leafHex' | 'coreHex' | 'ornamentHex' | 'beaconHex' | 'skyHex';

const props = defineProps<{
  open: boolean;
  palette: CustomPaletteInput;
  anchorRect: { left: number; bottom: number } | null;
}>();

const emit = defineEmits<{
  update: [next: CustomPaletteInput];
  close: [];
}>();

const TARGETS: Array<{ key: ColorField; label: string }> = [
  { key: 'leafHex', label: '树身' },
  { key: 'coreHex', label: '树芯' },
  { key: 'ornamentHex', label: '彩球' },
  { key: 'beaconHex', label: '星字' },
  { key: 'skyHex', label: '夜空' }
];

const BRIGHT_SWATCHES = [
  '#7bc6ff',
  '#38bdf8',
  '#2dd4bf',
  '#34d399',
  '#a3e635',
  '#fde047',
  '#fbbf24',
  '#fb923c',
  '#ff4b81',
  '#fda4af',
  '#e879f9',
  '#a78bfa',
  '#818cf8',
  '#f8fafc'
];

const SKY_SWATCHES = [
  '#0c1f3d',
  '#081826',
  '#10203a',
  '#1b133a',
  '#2c1222',
  '#26180a',
  '#06211c',
  '#0b0f17'
];

const activeField = ref<ColorField>('leafHex');
const sliderMode = ref<'hsl' | 'rgb'>('hsl');

const activeHex = computed(() => props.palette[activeField.value]);
const activeRgb = computed(() => hexToRgb(activeHex.value));
const activeHsl = computed(() => rgbToHsl(activeRgb.value));
const swatchList = computed(() =>
  activeField.value === 'skyHex' ? SKY_SWATCHES : BRIGHT_SWATCHES
);

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 123, g: 198, b: 255 };
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16)
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsl({ r, g, b }: { r: number; g: number; b: number }): {
  h: number;
  s: number;
  l: number;
} {
  const nr = r / 255;
  const ng = g / 255;
  const nb = b / 255;

  const max = Math.max(nr, ng, nb);
  const min = Math.min(nr, ng, nb);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === nr) h = (ng - nb) / d + (ng < nb ? 6 : 0);
    else if (max === ng) h = (nb - nr) / d + 2;
    else h = (nr - ng) / d + 4;
    h /= 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  };
}

function hslToHex(hDeg: number, sPct: number, lPct: number): string {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const s = Math.max(0, Math.min(1, sPct / 100));
  const l = Math.max(0, Math.min(1, lPct / 100));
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

function updateField<K extends keyof CustomPaletteInput>(key: K, val: CustomPaletteInput[K]) {
  emit('update', { ...props.palette, [key]: val });
}

function updateHue(hueDeg: number) {
  const { s, l } = activeHsl.value;
  const nextSat = Math.max(45, s);
  const nextLight =
    activeField.value === 'skyHex'
      ? Math.min(24, Math.max(6, l))
      : Math.max(35, Math.min(85, l));
  updateField(activeField.value, hslToHex(hueDeg, nextSat, nextLight));
}

function updateLightness(lightPct: number) {
  const { h, s } = activeHsl.value;
  updateField(activeField.value, hslToHex(h, Math.max(30, s), lightPct));
}

function updateRgbChannel(channel: 'r' | 'g' | 'b', val: number) {
  const next = { ...activeRgb.value, [channel]: val };
  updateField(activeField.value, rgbToHex(next.r, next.g, next.b));
}

function handleHexInput(raw: string) {
  const cleaned = raw.trim().replace(/[^0-9a-fA-F#]/g, '');
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    updateField(activeField.value, cleaned.toLowerCase());
  } else if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    updateField(activeField.value, `#${cleaned.toLowerCase()}`);
  }
}

function randomizePalette() {
  const baseHue = Math.random() * 360;
  const accentHue = (baseHue + 120 + Math.random() * 90) % 360;
  const coreHue = (baseHue + 25) % 360;
  const sky = SKY_SWATCHES[Math.floor(Math.random() * SKY_SWATCHES.length)];

  emit('update', {
    leafHex: hslToHex(baseHue, 85, 70),
    ornamentHex: hslToHex(accentHue, 92, 65),
    coreHex: hslToHex(coreHue, 90, 62),
    beaconHex: hslToHex((baseHue + 45) % 360, 90, 82),
    skyHex: sky,
    haze: props.palette.haze
  });
}

function getBoundedLeft(): number {
  if (typeof window === 'undefined') return 12;
  const width = 286;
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
      class="fixed z-50 w-[286px] hud-glass rounded-2xl p-3 shadow-2xl space-y-2.5 text-xs text-slate-200"
      :style="{
        left: `${getBoundedLeft()}px`,
        bottom: `${anchorRect.bottom}px`
      }"
      @click.stop
    >
      <!-- 顶部标题与随机 -->
      <div class="flex items-center justify-between">
        <span class="font-semibold text-white">自选调色盘</span>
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

      <!-- 1. 选择调色部位（树身 / 树芯 / 彩球 / 星字 / 夜空） -->
      <div class="grid grid-cols-5 gap-1">
        <button
          v-for="item in TARGETS"
          :key="item.key"
          type="button"
          class="py-1.5 px-1 rounded-xl flex flex-col items-center gap-1 transition cursor-pointer border"
          :class="
            activeField === item.key
              ? 'bg-white/18 border-sky-300/60 text-white font-semibold'
              : 'hud-chip border-transparent text-slate-300 hover:bg-white/12'
          "
          @click="activeField = item.key"
        >
          <span
            class="w-3.5 h-3.5 rounded-full border border-white/30"
            :style="{ backgroundColor: palette[item.key] }"
          />
          <span>{{ item.label }}</span>
        </button>
      </div>

      <!-- 2. 可视化色块 + 色相 / RGB 调色盘 -->
      <div class="hud-chip rounded-xl p-2 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="inline-flex rounded-lg bg-white/8 p-0.5 text-xs">
            <button
              type="button"
              class="px-2 py-0.5 rounded-md transition cursor-pointer"
              :class="sliderMode === 'hsl' ? 'bg-white/20 text-white font-semibold' : 'text-slate-300'"
              @click="sliderMode = 'hsl'"
            >
              色相
            </button>
            <button
              type="button"
              class="px-2 py-0.5 rounded-md transition cursor-pointer"
              :class="sliderMode === 'rgb' ? 'bg-white/20 text-white font-semibold' : 'text-slate-300'"
              @click="sliderMode = 'rgb'"
            >
              RGB
            </button>
          </div>

          <input
            type="text"
            :value="activeHex.toUpperCase()"
            maxlength="7"
            aria-label="十六进制色号"
            class="w-20 bg-white/10 border border-white/15 rounded-lg px-2 py-0.5 font-mono text-sky-300 text-right uppercase focus:outline-none focus:border-sky-400"
            @change="handleHexInput(($event.target as HTMLInputElement).value)"
          />
        </div>

        <div class="grid grid-cols-7 gap-1.5 place-items-center">
          <button
            v-for="hex in swatchList"
            :key="hex"
            type="button"
            class="w-7 h-7 rounded-full border transition cursor-pointer"
            :class="
              activeHex.toLowerCase() === hex.toLowerCase()
                ? 'border-white scale-110 ring-2 ring-sky-300/70'
                : 'border-white/25 hover:scale-105'
            "
            :style="{ backgroundColor: hex }"
            :aria-label="hex"
            @click="updateField(activeField, hex)"
          />
        </div>

        <!-- 色相 + 明度模式 -->
        <template v-if="sliderMode === 'hsl'">
          <div class="space-y-1 pt-0.5">
            <div class="flex items-center justify-between text-slate-400">
              <span>色相</span>
              <span class="font-mono tabular-nums">{{ activeHsl.h }}°</span>
            </div>
            <input
              type="range"
              min="0"
              max="359"
              :value="activeHsl.h"
              class="w-full h-2 rounded-full appearance-none cursor-pointer"
              style="background: linear-gradient(90deg, #ff3b30, #ffcc00, #34c759, #00c7be, #007aff, #af52de, #ff2d55, #ff3b30);"
              @input="updateHue(Number(($event.target as HTMLInputElement).value))"
            />
          </div>

          <div class="space-y-1">
            <div class="flex items-center justify-between text-slate-400">
              <span>明度</span>
              <span class="font-mono tabular-nums">{{ activeHsl.l }}%</span>
            </div>
            <input
              type="range"
              :min="activeField === 'skyHex' ? 4 : 25"
              :max="activeField === 'skyHex' ? 28 : 92"
              :value="activeHsl.l"
              class="w-full accent-sky-400 cursor-pointer"
              @input="updateLightness(Number(($event.target as HTMLInputElement).value))"
            />
          </div>
        </template>

        <!-- RGB 三通道模式 -->
        <template v-else>
          <div class="space-y-1.5 pt-0.5">
            <label class="flex items-center gap-2">
              <span class="w-4 font-mono text-rose-300">R</span>
              <input
                type="range"
                min="0"
                max="255"
                :value="activeRgb.r"
                class="flex-1 accent-rose-400 cursor-pointer"
                @input="updateRgbChannel('r', Number(($event.target as HTMLInputElement).value))"
              />
              <span class="w-7 text-right font-mono tabular-nums text-slate-300">{{ activeRgb.r }}</span>
            </label>
            <label class="flex items-center gap-2">
              <span class="w-4 font-mono text-emerald-300">G</span>
              <input
                type="range"
                min="0"
                max="255"
                :value="activeRgb.g"
                class="flex-1 accent-emerald-400 cursor-pointer"
                @input="updateRgbChannel('g', Number(($event.target as HTMLInputElement).value))"
              />
              <span class="w-7 text-right font-mono tabular-nums text-slate-300">{{ activeRgb.g }}</span>
            </label>
            <label class="flex items-center gap-2">
              <span class="w-4 font-mono text-sky-300">B</span>
              <input
                type="range"
                min="0"
                max="255"
                :value="activeRgb.b"
                class="flex-1 accent-sky-400 cursor-pointer"
                @input="updateRgbChannel('b', Number(($event.target as HTMLInputElement).value))"
              />
              <span class="w-7 text-right font-mono tabular-nums text-slate-300">{{ activeRgb.b }}</span>
            </label>
          </div>
        </template>
      </div>

      <!-- 3. 朦胧光晕强度 -->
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
