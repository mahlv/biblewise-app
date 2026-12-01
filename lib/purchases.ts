/**
 * RevenueCat wrapper.
 *
 * - The native SDK is loaded lazily and every call is guarded: in Expo Go, in a build without the
 *   native module, or without API keys the app keeps working and the paywall shows "store unavailable".
 * - The plan stored in Convex is NOT written from here (it could be forged): after a purchase the app
 *   calls `api.subscriptions.refreshPlan`, and the server asks RevenueCat itself.
 */
import { Platform } from 'react-native';
import { localeTag } from './i18n';
import { PREMIUM_ENTITLEMENT } from './subscriptionLimits';

/** What the paywall needs from a RevenueCat package (structural subset of `PurchasesPackage`). */
export interface StorePackage {
  identifier: string;
  packageType: string;
  product: {
    price: number;
    priceString: string;
    currencyCode: string;
    /** Set when the store offers a free trial / intro price for this product (RevenueCat `PurchasesIntroPrice`). */
    introPrice?: {
      price?: number;
      /** 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' */
      periodUnit?: string;
      periodNumberOfUnits?: number;
    } | null;
  };
}

/** Length of a free trial, already normalised to days or months (what the paywall can word precisely). */
export interface FreeTrialInfo {
  unit: 'day' | 'month';
  count: number;
}

export interface PaywallPackages {
  annual: StorePackage | null;
  monthly: StorePackage | null;
}

export type PurchaseResult = { status: 'purchased' } | { status: 'cancelled' } | { status: 'failed'; error: unknown };
export type RestoreResult = { status: 'restored'; isPremium: boolean } | { status: 'failed'; error: unknown };

// ---------------------------------------------------------------------------
// Pure helpers (unit tested)
// ---------------------------------------------------------------------------

/** "Save X%" of the annual plan against paying the monthly price for 12 months. */
export function annualSavingsPercent(monthlyPrice: number, annualPrice: number): number {
  if (!(monthlyPrice > 0) || !(annualPrice >= 0)) return 0;
  const percent = Math.round(((monthlyPrice - annualPrice / 12) / monthlyPrice) * 100);
  return Math.max(0, percent);
}

