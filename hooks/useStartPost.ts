import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from 'convex/react';
import { useTranslation } from 'react-i18next';
import { api } from '../convex/_generated/api';
import { startOfMonthUtc } from '../lib/subscriptionLimits';
import { useOnboarding } from './useOnboarding';

/**
 * Opens the form for a prayer wall post, or offers the plans when the free monthly posts are used up,
 * so nobody writes a whole testimony and only then learns it cannot be published.
 * The server enforces the limit again (`createPrayer`).
 */
export function useStartPost() {
  const { anonymousId } = useOnboarding();
  const { t } = useTranslation();
  // Computed once: the usage query keeps the same arguments (and cache) for the whole session.
  const [monthStart] = useState(() => startOfMonthUtc(Date.now()));
  const usage = useQuery(api.prayers.getPostUsage, anonymousId ? { anonymousId, monthStart } : 'skip');

  const startPost = useCallback(() => {
    // Unknown usage (still loading / offline) lets the user in; the server decides.
    if (usage && !usage.canPost) {
      Alert.alert(t('prayer.feed.limitTitle'), t('serverErrors.postLimitReached', { max: usage.limit ?? 0 }), [
        { text: t('common.notNow'), style: 'cancel' },
        { text: t('paywall.seePlans'), onPress: () => router.push('/paywall') },
      ]);
      return;
    }
    router.push('/prayer/create');
  }, [usage, t]);

  return { startPost, usage: usage ?? null };
}
