const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
function compile(source, scope = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports, require, ...scope });
  return exports;
}
const sports = compile(fs.readFileSync('src/lib/sports.ts', 'utf8'));
const file = ts.createSourceFile('detail.tsx', fs.readFileSync('src/app/detail/CourtDetailCommon.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const fn = file.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'CourtDetailTable');
const { CourtDetailTable } = compile(fn.getText(file), { ...sports, th: '', td: '', tdIcon: '', fmt: n => n > 0 ? `${n}개` : '-', Image: props => React.createElement('img', props) });
const render = court => renderToStaticMarkup(React.createElement(CourtDetailTable, { court }));
for (const sport_type of ['basketball', 'futsal']) {
  const html = render({ sport_type, has_indoor_courts: null, has_outdoor_courts: true });
  assert.match(html, /미확인/); assert.match(html, /있음/); assert.doesNotMatch(html, /1개|하드|클레이/);
  assert.match(render({ sport_type, has_indoor_courts: false }), /없음/);
  const counted = render({ sport_type, court_surface_counts: [{ surface_type: 'artificial_grass', indoor_count: 0, outdoor_count: 2 }] });
  assert.match(counted, /인조잔디/); assert.match(counted, /2개/);
}
assert.match(render({ sport_type: 'tennis', court_count_hard_indoor: 3 }), /3개/);
assert.match(render({ sport_type: 'badminton', court_surface_counts: [] }), /바닥 정보 확인중/);
console.log('4종목 상세 코트 표: 확인된 수량·실내외 여부·미확인 구분 통과');
