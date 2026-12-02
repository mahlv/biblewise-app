import { Linking, Platform } from 'react-native';

/** Google Play package of the app (`android.package` in app.json). */
export const ANDROID_PACKAGE = 'br.com.dropnet.bibleword';

/** Where the user changes or cancels the subscription: it is billed by the store, never by the app. */
export function manageSubscriptionUrl(os: string): string {
  return os === 'ios'
    ? 'https://apps.apple.com/account/subscriptions'
    : `https://play.google.com/store/account/subscriptions?package=${ANDROID_PACKAGE}`;
}

export function openManageSubscription(): void {
  void Linking.openURL(manageSubscriptionUrl(Platform.OS)).catch(() => undefined);
}
