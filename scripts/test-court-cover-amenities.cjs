const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const exports_ = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/courtCoverAmenities.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText, {exports:exports_});
const get = exports_.getCourtCoverAmenities;
for (const sport_type of ['basketball','futsal']) {
  assert(get({sport_type}).every(x=>x.status==='unknown'));
  const net=get({sport_type,has_outdoor_dome:true});
  assert.equal(net.find(x=>x.key==='dome_net').status,'present');
  assert.equal(net.find(x=>x.key==='roof_canopy').status,'unknown');
  const both=get({sport_type,has_outdoor_dome:true,has_outdoor_canopy:true});
  assert.equal(both.length,2); assert(both.every(x=>x.status==='present'));
  assert(get({sport_type,has_outdoor_dome:false,has_outdoor_canopy:false}).every(x=>x.status==='absent'));
}
assert.equal(get({sport_type:'tennis',has_outdoor_dome:true}).length,0);
assert.equal(get({sport_type:'badminton',has_outdoor_canopy:true}).length,0);
console.log('상부 편의시설: 항목별 독립·중복 방지·미확인 보존 통과');
(async () => {
  const { PGlite } = require('@electric-sql/pglite');
  const db = new PGlite();
  await db.exec("create table court_surface_counts(surface_type text constraint court_surface_counts_surface_type_check check(surface_type in ('wood'))); insert into court_surface_counts values ('wood');");
  await db.exec(fs.readFileSync('supabase/migrations/20261218100000_add_basketball_surface_codes.sql','utf8'));
  await db.exec("insert into court_surface_counts values ('acrylic'),('asphalt')");
  assert.equal((await db.query('select count(*)::int as n from court_surface_counts')).rows[0].n,3);
  await assert.rejects(db.exec("insert into court_surface_counts values ('not-a-surface')"));
  await db.close();
  console.log('격리 DB: 기존 바닥 보존·새 코드 허용·잘못된 코드 거부 통과');
})().catch(error => {console.error(error);process.exitCode=1;});
