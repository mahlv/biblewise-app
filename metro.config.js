const { getSentryExpoConfig } = require('@sentry/react-native/metro');

// Same as expo's default config, plus Debug IDs so Sentry can map production stack traces to the source.
const config = getSentryExpoConfig(__dirname);

// Bible versions ship as `.bible` asset files (JSON text): they stay out of the JS bundle and are
// read on demand (see lib/bibleLoader.ts and scripts/build-bible-versions.mjs).
config.resolver.assetExts.push('bible');

module.exports = config;
