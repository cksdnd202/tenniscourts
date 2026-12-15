const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
function load(file, env={}) {
 const exports={};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,process:{env},Set,Number});
 return exports;
}
for (const nodeEnv of ['production','test','development']) {
 for (const flag of ['0','1']) {
  const visibility=load('src/lib/courtVisibility.server.ts',{NODE_ENV:nodeEnv,COURTS_FUTSAL_PREVIEW:flag});
  const allowed=nodeEnv==='development'&&flag==='1';
  assert.equal(visibility.isFutsalPreview(),allowed);
  const input=[{sport_type:'futsal',use_or_not:false},{sport_type:'tennis',use_or_not:false}];
  assert.equal(visibility.previewCourts(input)[0].use_or_not,allowed);
  assert.equal(visibility.previewCourts(input)[1].use_or_not,false);
  assert.equal(input[0].use_or_not,false,'preview must not mutate input');
  if(!allowed) assert.equal(visibility.courtVisibilityFilter(),'use_or_not.eq.true');
 }
}
const environment=load('src/lib/courtEnvironment.ts');
const indoor={sport_type:'futsal',has_indoor_courts:true,has_outdoor_courts:false,has_outdoor_dome:true};
assert.equal(environment.matchesCourtEnvironment(indoor,['indoor']),true);
assert.equal(environment.matchesCourtEnvironment(indoor,['dome_net']),true,'net can enclose an indoor court');
assert.equal(environment.matchesCourtEnvironment(indoor,['outdoor','canopy']),false);
assert.equal(environment.matchesCourtEnvironment({sport_type:'futsal'},['dome_net']),false);
assert.equal(environment.matchesCourtEnvironment({court_count_hard_indoor:2},['indoor']),true,'legacy tennis remains supported');
const phone=load('src/lib/phoneReservation.ts');
for (const input of ['https://example.com/place/42','https://example.com/01012345678','tel:42','unknown','']) assert.equal(phone.getPhoneHref(input),'');
for (const [input,expected] of [['02-123-4567','tel:021234567'],['tel:010-1234-5678','tel:01012345678'],['1588-1234','tel:15881234'],['0507-1234-5678','tel:050712345678']]) assert.equal(phone.getPhoneHref(input),expected);
console.log('PASS: development-only visibility isolation, environment filters, legacy compatibility, valid telephone actions');
