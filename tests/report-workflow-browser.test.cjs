const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
test('Adaptive reports, native exports and saved intervention draft',{timeout:120000},async t=>{
 const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
 const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.replace(/^\/ItemBloom\/?/,'')||'index.html';const file=path.resolve(root,name);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const browser=await chromium.launch({headless:true,...(fs.existsSync('/usr/bin/google-chrome')?{channel:'chrome'}:{})});t.after(()=>browser.close());
 const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:true}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:'+server.address().port+'/ItemBloom/');await page.locator('#uploadAnalysisCSV').click();const frame=page.frameLocator('iframe[title="ItemBloom Item Analysis"]');
 await frame.locator('#manualCorrectStart').click();await frame.locator('#manualItems').fill('3');await frame.locator('#manualExaminees').fill('4');await frame.locator('#manualLabel').fill('Reporting acceptance');
 await frame.locator('#manualSetupForm button[type=submit]').click();await frame.locator('#analysisSections').fill('Sapphire');await frame.locator('#analysisSections').press('Tab');
 for(let j=1;j<=3;j++)await frame.getByLabel('Number correct for question '+j,{exact:true}).fill(String(4-j));
 await frame.locator('#editCompetencies').click();const profile=frame.locator('dialog[open]');await profile.getByRole('button',{name:'+ Add competency',exact:true}).click();await profile.getByPlaceholder('Learning competency',{exact:true}).fill('Apply a procedure.');await profile.getByPlaceholder('1-5, 12',{exact:true}).fill('1-3');await profile.getByRole('button',{name:'Save profile',exact:true}).click();
 await frame.locator('#analyzeButton').click();await frame.locator('#openReports').click();
 const dialog=frame.locator('dialog.ib-report-dialog[open]');await dialog.waitFor();assert.match(await dialog.innerText(),/Not Available/);
 await dialog.getByText('Intervention plan — edit suggested actions',{exact:true}).click();await dialog.locator('.ib-intervention-card summary').click();
 await dialog.getByLabel('Activity — Apply a procedure.',{exact:true}).fill('Teacher-verified guided practice.');await dialog.getByRole('button',{name:'Save report settings',exact:true}).click();await dialog.getByRole('status').filter({hasText:'saved in the assessment workspace'}).waitFor();
 const preview=frame.frameLocator('iframe[title="Printable report preview"]');const printable=await preview.locator('body').innerText();assert.match(printable,/Teacher-verified guided practice/);assert.doesNotMatch(printable,/Not Available|KR-20|Population standard deviation/);
 fs.mkdirSync(path.join(root,'report-test-output'),{recursive:true});
 for(const [name,ext] of [['Download Word (.docx)','docx'],['Download Excel (.xlsx)','xlsx']]){const dl=page.waitForEvent('download');await dialog.getByRole('button',{name,exact:true}).click();await(await dl).saveAs(path.join(root,'report-test-output','report.'+ext));}
 await dialog.getByRole('button',{name:'Close',exact:true}).click();await page.getByRole('button',{name:'Close Item Analysis workspace',exact:true}).click();
 const card=page.locator('#analysisWorkspaceList [data-analysis-id]').first();await card.waitFor();await card.dblclick();await frame.locator('#tab-import').click();await frame.locator('#analyzeButton').click();await frame.locator('#openReports').click();await frame.locator('dialog.ib-report-dialog[open]').waitFor();assert.match(await preview.locator('body').innerText(),/Teacher-verified guided practice/);assert.deepEqual(errors,[]);
});
