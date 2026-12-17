const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const Renderer = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const output = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('apps/mobile/src/components/AgendaTimeline.tsx','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{
 exports:output,require:name=>name==='react-native'?{Image:'Image',View:'View',Text:'Text',StyleSheet:{create:s=>s}}:name==='expo-image'?{Image:'ExpoImage'}:name.endsWith('bookingReminders')?{hasConfirmedOpenTime:r=>/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(r.open_time?.trim()??'')}:name.startsWith('@/assets/')?{default:name}:require(name),
});
for(const [sport,label] of [['tennis','테니스장'],['badminton','배드민턴장'],['basketball','농구장'],['futsal','풋살장']]) {
 for(const [rules,expected] of [[[{open_time:'09:00:00'}],'09:00'],[[{open_time:null}],'--:--'],[[{open_time:'17:00'},{open_time:'08:30'}],'08:30'],[[{open_time:'25:00'}],'--:--']]) {
  let renderer;Renderer.act(()=>{renderer=Renderer.create(React.createElement(output.AgendaTimeline,{sport,rules}));});
  const root=renderer.root;const marker=root.findByProps({accessibilityLabel:label});assert.match(marker.props.source,sport==='tennis'?/tennis-ball-marker/:new RegExp('icon_sport_'+sport));assert.equal(marker.props.style.width,30);assert.equal(marker.props.style.height,30);
  assert.equal(marker.parent.props.style.alignItems,'center');
  const time=root.findByType('Text');assert.equal(time.props.children,expected);assert.equal(time.props.style.textAlign,'center');
  assert.doesNotMatch(JSON.stringify(renderer.toJSON()),/알림|🏸|🏀|⚽/);
  Renderer.act(()=>renderer.unmount());
 }
}
console.log('4종목 뱃지·중앙정렬·실제 오픈 시각·미확인 시각 표시 검사 통과');
