const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const cache = new Map();
function load(file) {
  const absolute = path.resolve(file);
  if (cache.has(absolute)) return cache.get(absolute).exports;
  const module = { exports: {} }; cache.set(absolute, module);
  const code = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, Date, Intl, Math, Number, Set, console,
    require: (name) => name.startsWith('.') ? load(path.resolve(path.dirname(absolute), name + (path.extname(name) ? '' : '.ts'))) : require(name),
  }, { filename: absolute });
  return module.exports;
}
const schedule = load('shared/bookingReminders.ts');
const { reminderDue, reminderWindowStart } = load('src/lib/notificationPolicy.ts');
const { bookingPushMessage, groupedBookingPushMessage } = load('src/lib/expoPush.ts');
const rule = (values = {}) => ({ rule_type: 'fixed_schedule', open_type: 'day', open_day_of_month: 20,
  open_day_of_week: null, open_ordinal: null, open_time: null, open_offset: null, interval_weeks: null, anchor_date: null, ...values });
const from = new Date('2026-12-16T00:00:00Z');
const next = (values, clock, at = from) => schedule.nextReminderInstant(rule(values), at, clock)?.toISOString();
assert.equal(next({}, undefined), undefined, 'unknown opening time is never invented');
assert.equal(next({}, 9 * 60), '2026-12-20T00:00:00.000Z');
assert.equal(next({}, 0), '2026-12-19T15:00:00.000Z');
assert.equal(next({}, 12 * 60), '2026-12-20T03:00:00.000Z');
assert.equal(next({}, 23 * 60 + 59), '2026-12-20T14:59:00.000Z');
assert.equal(next({}, 9 * 60, new Date('2026-12-20T00:00:00Z')), '2027-01-20T00:00:00.000Z', 'never schedule an already-passed custom clock');
assert.equal(next({ rule_type: 'rolling', open_offset: '7' }, 9 * 60), '2026-12-17T00:00:00.000Z');
assert.equal(next({ rule_type: 'rolling', open_offset: '20' }, 21 * 60 + 30), '2026-12-16T12:30:00.000Z');
assert.equal(next({ open_day_of_month: -1 }, 9 * 60), '2026-12-31T00:00:00.000Z');
assert.equal(next({ open_day_of_month: 31 }, 9 * 60, new Date('2027-02-01T00:00:00Z')), '2027-02-28T00:00:00.000Z');
assert.equal(next({ open_day_of_month: 20, open_date_adjustment: 'next_weekday' }, 9 * 60), '2026-12-21T00:00:00.000Z');
assert.equal(next({ rule_type: 'interval_weekly', interval_weeks: 1, open_day_of_week: 7 }, 9 * 60), '2026-12-20T00:00:00.000Z');
assert.equal(next({ rule_type: 'interval_weekly', interval_weeks: 2, open_day_of_week: 1, anchor_date: null }, 9 * 60), undefined, 'multi-week interval requires an anchor');
assert.equal(next({ rule_type: 'ordinal', open_type: 'week', open_ordinal: -2 }, 9 * 60), '2027-01-01T00:00:00.000Z');
for (const kind of ['phone', 'on_site', 'outdoor_open', 'irregular', 'checking', 'lottery']) {
  assert.equal(schedule.canScheduleReminder(rule({ rule_type: kind })), false, `${kind} is not a date rule`);
}
assert.equal(schedule.canScheduleReminder(rule({ open_day_of_month: null })), false);
assert.equal(schedule.hasConfirmedOpenTime({ open_time: '25:00' }), false);
assert.equal(schedule.hasConfirmedOpenTime({ open_time: '09:00:00' }), true);
for (const minutes of [0, 1, 59, 60, 719, 720, 1439]) assert.equal(schedule.decodeSameDayReminder(schedule.encodeSameDayReminder(minutes)), minutes);
assert.throws(() => schedule.encodeSameDayReminder(1440));
assert.equal(schedule.reminderChoiceLabel(schedule.encodeSameDayReminder(0)), '당일 오전 12:00');
assert.equal(schedule.reminderChoiceLabel(schedule.encodeSameDayReminder(720)), '당일 오후 12:00');
const subscribed = '2026-12-19T00:00:00Z';
const anchor = '2026-12-20T14:59:00Z';
assert.equal(reminderDue(anchor, 0, subscribed, new Date('2026-12-20T00:00:00Z'), 540, false), true);
assert.equal(reminderDue(anchor, 0, subscribed, new Date('2026-12-19T23:59:59Z'), 540, false), false, 'never early');
assert.equal(reminderDue(anchor, 0, subscribed, new Date('2026-12-20T00:06:00Z'), 540, false), false, 'never stale');
assert.equal(reminderDue(anchor, 0, '2026-12-20T00:01:00Z', new Date('2026-12-20T00:02:00Z'), 540, false), false, 'no retroactive subscription');
assert.equal(reminderDue(anchor, 10, subscribed, new Date('2026-12-20T14:49:00Z'), null, false), false, 'unknown times cannot send before-open alerts');
assert.equal(reminderDue('2026-12-20T00:00:00Z', 0, subscribed, new Date('2026-12-20T12:00:00Z'), 1260, true), true, 'custom same-day clock can be later than actual opening');
assert.equal(reminderDue('2026-12-20T00:10:00Z', 10, subscribed, new Date('2026-12-20T00:00:00Z')), true, 'tennis-style before-open reminders preserved');
const input = { token: 'test', courtName: '오가낭뜰 풋살장', slug: 'test', ruleId: 'rule', opensAt: anchor, leadMinutes: 0, sameDay: true, timeConfirmed: false };
const push = bookingPushMessage(input);
assert.match(push.body, /12월 20일은 예약 오픈일/); assert.match(push.body, /정확한 오픈 시간은 미확인/);
assert.doesNotMatch(push.body, /0분 뒤|23:59|누구나/); // Unknown eligibility must not imply everyone.
assert.equal(push.ttl, 300);
const grouped = groupedBookingPushMessage({ token: 'test', reminders: [input, {...input, courtName: '농구장'}] });
assert.doesNotMatch(grouped.body, /0분 뒤/); assert.equal(grouped.ttl, 300);
console.log('다종목·날짜만 확인된 알림·한국 시각·월말/주말·유효성·발송 정책·문구 검사 통과');

assert.equal(reminderWindowStart(new Date('2026-12-20T15:02:00Z')).toISOString(), '2026-12-19T15:00:00.000Z', 'yesterday remains available for a 23:59 reminder delayed across midnight');
assert.equal(reminderWindowStart(new Date('2026-12-20T15:06:00Z')).toISOString(), '2026-12-20T15:00:00.000Z');
assert.equal(reminderDue('2026-12-20T00:00:00Z', 0, subscribed, new Date('2026-12-20T15:02:00Z'), 1439, true), true);
