const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/analyticsIdentity.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, { exports: exportsObject });
const { createAnalyticsIdentitySync } = exportsObject;

function setup(initialUser) {
  const calls = [];
  let posthogUser = initialUser;
  const sync = createAnalyticsIdentitySync({
    setGoogleUserId: id => calls.push(['ga', id]),
    getPostHogUserId: () => posthogUser,
    identifyPostHog: id => { calls.push(['identify', id]); posthogUser = id; },
    resetPostHog: () => { calls.push(['reset']); posthogUser = undefined; },
  });
  return { sync, calls };
}

// Restored sessions and repeated token refreshes do not repeatedly identify members.
const restored = setup('member-a');
restored.sync('member-a');
restored.sync('member-a');
assert.deepEqual(restored.calls, [['ga', 'member-a']]);

// Anonymous browsing is merged into the first authenticated member, not another account.
const journey = setup();
journey.sync(null);
journey.sync('member-a');
journey.sync('member-b');
journey.sync(null);
journey.sync(null);
assert.deepEqual(journey.calls, [
  ['ga', null], ['ga', 'member-a'], ['identify', 'member-a'],
  ['ga', 'member-b'], ['reset'], ['identify', 'member-b'],
  ['ga', null], ['reset'],
]);

// Reloading after a missed logout clears a persisted PostHog identity.
const stale = setup('old-member');
stale.sync(null);
assert.deepEqual(stale.calls, [['ga', null], ['reset']]);

// A blocked SDK does not stop the other SDK or authentication; Google retries later.
let attempts = 0;
const identified = [];
const retry = createAnalyticsIdentitySync({
  setGoogleUserId: () => { if (++attempts === 1) throw new Error('blocked'); },
  getPostHogUserId: () => identified.at(-1),
  identifyPostHog: id => identified.push(id),
  resetPostHog: () => {},
});
assert.doesNotThrow(() => retry('member-a'));
retry('member-a');
assert.equal(attempts, 2);
assert.deepEqual(identified, ['member-a']);
console.log('Analytics identity: restored sessions, login, logout, account switch, stale identity and SDK failure passed.');
