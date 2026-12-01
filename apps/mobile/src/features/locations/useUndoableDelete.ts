// S4a delete with a 5 s undo (R-22): the location leaves the list at once, its cached weather only
// when the deletion becomes final, so an undo (even offline) still shows the old data.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';

import { useLocationsStore, type SavedLocation } from '@/locations/store';
import { useWeatherStore, weatherKey } from '@/weather/store';

export const UNDO_WINDOW_MS = 5_000;

export type DeletedLocation = { location: SavedLocation; index: number };
function deleteSavedLocation(index: number): DeletedLocation | null {
  const location = useLocationsStore.getState().saved[index];
  if (location === undefined) return null;
  useLocationsStore.getState().removeLocation(location.id);
  return { location, index };
}

// The cache is keyed by weatherKey (not the locations id, F9) and may be shared with the GPS fix
// or another saved entry at the same rounded point; only drop it when nothing else uses it.
function forgetUnusedWeather(location: SavedLocation): void {
  const { saved, lastGps } = useLocationsStore.getState();
  const key = weatherKey(location);
  const stillUsed = saved.some((other) => weatherKey(other) === key) || (lastGps !== null && weatherKey(lastGps) === key);
  if (!stillUsed) useWeatherStore.getState().forget(location);
}

// A deletion becomes final (its cache is dropped) when the undo window ends, another delete
// replaces it, or the screen closes — so an undo, even offline, keeps the cached weather.
function finalizePending(pending: MutableRefObject<DeletedLocation | null>): void {
  if (pending.current) forgetUnusedWeather(pending.current.location);
  pending.current = null;
}

export function useUndoableDelete() {
  const pending = useRef<DeletedLocation | null>(null);
  const [deleted, setDeleted] = useState<DeletedLocation | null>(null);

  useEffect(() => () => finalizePending(pending), []);
  useEffect(() => {
    if (deleted === null) return undefined;
    const timer = setTimeout(() => {
      finalizePending(pending);
      setDeleted(null);
    }, UNDO_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [deleted]);

  const remove = (index: number) => {
    finalizePending(pending);
    pending.current = deleteSavedLocation(index);
    setDeleted(pending.current);
  };
  const undo = () => {
    if (pending.current) restoreLocation(pending.current);
    pending.current = null;
    setDeleted(null);
  };
  return { deleted, remove, undo };
}

// Undo puts the location back at its old position.
function restoreLocation({ location, index }: DeletedLocation): void {
  const store = useLocationsStore.getState();
  if (store.addLocation(location)) {
    store.moveLocation(useLocationsStore.getState().saved.length - 1, index);
  }
}
