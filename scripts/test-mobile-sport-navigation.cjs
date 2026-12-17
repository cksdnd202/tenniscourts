const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const Renderer = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, modules, extra={}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,
    {exports, require:name=>modules[name] ?? require(name), URLSearchParams, AbortController, setTimeout, clearTimeout, ...extra});
  return exports;
}
let params = {};
const MapScreen = load('apps/mobile/src/app/map.tsx', {'expo-router':{useLocalSearchParams:()=>params}, '@/components/WebTabScreen':{WebTabScreen:'WebTabScreen'}}).default;
function checkMap(input, path) {
  params=input; let renderer;
  Renderer.act(()=>{renderer=Renderer.create(React.createElement(MapScreen));});
  assert.equal(renderer.root.findByType('WebTabScreen').props.initialPath,path);
  Renderer.act(()=>renderer.unmount());
}
checkMap({},'/map');
checkMap({sportType:'futsal',courtId:'futsal'},'/map?sportType=futsal&courtId=futsal');
checkMap({sportType:'futsal',nearbyCourtId:'futsal'},'/map?sportType=futsal&nearbyCourtId=futsal');
checkMap({sportType:'invalid'},'/map');
checkMap({sportType:'basketball',courtId:'basket'},'/map?sportType=basketball&courtId=basket');
checkMap({sportType:'badminton',nearbyCourtId:'bad'},'/map?sportType=badminton&nearbyCourtId=bad');
const rows=['tennis','badminton','basketball','futsal'].map(sport=>({id:sport,sport_type:sport,basic_court_name:`공원 ${sport}`,use_or_not:true}));
const requests=[];
const db={from(){const query={sports:null,sport:null,id:null,select(){return this;},in(key,values){if(key==='sport_type')this.sports=values;return this;},eq(key,value){if(key==='sport_type')this.sport=value;if(key==='id'||key==='slug')this.id=value;return this;},or(){return this;},order(){return this;},limit(){return this;},range(){return this;},maybeSingle(){return Promise.resolve({data:rows.find(r=>r.id===this.id),error:null});},then(resolve,reject){requests.push({sport:this.sport,sports:this.sports});return Promise.resolve({data:rows.filter(r=>(!this.sport||this.sport===r.sport_type)&&(!this.sports||this.sports.includes(r.sport_type))),error:null}).then(resolve,reject);}};return query;}};
const data=load('apps/mobile/src/lib/courtData.ts',{'@react-native-async-storage/async-storage':{},'@/lib/courtNotifications':{fetchActiveRulesFromWebApi:async()=>[]},'@/lib/supabase':{publicSupabase:db,supabase:db},'@/lib/webOrigin':{APP_WEB_ORIGIN:'https://test.invalid'}}, {fetch:async(url)=>({ok:true,json:async()=>({courts:[{id:new URL(url).searchParams.get('sportType')}],total:1,hasMore:false})})});
(async()=>{
 const index=await data.fetchAppCourtSearchIndex();
 for(const sport of ['tennis','badminton','basketball','futsal']) {
  assert.ok(index.some(r=>r.sport_type===sport),`${sport} search index`);
  const results=await data.searchAppCourts('공원',10,sport);assert.equal(results[0].sport_type,sport);
  assert.equal(new Set(results.map(r=>r.sport_type)).size,4,'all sports remain searchable');
  const page=await data.fetchAppCourtPage({sportType:sport});assert.equal(page.courts[0].sport_type,sport);
  const detail=await data.fetchAppCourt(sport);assert.equal(detail.sport_type,sport);
 }
 console.log('4종목 검색·목록·상세 조회 및 풋살 선택/주변 지도 경로 검증 통과');
})().catch(error=>{console.error(error);process.exitCode=1;});
