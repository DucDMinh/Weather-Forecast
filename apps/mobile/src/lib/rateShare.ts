import { Linking, Share } from 'react-native';

import { runExternal } from './externalActivity';

function playStoreUrl(packageId: string): string {
  return `https://play.google.com/store/apps/details?id=${encodeURIComponent(packageId)}`;
}

export async function rateApp(packageId: string): Promise<void> {
  await runExternal('in-app-review', async () => {
    try {
      // Loading the native module can fail in a client that does not bundle it.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { requestReview }: typeof import('expo-store-review') = require('expo-store-review');
      await requestReview();
    } catch {
      await Linking.openURL(playStoreUrl(packageId));
    }
  });
}

export async function shareApp(packageId: string): Promise<void> {
  await runExternal('share', () => Share.share({ message: playStoreUrl(packageId) }));
}
