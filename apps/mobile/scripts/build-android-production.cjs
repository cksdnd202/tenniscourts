const { spawnSync } = require('node:child_process');
const path = require('node:path');
const cwd = path.resolve(__dirname, '..');
// Preserve other required app configuration before locking analytics values.
require('@expo/env').load(cwd, { silent: true });
// EAS env settings do not apply to direct Gradle builds. Override stale local
// preview dotenv values for both prebuild and Metro's native JS bundle.
const env = {
  ...process.env,
  NODE_ENV: 'production',
  EXPO_NO_DOTENV: '1',
  EXPO_PUBLIC_ANALYTICS_ENV: 'production',
  EXPO_PUBLIC_FIREBASE_ANALYTICS_ENABLED: 'true',
};
// EAS local injects the existing production signing config. Direct Gradle on a
// freshly prebuilt tree otherwise falls back to Expo's debug signing config.
const result = spawnSync('npx', [
  '--yes', 'eas-cli', 'build', '--local', '--platform', 'android',
  '--profile', 'production-local', '--non-interactive', '--freeze-credentials',
  '--clear-cache', ...process.argv.slice(2),
], { cwd, env, stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
