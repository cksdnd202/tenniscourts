const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const Renderer = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const animation = { start: (done) => done?.() };
const native = { ActivityIndicator: 'ActivityIndicator', Alert: { alert: (...args) => { throw new Error(args.join(':')); } },
  Animated: { Value: class { setValue() {} }, View: 'AnimatedView', parallel: () => animation, timing: () => animation, spring: () => animation },
  Dimensions: { get: () => ({ width: 390, height: 844 }) }, Easing: { out: (value) => value, in: (value) => value, cubic: () => 0 },
  Modal: 'Modal', PanResponder: { create: () => ({ panHandlers: {} }) }, Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View',
  StyleSheet: { create: (styles) => styles, absoluteFill: {} },
};
let saved;
const notifications = { MAX_ACTIVE_REMINDERS: 30, REMINDER_OPTIONS: [1440, 10], countActiveReminders: () => 1,
  canScheduleReminder: (rule) => rule.rule_type === 'fixed_schedule', hasConfirmedOpenTime: (rule) => Boolean(rule.open_time),
  decodeSameDayReminder: (value) => value >= 20000 && value <= 21439 ? value - 20000 : null,
  encodeSameDayReminder: (value) => 20000 + value, isReminderChoice: () => true,
  getRuleTargetLabel: (rule) => rule.eligibility === 'resident' ? '구민' : '누구나', getRuleScheduleLabel: () => '매월 25일 예약 오픈',
  isNotificationLimitError: () => false, saveRuleReminders: async (id, choices) => { saved = { id, choices }; },
};
const modules = {
  'react-native': native, 'expo-image': { Image: 'Image' }, 'react-native-safe-area-context': {useSafeAreaInsets: () => ({top: 0, bottom: 20})},
  './OpeningDayTimePicker': { OpeningDayTimePicker: 'OpeningDayTimePicker' }, '@/lib/courtNotifications': notifications,
  '@/components/NotificationPermissionDialog': { NotificationPermissionDialog: 'PermissionDialog' }, '@/components/NavigationArrow': { NavigationArrow: 'Arrow' },
  '@/lib/analytics': { trackEvent: () => {} }, '@/lib/devicePushTokens': { savePushTokenForCurrentUser: async () => {} },
  '@/lib/mobileAuth': { signInWithKakao: async () => ({}) }, '@/lib/pushNotifications': {getNotificationPermissions: async () => ({granted: true}), registerForPushNotifications: async () => 'test-token'},
};
const exported = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('apps/mobile/src/components/DetailReminderSheet.tsx','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,
  { exports: exported, require: (name) => modules[name] ?? require(name), setTimeout, clearTimeout });
const dateOnly = { id: 'date-rule', eligibility: 'resident', rule_type: 'fixed_schedule', open_time: null };
const phone = { id: 'phone-rule', eligibility: 'normal', rule_type: 'phone', open_time: null };
(async () => {
  let renderer;
  await Renderer.act(async () => {renderer = Renderer.create(React.createElement(exported.DetailReminderSheet, {
    court: {id: 'court', name: '풋살장', sportType: 'futsal', rules: [dateOnly, phone]}, reminders: {'date-rule': [1440]}, session: {}, visible: true,
    onClose: () => {}, onRemindersChange: () => {},
  }));});
  assert.equal(renderer.root.findAllByType('OpeningDayTimePicker').length, 0, 'eligibility must come before clock selection');
  const card = renderer.root.findAllByType('Pressable').find((node) => node.findAllByType('Image').some((image) => image.props.alt === '구민'));
  assert.ok(card, 'target card exists');
  await Renderer.act(async () => {card.props.onPress();});
  const picker = renderer.root.findByType('OpeningDayTimePicker');
  assert.equal(picker.props.timeUnknown, true); assert.equal(picker.props.value, 540, 'date-only target immediately opens editable default clock');
  await Renderer.act(async () => picker.props.onChange(1260));
  const save = renderer.root.findAllByType('Pressable').find((node) => node.findAllByType('Text').some((text) => text.props.children === '저장'));
  assert.equal(save.props.disabled, false);
  await Renderer.act(async () => {save.props.onPress(); await new Promise(setImmediate);});
  assert.equal(saved.id, 'date-rule'); assert.equal(saved.choices.length, 1); assert.equal(saved.choices[0], 21260, 'hidden old before-open reminder is not accidentally saved');
  await Renderer.act(async () => renderer.unmount());
  console.log('예약 대상 우선 → 날짜 미확인 시각 선택 → 저장 순서 및 기존 사전 알림 정리 검증 통과');
})().catch((error) => { console.error(error); process.exitCode = 1; });
