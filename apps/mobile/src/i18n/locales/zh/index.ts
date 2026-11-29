import type { LocaleBundle } from '../../languages';

// Not translated yet (demo ships en + vi, Decision 4): UI falls back to en,
// while apiLang() still sends 'zh' to the backend. Translated in Layer 5.
export const zh: LocaleBundle = {
  complete: false,
  resources: {},
};
