import * as Sentry from '@sentry/react-native';

/**
 * Crash and error reporting.
 *
 * Minimal on purpose: the app shows prayer texts and sermon recordings, so no personal data is sent
 * (`sendDefaultPii` off), and no screen recording, user-feedback widget, profiling or logs are enabled.
 * Without `EXPO_PUBLIC_SENTRY_DSN` (the DSN is a public ingest URL, not a secret) it does nothing.
 */
export function initSentry(): void {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn) return;

  Sentry.init({
    dsn,
    environment: __DEV__ ? 'development' : 'production',
    sendDefaultPii: false,
    // Performance traces: everything while developing, a sample in production.
    tracesSampleRate: __DEV__ ? 1.0 : 0.1,
    enableLogs: false,
  });
}
