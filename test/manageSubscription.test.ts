import { ANDROID_PACKAGE, manageSubscriptionUrl } from '../lib/manageSubscription';

describe('manage subscription link', () => {
  it('opens the Play Store subscription page of this app on Android', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const appConfig = require('../app.json') as { expo: { android: { package: string } } };
    expect(ANDROID_PACKAGE).toBe(appConfig.expo.android.package);
    expect(manageSubscriptionUrl('android')).toBe(`https://play.google.com/store/account/subscriptions?package=${ANDROID_PACKAGE}`);
  });

  it('opens the Apple subscriptions page on iOS', () => {
    expect(manageSubscriptionUrl('ios')).toBe('https://apps.apple.com/account/subscriptions');
  });
});
