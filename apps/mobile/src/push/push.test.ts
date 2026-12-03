import { apiRequest } from '../api/client';
import {
  buildPushPayload,
  disablePush,
  enablePushIfGranted,
  requestNotificationPermission,
  requestPushPermission,
  roundCoordinate,
  type PushPlatform,
  type PushSettings,
} from './push';

jest.mock('../api/client', () => ({ apiRequest: jest.fn() }));

const apiRequestMock = apiRequest as jest.MockedFunction<typeof apiRequest>;

const SETTINGS: PushSettings = {
  lat: 21.028511,
  lon: 105.804817,
  lang: 'vi',
  kinds: ['rain', 'summary'],
  summaryTime: '07:30',
  timeZone: 'Asia/Ho_Chi_Minh',
};

function fakePlatform(permission: 'granted' | 'denied'): PushPlatform & {
  requestPermission: jest.Mock;
  readPermission: jest.Mock;
  getFcmToken: jest.Mock;
} {
  return {
    requestPermission: jest.fn(async () => permission),
    readPermission: jest.fn(async () => permission),
    getFcmToken: jest.fn(async () => 'fcm-token-1'),
  };
}

beforeEach(() => {
  apiRequestMock.mockReset();
  apiRequestMock.mockResolvedValue(undefined);
});

describe('requestPushPermission', () => {
  it('sets the one-time flag before the dialog opens, then returns the answer', async () => {
    const platform = fakePlatform('granted');
    const order: string[] = [];
    const markAsked = jest.fn(() => order.push('flag'));
    platform.requestPermission.mockImplementation(async () => {
      order.push('dialog');
      return 'granted';
    });

    await expect(requestPushPermission(markAsked, platform)).resolves.toBe('granted');

    expect(order).toEqual(['flag', 'dialog']);
    expect(platform.getFcmToken).not.toHaveBeenCalled();
    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('reports an OS grant that already existed as already-granted, without showing a dialog', async () => {
    const notifications = {
      getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
      requestPermissionsAsync: jest.fn(),
    };

    await expect(requestNotificationPermission(notifications as never)).resolves.toBe('already-granted');

    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('reports granted only when the dialog was actually shown and accepted', async () => {
    const notifications = {
      getPermissionsAsync: jest.fn(async () => ({ granted: false, status: 'undetermined' })),
      requestPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
    };

    await expect(requestNotificationPermission(notifications as never)).resolves.toBe('granted');

    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('returns denied without any PUT when the user refuses', async () => {
    await expect(requestPushPermission(jest.fn(), fakePlatform('denied'))).resolves.toBe('denied');

    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('returns unavailable without touching the flag or the dialog when no native platform exists', async () => {
    const markAsked = jest.fn();

    await expect(requestPushPermission(markAsked, null)).resolves.toBe('unavailable');

    expect(markAsked).not.toHaveBeenCalled();
  });
});

describe('enablePushIfGranted', () => {
  it('never requests the permission, so no OS dialog can appear', async () => {
    const platform = fakePlatform('denied');

    await expect(enablePushIfGranted(SETTINGS, platform)).resolves.toEqual({ status: 'denied' });

    expect(platform.requestPermission).not.toHaveBeenCalled();
    expect(platform.getFcmToken).not.toHaveBeenCalled();
    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('PUTs when the user has granted the permission in system settings', async () => {
    const platform = fakePlatform('granted');

    await expect(enablePushIfGranted(SETTINGS, platform)).resolves.toEqual({ status: 'enabled' });

    expect(platform.requestPermission).not.toHaveBeenCalled();
    expect(apiRequestMock).toHaveBeenCalledWith('/v1/push', expect.objectContaining({ method: 'PUT' }));
  });
});

describe('disablePush', () => {
  it('sends DELETE /v1/push', async () => {
    await disablePush();

    expect(apiRequestMock).toHaveBeenCalledWith('/v1/push', { method: 'DELETE' });
  });
});

describe('buildPushPayload', () => {
  it('defaults tz to the device time zone when not supplied', () => {
    const payload = buildPushPayload({ ...SETTINGS, timeZone: undefined }, 't');

    expect(payload.tz).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });
});

describe('roundCoordinate', () => {
  it('rounds to 2 decimals (about 1.1 km)', () => {
    expect(roundCoordinate(-33.8688)).toBe(-33.87);
    expect(roundCoordinate(10)).toBe(10);
  });
});
