const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const rows = Array.from({length:1002}, (_,i)=>({slug:`futsal-${i}`,sport_type:'futsal',use_or_not:i!==1001,updated_at:null}));
rows.push({slug:'hidden-tennis',sport_type:'tennis',use_or_not:false,updated_at:null});
const queried=[];
const supabase={from:()=>{
 let data=rows;
 const q={select:()=>q,in:(key,values)=>{assert(values.includes('futsal'));data=data.filter(r=>values.includes(r[key]));return q;},eq:(key,value)=>{queried.push([key,value]);data=data.filter(r=>r[key]===value);return q;},order:()=>q,range:async(a,b)=>({data:data.slice(a,b+1),error:null})};return q;
}};
const compiled={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/app/sitemap.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:compiled,console,Set,Date,require:name=>({
 '@/lib/supabase':{supabase},'@/lib/slugRedirect':{removeMonthlySlugToken:s=>s},'@/lib/blog/repository':{listPublicPosts:async()=>[]},'@/lib/blog/types':{BLOG_SPORTS:[],blogPath:s=>s}
}[name])});
(async()=>{
 const result=await compiled.default();
 assert(result.some(r=>r.url==='https://courtskorea.com/futsal'));
 assert.equal(result.filter(r=>r.url.includes('/courts/futsal-')).length,1001,'paginate all public futsal facilities');
 assert(!result.some(r=>/futsal-1001$|hidden-tennis$/.test(r.url)),'never expose unpublished facilities, including preview candidates');
 assert(queried.some(([key,value])=>key==='use_or_not'&&value===true));
 console.log('PASS: futsal list/details, 1000-row pagination, unpublished facility exclusion');
})().catch(error=>{console.error(error);process.exitCode=1;});
