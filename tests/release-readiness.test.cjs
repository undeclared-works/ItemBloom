const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {deflateRawSync}=require('node:zlib');
const codec=require('../item-analysis/compression.js');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const scope='https://example.test/ItemBloom/';
function worker(clients=[]){
 const events={},cached=new Set(),removed=[];
 let activated=false;
 const self={registration:{scope,waiting:{state:'installed'}},location:new URL(scope),
   clients:{matchAll:async()=>clients,claim:async()=>{}},skipWaiting:async()=>{activated=true},
   addEventListener:(type,fn)=>events[type]=fn};
 const cache={addAll:async requests=>{
   for(const req of requests){
    const name=req.url.slice(scope.length)||'index.html';
    assert.ok(fs.statSync(path.join(root,name)).isFile(),name);
    assert.ok(!cached.has(req.url));cached.add(req.url);
   }
 },match:async p=>cached.has(new URL(p,scope).href)?p:null};
 const caches={open:async()=>cache,keys:async()=>['other-app','itembloom-tos-shell-old'],delete:async name=>removed.push(name)};
 vm.runInNewContext(read('sw.js'),{self,caches,URL,Request,Response,MessageChannel,crypto,setTimeout,clearTimeout});
 function fire(event,args={}){
  let result;const accept=p=>result=p;
  events[event]({...args,waitUntil:accept,respondWith:accept});return result;
 }
 return {fire,cached,removed,activated:()=>activated};
}
test('subpath install includes all scripts, styles and icons, keeps unrelated caches and ignores private files',async()=>{
 const {fire,cached,removed}=worker();
 await fire('install');await fire('activate');
 assert.deepEqual(removed,['itembloom-tos-shell-old']);
 for(const page of ['index.html','item-analysis/index.html']){
  assert.match(read(page),/beta\.21-rc\.1/);
  for(const [,file] of read(page).matchAll(/(?:src|href)="([^"]+\.(?:css|js|png|jpg))"/g))
   assert.ok(cached.has(new URL(file,scope+page).href),file);
 }
 for(const icon of JSON.parse(read('manifest.webmanifest')).icons)assert.ok(cached.has(new URL(icon.src,scope).href));
 const nav=file=>fire('fetch',{request:{method:'GET',mode:'navigate',url:scope+file}});
 assert.equal(await nav('?launch=1'),'./index.html');
 assert.equal(await nav('item-analysis/'),'./item-analysis/index.html');
 for(const file of ['tests/live-report.html','student.ibassessment.json','api/data'])assert.equal(nav(file),undefined);
});
test('a busy tab blocks a waiting update, then both tabs must complete the handshake',async()=>{
 let busy=true;
 const logs=[[],[]];
 const w=worker(logs.map((log,i)=>({id:i,url:scope,postMessage({type,token},ports){
  log.push(type);ports?.[0].postMessage({token,safe:!(i&&busy&&type==='IB_UPDATE_CHECK')});
 }})));
 const request=()=>w.fire('message',{data:{type:'IB_REQUEST_SAFE_UPDATE'}});
 await request();assert.equal(w.activated(),false);
 for(const log of logs)assert.equal(log.at(-1),'IB_UPDATE_ABORT');
 busy=false;await request();assert.equal(w.activated(),true);
 for(const log of logs)assert.deepEqual(log.slice(-4),['IB_UPDATE_QUERY','IB_UPDATE_PREPARE','IB_UPDATE_CHECK','IB_UPDATE_COMMIT']);
});
test('cross-window compressed data honors byte offsets, checksums and decompression limits',async()=>{
 const raw=Buffer.from(Array.from({length:5000},(_,i)=>'Learner '+i+' A B C').join('\n'));
 const bytes=vm.runInNewContext('Uint8Array.from([42,...input,43]).subarray(1,-1)',{input:deflateRawSync(raw)});
 const run=(max,crc)=>codec.inflate(bytes,'deflate-raw',codec.budget(),{expected:raw.length,max,crc});
 assert.deepEqual(Buffer.from(await run(raw.length,codec.crc32(raw))),raw);
 await assert.rejects(run(raw.length-1),{code:'IMPORT_RESOURCE_LIMIT'});
 await assert.rejects(run(raw.length,0),{code:'IMPORT_MALFORMED'});
});
