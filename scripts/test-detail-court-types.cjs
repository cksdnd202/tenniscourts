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
for (const sport_type of ['basketball', 'futsal', 'tennis', 'badminton']) {
  assert.equal(render({ sport_type }), '', 'unknown surfaces render no table');
  assert.equal(render({ sport_type, court_surface_counts: [{ surface_type: 'wood', indoor_count: 0, outdoor_count: 0 }] }), '');
  assert.equal(render({ sport_type, court_surface_counts: [{ surface_type: 'pending', indoor_count: 2, outdoor_count: 0 }] }), '');
}
for (const sport_type of ['basketball', 'futsal', 'badminton']) {
  const html = render({ sport_type, court_surface_counts: [{ surface_type: 'wood', indoor_count: 2, outdoor_count: 0 }] });
  assert.match(html, /목재 마루/); assert.match(html, /2개/);
  assert.doesNotMatch(html, /인조잔디|천연잔디|우레탄|조립식 타일/);
}
const tennis = render({ sport_type: 'tennis', court_count_hard_indoor: 3 });
assert.match(tennis, /3개/); assert.doesNotMatch(tennis, /잔디|클레이/);
console.log('4종목 상세: 미확인·0면·pending 숨김 / 확인된 바닥만 표시 통과');
