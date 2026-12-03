import { create } from 'zustand';

// Shared UI flags that policies must read. `sheetOpen` is set by bottom sheets (OptionSheet) so an
// interstitial never opens on top of a sheet (R-44 never-when).
type UiState = {
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
};

export const useUiStore = create<UiState>((set) => ({
  sheetOpen: false,
  setSheetOpen: (open) => set({ sheetOpen: open }),
}));
