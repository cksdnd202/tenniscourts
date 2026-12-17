const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { PGlite } = require('@electric-sql/pglite');
function load(file, deps = {}, source) {
  const exports = {};
  const js = ts.transpileModule(source ?? fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  vm.runInNewContext(js, { exports, Date, Map, Set, console, require: n => {
    if (n === 'react/jsx-runtime') return require(n);
    assert.ok(n in deps, n); return deps[n];
  }});
  return exports;
}
const display = load('src/lib/bookingRuleDisplay.ts');
const styles = { detailDividerSectionStyle: {}, detailSectionTitle: '', detailSectionTitleStyle: {}, getBookingOpenLabelTextClass: () => '', getBookingOpenLabelTextColor: () => 'white' };
const booking = load('src/app/BookingRulesContent.tsx', {
  'next/link': { default: ({children}) => React.createElement('a', null, children) },
  '@/lib/courtPath': { getCourtDetailPath: () => '/test' },
  './styles': { formatTime: s => s ? s.slice(0,5) : '' },
  './detail/HorizontalScrollArea': { HorizontalScrollArea: ({children}) => React.createElement('div', null, children) },
  './detail/detailLayoutStyles': styles,
  '@/lib/bookingRuleDisplay': display,
});
const description = load('src/lib/courtPublicDescription.ts', { './normalizeCourtDescription': load('src/lib/normalizeCourtDescription.ts') });
const fees = load('src/app/detail/FutsalFeesTable.tsx', { '@/lib/bookingRuleDisplay': display, './detailLayoutStyles': styles });
const variants = load('src/lib/feePriceVariants.ts');
const base = { id: 'rule-a', is_active: true, eligibility: null, sort_order: 0, rule_type: null, label: null, target_condition: null };
assert.equal(booking.formatBookingRuleCardText(base), '예약 방법 확인 중');
assert.equal(booking.formatBookingRuleCardText({...base, rule_type:'lottery'}), '추첨 예약');
const adjusted = {...base, rule_type:'fixed_schedule', open_type:'day', open_day_of_month:1, open_time:'09:00', open_date_adjustment:'next_weekday'};
assert.match(booking.formatBookingRuleCardText(adjusted), /주말이면 다음 평일/, 'detail formatter retains adjustment');
assert.doesNotMatch(booking.formatBookingRuleCardText({...adjusted, open_date_adjustment:null}), /주말이면/, 'main card omits adjustment without changing stored rule');
assert.equal(booking.formatBookingRuleCardText({...base, rule_type:'lottery', lottery_desc:'온라인 추첨'}), '온라인 추첨');
const half = {...base, rule_type:'fixed_schedule', open_day_of_month:16, open_time:'00:00:00', open_offset:'다음달', usage_period_label:'1~15일 이용분'};
const court = { id:'court-a', sport_type:'futsal', court_booking_rules:[half] };
const expected = '16일 00:00, 다음달 예약 오픈 · 1~15일 이용분';
assert.equal(booking.formatBookingRuleCardText(half,true), expected);
assert.equal(booking.formatBookingRuleCardText(half), '16일 00:00, 다음달 예약 오픈');
for (const C of [booking.BookingRulesCompactContent, booking.BookingRulesDetailBlock]) {
  const h=renderToStaticMarkup(React.createElement(C,{court}));
  assert.ok(h.includes(expected)); assert.ok(h.includes('대상 미확인')); assert.ok(!h.includes('누구나'));
}
// Execute the actual map adapter, not a copy of its presentation rules.
const mapSource=ts.createSourceFile('map.tsx',fs.readFileSync('src/app/map-test/MapTestClient.tsx','utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const mapFn=mapSource.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='getCourtBookingDisplay');
// Compile the map adapter with the production formatter supplied as dependencies.
const mapCode=ts.transpileModule(mapFn.getText(mapSource).replace('function getCourtBookingDisplay','export function getCourtBookingDisplay'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const mapCtx={exports:{}, sortActiveRules:c=>c.court_booking_rules||[],getNextBookingRuleOpen:()=>null,getCourtUpcomingOpens:()=>[],formatBookingRuleEligibility:()=>'',...display,formatBookingRuleCardText:booking.formatBookingRuleCardText};
vm.runInNewContext(mapCode,mapCtx);
assert.equal(mapCtx.exports.getCourtBookingDisplay(court)[0].label,expected);
assert.equal(mapCtx.exports.getCourtBookingDisplay({...court,court_booking_rules:[base]})[0].label,'예약 방법 확인 중');
assert.equal(mapCtx.exports.getCourtBookingDisplay({...court,court_booking_rules:[]})[0].label,'예약 방법 확인 중');
assert.equal(description.getPublicCourtDescription({sport_type:'futsal',etc_desc:'비노출 보관 / 조사 근거',public_description:null}), '');
assert.equal(description.getPublicCourtDescription({sport_type:'futsal',etc_desc:'조사 원문',public_description:'확인된 이용 설명'}), '확인된 이용 설명');
assert.equal(description.getPublicCourtDescription({sport_type:'tennis',etc_desc:'기존 안내'}), '기존 안내');
const variant={court_type:'outdoor',period:'night',unit:'court',basis_hours:2,weekday_price:30000,weekend_price:null};
assert.equal(JSON.parse(JSON.stringify(variants.normalizeFeePriceVariants([variant])))[0].weekend_price,null);
assert.throws(()=>variants.normalizeFeePriceVariants([{...variant,weekday_price:-1}]),/정수/);
assert.throws(()=>variants.normalizeFeePriceVariants([{...variant,unit:'team'}]),/항목/);
assert.throws(()=>variants.normalizeFeePriceVariants([variant,variant]),/중복/);
assert.throws(()=>variants.normalizeFeePriceVariants([{...variant,weekday_price:null}]),/금액/);
assert.throws(()=>variants.normalizeFeePriceVariants([{...variant,basis_hours:0}]),/기준 시간/);
assert.equal(variants.normalizeFeePriceVariants([{...variant,unit:null,basis_hours:null}])[0].basis_hours,null);
const fee={id:'fee-a',booking_rule_id:'rule-a',is_free:false,price_basis_hours:2,outdoor_weekday_price:20000,outdoor_weekend_price:null,indoor_weekday_price:null,indoor_weekend_price:null,lighting_fee_separate:false};
let h=renderToStaticMarkup(React.createElement(fees.FutsalFeesTable,{court:{...court,court_booking_rule_fees:[fee]}}));
assert.ok(h.includes('시간대 미확인')); assert.ok(h.includes('단위 미확인')); assert.ok(h.includes('20,000원')); assert.ok(!h.includes('종일'));
h=renderToStaticMarkup(React.createElement(fees.FutsalFeesTable,{court:{...court,court_booking_rule_fees:[{...fee,price_variants:[variant,{...variant,unit:'person',period:'day',basis_hours:null,weekday_price:2000}]}]}}));
assert.ok(h.includes('야간'));assert.ok(h.includes('코트 1면'));assert.ok(h.includes('1인'));assert.ok(h.includes('기준 시간 미확인'));assert.ok(h.includes('30,000원'));assert.ok(!h.includes('20,000원'));
if (process.env.DISPLAY_PREVIEW_PATH) {
 const css=fs.readdirSync('.next/static/chunks').filter(x=>x.endsWith('.css')).map(x=>fs.readFileSync('.next/static/chunks/'+x,'utf8')).join('\n');
 const box=(title,body)=>`<section style="background:#191b1e;padding:24px;border-radius:16px;margin:20px 0"><h2 style="font-size:20px;margin-bottom:16px">${title}</h2>${body}</section>`;
 const card=renderToStaticMarkup(React.createElement(booking.BookingRulesCompactContent,{court}));
 const detail=renderToStaticMarkup(React.createElement(booking.BookingRulesDetailBlock,{court}));
 const unknown=renderToStaticMarkup(React.createElement(booking.BookingRulesDetailBlock,{court:{...court,court_booking_rules:[base]}}));
 fs.writeFileSync(process.env.DISPLAY_PREVIEW_PATH,`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>풋살 표시 개선 검증</title><style>${css}</style><body style="background:#090a0a;color:white;font-family:system-ui"><main style="max-width:940px;margin:auto;padding:32px"><h1 style="font-size:28px">풋살 표시 개선 검증</h1><p>검증용 예시 · 실제 공통 컴포넌트 출력 · 예시 요금은 DB에 저장하지 않음</p>${box('카드 예약 정보',card)}${box('지도 예약 표시 어댑터',mapCtx.exports.getCourtBookingDisplay(court)[0].label)}${box('상세페이지 예약 정보',detail)}${box('예약 대상·방법 미확인',unknown)}${box('요금: 야간 코트 대관 / 주간 개인 입장 예시',h)}<p>내부 조사 원문은 공개 설명으로 자동 사용하지 않음. 풋살장 비노출 유지.</p></main></body></html>`);
}
// Persist/reload the additive schema while proving original notes, fees and visibility survive.
(async()=>{
 // Exercise the real admin save/read API without writing production fixtures.
 let authorized=true;
 const tables={court_booking_rules:[{id:'rule-a',court_id:'court-a'}],court_booking_rule_fees:[],courtinfo:[{id:'court-a'}]};
 const from=table=>{
   let filters=[],op=null,values;
   const b={select(){return b},eq(k,v){filters.push(r=>r[k]===v);return b},in(k,vs){filters.push(r=>vs.includes(r[k]));return b},upsert(v){op='upsert';values=v;return b},delete(){op='delete';return b},update(v){op='update';values=v;return b},then(resolve,reject){
    try {
     let rows=tables[table].filter(r=>filters.every(f=>f(r)));
     if(op==='upsert')for(const v of values){let current=tables[table].find(r=>r.booking_rule_id===v.booking_rule_id);if(current)Object.assign(current,v);else tables[table].push({...v});}
     if(op==='delete')tables[table]=tables[table].filter(r=>!rows.includes(r));
     if(op==='update')rows.forEach(r=>Object.assign(r,values));
     return Promise.resolve({data:rows,error:null}).then(resolve,reject);
    }catch(e){return Promise.reject(e).then(resolve,reject)}
   }};return b;
 };
 const api=load('src/app/api/admin/courts/booking-rule-fees/route.ts',{
   'next/server':{NextResponse:{json:(body,opts={})=>({body,status:opts.status??200})}},
   '@/lib/adminAuth':{denyUnlessAdmin:async()=>authorized?null:{status:403}},
   '@/lib/supabaseAdmin':{getSupabaseAdmin:()=>({from})},
   '@/lib/homeCourtsCache.server':{invalidateHomeCourtsCache:()=>{}},
   '@/lib/feePriceVariants':variants,
 });
 const request=fees=>({json:async()=>({courtId:'court-a',fees})});
 const input={...fee,price_variants:[{...variant,unit:null,basis_hours:null}]};
 let response=await api.PUT(request([input]));assert.equal(response.status,200);assert.equal(tables.court_booking_rule_fees[0].price_variants[0].unit,null);assert.equal(tables.court_booking_rule_fees[0].price_variants[0].basis_hours,null);
 response=await api.GET({nextUrl:{searchParams:new URLSearchParams({courtId:'court-a'})}});assert.equal(response.body.fees[0].price_variants[0].period,'night');
 response=await api.PUT(request([fee]));assert.equal(response.status,200);assert.equal(tables.court_booking_rule_fees[0].price_variants[0].period,'night','Old clients must preserve new rows');
 const before=JSON.stringify(tables.court_booking_rule_fees);
 response=await api.PUT(request([{...fee,booking_rule_id:'another-court'}]));assert.notEqual(response.status,200);assert.equal(JSON.stringify(tables.court_booking_rule_fees),before);
 authorized=false;response=await api.PUT(request([{...input,is_free:true}]));assert.equal(response.status,403);assert.equal(JSON.stringify(tables.court_booking_rule_fees),before);authorized=true;
 response=await api.PUT(request([{...input,is_free:true}]));assert.equal(response.status,200);assert.equal(tables.court_booking_rule_fees[0].price_variants,null);
 const db=new PGlite();
 await db.exec("create table courtinfo(id text, etc_desc text, use_or_not boolean);create table court_booking_rule_fees(id text,price_basis_hours int,outdoor_weekday_price int);insert into courtinfo values('c','원본 조사 근거',false);insert into court_booking_rule_fees values('f',2,20000);");
 const file=fs.readdirSync('supabase/migrations').find(x=>x.endsWith('_futsal_display_details.sql'));
 await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
 await db.query('update court_booking_rule_fees set price_variants=$1::jsonb where id=$2',[JSON.stringify([variant]),'f']);
 const saved=(await db.query('select * from court_booking_rule_fees')).rows[0];assert.equal(saved.price_variants[0].period,'night');assert.equal(saved.outdoor_weekday_price,20000);
 const original=(await db.query('select * from courtinfo')).rows[0];assert.equal(original.etc_desc,'원본 조사 근거');assert.equal(original.public_description,null);assert.equal(original.use_or_not,false);
 await db.close();console.log('풋살 카드·지도·상세 표시 / 요금 검증 / 마이그레이션 보존 테스트 통과');
})().catch(e=>{console.error(e);process.exitCode=1});
