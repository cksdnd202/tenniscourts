const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
// Execute the mobile persistence boundary against an isolated query double. No external writes.
let rows = [];
let total = null;
let rule = { is_active: true, rule_type: 'rolling', open_time: null };
let inserts = [];
let deleted = [];
let apiError = false;
let directRuleReads = 0;
const database = { auth: { getUser: async () => ({ data: { user: { id: 'user' } } }) }, from(table) {
  const query = { filters: {}, action: 'select', select(_fields, options) { this.head = options?.head; return this; },
    eq(key, value) { this.filters[key] = value; return this; }, in(key, values) { this.filters[key] = values; return this; },
    delete() { this.action = 'delete'; return this; },
    upsert(values) { this.action = 'upsert'; this.values = values; return this; },
    async maybeSingle() { return { data: rule, error: null }; },
    then(resolve, reject) { return Promise.resolve().then(() => {
      if (table === 'court_booking_rules') { directRuleReads++; return { data: null, error: null }; }
      if (this.head) return { count: total ?? rows.filter(row => row.is_enabled).length, error: null };
      if (this.action === 'delete') { deleted.push(...this.filters.id); rows = rows.filter(row => !this.filters.id.includes(row.id)); return { error: null }; }
      if (this.action === 'upsert') { inserts.push(...this.values); rows.push(...this.values.map((row, index) => ({id: `new-${index}`, ...row}))); return { error: null }; }
      return { data: rows, error: null };
    }).then(resolve, reject); },
  }; return query;
} };
const schedule = {
  canScheduleReminder: (value) => value.rule_type === 'rolling',
  hasConfirmedOpenTime: (value) => Boolean(value.open_time),
  decodeSameDayReminder: (key) => key >= 20000 && key <= 21439 ? key - 20000 : null,
  encodeSameDayReminder: (minutes) => 20000 + minutes,
  isReminderChoice: (key) => key === 10 || key === 1440 || (key >= 20000 && key <= 21439),
};
const exportsObject = {};
const code = ts.transpileModule(fs.readFileSync('apps/mobile/src/lib/courtNotifications.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
vm.runInNewContext(code, { exports: exportsObject, Date, Set, Error, Promise, console, AbortController, setTimeout, clearTimeout,
  fetch: async (_url, options) => { assert.equal(JSON.parse(options.body).ruleIds[0], "rule"); return { ok: !apiError, status: apiError ? 503 : 200, json: async () => ({courts: [{court_booking_rules: [{...rule, id: "rule"}]}]}) }; },
  require: (name) => name === '@/lib/supabase' ? { supabase: database, publicSupabase: database } : name === '@/lib/webOrigin' ? { APP_WEB_ORIGIN: 'http://test.invalid' } : schedule,
});
(async () => {
  const { saveRuleReminders, fetchCurrentUserReminderMap } = exportsObject;
  await saveRuleReminders('rule', [20540]);
  assert.equal(directRuleReads, 0, 'save validates through API even when direct rules SELECT is blocked');
  assert.equal(inserts[0].lead_minutes, 0); assert.equal(inserts[0].notify_at_minutes, 540);
  assert.equal((await fetchCurrentUserReminderMap()).rule[0], 20540, 'saved custom clocks round-trip without becoming before-open minutes');
  const oldId = rows[0].id;
  await saveRuleReminders('rule', [21260]);
  assert.ok(deleted.includes(oldId), 'changing a clock replaces the subscription identity so old deliveries cannot leak');
  assert.equal(inserts.at(-1).notify_at_minutes, 1260);
  await assert.rejects(saveRuleReminders('rule', [10]), /미확인/);
  apiError = true;
  await assert.rejects(saveRuleReminders('rule', [20540]), /불러오지 못했습니다/);
  apiError = false;
  rule = { ...rule, rule_type: 'on_site' };
  await assert.rejects(saveRuleReminders('rule', [20540]), /날짜/);
  rule = { ...rule, rule_type: 'rolling', open_time: '09:00' };
  await assert.rejects(saveRuleReminders('rule', [20540, 21260]), /다시 선택/);
  total = 30; rows = [];
  await assert.rejects(saveRuleReminders('rule', [20540]), /최대 30개/);
  total = 0;
  await saveRuleReminders('rule', [10, 1440]);
  assert.equal(inserts.at(-1).notify_at_minutes, null); assert.equal(inserts.at(-1).lead_minutes, 1440);
  await saveRuleReminders('rule', []);
  assert.equal(rows.length, 0, 'unsubscribe removes both custom and before-open subscriptions');
  console.log('앱 구독 저장·재조회·시각 수정·삭제·최대 개수·미확인 날짜 차단 검증 통과');
})().catch((error) => { console.error(error); process.exitCode = 1; });
