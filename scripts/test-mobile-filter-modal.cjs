const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),React=require('react'),Renderer=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const source=fs.readFileSync('apps/mobile/src/app/index.tsx','utf8');const ast=ts.createSourceFile('index.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const names=new Set(['FilterModal','FilterSection','CheckChip','toggle']);
const extracted=ast.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.has(n.name?.text)).map(n=>n.getText(ast)).join('\n')+'\nexport {FilterModal};';
function load(file){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports});return exports;}
const amenities=load('src/lib/courtAmenities.ts'),methods=load('src/lib/courtDiscoveryFilters.ts');const output={};
vm.runInNewContext(ts.transpileModule(extracted,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:output,require,React,useState:React.useState,useSafeAreaInsets:()=>({bottom:0}),styles:{},Modal:'Modal',SafeAreaView:'SafeAreaView',View:'View',Text:'Text',Pressable:'Pressable',ScrollView:'ScrollView',SelectField:'SelectField',PriceRangeSlider:'PriceRangeSlider',Alert:{alert:()=>{}},supabase:{},DEFAULT_PRICE_RANGE:[0,500000],environmentOptions:[{key:'indoor',label:'실내'},{key:'outdoor',label:'실외'}],tennisCourtTypeOptions:[],badmintonCourtTypeOptions:[],ownerOptions:[],feeTypeOptions:[],...amenities,...methods});
for(const sport of ['tennis','badminton','basketball','futsal']){
 let r,saved;Renderer.act(()=>{r=Renderer.create(React.createElement(output.FilterModal,{sportType:sport,visible:true,value:{},options:{regions:[],citiesByRegion:{}},onClose:()=>{},onApply:v=>saved=v}));});
 const text=()=>JSON.stringify(r.toJSON());const press=label=>Renderer.act(()=>{const p=r.root.findAllByType('Pressable').find(n=>n.findAllByType('Text').some(t=>t.props.children===label));assert(p,label);p.props.onPress();});
 if(sport==='tennis'){assert.doesNotMatch(text(),/편의시설|이용 방식/);}else{
  for(const item of amenities.getCourtAmenities(sport))assert(text().includes(item.label));
  press('주차');press('전화 예약');press('확인');assert(saved.amenities.includes('parking'));assert(saved.bookingMethods.includes('phone'));
  if(sport==='futsal'){press('천막');press('돔/그물');press('확인');assert.deepEqual(Array.from(saved.courtEnvironments),['canopy','dome_net']);}
  else assert.doesNotMatch(text(),/돔\/그물|천막/);
  const help=r.root.findByProps({accessibilityLabel:'편의시설 필터 안내'});Renderer.act(()=>help.props.onPress());assert(text().includes('온라인 자료를 기반으로 한 정보이며, 실제와 다를 수 있습니다.'));
  press('필터 초기화');press('확인');assert.equal(Object.keys(saved).length,0);
 }
 Renderer.act(()=>r.unmount());
}
console.log('앱 필터 종목별 항목·선택·적용·툴팁·초기화 상호작용 검사 통과');
