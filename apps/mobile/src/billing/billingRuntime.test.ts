import { recordError } from '@/analytics/analytics';

import { reconcileOnAppOpen, reconcileOnForeground } from './billingRuntime';
import { createReconcilePort } from './purchasePort';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'install-1') }));
jest.mock('@/analytics/analytics', () => ({ trackPurchase: jest.fn(), recordError: jest.fn() }));
jest.mock('./purchasePort', () => ({ createReconcilePort: jest.fn() }));

const recordErrorMock = jest.mocked(recordError);
const createReconcilePortMock = jest.mocked(createReconcilePort);

// Only the methods a reconcile run touches; a Play connection error is the case under test.
function makeFailingPort() {
  return {
    getHeldPurchases: jest.fn().mockRejectedValue(new Error('play not connected')),
    readLastReconcileAt: jest.fn().mockResolvedValue(null),
    readBackoff: jest.fn().mockResolvedValue(null),
    writeLastReconcileAt: jest.fn(),
    writeBackoff: jest.fn(),
    refreshVip: jest.fn(),
    nowMs: jest.fn(() => 1_900_000_000_000),
  };
}

beforeEach(() => {
  jest.resetAllMocks();
});

it('reconcileOnAppOpen never throws to the caller and records the failure', async () => {
  createReconcilePortMock.mockReturnValue(makeFailingPort() as never);

  await expect(reconcileOnAppOpen()).resolves.toBeUndefined();
  expect(recordErrorMock).toHaveBeenCalledWith(expect.objectContaining({ message: 'play not connected' }));
});

it('reconcileOnForeground never throws to the caller and does not stamp a failed run', async () => {
  const port = makeFailingPort();
  createReconcilePortMock.mockReturnValue(port as never);

  await expect(reconcileOnForeground()).resolves.toBeUndefined();
  expect(port.writeLastReconcileAt).not.toHaveBeenCalled();
});
