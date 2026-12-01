import { isPremiumActive, monthlyLimitFor, startOfMonthUtc } from '../lib/subscriptionLimits';

describe('monthly limits', () => {
  it('gives free users 1 recording and premium users 10', () => {
    expect(monthlyLimitFor('free')).toBe(1);
    expect(monthlyLimitFor('premium')).toBe(10);
    expect(monthlyLimitFor('church')).toBe(10);
  });

  it('treats a missing plan as free', () => {
    expect(monthlyLimitFor(undefined)).toBe(1);
    expect(monthlyLimitFor(null)).toBe(1);
  });

  it('starts the month on the 1st at 00:00 UTC', () => {
    const midMonth = Date.UTC(2026, 10, 26, 18, 30, 5);
    expect(startOfMonthUtc(midMonth)).toBe(Date.UTC(2026, 10, 1));
    // Last millisecond of a month still belongs to that month; the next one starts the new month.
    expect(startOfMonthUtc(Date.UTC(2026, 11, 1) - 1)).toBe(Date.UTC(2026, 10, 1));
    expect(startOfMonthUtc(Date.UTC(2026, 11, 1))).toBe(Date.UTC(2026, 11, 1));
  });
});

describe('isPremiumActive (RevenueCat REST subscriber)', () => {
  const NOW = Date.UTC(2026, 10, 26);

  it('is active for a lifetime entitlement and for a future expiry', () => {
    expect(isPremiumActive({ entitlements: { premium: { expires_date: null } } }, NOW)).toBe(true);
    expect(isPremiumActive({ entitlements: { premium: { expires_date: '2026-12-26T00:00:00Z' } } }, NOW)).toBe(true);
  });

  it('is not active once expired', () => {
    expect(isPremiumActive({ entitlements: { premium: { expires_date: '2026-11-25T23:59:59Z' } } }, NOW)).toBe(false);
  });

  it('keeps access while the store retries a failed renewal (grace period)', () => {
    const expired = '2026-11-25T23:59:59Z';
    // Expired, but the grace period runs until Dec 2: still premium.
    expect(
      isPremiumActive({ entitlements: { premium: { expires_date: expired, grace_period_expires_date: '2026-12-02T00:00:00Z' } } }, NOW),
    ).toBe(true);
    // Grace period over (or never had one): not premium.
    expect(
      isPremiumActive({ entitlements: { premium: { expires_date: expired, grace_period_expires_date: '2026-11-25T00:00:00Z' } } }, NOW),
    ).toBe(false);
    expect(isPremiumActive({ entitlements: { premium: { expires_date: expired, grace_period_expires_date: null } } }, NOW)).toBe(false);
    expect(isPremiumActive({ entitlements: { premium: { expires_date: expired, grace_period_expires_date: 'not a date' } } }, NOW)).toBe(false);
  });

  it('is not active without the premium entitlement or with malformed data', () => {
    expect(isPremiumActive({ entitlements: {} }, NOW)).toBe(false);
    expect(isPremiumActive({ entitlements: { other: { expires_date: null } } }, NOW)).toBe(false);
    expect(isPremiumActive({ entitlements: { premium: { expires_date: 'not a date' } } }, NOW)).toBe(false);
    expect(isPremiumActive({ entitlements: { premium: {} } }, NOW)).toBe(false);
    expect(isPremiumActive(undefined, NOW)).toBe(false);
    expect(isPremiumActive(null, NOW)).toBe(false);
    expect(isPremiumActive('premium', NOW)).toBe(false);
  });
});
