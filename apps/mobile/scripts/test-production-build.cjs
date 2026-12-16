const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'build-android-production.cjs'), 'utf8');
const calls = [];
vm.runInNewContext(source, {
  __dirname,
  require: Object.assign((name) => name === 'node:child_process' ? {
    spawnSync(command, args, options) { calls.push({ command, args, options }); return { status: 0 }; },
  } : name === '@expo/env' ? { load() {} } : require(name), { resolve: () => '/expo/cli' }),
  process: { env: { EXPO_PUBLIC_ANALYTICS_ENV: 'preview', EXPO_PUBLIC_FIREBASE_ANALYTICS_ENABLED: 'false' }, execPath: process.execPath, argv: ['node', 'build'], exit() { throw new Error('unexpected failure'); } },
});
assert.equal(calls.length, 1);
for (const { options } of calls) {
  assert.equal(options.env.EXPO_PUBLIC_ANALYTICS_ENV, 'production');
  assert.equal(options.env.EXPO_PUBLIC_FIREBASE_ANALYTICS_ENABLED, 'true');
  assert.equal(options.env.EXPO_NO_DOTENV, '1');
}
assert(calls[0].args.includes('--local'));
assert(calls[0].args.includes('--freeze-credentials'));
assert(calls[0].args.includes('production-local'));
assert(!calls[0].args.includes('--auto-submit'));
assert(calls[0].args.includes('--clear-cache'));
console.log('Production build overrides stale preview environment for prebuild and Gradle: passed');
