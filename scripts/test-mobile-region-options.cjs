const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');
const rows=Array.from({length:1001},(_,i)=>({id:i,sport_type:'tennis',use_or_not:true,basic_region:'서울',basic_city:'강남구'}));
rows.push(...[
 ['badminton',true,' 서울 ',' 강남구 '],['basketball',true,'인천','연수구'],['futsal',true,'경기','풋살전용시'],
 ['futsal',true,'경기','풋살전용시'],['badminton',true,'강원','배드민턴전용군'],
 ['futsal',false,'숨긴지역','숨긴시'],['gym',true,'미지원지역','미지원시'],['futsal',true,null,'주소미확인'],
].map((r,i)=>({id:1001+i,sport_type:r[0],use_or_not:r[1],basic_region:r[2],basic_city:r[3]})));
let fail=false;const pages=[];
const db={from:()=>{let selected=rows;const q={select:()=>q,in:(key,values)=>{selected=selected.filter(r=>values.includes(r[key]));return q;},eq:(key,value)=>{selected=selected.filter(r=>r[key]===value);return q;},order:(key)=>{assert.equal(key,'id');return q;},range:async(a,b)=>{pages.push(a);return fail&&a===500?{error:{message:'test failure'},data:null}:{data:selected.slice(a,b+1),error:null};}};return q;}};
const output={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('apps/mobile/src/lib/courtData.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
 exports:output,require:name=>({'@react-native-async-storage/async-storage':{},'@/lib/courtNotifications':{},'@/lib/supabase':{publicSupabase:db,supabase:db},'@/lib/webOrigin':{APP_WEB_ORIGIN:'https://test.invalid'}}[name]),
});
(async()=>{
 const result=await output.fetchAppRegionOptions();
 assert.deepEqual(pages,[0,500,1000]);
 assert.equal(result.regions.length,4);
 assert.deepEqual(Array.from(result.citiesByRegion['서울']),['강남구']);
 assert.deepEqual(Array.from(result.citiesByRegion['경기']),['풋살전용시']);
 assert.deepEqual(Array.from(result.citiesByRegion['강원']),['배드민턴전용군']);
 assert.deepEqual(Array.from(result.citiesByRegion['인천']),['연수구']);
 assert(!result.regions.includes('숨긴지역'));assert(!result.regions.includes('미지원지역'));
 const tennis=await output.fetchAppCourtFilterOptions('tennis');assert.deepEqual(Array.from(tennis.regions),['서울']);
 fail=true;await assert.rejects(output.fetchAppRegionOptions(),/test failure/);
 console.log('공개 4종목 지역 합집합·공백/중복 제거·페이지 조회·비공개 제외·기존 종목 필터·조회 오류 검사 통과');
})().catch(e=>{console.error(e);process.exitCode=1;});
