import { apiRequest } from '../api/client';
import { buildPushPayload, disablePush, enablePush, roundCoordinate, type PushPlatform, type PushSettings } from './push';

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
  getFcmToken: jest.Mock;
} {
  return {
    requestPermission: jest.fn(async () => permission),
    getFcmToken: jest.fn(async () => 'fcm-token-1'),
  };
}

beforeEach(() => {
  apiRequestMock.mockReset();
  apiRequestMock.mockResolvedValue(undefined);
});

describe('enablePush', () => {
  it('asks permission, fetches the FCM token, then PUTs the rounded payload', async () => {
    const platform = fakePlatform('granted');

    await expect(enablePush(SETTINGS, platform)).resolves.toEqual({ status: 'enabled' });

    expect(platform.requestPermission).toHaveBeenCalledTimes(1);
    expect(platform.getFcmToken).toHaveBeenCalledTimes(1);
    expect(apiRequestMock).toHaveBeenCalledWith('/v1/push', {
      method: 'PUT',
      body: {
        fcmToken: 'fcm-token-1',
        lat: 21.03,
        lon: 105.8,
        tz: 'Asia/Ho_Chi_Minh',
        lang: 'vi',
        kinds: ['rain', 'summary'],
        summaryTime: '07:30',
      },
    });
  });

  it('does not PUT and reports denied when permission is refused', async () => {
    const platform = fakePlatform('denied');

    await expect(enablePush(SETTINGS, platform)).resolves.toEqual({ status: 'denied' });

    expect(platform.getFcmToken).not.toHaveBeenCalled();
    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('reports unavailable without calling the API when no native platform exists (Expo Go)', async () => {
    await expect(enablePush(SETTINGS, null)).resolves.toEqual({ status: 'unavailable' });

    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('propagates a PUT failure so the caller can show the error row', async () => {
    const platform = fakePlatform('granted');
    apiRequestMock.mockRejectedValueOnce(new Error('offline'));

    await expect(enablePush(SETTINGS, platform)).rejects.toThrow('offline');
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
