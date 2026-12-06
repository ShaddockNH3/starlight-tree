<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { TREE_THEMES, type ThemeId } from '../config/themes';

const props = defineProps<{
  open: boolean;
  currentTheme: ThemeId;
  anchorRect: { left: number; bottom: number } | null;
}>();

const emit = defineEmits<{
  select: [theme: ThemeId];
  close: [];
}>();

const themes = Object.values(TREE_THEMES);

function getMaxLeft(): number {
  return typeof window !== 'undefined' ? window.innerWidth - 188 : 120;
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
      class="fixed z-50 w-44 hud-glass rounded-2xl p-1.5 shadow-2xl space-y-1 text-xs"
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
          <span
            class="w-2.5 h-2.5 rounded-full shrink-0"
            :style="{ backgroundColor: theme.swatch }"
          />
          <span>{{ theme.name }}</span>
        </span>
        <span v-if="theme.id === currentTheme" class="text-sky-300 text-xs">●</span>
      </button>
    </div>
  </Teleport>
</template>
