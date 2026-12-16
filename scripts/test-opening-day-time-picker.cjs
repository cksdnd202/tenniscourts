const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const Renderer = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const moduleOutput = { exports: {} };
const native = { Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: (styles) => styles } };
const source = fs.readFileSync('apps/mobile/src/components/OpeningDayTimePicker.tsx', 'utf8');
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
  exports: moduleOutput.exports,
  require: (name) => name === 'react-native' ? native : name.endsWith('bookingReminders') ? { OPEN_TIME_UNKNOWN_NOTICE: '예약 오픈 시간이 확인되지 않았습니다. 예약 오픈일에 원하는 시간으로 알림을 신청할 수 있어요.' } : require(name),
});
const { OpeningDayTimePicker } = moduleOutput.exports;
let chosen = null;
let renderer;
function Harness() {
  const [value, setValue] = React.useState(null);
  return React.createElement(OpeningDayTimePicker, {value, timeUnknown: true, onChange: (clock) => { chosen = clock; setValue(clock); }});
}
Renderer.act(() => { renderer = Renderer.create(React.createElement(Harness)); });
const root = () => renderer.root;
assert.match(JSON.stringify(renderer.toJSON()), /원하는 시간/);
const toggle = () => root().findByProps({ accessibilityRole: 'checkbox' });
Renderer.act(() => toggle().props.onPress()); assert.equal(chosen, 540);
const pick = (label) => Renderer.act(() => root().findByProps({ accessibilityLabel: label }).props.onPress());
pick('오전/오후 오후'); assert.equal(chosen, 21 * 60);
pick('시 12시'); assert.equal(chosen, 720, '12 PM is noon');
pick('오전/오후 오전'); assert.equal(chosen, 0, '12 AM is midnight');
pick('분 59분'); assert.equal(chosen, 59);
Renderer.act(() => toggle().props.onPress()); assert.equal(chosen, null, 'custom reminder can be disabled');
Renderer.act(() => renderer.unmount());
console.log('앱 시각 선택 UI: 켜기/해제·오전/오후·정오/자정·분 변경 상호작용 검증 통과');
