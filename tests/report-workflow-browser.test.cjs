const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
async function returnHome(page){await page.locator('#homeNav').click();const dialog=page.locator('.leave-dialog:has(#analysisLeaveTitle)');if(await dialog.isVisible())await dialog.getByRole('button',{name:/Save/}).click();await page.locator('iframe[title="Item Analysis"]').waitFor({state:'detached'});}
test('Adaptive reports, native exports and saved intervention draft',{timeout:120000},async t=>{
 const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
 const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.replace(/^\/ItemBloom\/?/,'')||'index.html';const file=path.resolve(root,name);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const userDataDir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'itembloom-defaults-'));
 const launchProfile=()=>chromium.launchPersistentContext(userDataDir,{headless:true,serviceWorkers:'block',...(fs.existsSync('/usr/bin/google-chrome')?{channel:'chrome'}:{})});
 let session;
 try{
  for(const saving of [true,false]){
   session=await launchProfile();
   const home=await session.newPage();
   await home.goto('http://127.0.0.1:'+server.address().port+'/ItemBloom/');
   await home.locator('#themeToggle').click();
   await home.locator('#themeSelect').selectOption(saving?'campus':'dark');
   if(!(await home.locator('#homeAnalysisSettings').isVisible()))await home.locator('#themeToggle').click();
   await home.locator('#homeAnalysisSettings').click();
   const settings=home.frameLocator('iframe[title="Item Analysis"]').locator('.ib-analysis-settings');
   const school=settings.getByLabel('School',{exact:true}),preset=settings.getByLabel('Statistical interpretation preset',{exact:true});
   await settings.waitFor();
   const analysisSteps=home.frameLocator('iframe[title="Item Analysis"]').locator('.tabs');
   const tos=await session.newPage();
   await tos.goto(home.url());await tos.locator('#newAssessment').click();
   const background=node=>getComputedStyle(node).backgroundColor;
   assert.equal(await analysisSteps.evaluate(background),await tos.locator('.stepbar').evaluate(background));
   assert.equal(await analysisSteps.locator('.tab.active').evaluate(background),await tos.locator('.step.active').evaluate(background));
   assert.equal(await analysisSteps.locator('.tab.active .step-no').evaluate(background),await tos.locator('.step.active .step-no').evaluate(background));
   if(saving){
    await school.fill('Persistent School');await preset.selectOption('deped-bea');
    await settings.getByRole('button',{name:'Save defaults'}).click();
    await settings.getByRole('status').filter({hasText:'Default settings saved locally'}).waitFor();
   }else{
    await settings.waitFor();assert.equal(await school.inputValue(),'Persistent School');assert.equal(await preset.inputValue(),'deped-bea');
   }
   await session.close();session=null;
  }
 }finally{if(session)await session.close();fs.rmSync(userDataDir,{recursive:true,force:true});}
 const browser=await chromium.launch({headless:true,...(fs.existsSync('/usr/bin/google-chrome')?{channel:'chrome'}:{})});t.after(()=>browser.close());
 const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:true}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:'+server.address().port+'/ItemBloom/');await page.locator('#themeToggle').click();await page.locator('#homeAnalysisSettings').click();const frame=page.frameLocator('iframe[title="Item Analysis"]');const defaults=frame.locator('dialog.ib-analysis-settings[open]');assert.equal(await defaults.getByLabel('Repeat table headings on succeeding pages',{exact:true}).isChecked(),false);await defaults.getByLabel('School',{exact:true}).fill('Shared Test School');assert.equal(await defaults.getByLabel('Statistical interpretation preset',{exact:true}).inputValue(),'isabela-bea');const prof=defaults.locator('details.ib-method-info:has(> summary[aria-label="About DepEd proficiency"])');await prof.locator('summary').click();assert.equal(await prof.evaluate(el=>el.open),true);await prof.getByText('Why this method or benchmark:',{exact:false}).filter({hasText:'Official BEA reporting terminology'}).waitFor();const expectedRef='https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3I__G04/0013I3C0411.px/';const actualRefs=await prof.locator('a[href]').evaluateAll(nodes=>nodes.map(n=>({href:n.getAttribute('href'),text:n.textContent,target:n.target,rel:n.rel})));assert.ok(actualRefs.some(x=>x.href===expectedRef&&x.text.includes('PSA OpenSTAT')&&x.target==='_blank'&&x.rel.includes('noopener')),JSON.stringify(actualRefs));assert.doesNotMatch(await prof.innerText(),/\[object HTMLAnchorElement\]/);const refLink=prof.locator('a[data-reference-url="'+expectedRef+'"]');await refLink.waitFor({state:'visible'});await ctx.route(expectedRef,route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Reference navigation test</title><p>Government reference test fixture</p>'}));const [referencePage]=await Promise.all([ctx.waitForEvent('page'),refLink.click()]);await referencePage.waitForURL(expectedRef);assert.equal(await referencePage.title(),'Reference navigation test');await referencePage.close();await ctx.unroute(expectedRef);await defaults.getByLabel('About recommended combined framework',{exact:true}).click();await defaults.getByText('Reconstruction — SDO Isabela',{exact:true}).click();await defaults.getByText('Basis: Combined difficulty/discrimination decision matrix (Slide 21)',{exact:true}).waitFor();const reconstruction=defaults.getByText('Reconstruction — SDO Isabela',{exact:true});assert.ok(await reconstruction.evaluate(node=>!!node.parentElement.querySelector('a[href][data-reference-url]')));await defaults.getByLabel('Default Remembering (%)',{exact:true}).fill('30');await defaults.getByLabel('Default Understanding (%)',{exact:true}).fill('30');await defaults.getByLabel('Item placement sequence',{exact:true}).selectOption('horizontal');await defaults.getByLabel('Prepared by — Name',{exact:true}).fill('A Teacher');await defaults.getByLabel('Prepared by — Position',{exact:true}).fill('Teacher III');await defaults.getByLabel('Checked by — Name',{exact:true}).fill('B Checker');await defaults.getByLabel('Recommending approval — Name',{exact:true}).fill('C Recommender');await defaults.getByLabel('Recommending approval — Position',{exact:true}).fill('Head Teacher III');await defaults.getByLabel('Approved by — Name',{exact:true}).fill('D Approver');await defaults.getByRole('button',{name:'Save defaults',exact:true}).click();await defaults.getByRole('status').filter({hasText:'Default settings saved locally'}).waitFor();await defaults.getByRole('button',{name:'Close',exact:true}).click();await returnHome(page);const tos=await page.evaluate(()=>freshAssessmentState());assert.equal(tos.header.school,'Shared Test School');assert.equal(tos.header.preparedName,'A Teacher');assert.equal(tos.header.recommendedName,'C Recommender');assert.equal(tos.header.recommendedRole,'Head Teacher III');assert.equal(tos.logoData,null);assert.deepEqual(tos.dist,[30,30,20,10,5,5]);assert.equal(tos.numbering,'horizontal');await page.evaluate(()=>{state.header.school='Last encoded school';state.dist=[10,10,20,20,20,20];saveOutputPreference();saveBloomPreference();});const fresh=await page.evaluate(()=>freshAssessmentState());assert.equal(fresh.header.school,'Shared Test School');assert.deepEqual(fresh.dist,[30,30,20,10,5,5]);assert.equal(fresh.subject,'');assert.equal(fresh.section,'');await page.route('**/assets/deped-seal.png',route=>route.abort());await page.locator('#uploadAnalysisCSV').click();
 assert.equal(await frame.locator('#manualCorrectStart').evaluate(button=>getComputedStyle(button).backgroundColor),'rgb(202, 230, 90)');
 await frame.locator('#manualCorrectStart').click();await frame.locator('#manualItems').fill('3');await frame.locator('#manualExaminees').fill('4');await frame.locator('#manualLabel').fill('Reporting acceptance');
 await frame.locator('#manualSetupForm button[type=submit]').click();await frame.locator('#analysisSections').fill('Sapphire');await frame.locator('#analysisSections').press('Tab');
 const run=frame.locator('#tab-analysis');
 assert.equal(await run.isEnabled(),false);
 for(let j=1;j<=3;j++)await frame.getByLabel('Number correct for question '+j,{exact:true}).fill(String(4-j));
 const lastCount=frame.getByLabel('Number correct for question 3',{exact:true});
 assert.equal(await run.isEnabled(),true);
 for(const value of ['5','1.5','']){
  await lastCount.fill(value);
  assert.equal(await run.isEnabled(),false);
 }
 await lastCount.fill('0');
 assert.equal(await run.isEnabled(),true);
 await run.click();
 await frame.locator('#openReports').waitFor({state:'visible'});
 await frame.locator('#tab-import').click();
 await lastCount.fill('1');
 await frame.locator('#editCompetencies').click();const profile=frame.locator('dialog[open]');await profile.getByRole('button',{name:'+ Add competency',exact:true}).click();await profile.getByPlaceholder('Learning competency',{exact:true}).fill('Apply a procedure.');await profile.getByPlaceholder('1-5, 12',{exact:true}).fill('1-3');await profile.getByRole('button',{name:'Save profile',exact:true}).click();
 await page.locator('#themeToggle').click();await page.locator('#homeAnalysisSettings').click();const local=frame.locator('dialog.ib-analysis-settings[open]');assert.equal(await local.getByLabel('Statistical interpretation preset',{exact:true}).inputValue(),'isabela-bea');assert.equal(await local.getByLabel('Repeat table headings on succeeding pages',{exact:true}).isChecked(),false);await local.getByLabel('Statistical interpretation preset',{exact:true}).selectOption('custom');await local.getByLabel('proficiency lower bound 1',{exact:true}).fill('60');await local.getByRole('button',{name:'Save settings',exact:true}).click();await local.getByRole('status').filter({hasText:'Settings saved.'}).waitFor();await local.getByRole('button',{name:'Close',exact:true}).click();await frame.locator('#tab-analysis').click();await frame.locator('#openReports').click();
 const dialog=frame.locator('dialog.ib-report-dialog[open]');await dialog.waitFor();assert.equal(await dialog.getByRole('slider',{name:'Report preview zoom'}).evaluate(slider=>getComputedStyle(slider).accentColor),'rgb(36, 121, 212)');assert.match(await dialog.innerText(),/Not Available/);
 await dialog.getByText('Intervention plan — edit suggested actions',{exact:true}).click();await dialog.locator('.ib-intervention-card summary').click();
 await dialog.getByLabel('Activity — Apply a procedure.',{exact:true}).fill('Teacher-verified guided practice.');await dialog.getByRole('button',{name:'Save report settings',exact:true}).click();await dialog.getByRole('status').filter({hasText:'saved in the assessment workspace'}).waitFor();
 const preview=frame.frameLocator('iframe[title="Printable report preview"]');const printable=await preview.locator('body').innerText();assert.match(printable,/Teacher-verified guided practice/);assert.match(printable,/Republic of the Philippines/);assert.match(printable,/Shared Test School/);assert.match(printable,/Custom teacher-defined ranges/);assert.match(printable,/Proficiency \(response %\)/);assert.match(printable,/C Recommender/);assert.match(printable,/Head Teacher III/);assert.doesNotMatch(printable,/Not Available|KR-20|Population standard deviation|Notes and interpretation|ItemBloom · statistical methodology/);const logo=preview.locator('img.school-logo').first();await logo.waitFor({state:'visible'});let logoReady=false;for(let i=0;i<8&&!logoReady;i++){try{logoReady=await logo.evaluate(img=>img.complete&&img.naturalWidth>0&&img.src.startsWith('data:image/png;base64,'));}catch(error){if(!/execution context was destroyed|frame was detached/i.test(error.message))throw error;}if(!logoReady)await page.waitForTimeout(100);}assert.ok(logoReady,'Preview logo should finish loading after the report refresh.');assert.equal(await preview.locator('table.signatures').first().locator('tr').count(),1);assert.equal(await preview.locator('table.signatures').first().locator('td').count(),4);
 await page.locator('#themeToggle').click();await page.locator('#homeAnalysisSettings').click();
 await local.getByLabel('School',{exact:true}).fill('Saved Preview School');
 await local.getByRole('button',{name:'Save settings',exact:true}).click();
 await preview.locator('body').filter({hasText:'Saved Preview School'}).waitFor();
 await local.getByLabel('School',{exact:true}).fill('Shared Test School');
 await local.getByRole('button',{name:'Close',exact:true}).click();
 await preview.locator('body').filter({hasText:'Shared Test School'}).waitFor();

 fs.mkdirSync(path.join(root,'report-test-output'),{recursive:true});const markup=await preview.locator('html').evaluate(node=>'<!doctype html>'+node.outerHTML);const printPage=await ctx.newPage();await printPage.setContent(markup,{waitUntil:'load'});await printPage.pdf({path:path.join(root,'report-test-output','report.pdf'),preferCSSPageSize:true,displayHeaderFooter:false});await printPage.evaluate(()=>{const signatureArticle=document.querySelector('table.signatures')?.closest('article');document.querySelectorAll('article').forEach(n=>{if(n!==signatureArticle)n.remove();});const row=document.querySelector('table.signatures');if(!row)throw Error('Signature block missing from report output.');const spacer=document.createElement('div');spacer.style.height='420px';row.before(spacer);});await printPage.pdf({path:path.join(root,'report-test-output','pagination.pdf'),preferCSSPageSize:true,displayHeaderFooter:false});// Exercise real report generation with individual data and both pagination modes.
 const testArtifacts=await frame.locator('body').evaluate(()=>{
  const p=globalThis.ItemBloomParser,r=globalThis.ItemBloomReports,o=globalThis.ItemBloomOffice,n=4,k=3;
  const data={itemCount:k,examineeCount:n,filename:'Reliability test',entryMode:'full',learners:[['A','A','A'],['A','B','A'],['A','A','B'],['B','B','B']].map(answers=>({answers}))},key=[['A'],['A'],['A']],points=[2,1,3],a=p.score(data,key,points,70,['any','any','any'],[4,4,4],27,{profile:{preset:'isabela-bea'}}),snapshot={data,key,points,sectionsText:'Test'};
  const bundle=r.build(a,snapshot,{repeatTableHeadings:false},['reliability']),on=r.build(a,snapshot,{repeatTableHeadings:true},['reliability']);
  const long={...bundle,reports:[{id:'items',title:'Pagination test',parts:[{title:'Rows',paragraphs:[],table:{headers:['Unique heading marker','Data'],rows:Array.from({length:140},(_,i)=>['ROW-'+(i+1),'Test evidence'])}}],notes:[],legends:[]}]};
  return {docx:Array.from(o.docx(bundle)),xlsx:Array.from(o.xlsx(bundle)),reliability:r.html(bundle,{landscape:true}),off:r.html(long,{landscape:true}),on:r.html({...long,meta:{...long.meta,repeatTableHeadings:true}},{landscape:true}),wordOn:Array.from(o.docx(on)),longPreview:r.html(long,{landscape:true,preview:true})};
 });
 await printPage.setContent(testArtifacts.longPreview,{waitUntil:'load'});
 const pageLayout=await printPage.locator('article.report').evaluateAll(pages=>pages.map(page=>({
  schoolHeader:!!page.querySelector('header'),printPage:getComputedStyle(page).page,
  top:parseFloat(getComputedStyle(page).paddingTop),rows:page.querySelectorAll('table:not(.meta-six) tbody tr').length,
 })));
 assert.ok(pageLayout.length>1);
 assert.equal(pageLayout.reduce((sum,page)=>sum+page.rows,0),140);
 assert.equal(pageLayout[0].schoolHeader,true);
 assert.equal(pageLayout[0].printPage,'school-header');
 assert.ok(Math.abs(pageLayout[0].top-28.8)<0.1);
 for(const page of pageLayout.slice(1)){
  assert.equal(page.schoolHeader,false);
  assert.equal(page.printPage,'no-header');
  assert.equal(page.top,120);
 }
 for(const [name,bytes] of [['reliability.docx',testArtifacts.docx],['reliability.xlsx',testArtifacts.xlsx],['repeat-on.docx',testArtifacts.wordOn]])fs.writeFileSync(path.join(root,'report-test-output',name),Buffer.from(bytes));
 for(const [name,html] of [['reliability.pdf',testArtifacts.reliability],['headings-off.pdf',testArtifacts.off],['headings-on.pdf',testArtifacts.on]]){await printPage.setContent(html,{waitUntil:'load'});await printPage.pdf({path:path.join(root,'report-test-output',name),preferCSSPageSize:true,displayHeaderFooter:false});}await printPage.close();
 for(const [name,ext] of [['Download Word (.docx)','docx'],['Download Excel (.xlsx)','xlsx']]){const dl=page.waitForEvent('download');await dialog.getByRole('button',{name,exact:true}).click();await(await dl).saveAs(path.join(root,'report-test-output','report.'+ext));}
 await dialog.getByRole('button',{name:'Close',exact:true}).click();await returnHome(page);
 const card=page.locator('#analysisWorkspaceList [data-analysis-id]').first();await card.waitFor();await card.dblclick();await frame.locator('#tab-import').click();await frame.locator('#tab-analysis').click();await frame.locator('#openReports').click();await frame.locator('dialog.ib-report-dialog[open]').waitFor();assert.match(await preview.locator('body').innerText(),/Teacher-verified guided practice/);
 await dialog.getByRole('button',{name:'Close',exact:true}).click();
 await frame.locator('#tab-import').click();
 await page.evaluate(()=>{
  const tos={id:'report-fixture-tos',title:'Linked reporting assessment',total:3,subject:'Creative Technologies',rows:[{id:'c1',text:'Apply a procedure.'}],itemNumbers:[[[1,2,3],[],[],[],[],[]]],reportHeaderVersion:2};
  window.ItemBloomListAssessments=()=>[tos];
  window.ItemBloomReadAssessment=async id=>id===tos.id?tos:null;
 });
 await frame.locator('#refreshTOSLinks').click();
 await frame.locator('#linkedAssessment').selectOption('report-fixture-tos');
 await frame.getByText(/Connected to Linked reporting assessment/).waitFor();
 await page.locator('#themeToggle').click();
 await page.locator('#homeAnalysisSettings').click();
 const preset=local.getByLabel('Statistical interpretation preset',{exact:true});
 assert.equal(await preset.inputValue(),'custom');
 await preset.selectOption('isabela-bea');
 await local.getByLabel('Subject',{exact:true}).fill('Local subject override');
 await local.getByRole('button',{name:'Save settings',exact:true}).click();
 await local.getByRole('status').filter({hasText:'Settings saved.'}).waitFor();
 await local.getByRole('button',{name:'Close',exact:true}).click();
 await returnHome(page);
 await card.dblclick();
 await frame.locator('#linkedAssessment').locator('option[value="report-fixture-tos"]').waitFor({state:'attached'});
 await page.locator('#themeToggle').click();
 await page.locator('#homeAnalysisSettings').click();
 assert.equal(await preset.inputValue(),'isabela-bea');
 assert.equal(await local.getByLabel('Subject',{exact:true}).inputValue(),'Local subject override');
 assert.deepEqual(errors,[]);
});
