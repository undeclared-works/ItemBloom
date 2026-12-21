/* Beta 15. Keep the existing folder, draft, extraction and workspace adapters. */
(()=>{
 'use strict';
 const docs=window.ItemBloomDocuments;
 const home=document.querySelector('.home-screen');
 const shell=document.createElement('div');
 shell.id='ibHome';
 const art=analysis=>`<svg aria-hidden="true" viewBox="0 0 150 125" class="ibArt">
  <path fill="currentColor" opacity=".11" d="M25 21Q107 -15 135 44T75 119T25 21"/>
  <g transform="rotate(${analysis?9:-9} 78 60)">
  <rect x="29" y="16" width="90" height="93" rx="8" fill="currentColor" opacity=".14"/>
  <rect x="29" y="11" width="90" height="93" rx="8" fill="white" stroke="currentColor" stroke-opacity=".25"/>
  <path d="M42 25h43M42 33h28" stroke="#b6c7cf" stroke-width="4" stroke-linecap="round"/>
  ${analysis?'<path d="M49 86V67M66 86V57M83 86V45M100 86V39" stroke="#3887ee" stroke-width="11"/><path d="M66 86V57" stroke="#0eb59d" stroke-width="11"/>':
  '<rect x="41" y="43" width="66" height="48" fill="#afe5bd"/><path d="M41 49h66" stroke="#49bd94" stroke-width="12"/><path d="M41 73h66" stroke="#ffe180" stroke-width="12"/><path d="M63 43v48M85 43v48M41 55h66M41 67h66M41 79h66" stroke="white" stroke-width="3"/>'}
  </g>
  <path fill="#61b534" d="M40 110Q10 105 9 79Q36 80 40 110M40 110Q45 82 66 90Q62 105 40 110"/>
  ${analysis?'<path d="M119 94l20 20" stroke="#eb9217" stroke-width="11" stroke-linecap="round"/><circle cx="105" cy="80" r="22" fill="#edfaff" fill-opacity=".72" stroke="#ffbd24" stroke-width="8"/>':
  '<g transform="rotate(27 115 80)"><rect x="109" y="32" width="13" height="72" rx="3" fill="#ffb71d"/><path d="M109 104l6 13 7-13" fill="#915533"/><rect x="109" y="33" width="13" height="10" rx="3" fill="#fa7975"/></g>'}
 </svg>`;
 shell.innerHTML=`
 <div class="ibModules">
  <section><h2>Table of Specifications</h2><p>Plan how test items cover each competency.</p>
   <div id="tosLaunch"><button id="openTos" title="Open Table of Specifications" aria-label="Open Table of Specifications"><svg aria-hidden="true" width="22" height="20" viewBox="0 0 24 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M2 18V4h7l2 3h9v3M2 18l4-8h17l-4 8z"/></svg></button></div>${art(false)}</section>
  <section><h2>Item Analysis</h2><p>Review results and plan interventions.</p>
   <div id="tiaLaunch"><button id="openAnalysis" title="Open Item Analysis" aria-label="Open Item Analysis"><svg aria-hidden="true" width="22" height="20" viewBox="0 0 24 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M2 18V4h7l2 3h9v3M2 18l4-8h17l-4 8z"/></svg></button></div>${art(true)}</section>
  <div class="upcoming"><span aria-hidden="true">✎</span> Test Paper Construction <small>Coming soon</small></div>
  <div class="upcoming"><span aria-hidden="true">▤</span> Strategic Intervention Material (SIM) <small>Planned</small></div>
 </div>
 <section class="ibRecent">
  <div class="ibTools"><h2>Recent Documents</h2>
   <input id="ibFind" type="search" aria-label="Search by filename, subject, grade, section or term" placeholder="Search files…">
   <select id="ibSort" aria-label="Sort documents"><option value="recent">Recent first</option><option value="modified">Last modified</option><option value="name">Filename A–Z</option></select>
   <button id="ibRefresh" title="Refresh files and local records">↻ Refresh</button>
  </div>
  <nav id="ibFilters" aria-label="Filter documents"></nav>
  <div class="ibEntry ibColumns"><strong>Filename</strong><span>Type</span><time>Last modified</time><span></span></div>
  <div id="ibRows" role="list" aria-label="Recent documents"></div>
 </section>
 <div class="ibTools" id="ibStorage"></div>`;
 const source=document.createElement('div');
 source.hidden=true;
 source.append(...home.children);
 home.append(shell,source);
 const header=document.querySelector('.nav-top');
 const school=document.createElement('button');
 school.id='ibSchool';
 header.querySelector('.header-actions').before(school);
 function updateSchool(){
   const name=sharedDefaults().school||'Set your school';
   school.textContent=name+'  ✎';
   school.title=name+' — Edit school settings';
 }
 document.addEventListener('ib-defaults-saved',updateSchool);
 school.onclick=()=>{
   const settings=sharedDefaults();
   const form=document.createElement('form');
   const title=document.createElement('h2');title.id='ibFileTitle';title.textContent='School settings';
   const note=document.createElement('p');note.textContent='Applies to Home and new documents. Existing reports keep their school details.';
   form.append(title,note);
   for(const [name,caption] of [['school','School name'],['town','Municipality / location'],['district','District'],['division','Schools division'],['region','Region']]){
     const label=document.createElement('label'),input=document.createElement('input');
     label.textContent=caption;input.name=name;input.value=settings[name]||'';input.maxLength=180;
     label.append(input);form.append(label);
   }
   const error=document.createElement('div');error.setAttribute('role','alert');
   const apply=document.createElement('button');apply.type='submit';apply.textContent='Save Settings';apply.className='primary';
   form.append(error,apply,control('Cancel',()=>dialog.close()));
   form.onsubmit=event=>{
     event.preventDefault();
     try{
       const patch={};
       for(const [key,value] of new FormData(form))if(value!==settings[key])patch[key]=value.trim();
       ItemBloomSaveReportDefaults(patch);dialog.close();
     }catch(ex){error.textContent=ex.message;}
   };
   dialog.replaceChildren(form);dialog.showModal();
 };
 const help=document.createElement('button');
 help.id='ibHelp';help.textContent='? Help';
 header.querySelector('.theme-anchor').before(help);
 help.onclick=()=>source.querySelector('[data-help="recent"]').click();
 const move=(id,parent,label)=>{
   const button=$(id);button.textContent=label;$(parent).prepend(button);
 };
 move('newAssessment','tosLaunch','＋ New TOS');
 move('uploadAnalysisCSV','tiaLaunch','＋ New Item Analysis');
 $('ibStorage').append($('folderName'),$('folderInfo'),$('createFolder'),$('resumeFolder'));
 $('createFolder').textContent='Connect / Create Folder';
 $('resumeFolder').textContent='Reconnect';
 const dialog=document.createElement('dialog');
 dialog.id='ibFileMenu';dialog.setAttribute('aria-labelledby','ibFileTitle');
 document.body.append(dialog);
 const key='itembloom-home-flags-v15';
 function readFlags(){
   const data=JSON.parse(localStorage.getItem(key)||'{}');
   if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Home preferences are unavailable.');
   return data;
 }
 function mark(row,patch){
   try{
     const flags=readFlags();
     flags[row.key]={...flags[row.key],...patch};
     localStorage.setItem(key,JSON.stringify(flags));
     return true;
   }catch{showMessage('Unable to save Home preferences. Check browser storage.','error');return false;}
 }
 const filters=['All','Pinned','TOS','Item Analysis','Trash'];
 let filter='All';
 function control(label,action,cls=''){
   const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls;
   b.onclick=async()=>{try{await action();}catch(error){showMessage(error.message,'error');}};
   return b;
 }
 function choose(value){
   filter=value;render();$('ibRows').scrollTop=0;
 }
 for(const label of filters)$('ibFilters').append(control(label,()=>choose(label)));
 function popup(title,detail,actions){
   const h=document.createElement('h2');h.id='ibFileTitle';h.textContent=title;
   const p=document.createElement('p');p.textContent=detail;
   dialog.replaceChildren(h,p);
   for(const [label,action,cls] of actions)dialog.append(control(label,()=>{dialog.close();return action();},cls));
   dialog.append(control('Close',()=>dialog.close()));dialog.showModal();
 }
 function browse(type){
   $('ibFind').value='';choose(type);
   const actions=type==='TOS'?
    [['Open assessment file…',()=>$('importAssessment').click()],['Connect folder…',()=>$('createFolder').click()]]:
    [['Import / Restore Backup…',()=>$('restoreAnalysisBackup').click()],['Item Analysis help',()=>source.querySelector('[data-help="item-analysis"]').click()]];
   popup('Open '+type,'Choose a saved document from the filtered list or import a file.',[
    ['Browse recent files',()=>$('ibFind').focus(),'primary'],...actions]);
 }
 // Filter synchronously. Folder permissions are requested only from a user gesture.
 for(const [idx,card] of [...shell.querySelectorAll('.ibModules section')].entries()){
   const type=idx?'Item Analysis':'TOS',heading=card.querySelector('h2');
   heading.tabIndex=0;heading.setAttribute('role','button');heading.setAttribute('aria-controls','ibRows');
   heading.title='Show recent '+type+' documents';
   heading.onkeydown=ev=>{if(['Enter',' '].includes(ev.key)){ev.preventDefault();heading.click()}};
   card.onclick=ev=>{
    if(ev.target.closest('button'))return;
    $('ibFind').value='';choose(type);
    if(folderChoiceBusy||folderHandle&&!folderNeedsReconnect)return;
    if(pendingFolderHandle)$('resumeFolder').click();
    else if(typeof window.showDirectoryPicker==='function')$('createFolder').click();
   };
 }
 updateReconnectButton();
 for(const [id,type] of [['newAssessment','TOS'],['uploadAnalysisCSV','Item Analysis']]){
   shell.addEventListener('click',event=>{
    if(!event.target.closest('#'+id))return;
    $('ibFind').value='';
    // Keep All when it already covers the new document.
    choose(filter==='All'?'All':type);
   },true);
 }
 $('openTos').onclick=()=>browse('TOS');
 $('openAnalysis').onclick=()=>browse('Item Analysis');
 $('ibRefresh').onclick=()=>{
   $('refreshAssessments').click();
   $('homeAnalysisSearch').dispatchEvent(new Event('input'));
   window.ItemBloomAnalysisFiles.refresh();
 };
 function describe(card){
   const m=card.homeMeta, tos=!!card.dataset.assessmentId;
   const key=tos?(m.hasSaved?'file:':'draft:')+m.id:card.dataset.analysisId;
   const name=tos&&!m.displayName&&!m.fileName?ibAssessmentHeading(m):docs.nameOf(m);
   return {key,name,meta:m,type:tos?'TOS':'Item Analysis',card};
 }
 function open(row){
   mark(row,{opened:Date.now()});
   row.card.dispatchEvent(new MouseEvent('dblclick',{cancelable:true}));
 }
 function menu(row,flag){
   const m=row.meta;
   const info=[row.type,m.grade,m.subject,m.section,m.term,m.schoolYear,
     (m.total||m.itemCount)+' items',m.learnerCount!=null?m.learnerCount+' learners':'',
     m.folderPath,m.fileName||m.filename,m.createdAt?'Created '+new Date(m.createdAt).toLocaleString():'',
     m.updatedAt?'Modified '+new Date(m.updatedAt).toLocaleString():''].filter(Boolean).join(' · ');
   if(flag.trash)return popup(row.name,info,[['Restore to Recent Documents',()=>{mark(row,{trash:false});render();},'primary']]);
   const actions=[['Open',()=>open(row),'primary'],[flag.pin?'Unpin':'Pin to top',()=>{mark(row,{pin:!flag.pin});render();}]];
   if(row.key.startsWith('workspace:')){
     actions.push(['Rename',()=>ItemBloomAnalysisFiles.edit(m,false)],['Duplicate',()=>ItemBloomAnalysisFiles.edit(m,true)]);
   }
   for(const b of row.card.querySelectorAll('button')){
     if(/^(Delete|Open assessment read-only|Open item analysis|View extracted data)/i.test(b.title))continue;
     actions.push([b.title.replace(/^Download/,'Export').replace(/^Copy/,'Duplicate'),()=>b.click()]);
   }
   actions.push(['Move to Trash',()=>{
     if(confirm('Move “'+row.name+'” to Trash on this device? The original file or browser record is retained. You can restore it from Trash.')){
       mark(row,{trash:true});render();
     }
   },'trash']);
   popup(row.name,info,actions);
 }
 function render(){
   updateSchool();
   let flags={};try{flags=readFlags();}catch{/* Reading files still works without preferences. */}
   for(const [i,title] of [...shell.querySelectorAll('.ibModules section h2')].entries())title.setAttribute('aria-pressed',String(filter===(i?'Item Analysis':'TOS')));
   for(const b of $('ibFilters').children)b.setAttribute('aria-pressed',String(b.textContent===filter));
   const rows=[...source.querySelectorAll('[data-assessment-id],[data-analysis-id]')].filter(c=>c.homeMeta).map(describe);
   const list=$('ibRows'),fragment=document.createDocumentFragment();
   for(const row of docs.select(rows,{filter,flags,query:$('ibFind').value,order:$('ibSort').value})){
     const flag=flags[row.key]||{},m=row.meta;
     const entry=document.createElement('div');entry.className='ibEntry';entry.setAttribute('role','listitem');
     entry.dataset.key=row.key;
     const file=control((flag.pin?'★  ':'')+row.name,()=>flag.trash?menu(row,flag):open(row),'ibName');
     file.title=row.name;
     const tag=document.createElement('span');tag.className=row.type==='TOS'?'tosTag':'tiaTag';
     tag.textContent=row.type+(m.hasSaved===false||m.draft==='yes'?' · Draft':row.key.startsWith('legacy:')?' · Legacy':'');
     const time=document.createElement('time');time.textContent=m.updatedAt?new Date(m.updatedAt).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'';
     const more=control('•••',()=>menu(row,flag),'more');more.setAttribute('aria-label','File information and actions for '+row.name);
     entry.append(file,tag,time,more);fragment.append(entry);
   }
   for(const warning of source.querySelectorAll('#analysisWorkspaceList .recent-meta:only-child,#analysisList .empty-recent')){
     if(/unavailable/i.test(warning.textContent))fragment.append(warning.textContent);
   }
   if(!fragment.childNodes.length){
     const msg=document.createElement('p');
     msg.textContent=filter==='Trash'?'Trash is empty.':rows.length?'No matching documents.':'Create a document or connect a folder to see your files here.';
     fragment.append(msg);
   }
   list.replaceChildren(fragment);
 }
 $('ibFind').oninput=render;$('ibSort').onchange=render;
 const observer=new MutationObserver(render);
 for(const id of ['recentAssessments','analysisWorkspaceList','analysisList'])observer.observe($(id),{childList:true});
 new MutationObserver(()=>{if(document.body.classList.contains('home-mode'))render();}).observe(document.body,{attributes:true,attributeFilter:['class']});
 window.addEventListener('storage',event=>{if(event.key===key||event.key===PREF_STORE)render();});
 render();
})();
