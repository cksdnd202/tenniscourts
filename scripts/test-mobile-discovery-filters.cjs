const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(file,deps={},extra={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,process,console,Date,Map,Set,Math,Number,URL,URLSearchParams,AbortController,setTimeout,clearTimeout,...extra,require:n=>{assert(n in deps,n);return deps[n];}});return exports;}
const amenities=load('src/lib/courtAmenities.ts'),discovery=load('src/lib/courtDiscoveryFilters.ts'),environment=load('src/lib/courtEnvironment.ts');
const home=load('src/lib/homeCourtData.server.ts',{'server-only':{},'next/cache':{unstable_cache:f=>f},'@/lib/supabaseAdmin':{},'@/lib/sports':{},'@/lib/nextBookingOpen':{},'@/lib/homeCourtsCache.server':{},'@/lib/courtEnvironment':environment,'@/lib/courtVisibility.server':{isFutsalPreview:()=>false},'./courtDiscoveryFilters':discovery});
const fixture=(id,values={})=>({id,sport_type:'futsal',use_or_not:true,basic_court_name:id,basic_latitude:37,basic_longitude:127,...values});
const courts=[fixture('both',{has_outdoor_canopy:true,has_outdoor_dome:true,booking_rule_type:'phone',court_amenities:[{amenity_key:'parking',status:'present'},{amenity_key:'shower',status:'present'}]}),fixture('parking',{booking_rule_type:'on_site',court_amenities:[{amenity_key:'parking',status:'present'},{amenity_key:'shower',status:'unknown'}]}),fixture('unknown',{court_amenities:[]}),fixture('hidden',{use_or_not:false})];
const query={amenities:['parking','shower'],bookingMethods:['on_site','phone'],courtEnvironments:['canopy','dome_net']};
assert.deepEqual(Array.from(home.getHomeCourtPage(courts,query).courts,c=>c.id),['both']);
assert.deepEqual(Array.from(home.getNearbyHomeCourtPage(courts,{...query,latitude:37,longitude:127}).rows,c=>c.court_id),['both']);
assert.equal(home.getHomeCourtPage(courts,{bookingMethods:['on_site','phone']}).total,2);
assert.equal(home.getHomeCourtPage(courts,{amenities:['shower']}).total,1);
const mobileRequests=[];const server={...home,getCachedHomeCourts:async()=>courts};const response={json:(body,options)=>({body,status:options?.status??200})};
const apiDeps={'next/server':{NextResponse:response},'@/lib/homeCourtData.server':server,'@/lib/sports':{normalizeSportType:v=>v,SPORT_SURFACES:{futsal:[]}},'@/lib/courtAmenities':amenities,'@/lib/courtDiscoveryFilters':discovery};
const list=load('src/app/api/courts/route.ts',apiDeps),nearby=load('src/app/api/courts/nearby/route.ts',apiDeps);
const mobile=load('apps/mobile/src/lib/courtData.ts',{'@react-native-async-storage/async-storage':{},'@/lib/courtNotifications':{},'@/lib/supabase':{publicSupabase:{from:()=>{throw new Error('no DB hydration for empty results');}}},'@/lib/webOrigin':{APP_WEB_ORIGIN:'https://test.invalid'}},{fetch:async(url,options)=>{mobileRequests.push({url,options});return {ok:true,json:async()=>({courts:[],rows:[],total:0,hasMore:false})};}});
(async()=>{
 const params=new URLSearchParams({sportType:'futsal',amenities:query.amenities.join(','),bookingMethods:query.bookingMethods.join(','),courtEnvironments:query.courtEnvironments.join(',')});
 const result=await list.GET({nextUrl:{searchParams:params}});assert.equal(result.body.total,1);
 const near=await nearby.POST({json:async()=>({...query,sportType:'futsal',latitude:37,longitude:127})});assert.equal(near.body.total,1);
 await mobile.fetchAppCourtPage({sportType:'futsal',filters:query});
 const sent=new URL(mobileRequests[0].url).searchParams;assert.equal(sent.get('amenities'),'parking,shower');assert.equal(sent.get('bookingMethods'),'on_site,phone');assert.equal(sent.get('courtEnvironments'),'canopy,dome_net');
 await mobile.fetchNearbyCourtPage({sportType:'futsal',latitude:37,longitude:127,filters:query});
 const body=JSON.parse(mobileRequests[1].options.body);assert.deepEqual(body.amenities,query.amenities);assert.deepEqual(body.bookingMethods,query.bookingMethods);assert.deepEqual(body.courtEnvironments,query.courtEnvironments);
 console.log('웹 공통 기준: 편의시설 AND·미확인 제외·이용 방식 OR·그룹 교집합·풋살 천막/돔 및 목록/주변 API 검사 통과');
})().catch(e=>{console.error(e);process.exitCode=1;});
