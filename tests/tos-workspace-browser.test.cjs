// Browser regression with synthetic records and an in-memory folder.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
test('TOS report, placement integrity and document round trip',{timeout:120000},async t=>{
 const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
 const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.replace(/^\/ItemBloom\/?/,'')||'index.html';const file=path.resolve(root,name);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const browser=await chromium.launch({headless:true,...(fs.existsSync('/usr/bin/google-chrome')?{channel:'chrome'}:{})});t.after(()=>browser.close());
 const ctx=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:'+server.address().port+'/ItemBloom/');await page.waitForFunction(()=>document.body.classList.contains('home-mode'));
 await page.evaluate(async()=>{
const delay=t=>new Promise(r=>setTimeout(r,t))
async function until(fn,msg){
 for(let i=0;i<190;i++){if(fn()){return}await delay(40)}
 throw Error(msg)
}
const btn=(parent,txt)=>[...parent.querySelectorAll("button")].find(b=>b.textContent.trim()===txt)
const fill=(el,v)=>{el.value=v; for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}))}
 const row=name=>[...document.querySelectorAll('#ibRows .ibEntry')].find(x=>x.innerText.includes(name))
 $('newAssessment').click()
 await until(()=>!document.body.classList.contains('home-mode'),'TOS launch')
 const ok=(v,msg)=>{if(!v)throw Error(msg)}
 const page=n=>document.querySelector('#tosTools [data-screen="'+n+'"]').click()
 const modal=()=>document.querySelector('.tosDialog[open]')
 function addComp(text,days){
   $('tosAdd').click()
   fill(modal().querySelector('textarea'),text)
   fill(modal().querySelector('[name=days]'),days)
   ok(modal().querySelector('output').textContent.includes('of 20 items'),'live editor allocation')
   modal().querySelector('button[type=submit]').click()
 }
 ok(screen===4&&!state.draftMatrix,'blank report')
 page(0)
 fill($('subject'),'Programming');fill($('total'),'20')
 page(4)
 addComp('Explain the steps in developing a computer program',1)
 addComp('Write a program using conditional statements',3)
 ok(computeQuotas().rowTotals.join()==='5,15'&&computeQuotas().colTotals.join()==='8,4,4,2,1,1','live counts')
 page(2)
 ok(!state.draftMatrix,'pending')
 $('makeDraft').click()
 ok(result&&result.numbers.flat(2).length===20,'forced placement')
 const matrix=JSON.stringify(state.draftMatrix)
 page(4)
 await delay(180)
 const rail=$('deskNav'),menu=document.querySelector('.nav-top .deskBtn'),vp=$('previewViewport')
 const width=vp.clientWidth
 for(const [selector,dest] of [
  ['.tos-meta strong',0],['.exam-title',0],['#tosBody tr td:nth-child(4)',0],['#tosFoot td:nth-child(4)',0],
  ['#signatures',3],['#pSchool',3],['#tosBody .placement',2],['.levels th',2]]){
  document.querySelector('#printArea '+selector).click()
  ok(screen===dest,'direct edit '+selector)
  page(4)
 }
 document.querySelector('#tosBody .comptext').click()
 ok(modal(),'competency from paper')
 modal().close()
 ok($('numbering').closest('[data-page="2"]'),'numbering in placement')
 ok(matrix===JSON.stringify(state.draftMatrix),'no remapping from navigation')
 ok(rail.contains($('editorSave'))&&rail.contains($('printPDF'))&&rail.contains($('tosAdd')),'TOS commands')
 ok(rail.offsetWidth===230&&vp.clientHeight>=innerHeight*.85,'TOS height '+vp.clientHeight)
 menu.click()
 ok(vp.clientWidth>width,'TOS collapse')
 menu.click()
 $('fitSheet').click()
 ok($('fitStage').offsetHeight<=vp.clientHeight,'TOS fit')
 document.dispatchEvent(new KeyboardEvent('keydown',{key:'F11'}))
 ok(!rail.offsetWidth&&$('deskExit').offsetWidth,'focus')
 $('deskExit').click()
 ok(rail.offsetWidth,'leave focus')
 $('tosLock').click()
 page(2)
 ok($('makeDraft').disabled,'locked')
 page(4)
 $('tosLock').click()
 page(0)
 fill($('section'),'A');fill($('subject'),'Creative Technologies')
 page(4)
 $('tosBody').querySelector('.tosPencil').click()
 fill(modal().querySelector('textarea'),'Explain the steps in program development')
 modal().querySelector('button[type=submit]').click()
 ok(matrix===JSON.stringify(state.draftMatrix)&&result,'metadata preserved')
 $('tosNotes').click()
 fill(modal().querySelector('textarea'),'Teacher rationale')
 btn(modal(),'Save notes').click()
 ok(state.tosTeacherNotes==='Teacher rationale','teacher notes')
 $('tosBody').querySelector('.tosDelete').click()
 ok(!result&&state.placementReview&&$('printPDF').disabled,'structural review')
 $('undoAction').click()
 ok(result&&matrix===JSON.stringify(state.draftMatrix),'undo deletion')
 page(2)
 $('manualStart').click()
 ok(placementEditEnabled,'manual edit')
 $('rebalanceDraft').click()
 $('draftToggleEdit').click()
 ok(result,'balance')
 $('restoreMatrix').click()
 ok(result&&matrix===JSON.stringify(state.draftMatrix),'restore matrix')
 generate({placements:state.rows.map((r,i)=>({id:r.id,counts:state.draftMatrix[i]})),notes:['Suitability: teacher review']},'Imported')
 ok(state.draftNotes[0].includes('Suitability'),'AI import')
 page(4)
 preparePrintPortal()
 ok(!$('printPortal').querySelector('button'),'clean print')
 clearPrintPortal()
 await delay(150)
 page(0)
 fill($('tosTitle'),'Assessment 2')
 fill($('tosDate'),'2026-12-20')
 page(3)
 fill($('hdr-preparedName'),'Teacher A')
 page(4)
 ok($('pExam').textContent.includes('Assessment 2')&&matrix===JSON.stringify(state.draftMatrix)&&result,'title date signatures')
 $('tosBody').querySelector('.tosPencil').click()
 btn(modal(),'Duplicate').click()
 ok(state.rows.length===3&&new Set(state.rows.map(r=>r.id)).size===3,'duplicate')
 const first=state.rows[0].id
 $('tosBody').querySelector('.tosPencil').click()
 btn(modal(),'↓ Move down').click()
 ok(state.rows[1].id===first,'reorder')
 $('undoAction').click();$('undoAction').click()
 ok(result&&state.rows.length===2,'undo structure')
 $('tosBody').querySelector('.tosDelete').click()
 $('tosBody').querySelector('.tosDelete').click()
 ok(!$('tosBody').rows.length&&!result,'delete final competency')
 $('undoAction').click();$('undoAction').click()
 ok(result&&state.rows.length===2,'restore last row')
 page(2)
 fill($('aiPaste'),'{"placements":[],"notes":[]}')
 $('applyPaste').click()
 ok(matrix===JSON.stringify(state.draftMatrix)&&state.draftNotes[0].includes('Suitability'),'invalid JSON rejected')
 page(4)

 const disk=new Map();
 const dir={name:'Testing',async queryPermission(){return 'granted'},async *entries(){for(const [n,h] of disk)yield [n,h]},
  async getFileHandle(name,opts={}){
    if(!disk.has(name)&&!opts.create)throw new DOMException('missing','NotFoundError')
    if(!disk.has(name)){let body=''
     disk.set(name,{name,kind:'file',getFile:async()=>new File([body],name),createWritable:async()=>({write:async v=>body=v,close:async()=>{}})})
    }return disk.get(name)
  },removeEntry:async n=>disk.delete(n)}
 await attachFolder(dir)

 $('editorSave').click()
 await until(()=>!$('fileActionOverlay').classList.contains('hidden'),'TOS name')
 fill($('fileActionName'),'Grade 8 TOS');$('fileActionSubmit').click()
 await until(()=>diskBound,'TOS save '+$('message').textContent)
 await delay(100)
 const orig=state.assessmentId
 $('editorSaveAs').click();await until(()=>!$('fileActionOverlay').classList.contains('hidden'),'TOS Save As')
 fill($('fileActionName'),'TOS Copy');$('fileActionSubmit').click()
 await until(()=>orig!==state.assessmentId,'TOS independent id')
 await delay(100)
 $('undoAction').click()
 ok(state.assessmentId!==orig,'preserve copy identity')
 $('redoAction').click()
 await delay(100)
 document.querySelector('.brand').click()
 await until(()=>row('TOS Copy')&&row('Grade 8 TOS')&&document.body.classList.contains('home-mode'),'TOS copies on Home')
 ok(Number(getComputedStyle(row('Grade 8 TOS').querySelector('.ibName')).fontWeight)>=700,'bold file names')
 const cards=document.querySelectorAll('.ibModules section')
 let reconnects=0
 const readOriginal=readFolderHandle
 readFolderHandle=async()=>({...dir,queryPermission:async()=>'prompt',requestPermission:async()=>{reconnects++;return 'granted'}})
 folderHandle=null
 try{await restoreFolder()}finally{readFolderHandle=readOriginal}
 ok($('ibStorage').classList.contains('needsAccess'),'startup reconnect prompt')
 cards[1].querySelector('h2').click()
 await until(()=>reconnects===1&&!folderChoiceBusy&&!folderNeedsReconnect,'reconnect on module title')
 ok(!row('Grade 8 TOS'),'analysis title filters')
 cards[0].click()
 ok(row('Grade 8 TOS')&&!$('ibFileMenu').open,'TOS card filters')
 await openSavedAssessment(orig,true)
 ok(screen===4&&readOnly&&result&&JSON.stringify(state.draftMatrix)===matrix&&state.tosTeacherNotes==='Teacher rationale'&&!$('tosBody').querySelector('button'),'saved report reopens')
 ok(rail.contains($('switchEdit'))&&(innerWidth<=800||$('switchEdit').offsetWidth),'sidebar edit')
 $('switchEdit').click()
 ok($('tosBody').querySelector('button'),'edit reopened')
 document.querySelector('.brand').click()
 await until(()=>document.body.classList.contains('home-mode'),'back home')
 // Cross-workspace regression with a real IndexedDB save and a simulated TOS folder.
 const contents=async()=>Promise.all([...disk.values()].map(async h=>(await h.getFile()).text()))
 const before=JSON.stringify(await contents())
 const frame=()=>document.querySelector('#analysisWorkspace iframe')?.contentWindow
 const get=id=>frame()?.document.getElementById(id)
 $('uploadAnalysisCSV').click()
 await until(()=>get('openImport')&&!ItemBloomAnalysisUpdateState().loading,'analysis launch')
 frame().confirm=()=>true
 get('openImport').click()
 get('manualCorrectStart').click()
 fill(get('manualItems'),20)
 fill(get('manualExaminees'),10)
 fill(get('manualLabel'),'Integration')
 get('manualSetupForm').querySelector('[type=submit]').click()
 const count=j=>frame().document.querySelector('[aria-label="Number correct for question '+j+'"]')
 await until(()=>count(20),'manual entry')
 for(let j=1;j<=20;j++)fill(count(j),2)
 const scored=()=>get('liveScore')?.textContent.includes('20.00%')
 await until(scored,'automatic MPS')
 get('snapshotButton').click()
 const apply=()=>get('snapshotPicker')?.querySelector('.primary:enabled')
 await until(apply,'saved TOS picker')
 const select=get('snapshotPicker').querySelector('select')
 select.value=orig
 ok(select.value,'original TOS listed')
 apply().click()
 const linked=()=>get('snapshotLabel')?.textContent.includes('Grade 8 TOS')
 await until(linked,'snapshot loaded')
 const checkPlan=async()=>{
   get('planTab').click()
   await until(()=>get('livePaper').srcdoc.includes('Target Clientele'),'plan generated')
 }
 await checkPlan()
 await delay(280)
 const iaNav=get('deskNav'),paper=get('livePaper'),slider=frame().document.querySelector('[aria-label="Report zoom"]')
 ok(iaNav.contains(get('openReports'))&&iaNav.contains(get('saveDocument')),'analysis commands')
 ok(paper.clientHeight>=innerHeight*.85,'analysis height '+paper.clientHeight)
 for(const b of frame().document.querySelectorAll('.deskStatus button')){
   b.click();await delay(90)
   const rect=paper.contentDocument.querySelector('article.report').getBoundingClientRect()
   const delta=Math.abs(rect.x+rect.width/2-paper.clientWidth/2)
   ok(delta<=11,b.textContent+' centering '+delta)
 }
 const paperWidth=paper.clientWidth
 menu.click()
 ok(paper.clientWidth>paperWidth,'analysis collapse')
 menu.click()
 fill(slider,82)
 ok(slider.value==='82','analysis zoom')
 get('saveDocument').click()
 const dialog=()=>frame().document.querySelector('dialog[aria-label="Name Item Analysis"]')
 await until(dialog,'first save name')
 const name='Integration Analysis'
 fill(dialog().querySelector('input'),name)
 dialog().querySelector('[type=submit]').click()
 await until(()=>get('analysisDocumentName').textContent===name,'named analysis')
 document.querySelector('.brand').click()
 await until(()=>!frame()&&row(name),'saved analysis on Home')
 row(name).querySelector('.ibName').click()
 await until(()=>scored()&&linked(),'reopened score and snapshot')
 await until(()=>get('livePaper').srcdoc.includes('Target Clientele')&&frame().document.querySelector('[aria-label="Report zoom"]').value==='82','reopened plan and zoom')
 await checkPlan()
 ok(JSON.stringify(await contents())===before,'original TOS and copy byte-identical')
 });
 assert.deepEqual(errors,[]);
});
