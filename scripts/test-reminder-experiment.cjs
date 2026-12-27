const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36';
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile Safari/604.1';
function runtime({ua=android,width=390,app=false,query='',domain=true,key=true,marker=false,mode='production',host='courtskorea.com'}={}) {
  const events=[], reads=[], cache=new Map(), callbacks=new Set(), listeners=new Map(), observers=new Set();
  let flag;
  const location={pathname:'/courts/example',search:query,hostname:host,origin:`https://${host}`,href:'',replace: value => {location.href=value;}};
  const document={body:{style:{overflow:''}},documentElement:{dataset:{courtsKoreaApp:marker?'true':undefined}}};
  const window={location,innerWidth:width,navigator:{userAgent:ua},addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
  const sdk={getFeatureFlag:(_key,options)=>{reads.push(options?.send_event === false?'peek':'exposure');return flag;},onFeatureFlags:fn=>{callbacks.add(fn);return()=>callbacks.delete(fn);}};
  const allowed=()=>mode==='production' && domain && !app && document.documentElement.dataset.courtsKoreaApp!=='true' && !location.search.includes('app=1');
  const analytics={promotionAnalyticsAllowed:allowed,trackAppPromotion:async(...args)=>{if(allowed()) events.push(args);}};
  const mocks={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'next/navigation':{usePathname:()=>location.pathname},'posthog-js':sdk,'@/lib/appPromotionAnalytics':analytics,'@/lib/posthogClient':{isAppWebView:()=>app},'next/image':props=>React.createElement('img',props),'../AppPromotionImpression':{AppPromotionImpression:({children})=>children},'../AppLaunchButton':{AppLaunchButton:props=>React.createElement('a',{'data-original-launch':true,...props},'앱에서 열기')}};
  function load(file) {
    file=path.resolve(file); if(cache.has(file))return cache.get(file);
    const exports={}; cache.set(file,exports);
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,{exports,require:name=>{
      if(name in mocks)return mocks[name];
      if(name.endsWith('.css'))return {__esModule:true,default:new Proxy({},{get:(_,key)=>key})};
      const base=name.startsWith('@/')?path.resolve('src',name.slice(2)):path.resolve(path.dirname(file),name);
      return load(fs.existsSync(base+'.tsx')?base+'.tsx':base+'.ts');
    },HTMLElement:class{},window,document,location,navigator:window.navigator,URL,URLSearchParams,process:{env:{NODE_ENV:mode,NEXT_PUBLIC_POSTHOG_KEY:key?'test':undefined}},MutationObserver:class{constructor(fn){this.fn=fn;observers.add(fn);}observe(){}disconnect(){observers.delete(this.fn);}}});
    return exports;
  }
  return {load,events,reads,location,window,document,listeners,observers,setFlag:value=>{flag=value;for(const fn of callbacks)fn();}};
}
async function render(env,eligible=true) {
  const c=env.load('src/app/detail/ReminderExperiment.tsx');
  const {AppReminderCard}=env.load('src/app/detail/AppReminderCard.tsx');
  let root;
  await act(async()=>{root=create(React.createElement(c.ReminderExperiment,{eligible},React.createElement(AppReminderCard),React.createElement(c.ReminderBookingActions,null,React.createElement('a',{href:'https://booking.example'},'예약하러가기'))));});
  return {root,c};
}
(async()=>{
  const pure=runtime().load('src/lib/reminderExperiment.ts');
  for(const width of [360,390,412,844])assert.equal(pure.isReminderPhoneBrowser(android,width,false),true);
  for(const ua of ['Desktop Chrome','Mozilla Android Tablet','Mozilla iPad',android+' CourtsKoreaApp'])assert.equal(pure.isReminderPhoneBrowser(ua,390,false),false);
  assert.equal(pure.isReminderPhoneBrowser(iphone,390,false),true);
  assert.equal(pure.isReminderPhoneBrowser(android,390,true),false);
  for(const value of [undefined,false,true,'unknown'])assert.equal(pure.reminderVariant(value),null);
  for(const host of ['localhost','127.0.0.1','[::1]','192.168.1.30','10.0.0.5','172.20.1.2']) {
    assert.equal(pure.isLocalReminderPreview('development',host,false),true);
    assert.equal(pure.isLocalReminderPreview('production',host,false),false);
    assert.equal(pure.isLocalReminderPreview('development',host,true),false);
  }
  for(const host of ['courtskorea.com','preview.vercel.app','127.0.0.1.evil.example','172.32.0.1','8.8.8.8'])assert.equal(pure.isLocalReminderPreview('development',host,false),false);
  for(const value of ['control','test']) {
    const env=runtime({mode:'development',host:'127.0.0.1',domain:false,key:false,ua:'Desktop Chrome',query:'?keep=1&reminderPreview='+value});
    const {root}=await render(env);
    assert.equal(root.root.findAllByProps({'aria-label':'상세페이지 A/B 미리보기'}).length,1);
    assert.equal(root.root.findAllByProps({'data-reminder-experiment-actions':'test'}).length,value==='test'?1:0);
    const selector=root.root.findByProps({'aria-label':'상세페이지 A/B 미리보기'});
    assert.ok(selector.findAllByType('a').some(a=>a.props.href.includes('keep=1&reminderPreview=test')));
    const click=value==='test' ? root.root.findByProps({'data-reminder-popup-trigger':'true'}) : root.root.findAllByType('a').find(a=>typeof a.props.onClick==='function');
    let prevented=false;await act(async()=>click.props.onClick({preventDefault:()=>{prevented=true;}}));
    if(value==='control')assert.equal(prevented,true);
    else {
      assert.equal(root.root.findAllByType('dialog').length,1);
      assert.ok(root.root.findAllByType('img').some(n=>n.props.src==='/images/app-launch/app-preview.png'));
      const download=root.root.findAllByType('a').find(n=>n.children.includes('앱 다운로드'));
      assert.equal(new URL(download.props.href).hostname,'play.google.com');
      let blocked=false;await act(async()=>download.props.onClick({preventDefault:()=>{blocked=true;}}));
      assert.equal(blocked,false,'Preview download keeps its real Play link without analytics');
      await act(async()=>root.root.findByProps({'aria-label':'예약 알림 안내 닫기'}).props.onClick());
      assert.equal(root.root.findAllByType('dialog').length,0);
      assert.equal(env.document.body.style.overflow,'');
    }
    assert.equal(env.events.length,0);assert.equal(env.reads.length,0);
    assert.equal(env.location.href,'','Preview must not open an app or store');
    await act(async()=>{env.window.innerWidth=1200;env.listeners.get('resize')();});
    assert.equal(root.root.findAllByProps({'data-reminder-experiment-actions':'test'}).length,value==='test'?1:0);
    await act(async()=>root.unmount());
  }
  for(const options of [{app:true},{marker:true},{query:'?app=1&reminderPreview=test'},{host:'courtskorea.com'},{mode:'production'}]) {
    const env=runtime({mode:'development',host:'localhost',domain:false,key:false,query:'?reminderPreview=test',...options});
    const {root}=await render(env);
    assert.equal(root.root.findAllByProps({'aria-label':'상세페이지 A/B 미리보기'}).length,0);
    assert.equal(root.root.findAllByProps({'data-reminder-experiment-actions':'test'}).length,0);
    assert.equal(env.events.length,0);assert.equal(env.reads.length,0);
    await act(async()=>root.unmount());
  }
  for(const options of [{app:true},{marker:true},{query:'?app=1'},{domain:false}]){
    const env=runtime(options); const {root}=await render(env);
    await act(async()=>env.setFlag('test'));
    assert.equal(root.root.findAllByProps({'data-reminder-experiment-actions':'test'}).length,0);
    assert.equal(env.reads.filter(x=>x==='exposure').length,0);
    await act(async()=>root.unmount());
  }
  for (const options of [{},{key:false},{ua:iphone},{ua:'Desktop Chrome',width:1440}]) {
    const env=runtime(options); const {root}=await render(env);
    for (const flag of [undefined,false,'control','test']) {
      await act(async()=>env.setFlag(flag));
      assert.equal(root.root.findAllByProps({'data-reminder-experiment-actions':'test'}).length,1);
      assert.equal(root.root.findAllByProps({'aria-label':'앱 예약 오픈 알림 안내'}).length,0);
      assert.equal(env.reads.length,0,'Permanent B must never record exposure to the ended experiment');
    }
    const button=root.root.findByProps({'data-reminder-popup-trigger':'true'});
    await act(async()=>button.props.onClick());
    if(options.ua===iphone || options.ua==='Desktop Chrome') assert.equal(root.root.findAllByType('dialog').length,1);
    else assert.ok(env.location.href.startsWith('intent:///courts/example#Intent;'));
    await act(async()=>root.unmount());
  }
  const local=runtime({mode:'development',host:'localhost',domain:false,key:false,ua:'Desktop Chrome'});
  const localPage=await render(local);
  assert.equal(localPage.root.root.findAllByProps({'data-reminder-experiment-actions':'test'}).length,1,'Local default is B without a query parameter');
  await act(async()=>localPage.root.unmount());
  const off=runtime(); const excluded=await render(off,false);await act(async()=>off.setFlag('test'));assert.equal(off.reads.length,0);await act(async()=>excluded.root.unmount());
  for(const ua of [android,iphone]){
    const env=runtime({ua}); const {ReminderStoreRedirect}=env.load('src/app/app-download/ReminderStoreRedirect.tsx');let root;
    await act(async()=>{root=create(React.createElement(React.StrictMode,null,React.createElement(ReminderStoreRedirect,{path:'/courts/example',variant:'test'})));});
    assert.equal(env.events.length,1,'StrictMode must not double-count store handoff');
    if(ua===android){assert.equal(env.events[0][0],'app_handoff_store_clicked');assert.equal(env.events[0][2].action,'store_open');}
    assert.equal(new URL(env.location.href).hostname,'play.google.com');
    await act(async()=>root.unmount());
  }
  for (const app of [false,true]) {
    const env=runtime({app});
    const {ReminderAppFallback}=env.load('src/app/app-download/ReminderAppFallback.tsx'); let root;
    await act(async()=>{root=create(React.createElement(React.StrictMode,null,React.createElement(ReminderAppFallback,{path:'/courts/example'})));});
    assert.equal(root.root.findAllByType('dialog').length,app?0:1);
    assert.equal(env.events.length,app?0:1,'Fallback popup must be deduplicated and app-excluded');
    if(!app) {
      const download=root.root.findAllByType('a').find(n=>n.children.includes('앱 다운로드'));
      await act(async()=>download.props.onClick({preventDefault:()=>{}}));
      assert.equal(env.events[1][0],'app_handoff_store_clicked');
      assert.equal(env.events[1][2].facility_path,'/courts/example');
      assert.equal(new URL(env.location.href).hostname,'play.google.com');
    } else assert.equal(env.location.href,'/courts/example');
    await act(async()=>root.unmount());
  }
  console.log('PASS: phone/tablet/desktop/app guards, missing/disabled flags, A/B surfaces, exposure deduplication, CTA vs store events, safe fallback and StrictMode redirect.');
})().catch(e=>{console.error(e);process.exitCode=1;});
