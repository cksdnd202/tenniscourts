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
function run(command, args, workingDirectory) {
  const result = spawnSync(command, args, { cwd: workingDirectory, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run(process.execPath, [require.resolve('expo/bin/cli'), 'prebuild', '--platform', 'android', '--no-install'], cwd);
run('./gradlew', ['bundleRelease', '--rerun-tasks'], path.join(cwd, 'android'));
