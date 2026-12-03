import { create } from 'zustand';

// Shared UI flags that policies and layout must read. `sheetOpen` is set by bottom sheets (OptionSheet)
// so an interstitial never opens on top of a sheet (R-44 never-when). `consentOpen` mirrors the consent /
// Ad privacy form so BannerHost can collapse while it is on screen (R-41); it is reactive, unlike the
// interstitial module's own flag, which is plain state.
type UiState = {
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
  consentOpen: boolean;
  setConsentOpen: (open: boolean) => void;
};

export const useUiStore = create<UiState>((set) => ({
  sheetOpen: false,
  setSheetOpen: (open) => set({ sheetOpen: open }),
  consentOpen: false,
  setConsentOpen: (open) => set({ consentOpen: open }),
}));
