// Keeps the backend push subscription in line with the notification settings and the selected
// location (R-61, R-23). This hook never shows the OS permission dialog: it only reads the permission
// (enablePushIfGranted) and then PUTs, or DELETEs when switched off. The dialog is opened only by
// requestPushPermission, from startup step 4 and from the Settings switch (Decision 63).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { apiLang } from '@/i18n';
import { selectSelectedLocation, useLocationsStore } from '@/locations/store';
import type { NotificationKind, SupportedLang } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';

import { disablePush, type EnablePushResult, enablePushIfGranted, type PushSettings, roundCoordinate } from './push';

export const PUSH_SYNC_DEBOUNCE_MS = 800;

export type PushSyncInput = {
  enabled: boolean;
  kinds: NotificationKind[];
  summaryTime: string;
  location: { lat: number; lon: number } | null;
  // The language the API receives: the resolved value, never the `auto` setting (L13-a).
  lang: SupportedLang;
};

type LocatedPushInput = PushSyncInput & { location: { lat: number; lon: number } };

type Listeners = Set<() => void>;

// Step 4 flag. Module state so the launch sequence can release sync without a React tree.
let pushStepDone = false;
const stepListeners: Listeners = new Set();

// Forced re-sync (requestPushSync): bumped when the permission was just granted, so the sync sends even
// though the payload did not change.
let syncRequestCount = 0;
const syncRequestListeners: Listeners = new Set();

// Last subscription state the backend is known to hold: a payload signature, 'off', or null (unknown).
// null forces the next sync to send again, which is how a failed or refused attempt is retried.
let lastSynced: string | null = null;

// Tail of the sync queue. Syncs run one at a time, so a slow PUT can never land after a later DELETE.
let syncQueue: Promise<void> = Promise.resolve();

function subscribeTo(listeners: Listeners, listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(listeners: Listeners): void {
  listeners.forEach((listener) => listener());
}

// Called by the launch sequence once startup step 4 has finished (its prompt, if any, is done).
export function markPushPermissionStepDone(): void {
  if (pushStepDone) return;
  pushStepDone = true;
  notify(stepListeners);
}

// Called after the user is granted the OS permission: the next sync registers even if nothing changed.
export function requestPushSync(): void {
  lastSynced = null;
  syncRequestCount += 1;
  notify(syncRequestListeners);
}

// Test-only: module state persists across tests in one file.
export function resetPushSyncForTests(): void {
  pushStepDone = false;
  lastSynced = null;
  syncQueue = Promise.resolve();
}

async function turnPushOff(): Promise<void> {
  if (lastSynced === 'off') return;
  await disablePush();
  lastSynced = 'off';
}

function toPushSettings(input: LocatedPushInput): PushSettings {
  return {
    lat: input.location.lat,
    lon: input.location.lon,
    lang: input.lang,
    kinds: input.kinds,
    summaryTime: input.summaryTime,
  };
}

// Coordinates are rounded the same way as the PUT body: GPS jitter of a few metres must not cost a request.
function signatureOf(input: LocatedPushInput): string {
  return JSON.stringify({
    ...input,
    location: {
      lat: roundCoordinate(input.location.lat),
      lon: roundCoordinate(input.location.lon),
    },
  });
}

// Only a registered subscription is recorded. Anything else (denied, unavailable) leaves it unknown,
// so the next sync reads the permission again.
function recordResult(result: EnablePushResult, signature: string): void {
  lastSynced = result.status === 'enabled' ? signature : null;
}

async function turnPushOn(input: LocatedPushInput): Promise<void> {
  const signature = signatureOf(input);
  if (signature === lastSynced) return;
  recordResult(await enablePushIfGranted(toPushSettings(input)), signature);
}

async function runSync(input: PushSyncInput): Promise<void> {
  if (!input.enabled) return turnPushOff();
  // No coordinates yet: nothing to register. The location change re-triggers the sync.
  if (!input.location) return;
  return turnPushOn({ ...input, location: input.location });
}

// Exported for tests; the hook calls it once per debounced change. Never shows the OS dialog.
export function syncPushSubscription(input: PushSyncInput): Promise<void> {
  const run = syncQueue.then(() => runSync(input));
  syncQueue = run.catch(() => undefined);
  return run;
}

// Foreground return bumps a counter: system permission may have changed (granted in Settings), and
// `auto` language may have followed the device. The sync itself skips when nothing it sends has changed.
function useForegroundTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setTick((count) => count + 1);
    });
    return () => subscription.remove();
  }, []);
  return tick;
}

// Mount once at the root (app/_layout.tsx). Reads the stores; the effect re-runs on every relevant change.
export function usePushSync(): void {
  const stepReady = useSyncExternalStore(
    (listener) => subscribeTo(stepListeners, listener),
    () => pushStepDone,
  );
  const syncRequest = useSyncExternalStore(
    (listener) => subscribeTo(syncRequestListeners, listener),
    () => syncRequestCount,
  );
  const enabled = useSettingsStore((state) => state.notificationsEnabled);
  const kinds = useSettingsStore((state) => state.notificationKinds);
  const summaryTime = useSettingsStore((state) => state.summaryTime);
  const language = useSettingsStore((state) => state.language);
  const selected = useLocationsStore(selectSelectedLocation);
  const lat = selected?.lat ?? null;
  const lon = selected?.lon ?? null;
  const foregroundTick = useForegroundTick();

  useEffect(() => {
    if (!stepReady) return;
    const timer = setTimeout(() => {
      const location = lat === null || lon === null ? null : { lat, lon };
      syncPushSubscription({ enabled, kinds, summaryTime, location, lang: apiLang() }).catch((error) =>
        console.warn('[push] subscription sync failed', error),
      );
    }, PUSH_SYNC_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [stepReady, enabled, kinds, summaryTime, language, lat, lon, foregroundTick, syncRequest]);
}
