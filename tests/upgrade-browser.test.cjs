// Set ITEMBLOOM_PILOT to a checkout of the Beta 14 rollback branch. Uses synthetic data only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const pilot=process.env.ITEMBLOOM_PILOT;
let root=pilot&&path.resolve(pilot);
async function returnHome(page){await page.locator('#homeNav').click();const dialog=page.locator('.leave-dialog:has(#analysisLeaveTitle)');await dialog.getByRole('button',{name:/Save/}).click();await page.locator('iframe[title="Item Analysis"]').waitFor({state:'detached'});}
test('Beta 14 to Beta 21 offline upgrade preserves a TOS and pooled analysis',{skip:!pilot,timeout:120000},async t=>{
 const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
 const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.replace(/^\/ItemBloom\/?/,'')||'index.html';const file=path.resolve(root,name);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const browser=await chromium.launch({headless:true,...(fs.existsSync('/usr/bin/google-chrome')?{channel:'chrome'}:{})});t.after(()=>browser.close());
 const ctx=await browser.newContext({serviceWorkers:'allow'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:'+server.address().port+'/ItemBloom/');await page.waitForFunction(()=>document.body.classList.contains('home-mode'));
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;localStorage.setItem('qa','unchanged')})
 const file=page.waitForEvent('download')
 const orig=await page.evaluate(()=>{state=freshAssessmentState();state.subject='Art';state.grade='GRADE 9';state.rows=[{id:'c1',week:'1',days:3,text:'Draw'},{id:'c2',week:'2',days:2,text:'Paint'}];freshDraft();downloadAssessment('Old');return state.draftMatrix})
 const old=JSON.parse(fs.readFileSync(await (await file).path()))
 await page.reload()
 assert.equal(old.total,50)
 await page.locator('#uploadAnalysisCSV').click();
 const frame=page.frameLocator('iframe[title="Item Analysis"]');
 
 await frame.locator('#manualCorrectStart').click();
 await frame.locator('#manualItems').fill('3');await frame.locator('#manualExaminees').fill('2');await frame.locator('#manualLabel').fill('Section acceptance');
 await frame.locator('#manualSetupForm button[type=submit]').click();await frame.locator('#analysisSections').fill('Sapphire');await frame.locator('#analysisSections').press('Tab');
 for(let j=1;j<=3;j++)await frame.getByLabel('Number correct for question '+j,{exact:true}).fill('2');
 await frame.locator('#addSection').click();let editor=frame.locator('dialog.ib-section-editor[open]');
 const drop=editor.locator('.ib-section-drop');
 for(const [filename,content] of [
  ['EvalBee.csv','Name,Q1,Q2,Q3\nLearner A,A,B,C'],
  ['ZipGrade.csv','First Name,Last Name,Stu1,PriKey1,Points1,Mark1,Stu2,PriKey2,Points2,Mark2,Stu3,PriKey3,Points3,Mark3\nA,Learner,A,A,1,1,B,B,1,1,C,C,1,1']
 ]){
  await drop.evaluate((node,[filename,content])=>{
   const transfer=new DataTransfer();
   transfer.items.add(new File([content],filename,{type:'text/csv'}));
   node.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
  },[filename,content]);
  await editor.locator('.subtle').filter({hasText:filename}).waitFor();
 }
 await editor.getByPlaceholder('Section name',{exact:true}).fill('Emerald');
 await editor.locator('.ib-section-setup input[type=number]').fill('4');await editor.getByRole('button',{name:'Create manual sheet',exact:true}).click();
 for(let j=1;j<=3;j++)await editor.getByLabel('Correct count item '+j,{exact:true}).fill(String(4-j));
 await editor.getByRole('button',{name:'Save section',exact:true}).click();await editor.waitFor({state:'detached'});
 assert.match(await frame.locator('#sectionPanel').innerText(),/Emerald/);
 await frame.locator('#tab-analysis').click();await frame.locator('#analysisView').waitFor({state:'visible'});assert.match(await frame.locator('#analysisSummary').innerText(),/50\.00%/);
 assert.match(await frame.locator('#statisticalDetails').innerText(),/Not Available/);
 await frame.locator('#tab-import').click();await frame.locator('#sectionPanel').getByRole('button',{name:'Edit',exact:true}).click();
 editor=frame.locator('dialog.ib-section-editor[open]');await editor.getByLabel('Correct count item 3',{exact:true}).fill('4');await editor.getByRole('button',{name:'Save section',exact:true}).click();await editor.waitFor({state:'detached'});
 await frame.locator('#sectionPanel').getByRole('button',{name:'Select all sections',exact:true}).click();
 await frame.locator('#tab-analysis').click();await frame.locator('#analysisView').waitFor({state:'visible'});
 // Primary: 6/6. Emerald: 9/12. Pooled: 15/18 = 83.33%.
 assert.match(await frame.locator('#analysisSummary').innerText(),/83\.33%/);assert.match(await frame.locator('#statisticalDetails').innerText(),/Sapphire \(2\).*Emerald \(4\)/);
 await returnHome(page);

 assert.deepEqual(errors,[])
 await page.addScriptTag({url:'item-analysis/workspace.js'})
 const read=()=>page.evaluate(async()=>{const w=ItemBloomWorkspace;return (await w.load((await w.list())[0].id)).snapshot})
 const saved=await read()
 root=path.resolve(__dirname,'..')
 await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update()})
 await page.waitForFunction(()=>document.getElementById('tosLock'),null,{timeout:12000})
 await ctx.setOffline(true);await page.reload()
 assert.equal(await page.evaluate(()=>localStorage.qa),'unchanged')
 await page.addScriptTag({url:'item-analysis/workspace.js'})
 assert.deepEqual(await read(),saved)
 assert.ok((await page.evaluate(()=>caches.keys())).some(key=>key.includes('beta21-rc1')))
 assert.deepEqual(await page.evaluate(o=>{loadAssessment(o,false,true);return [state.grade,state.subject,state.draftMatrix]},old),['GRADE 9','Art',orig])
 await page.reload()
 await page.locator('#ibRows [data-key^="workspace:"] .ibName').first().click()
 await frame.locator('#liveScore').filter({hasText:'83.33%'}).waitFor({state:'attached'})
 assert.deepEqual(errors,[])
});
