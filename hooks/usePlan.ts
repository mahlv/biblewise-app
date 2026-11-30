import { useQuery } from 'convex/react';
import { api } from '../convex/_generated/api';
import type { Plan } from '../lib/subscriptionLimits';
import { useOnboarding } from './useOnboarding';

/**
 * The user's subscription plan as stored on the server (never from the device).
 * `loaded` is false until Convex answers, so callers do not downgrade features while it loads.
 */
export function usePlan(): { plan: Plan; isPremium: boolean; loaded: boolean } {
  const { anonymousId } = useOnboarding();
  const user = useQuery(api.users.getUserByAnonymousId, anonymousId ? { anonymousId } : 'skip');
  const plan: Plan = user?.plan ?? 'free';
  return { plan, isPremium: plan !== 'free', loaded: user !== undefined };
}
