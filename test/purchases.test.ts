import { act } from 'react-test-renderer';
import { changeLanguage } from '../lib/i18n';
import {
  annualSavingsPercent,
  hasFreeTrial,
  hasPremiumEntitlement,
  isUserCancelled,
  perMonthPrice,
  pickPackages,
  type StorePackage,
} from '../lib/purchases';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: () => Promise.resolve(null), setItem: () => Promise.resolve() },
}));

const pkg = (identifier: string, packageType: string, price: number, introPrice?: unknown): StorePackage => ({
  identifier,
  packageType,
  product: { price, priceString: `$${price}`, currencyCode: 'USD', introPrice },
});

describe('paywall price maths', () => {
  afterEach(() => changeLanguage('pt-BR'));

  it('computes the annual saving against 12 monthly payments', () => {
    expect(annualSavingsPercent(9.99, 69.99)).toBe(42);
    expect(annualSavingsPercent(10, 120)).toBe(0);
    // Never negative, never NaN.
    expect(annualSavingsPercent(10, 200)).toBe(0);
    expect(annualSavingsPercent(0, 50)).toBe(0);
  });

  it('formats the monthly equivalent with the store currency and the app language', async () => {
    await act(() => changeLanguage('en'));
    expect(perMonthPrice(69.99, 'USD')).toBe('$5.83');
    await act(() => changeLanguage('pt-BR'));
    expect(perMonthPrice(120, 'BRL')).toMatch(/R\$\s?10,00/);
  });

  it('falls back to plain digits for an unknown currency code', () => {
    expect(perMonthPrice(12, 'not-a-currency')).toBe('1.00 not-a-currency');
  });
});

describe('package helpers', () => {
  it('picks the annual and monthly packages by type or by RevenueCat identifier', () => {
    const annual = pkg('$rc_annual', 'ANNUAL', 69.99);
    const monthly = pkg('$rc_monthly', 'MONTHLY', 9.99);
    expect(pickPackages([pkg('$rc_weekly', 'WEEKLY', 3), monthly, annual])).toEqual({ annual, monthly });
    // Custom package types still match through the identifier.
    const custom = pkg('$rc_annual', 'CUSTOM', 59);
    expect(pickPackages([custom]).annual).toBe(custom);
    expect(pickPackages(undefined)).toEqual({ annual: null, monthly: null });
  });

  it('detects a free trial from the store intro price', () => {
    expect(hasFreeTrial(pkg('$rc_annual', 'ANNUAL', 69.99, { price: 0 }))).toBe(true);
    expect(hasFreeTrial(pkg('$rc_annual', 'ANNUAL', 69.99, null))).toBe(false);
    expect(hasFreeTrial(null)).toBe(false);
  });

  it('recognises a user cancellation and the premium entitlement', () => {
    expect(isUserCancelled({ userCancelled: true })).toBe(true);
    expect(isUserCancelled({ userCancelled: false, code: 5 })).toBe(false);
    expect(isUserCancelled(new Error('x'))).toBe(false);
    expect(isUserCancelled(null)).toBe(false);
    expect(hasPremiumEntitlement({ entitlements: { active: { premium: {} } } })).toBe(true);
    expect(hasPremiumEntitlement({ entitlements: { active: {} } })).toBe(false);
    expect(hasPremiumEntitlement(undefined)).toBe(false);
  });
});
