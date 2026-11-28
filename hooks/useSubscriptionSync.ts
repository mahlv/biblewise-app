import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAction } from 'convex/react';
import { api } from '../convex/_generated/api';
import { configurePurchases } from '../lib/purchases';

/** Minimum time between two refreshes triggered by the app coming back to the foreground. */
const FOREGROUND_REFRESH_MS = 5 * 60 * 1000;

/**
 * Keeps `users.plan` in Convex in step with the store: configures RevenueCat for this device, then
 * asks the server to re-read the subscription when the app opens and when it returns to the foreground.
 * That is what downgrades an expired subscription. Failures are silent; the stored plan stays as it was.
 */
export function useSubscriptionSync(anonymousId: string | null, enabled: boolean) {
  const refreshPlan = useAction(api.subscriptions.refreshPlan);

  useEffect(() => {
    if (!enabled || !anonymousId) return;
    let cancelled = false;
    let lastRefresh = 0;

    const refresh = async () => {
      lastRefresh = Date.now();
      try {
        await refreshPlan({ anonymousId });
      } catch {
        // Offline or server error: try again on the next foreground.
        lastRefresh = 0;
      }
    };

    // Configure RevenueCat first so the device is identified before any purchase.
    void configurePurchases(anonymousId).finally(() => {
      if (!cancelled) void refresh();
    });

    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active' && Date.now() - lastRefresh > FOREGROUND_REFRESH_MS) void refresh();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [anonymousId, enabled, refreshPlan]);
}