/** Amount formatted in the store currency and the app language (e.g. "$0.00" / "R$ 0,00"). */
export function formatPrice(amount: number, currencyCode: string): string {
  try {
    // A free price reads better without decimals ("$0", not "$0.00").
    const fractionDigits = amount === 0 ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
    return new Intl.NumberFormat(localeTag(), { style: 'currency', currency: currencyCode, ...fractionDigits }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currencyCode}`;
  }
}

/** Monthly equivalent of the annual price, formatted in the store currency and the app language. */
export function perMonthPrice(annualPrice: number, currencyCode: string): string {
  return formatPrice(annualPrice / 12, currencyCode);
}

/** Picks the annual and monthly packages (`$rc_annual` / `$rc_monthly`) of an offering. */
export function pickPackages(availablePackages: readonly StorePackage[] | null | undefined): PaywallPackages {
  const list = availablePackages ?? [];
  const find = (type: 'ANNUAL' | 'MONTHLY', id: string) =>
    list.find((item) => item.packageType === type) ?? list.find((item) => item.identifier === id) ?? null;
  return { annual: find('ANNUAL', '$rc_annual'), monthly: find('MONTHLY', '$rc_monthly') };
}

/**
 * The free trial of a package, read from the store's intro price (never assumed).
 * Only a price of zero counts; weeks become days. Anything it cannot word exactly
 * (years, missing period, paid intro offers) returns null so the paywall shows the normal price.
 */
export function freeTrialInfo(item: StorePackage | null): FreeTrialInfo | null {
  const intro = item?.product.introPrice;
  if (!intro || intro.price !== 0) return null;
  const units = intro.periodNumberOfUnits;
  if (typeof units !== 'number' || !Number.isInteger(units) || units < 1) return null;
  if (intro.periodUnit === 'DAY') return { unit: 'day', count: units };
  if (intro.periodUnit === 'WEEK') return { unit: 'day', count: units * 7 };
  if (intro.periodUnit === 'MONTH') return { unit: 'month', count: units };
  return null;
}

export function hasFreeTrial(item: StorePackage | null): boolean {
  return freeTrialInfo(item) !== null;
}

/** RevenueCat sets `userCancelled` when the user dismisses the store sheet; that is not an error to show. */
export function isUserCancelled(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { userCancelled?: unknown }).userCancelled === true;
}

/** True when the entitlement map of a `CustomerInfo` contains the premium entitlement. */
export function hasPremiumEntitlement(customerInfo: { entitlements?: { active?: Record<string, unknown> } } | null | undefined): boolean {
  return Boolean(customerInfo?.entitlements?.active?.[PREMIUM_ENTITLEMENT]);
}

// ---------------------------------------------------------------------------
// SDK access
// ---------------------------------------------------------------------------

type PurchasesSdk = typeof import('react-native-purchases').default;

let sdk: PurchasesSdk | null | undefined;
let ready: Promise<boolean> | null = null;

function loadSdk(): PurchasesSdk | null {
  if (sdk !== undefined) return sdk;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    sdk = (require('react-native-purchases') as { default: PurchasesSdk }).default;
  } catch {
    sdk = null;
  }
  return sdk;
}

/** `process.env.EXPO_PUBLIC_*` must be written literally so Metro can inline it. */
function apiKey(): string | undefined {
  const key = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
  return key || undefined;
}

/**
 * Configures RevenueCat once and identifies the user with the device `anonymousId`, so the
 * subscription belongs to our Convex user. Resolves `false` (never throws) when it cannot run.
 */
export function configurePurchases(anonymousId: string): Promise<boolean> {
  if (ready) return ready;
  ready = (async () => {
    const purchases = loadSdk();
    const key = apiKey();
    if (!purchases || !key || Platform.OS === 'web') {
      if (__DEV__) console.warn('RevenueCat is not configured (missing SDK or API key).');
      return false;
    }
    try {
      // `appUserID` here identifies the user right away (no throwaway anonymous RevenueCat user).
      purchases.configure({ apiKey: key, appUserID: anonymousId });
      // Safety net: make sure the SDK is on our id even if it had restored another user.
      if ((await purchases.getAppUserID()) !== anonymousId) await purchases.logIn(anonymousId);
      return true;
    } catch (error) {
      if (__DEV__) console.warn('RevenueCat configure failed', error);
      return false;
    }
  })();
  return ready;
}

async function withSdk(): Promise<PurchasesSdk | null> {
  if (!ready || !(await ready)) return null;
  return loadSdk();
}

export async function isPurchasesAvailable(): Promise<boolean> {
  return (await withSdk()) !== null;
}

/** Current entitlement on the device (cache from RevenueCat); `null` when the SDK is unavailable. */
export async function getPremiumStatus(): Promise<boolean | null> {
  const purchases = await withSdk();
  if (!purchases) return null;
  try {
    return hasPremiumEntitlement(await purchases.getCustomerInfo());
  } catch {
    return null;
  }
}

/** Annual and monthly packages of the current offering; throws when the store cannot be reached. */
export async function loadPackages(): Promise<PaywallPackages> {
  const purchases = await withSdk();
  if (!purchases) throw new Error('Purchases unavailable');
  const offerings = await purchases.getOfferings();
  return pickPackages(offerings.current?.availablePackages as readonly StorePackage[] | undefined);
}

export async function purchasePackage(item: StorePackage): Promise<PurchaseResult> {
  const purchases = await withSdk();
  if (!purchases) return { status: 'failed', error: new Error('Purchases unavailable') };
  try {
    await purchases.purchasePackage(item as unknown as Parameters<PurchasesSdk['purchasePackage']>[0]);
    return { status: 'purchased' };
  } catch (error) {
    return isUserCancelled(error) ? { status: 'cancelled' } : { status: 'failed', error };
  }
}

export async function restorePurchases(): Promise<RestoreResult> {
  const purchases = await withSdk();
  if (!purchases) return { status: 'failed', error: new Error('Purchases unavailable') };
  try {
    return { status: 'restored', isPremium: hasPremiumEntitlement(await purchases.restorePurchases()) };
  } catch (error) {
    return { status: 'failed', error };
  }
}
