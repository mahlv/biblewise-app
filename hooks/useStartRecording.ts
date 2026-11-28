import { useCallback, useState } from 'react';
import { router } from 'expo-router';
import { useQuery } from 'convex/react';
import { api } from '../convex/_generated/api';
import { startOfMonthUtc } from '../lib/subscriptionLimits';
import { useOnboarding } from './useOnboarding';

/**
 * Opens the recorder, or the paywall when the plan's monthly limit is already used, so nobody
 * records a whole service and only then learns they cannot process it.
 * The server enforces the limit again (`createRecording`); this only avoids the wasted recording.
 */
export function useStartRecording() {
  const { anonymousId } = useOnboarding();
  // Computed once: the usage query keeps the same arguments (and cache) for the whole session.
  const [monthStart] = useState(() => startOfMonthUtc(Date.now()));
  const usage = useQuery(api.recordings.getUsage, anonymousId ? { anonymousId, monthStart } : 'skip');

  const startRecording = useCallback(() => {
    // Unknown usage (still loading / offline) lets the user in; the server decides.
    if (usage && !usage.canRecord) router.push('/paywall');
    else router.push('/recording');
  }, [usage]);

  return { startRecording, usage: usage ?? null };
}
