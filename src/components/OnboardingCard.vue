<script setup lang="ts">
import { Camera, Hand, MousePointerClick, X } from 'lucide-vue-next';

defineProps<{
  visible: boolean;
}>();

const emit = defineEmits<{
  enableCamera: [];
  usePointer: [];
  dismiss: [];
}>();
</script>

<template>
  <Transition
    enter-active-class="transition duration-250 ease-out"
    enter-from-class="opacity-0 translate-y-3 scale-95"
    enter-to-class="opacity-100 translate-y-0 scale-100"
    leave-active-class="transition duration-200 ease-in"
    leave-from-class="opacity-100 translate-y-0 scale-100"
    leave-to-class="opacity-0 translate-y-3 scale-95"
  >
    <div
      v-if="visible"
      class="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-[440px] hud-glass rounded-2xl p-4 shadow-2xl"
      role="dialog"
      aria-label="操作引导"
    >
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-sm font-semibold text-white">欢迎来到 Starlight Tree</h2>
          <p class="text-xs text-slate-300 mt-1 leading-relaxed">
            开启摄像头即可隔空手势操控，也可直接用鼠标或手指拖拽缩放。
          </p>
        </div>
        <button
          type="button"
          class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition cursor-pointer shrink-0"
          aria-label="关闭引导"
          @click="emit('dismiss')"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <div class="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div class="hud-chip rounded-xl p-2.5 flex items-start gap-2">
          <Hand class="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
          <div>
            <div class="font-medium text-sky-200">移手平动 · 拧腕转树</div>
            <div class="text-slate-300 mt-0.5">手掌移动带树走，转动/前后仰手腕控制旋转与倾角，捏合缩放绽放</div>
          </div>
        </div>
        <div class="hud-chip rounded-xl p-2.5 flex items-start gap-2">
          <MousePointerClick class="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <div class="font-medium text-amber-200">拖拽旋转 · 双击绽放</div>
            <div class="text-slate-300 mt-0.5">滚轮或双指缩放，随时零门槛互动</div>
          </div>
        </div>
      </div>

      <div class="mt-3.5 flex flex-wrap gap-2">
        <button
          type="button"
          class="flex-1 min-w-[155px] bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs py-2.5 px-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
          @click="emit('enableCamera')"
        >
          <Camera class="w-3.5 h-3.5" />
          <span>开启摄像头手势</span>
        </button>
        <button
          type="button"
          class="flex-1 min-w-[135px] hud-chip hover:bg-white/15 text-slate-100 font-medium text-xs py-2.5 px-3 rounded-xl transition cursor-pointer"
          @click="emit('usePointer')"
        >
          先用触控 / 鼠标玩
        </button>
      </div>
    </div>
  </Transition>
</template>
