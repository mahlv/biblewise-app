/**
 * Plan limits shared by the app and the Convex backend (no React Native / Convex imports).
 * The server is the one that enforces them; the app uses the same numbers to explain them.
 */

export type Plan = 'free' | 'premium' | 'church';

/** AI recordings (transcript + summary) allowed per calendar month (UTC). */
export const MONTHLY_RECORDING_LIMITS: Record<Plan, number> = {
  free: 1,
  premium: 10,
  // Mirrors premium until the Church plan has its own rules.
  church: 10,
};

/** A missing plan means `free`. */
export function monthlyLimitFor(plan: Plan | null | undefined): number {
  return MONTHLY_RECORDING_LIMITS[plan ?? 'free'];
}

/** Epoch ms of the first instant of the calendar month (UTC) that contains `now`. */
export function startOfMonthUtc(now: number): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

/** Premium entitlement id configured in RevenueCat. */
export const PREMIUM_ENTITLEMENT = 'premium';

/**
 * Whether the `premium` entitlement of a RevenueCat REST subscriber response is active now.
 * `expires_date` is `null` for lifetime purchases; otherwise it is an ISO date that must be in the future.
 */
export function isPremiumActive(subscriber: unknown, now: number): boolean {
  const entitlements = (subscriber as { entitlements?: unknown } | null | undefined)?.entitlements;
  if (typeof entitlements !== 'object' || entitlements === null) return false;
  const entitlement = (entitlements as Record<string, unknown>)[PREMIUM_ENTITLEMENT];
  if (typeof entitlement !== 'object' || entitlement === null) return false;
  const expires = (entitlement as { expires_date?: unknown }).expires_date;
  if (expires === null) return true;
  if (typeof expires !== 'string') return false;
  const time = Date.parse(expires);
  return Number.isFinite(time) && time > now;
}
