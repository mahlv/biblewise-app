import { v } from 'convex/values';
import { internal } from './_generated/api';
import { action, internalMutation, internalQuery } from './_generated/server';
import { isPremiumActive, type Plan } from '../lib/subscriptionLimits';

/**
 * Subscription plan.
 *
 * The plan is NEVER taken from the client (anyone could send `isPremium: true`). The app only asks to
 * refresh it; this action reads the subscriber from RevenueCat with a server-side secret and an
 * internal mutation writes `users.plan`.
 * Setup: `npx convex env set REVENUECAT_SECRET_KEY <RevenueCat v1 secret API key>`.
 */

// Convex injects `process.env` at runtime; declared here to avoid depending on @types/node.
declare const process: { env: Record<string, string | undefined> };

const planValidator = v.union(v.literal('free'), v.literal('premium'), v.literal('church'));

export const getPlanForRefresh = internalQuery({
  args: { anonymousId: v.string() },
  returns: v.union(v.object({ plan: planValidator }), v.null()),
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_anonymous_id', (q) => q.eq('anonymousId', args.anonymousId))
      .unique();
    if (!user || !user.onboardingCompleted) return null;
    return { plan: user.plan ?? 'free' };
  },
});

/** Moves a user between `free` and `premium`. A `church` user is never changed by a personal subscription. */
export const setPlan = internalMutation({
  args: { anonymousId: v.string(), isPremium: v.boolean() },
  returns: v.union(planValidator, v.null()),
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_anonymous_id', (q) => q.eq('anonymousId', args.anonymousId))
      .unique();
    if (!user) return null;
    const current = user.plan ?? 'free';
    if (current === 'church') return current;
    const next = args.isPremium ? 'premium' : 'free';
    if (current !== next) await ctx.db.patch('users', user._id, { plan: next, updatedAt: Date.now() });
    return next;
  },
});

/**
 * Re-reads the subscription from RevenueCat and stores the result. Called by the app after a purchase,
 * after "Restore purchases" and when the app opens (that is what downgrades an expired subscription).
 * Returns the plan after the refresh; if RevenueCat cannot be reached the stored plan is left unchanged.
 */
export const refreshPlan = action({
  args: { anonymousId: v.string() },
  returns: v.union(planValidator, v.null()),
  handler: async (ctx, args): Promise<Plan | null> => {
    // Explicit types: calling functions of the same file otherwise makes TypeScript's inference circular.
    const current: { plan: Plan } | null = await ctx.runQuery(internal.subscriptions.getPlanForRefresh, {
      anonymousId: args.anonymousId,
    });
    if (!current) return null;

    const secret = process.env.REVENUECAT_SECRET_KEY;
    if (!secret) {
      console.error('Missing REVENUECAT_SECRET_KEY');
      return current.plan;
    }

    try {
      // The app logs in to RevenueCat with the same `anonymousId`, so it is the RevenueCat app user id.
      const response = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(args.anonymousId)}`, {
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      });
      if (!response.ok) {
        console.error('RevenueCat subscriber lookup failed', response.status);
        return current.plan;
      }
      const data = (await response.json()) as { subscriber?: unknown };
      const isPremium = isPremiumActive(data.subscriber, Date.now());
      const next: Plan | null = await ctx.runMutation(internal.subscriptions.setPlan, {
        anonymousId: args.anonymousId,
        isPremium,
      });
      return next;
    } catch {
      // Network failure: never log the key, the id or the response.
      console.error('RevenueCat subscriber lookup error');
      return current.plan;
    }
  },
});
