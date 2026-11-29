import type { LocaleBundle } from '../../languages';

// Not translated yet (demo ships en + vi, Decision 4): UI falls back to en,
// while apiLang() still sends 'es' to the backend. Translated in Layer 5.
export const es: LocaleBundle = {
  complete: false,
  resources: {},
};
