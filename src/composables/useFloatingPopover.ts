import { onBeforeUnmount, onMounted } from 'vue';

/**
 * Attaches Escape-key and outside-click dismissal listeners for floating Teleport popovers.
 */
export function usePopoverDismiss(isOpen: () => boolean, onClose: () => void): void {
  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && isOpen()) {
      onClose();
    }
  }

  function handleDocClick() {
    if (isOpen()) {
      onClose();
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
}

export function clampPopoverLeft(targetLeft: number | undefined, popoverWidth: number): number {
  if (typeof window === 'undefined') return 12;
  const target = targetLeft ?? 12;
  return Math.max(12, Math.min(window.innerWidth - popoverWidth - 12, target));
}
