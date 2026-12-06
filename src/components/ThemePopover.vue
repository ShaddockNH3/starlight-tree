<script setup lang="ts">
import { Check, Palette, Share2 } from 'lucide-vue-next';
import { onBeforeUnmount, onMounted } from 'vue';
import { TREE_THEMES, type ThemeId, type TreeTheme } from '../config/themes';

const props = defineProps<{
  open: boolean;
  currentTheme: ThemeId;
  customSwatch: string;
  anchorRect: { left: number; bottom: number } | null;
}>();

const emit = defineEmits<{
  select: [theme: Exclude<ThemeId, 'custom'>];
  openCustom: [];
  copyShare: [];
  close: [];
}>();

const themes = Object.values(TREE_THEMES) as Array<
  TreeTheme & { id: Exclude<ThemeId, 'custom'> }
>;

function getMaxLeft(): number {
  return typeof window !== 'undefined' ? window.innerWidth - 204 : 120;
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
      class="fixed z-50 w-48 hud-glass rounded-2xl p-1.5 shadow-2xl space-y-1 text-xs"
      :style="{
        left: `${Math.max(12, Math.min(getMaxLeft(), anchorRect.left))}px`,
        bottom: `${anchorRect.bottom}px`
      }"
      @click.stop
    >
      <button
        v-for="theme in themes"
        :key="theme.id"
        type="button"
        class="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition cursor-pointer"
        :class="
          theme.id === currentTheme
            ? 'bg-white/18 text-white font-semibold'
            : 'text-slate-200 hover:bg-white/10'
        "
        @click="emit('select', theme.id)"
      >
        <span class="flex items-center gap-2">
          <span class="w-4 h-4 flex items-center justify-center shrink-0">
            <span
              class="w-2.5 h-2.5 rounded-full"
              :style="{ backgroundColor: theme.swatch }"
            />
          </span>
          <span>{{ theme.name }}</span>
        </span>
        <Check v-if="theme.id === currentTheme" class="w-3.5 h-3.5 text-sky-300 shrink-0" />
      </button>

      <button
        type="button"
        class="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition cursor-pointer"
        :class="
          currentTheme === 'custom'
            ? 'bg-white/18 text-white font-semibold'
            : 'text-slate-200 hover:bg-white/10'
        "
        @click="emit('openCustom')"
      >
        <span class="flex items-center gap-2">
          <span class="w-4 h-4 flex items-center justify-center shrink-0">
            <Palette class="w-3.5 h-3.5" :style="{ color: customSwatch }" />
          </span>
          <span>自选配色</span>
        </span>
        <Check v-if="currentTheme === 'custom'" class="w-3.5 h-3.5 text-sky-300 shrink-0" />
      </button>

      <div class="border-t border-white/10 pt-1">
        <button
          type="button"
          class="w-full px-2.5 py-1.5 rounded-xl flex items-center gap-2 text-sky-200 hover:bg-white/10 transition cursor-pointer"
          @click="emit('copyShare')"
        >
          <span class="w-4 h-4 flex items-center justify-center shrink-0">
            <Share2 class="w-3.5 h-3.5" />
          </span>
          <span>复制当前搭配链接</span>
        </button>
      </div>
    </div>
  </Teleport>
</template>
