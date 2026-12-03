// Reports whether a modal sheet or picker dialog is currently open to uiStore so the
// paywall/interstitial never-when guards (R-44) see it uniformly across components.
import { useEffect, useEffectEvent } from 'react';

import { useUiStore } from '@/ui/uiStore';

export function useSheetOpenSignal(visible: boolean, onOpenChange?: (open: boolean) => void): void {
  // useEffectEvent keeps an inline parent callback from re-firing the effect on every render.
  const emitOpenChange = useEffectEvent((open: boolean) => {
    useUiStore.getState().setSheetOpen(open);
    onOpenChange?.(open);
  });

  useEffect(() => {
    if (!visible) return;
    emitOpenChange(true);
    // Cleanup also reports false on unmount while open, so a stale flag cannot block ads/paywall.
    return () => emitOpenChange(false);
  }, [visible]);
}
