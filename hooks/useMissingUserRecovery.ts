import { useEffect } from 'react';
import { useQuery } from 'convex/react';
import { api } from '../convex/_generated/api';
import { useOnboarding } from './useOnboarding';

/**
 * Sends the user back to onboarding when the device says it is done but the server has no such user
 * (a restored Android backup, a different deployment, a deleted user). Without this the app looks
 * signed in and nothing that needs the server works.
 *
 * Only a definite `null` counts: while loading or offline the query is `undefined` and nothing changes.
 * The `anonymousId` is kept, so finishing onboarding recreates the user under the same id.
 */
export function useMissingUserRecovery(): void {
  const { completed, anonymousId, reset } = useOnboarding();
  const user = useQuery(api.users.getUserByAnonymousId, completed && anonymousId ? { anonymousId } : 'skip');

  useEffect(() => {
    if (completed && user === null) void reset();
  }, [completed, user, reset]);
}
