import type { AppStateStatus } from 'react-native';

type AppStateListener = (state: AppStateStatus) => void;

const mockSubscribe = jest.fn();
jest.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (event: string, listener: AppStateListener) => mockSubscribe(event, listener),
  },
}));

let activity: typeof import('./externalActivity');
let emitAppState: AppStateListener;

beforeEach(() => {
  jest.resetModules();
  jest.useFakeTimers({ now: 10_000 });
  emitAppState = () => {};
  mockSubscribe.mockReset();
  mockSubscribe.mockImplementation((_event: string, listener: AppStateListener) => {
    emitAppState = listener;
    return { remove: jest.fn() };
  });
  activity = jest.requireActual<typeof import('./externalActivity')>('./externalActivity');
});

afterEach(() => {
  jest.useRealTimers();
});

it('marks a pending activity immediately and preserves the result', async () => {
  expect(activity.isExternal()).toBe(false);
  const pending = activity.runExternal('in-app-review', () => {
    expect(activity.isExternal()).toBe(true);
    return Promise.resolve('finished');
  });

  expect(activity.isExternal()).toBe(true);
  await expect(pending).resolves.toBe('finished');
  jest.advanceTimersByTime(999);
  expect(activity.isExternal()).toBe(true);
  jest.advanceTimersByTime(1);
  expect(activity.isExternal()).toBe(false);
});

it('covers the return when the opening call resolves before the app leaves', async () => {
  await activity.runExternal('legal', () => Promise.resolve());
  jest.advanceTimersByTime(100);
  emitAppState('inactive');
  emitAppState('background');
  jest.advanceTimersByTime(60_000);
  expect(activity.isExternal()).toBe(true);

  emitAppState('active');
  jest.advanceTimersByTime(999);
  expect(activity.isExternal()).toBe(true);
  jest.advanceTimersByTime(1);
  expect(activity.isExternal()).toBe(false);
});

it('covers the return when the call resolves after the app leaves', async () => {
  await activity.runExternal('permission', () => {
    emitAppState('background');
    return Promise.resolve();
  });
  jest.advanceTimersByTime(60_000);
  expect(activity.isExternal()).toBe(true);

  emitAppState('active');
  expect(activity.isExternal()).toBe(true);
  jest.advanceTimersByTime(1_000);
  expect(activity.isExternal()).toBe(false);
});

it('does not mark a later unrelated foreground event as external', async () => {
  await activity.runExternal('share', () => undefined);
  jest.advanceTimersByTime(1_000);
  emitAppState('background');
  emitAppState('active');
  expect(activity.isExternal()).toBe(false);
});

it('clears a failed activity and passes through the original error', async () => {
  const error = new Error('could not open review');
  await expect(activity.runExternal('rating', () => {
    expect(activity.isExternal()).toBe(true);
    emitAppState('inactive');
    throw error;
  })).rejects.toBe(error);

  expect(activity.isExternal()).toBe(false);
  emitAppState('active');
  expect(activity.isExternal()).toBe(false);
});

it('keeps overlapping activities marked until both finish and subscribes once', async () => {
  let finishFirst!: () => void;
  const first = activity.runExternal('share', () => new Promise<void>((resolve) => {
    finishFirst = resolve;
  }));
  const error = new Error('review unavailable');
  await expect(activity.runExternal('in-app-review', () => Promise.reject(error))).rejects.toBe(error);
  expect(activity.isExternal()).toBe(true);

  finishFirst();
  await first;
  expect(mockSubscribe).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1_000);
  expect(activity.isExternal()).toBe(false);
});
