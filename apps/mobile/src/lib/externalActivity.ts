import { AppState, type AppStateStatus } from 'react-native';

export type ExternalActivityKind = 'rating' | 'share' | 'in-app-review' | 'permission' | 'legal' | 'ad-click';

const RETURN_WINDOW_MS = 1_000;
const activeCalls = new Set<symbol>();
let listening = false;
let appAway = false;
let awaitingReturn = false;
let externalUntil = 0;

function isAway(state: string | null | undefined): boolean {
  return state === 'background' || state === 'inactive';
}

function trackAppState(state: AppStateStatus): void {
  if (state === 'active') {
    appAway = false;
    if (awaitingReturn) {
      awaitingReturn = false;
      externalUntil = Date.now() + RETURN_WINDOW_MS;
    }
  } else if (isAway(state)) {
    appAway = true;
    // Some native calls resolve before AppState reports that the app has left.
    if (Date.now() < externalUntil) {
      awaitingReturn = true;
      externalUntil = 0;
    }
  }
}

export function isExternal(): boolean {
  return activeCalls.size > 0 || awaitingReturn || Date.now() < externalUntil;
}

export async function runExternal<T>(kind: ExternalActivityKind, fn: () => T | Promise<T>): Promise<T> {
  const call = Symbol(kind);
  activeCalls.add(call);
  try {
    if (!listening) {
      appAway = isAway(AppState.currentState);
      AppState.addEventListener('change', trackAppState);
      listening = true;
    }

    const result = await fn();
    if (appAway) {
      awaitingReturn = true;
    } else {
      externalUntil = Date.now() + RETURN_WINDOW_MS;
    }
    return result;
  } finally {
    activeCalls.delete(call);
  }
}
