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

/** Prayer wall posts (requests and testimonies together) a free account may publish per calendar month (UTC). */
export const FREE_MONTHLY_POST_LIMIT = 5;

/** `null` means no monthly limit (the daily anti-spam limit still applies to everyone). */
export function monthlyPostLimitFor(plan: Plan | null | undefined): number | null {
  return (plan ?? 'free') === 'free' ? FREE_MONTHLY_POST_LIMIT : null;
}

/** Pipeline failures that are our side's fault (codes stored in `recordings.error`). */
const REFUNDABLE_FAILURES: readonly string[] = ['transcribeFailed', 'summaryFailed', 'notConfigured', 'unexpected'];

/**
 * Whether deleting a recording gives its monthly slot back: only when processing failed because of the
 * service. A successful recording never refunds (that would allow unlimited use by deleting), and
 * neither does audio without speech, which the user controls and which still costs a transcription.
 */
export function refundsMonthlySlot(status: string, error: string | undefined): boolean {
  return status === 'failed' && error !== undefined && REFUNDABLE_FAILURES.includes(error);
}

/** Epoch ms of the first instant of the calendar month (UTC) that contains `now`. */
export function startOfMonthUtc(now: number): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

/** Premium entitlement id configured in RevenueCat. */
export const PREMIUM_ENTITLEMENT = 'premium';

/** True when `value` is an ISO date string that lies after `now`. */
function isFutureDate(value: unknown, now: number): boolean {
  if (typeof value !== 'string') return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && time > now;
}

/**
 * Whether the `premium` entitlement of a RevenueCat REST subscriber response is active now.
 *
 * The v1 API has no "active" flag, so it is derived from the dates:
 * - `expires_date` is `null` for lifetime purchases; otherwise it must be in the future;
 * - while the store is retrying a failed renewal (Google Play grace period) `expires_date` has
 *   already passed but `grace_period_expires_date` is still in the future, and the user keeps access.
 * Account hold and expired subscriptions have neither, so they are not active.
 */
export function isPremiumActive(subscriber: unknown, now: number): boolean {
  const entitlements = (subscriber as { entitlements?: unknown } | null | undefined)?.entitlements;
  if (typeof entitlements !== 'object' || entitlements === null) return false;
  const entitlement = (entitlements as Record<string, unknown>)[PREMIUM_ENTITLEMENT];
  if (typeof entitlement !== 'object' || entitlement === null) return false;
  const { expires_date: expires, grace_period_expires_date: graceExpires } = entitlement as {
    expires_date?: unknown;
    grace_period_expires_date?: unknown;
  };
  if (expires === null) return true;
  return isFutureDate(expires, now) || isFutureDate(graceExpires, now);
}
