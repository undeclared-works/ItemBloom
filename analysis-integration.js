/* ItemBloom v1.0.0-beta.14-dev: embeds the offline Item Analysis module in the existing TOS app.
   Existing extraction records and their IndexedDB schema remain untouched. */
'use strict';
(()=>{
 const upload=document.getElementById('uploadAnalysisCSV');
 const list=document.getElementById('analysisWorkspaceList');
 if(!upload||!list)return;
 const legacyPill=document.getElementById('analysisCount');
 const workspacePill=document.createElement('span');workspacePill.className='pill';workspacePill.id='analysisWorkspaceCount';workspacePill.hidden=true;
 if(legacyPill){legacyPill.before(workspacePill);const checkLegacy=()=>{legacyPill.hidden=/^0\s+(?:local\s+)?records/i.test(legacyPill.textContent.trim());};new MutationObserver(checkLegacy).observe(legacyPill,{childList:true,characterData:true,subtree:true});checkLegacy();}
 let workspace=null,frame=null,closing=false,frameReady=false,previousFocus=null,sessionState={changed:false,newDraft:false,canDiscard:true,title:'Item Analysis'},leavePrompt=null;
 const leaveQueries=new Map();
 let checkingHome=false;
 window.ItemBloomAnalysisUpdateState=()=>({open:!!workspace,loading:!!workspace&&!frameReady,closing,busy:!!workspace||!!document.getElementById('restoreAnalysisBackup')?.disabled});
 const STORE='itembloom-item-analysis-workspaces-v1';
 function db(name=STORE){return new Promise((resolve,reject)=>{
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('metadata'))db.createObjectStore('metadata',{keyPath:'id'});if(!db.objectStoreNames.contains('data'))db.createObjectStore('data',{keyPath:'id'});};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Cannot open saved Item Analysis workspaces.'));
 });}
 async function transaction(stores,mode,make,name=STORE){const conn=await db(name);return new Promise((resolve,reject)=>{
  const tx=conn.transaction(stores,mode);let result;
  tx.oncomplete=()=>{conn.close();resolve(result)};tx.onerror=()=>{conn.close();reject(tx.error)};tx.onabort=()=>{conn.close();reject(tx.error)};
  try{result=make(tx)}catch(ex){conn.close();reject(ex)};
 });}
 function requestResult(request){return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});}
 async function listWorkspaces(){return await transaction(['metadata'],'readonly',tx=>requestResult(tx.objectStore('metadata').getAll()));}
 async function readWorkspace(id){const conn=await db();try{return await new Promise((resolve,reject)=>{
  const tx=conn.transaction(['metadata','data'],'readonly');let meta,snapshot;
  tx.objectStore('metadata').get(id).onsuccess=e=>meta=e.target.result;
  tx.objectStore('data').get(id).onsuccess=e=>snapshot=e.target.result?.snapshot;
  tx.oncomplete=()=>resolve(meta&&snapshot?{metadata:meta,snapshot}:null);
  tx.onerror=()=>reject(tx.error);
 });}finally{conn.close();}}
 async function deleteWorkspace(id){await transaction(['metadata','data'],'readwrite',tx=>{tx.objectStore('metadata').delete(id);tx.objectStore('data').delete(id);});}
 function notify(text){const e=document.getElementById('message');if(!e)return;e.textContent=text;e.classList.remove('hidden');}
 function btn(name,fn,cls='btn secondary compact'){const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=name;b.addEventListener('click',fn);return b;}
 function analysisHeading(m){
  const grade=String(m.grade||'').replace(/^GRADE\s+/i,'Grade ').trim();
  const parts=[grade,String(m.section||'').trim(),String(m.subject||'').trim()].filter(Boolean);
  return parts.join(' · ')||String(m.filename||'Imported results').replace(/\.(?:csv|xlsx|xls)$/i,'')||'Imported results';
 }
 function analysisSubtitle(m){
  const type=m.testType==='summative1'?'Summative test 1':m.testType==='summative2'?'Summative test 2':m.testType==='termexam'?'Term exam':m.otherTestType||'Item Analysis';
  const date=m.updatedAt&&Number.isFinite(new Date(m.updatedAt).getTime())?new Date(m.updatedAt).toLocaleString('en-US',{month:'numeric',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true}):'';
  return [type,`${m.itemCount||0} items`,m.term,m.schoolYear,date].filter(Boolean).join(' · ');
 }
 async function refreshWorkspaces(){
  try{
   const query=(document.getElementById('homeAnalysisSearch')?.value||'').trim().toLocaleLowerCase();
   const all=(await listWorkspaces()).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt))).filter(m=>!query||[m.filename,m.source,m.learnerCount,m.itemCount,m.linkedAssessmentTitle,m.section,m.grade,m.subject,m.term,m.schoolYear].some(v=>String(v||'').toLocaleLowerCase().includes(query)));
   workspacePill.textContent=`${all.length} ${all.length===1?'analysis':'analyses'}`;workspacePill.hidden=!all.length;
   list.replaceChildren();
   for(const entry of all){
    const card=document.createElement('div');card.className='recent-item';
    const body=document.createElement('div');body.style.minWidth='0';
    const title=document.createElement('div');title.className='recent-title';title.textContent=analysisHeading(entry);
    const subtitle=document.createElement('div');subtitle.className='recent-meta';subtitle.textContent=analysisSubtitle(entry);
    const tag=document.createElement('span');tag.className='kind-pill';tag.textContent='ANALYSIS';
    const fileline=document.createElement('div');fileline.className='recent-path';fileline.textContent=(entry.filename||'Local Item Analysis')+` · ${entry.source} · ${entry.learnerCount} examinees`;body.append(title,tag,subtitle,fileline);
    const actions=document.createElement('div');actions.className='record-actions';
    function iconAction(action,label,svg,handler){const b=document.createElement('button');b.type='button';b.className='icon-btn';b.dataset.action=action;b.title=label;b.setAttribute('aria-label',label);b.innerHTML=svg;b.addEventListener('click',e=>{e.stopPropagation();handler();});actions.append(b);return b;}
    iconAction('open','Open item analysis','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12s3.3-6 8-6 8 6 8 6-3.3 6-8 6-8-6-8-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>',()=>openWorkspace(entry.id));
    iconAction('backup','Download item analysis backup','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 17v3h16v-3"/></svg>',async()=>{
     try{const item=await readWorkspace(entry.id);if(!item)throw Error('Record is missing.');
      const blob=new Blob([globalThis.ItemBloomBackup.exportWorkspace(item)],{type:'application/json'});
      const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ItemBloom-ItemAnalysis-'+String(entry.documentName||entry.filename||entry.id).replace(/[^A-Za-z0-9_.-]/g,'_').slice(0,90)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
     }catch(ex){notify('Cannot download Item Analysis backup: '+ex.message);}
    });
    iconAction('delete','Delete item analysis','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16m-14 0 1 13h10l1-13M9 7V4h6v3m-5 4v6m4-6v6"/></svg>',async()=>{
     if(!confirm(`Delete the locally saved Item Analysis for “${entry.filename}”? This cannot be undone.`))return;
     try{await deleteWorkspace(entry.id);refreshWorkspaces();}catch(ex){notify('Unable to delete Item Analysis: '+ex.message);}
    });
    const selected=window.itemBloomHomeSelectedAnalysis==='workspace:'+entry.id;
    card.classList.add('ib-selectable');card.classList.toggle('ib-selected',selected);actions.hidden=!selected;
    card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-expanded',String(selected));
    card.setAttribute('aria-label','Select '+(entry.filename||'item analysis')+' actions; double click to open');
    card.homeMeta=entry;card.dataset.analysisId='workspace:'+entry.id;
    const toggle=()=>{window.itemBloomHomeSelectedAnalysis=window.itemBloomHomeSelectedAnalysis===card.dataset.analysisId?'':card.dataset.analysisId;document.dispatchEvent(new Event('ib-analysis-selection'));};
    card.addEventListener('click',event=>{if(!event.target.closest('button'))toggle();});
    card.addEventListener('dblclick',event=>{if(!event.target.closest('button')){event.preventDefault();openWorkspace(entry.id);}});
    card.addEventListener('keydown',event=>{if(event.target.closest('button'))return;if(event.key==='Enter'){event.preventDefault();openWorkspace(entry.id);}else if(event.key===' '){event.preventDefault();toggle();}});
    card.append(body,actions);list.append(card);
   }
  }catch(ex){list.replaceChildren();const error=document.createElement('div');error.className='recent-meta';error.textContent='Item Analysis workspace storage unavailable: '+ex.message;list.append(error);}
 }
 window.ItemBloomAnalysisFiles={
  refresh:refreshWorkspaces,
  async edit(entry,copy){
   const current=ItemBloomDocuments.nameOf(entry);
   const pending=fileAction('rename',copy?current.slice(0,130)+' (Copy)':current,false);
   document.getElementById('fileActionTitle').textContent=copy?'Duplicate Item Analysis':'Rename Item Analysis';
   document.getElementById('fileActionSubmit').textContent=copy?'Save Copy':'Rename';
   const result=await pending;
   if(!result)return;
   const conn=await db();
   try{
    await ItemBloomDocuments.commit(conn,{id:entry.id,expectedMeta:entry,name:result.name,copy});
    await refreshWorkspaces();
   }finally{conn.close();}
  }
 };
 function mountWorkspace(){
  frameReady=false;workspace=document.createElement('section');workspace.id='analysisWorkspace';workspace.setAttribute('aria-label','Item Analysis');
  frame=document.createElement('iframe');frame.title='Item Analysis';frame.inert=true;frame.setAttribute('allow','');workspace.append(frame);document.querySelector('main.workarea').append(workspace);document.body.classList.add('analysis-mode');
 }
 function openWorkspace(id){open('record='+encodeURIComponent(id));}
 function open(mode='import=1'){
  if(workspace)return;
  previousFocus=document.activeElement;mountWorkspace();
  const qs=mode.startsWith('record=')||mode==='settings=1'?'?'+mode:'?create=1';
  frame.src='./item-analysis/index.html'+qs;
 }
 function finishClose(){if(!workspace)return;workspace.remove();workspace=null;frame=null;frameReady=false;closing=false;sessionState={changed:false,newDraft:false,canDiscard:true,title:'Item Analysis'};document.body.classList.remove('analysis-mode');const home=document.getElementById('homeNav');home.disabled=false;home.textContent='⌂ Home';if(previousFocus?.isConnected)previousFocus.focus();void refreshWorkspaces();}
 function resetHomeControl(){const home=document.getElementById('homeNav');home.disabled=false;home.textContent='⌂ Home';closing=false;}
 function validFrameMessage(event,target){return event.source===target&&((location.origin==='null'||location.protocol==='file:')?event.origin==='null'||event.origin===location.origin:event.origin===location.origin);}
 function querySessionState(){
  if(!frame?.contentWindow||!frameReady)return Promise.resolve({loading:true});
  const requestId='leave-'+crypto.randomUUID(),target=frame.contentWindow;
  return new Promise(resolve=>{const timer=setTimeout(()=>{leaveQueries.delete(requestId);resolve({loading:true});},4000);leaveQueries.set(requestId,value=>{clearTimeout(timer);leaveQueries.delete(requestId);resolve(value);});target.postMessage({type:'IB_WORKSPACE_LEAVE_QUERY',requestId},(location.origin==='null'||location.protocol==='file:')?'*':location.origin);});
 }
 function askLeave(state){
  if(!leavePrompt){
   const overlay=document.createElement('div');overlay.className='help-overlay hidden';overlay.setAttribute('role','presentation');
   const panel=document.createElement('section');panel.className='help-dialog leave-dialog';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','analysisLeaveTitle');panel.setAttribute('aria-describedby','analysisLeaveMessage');panel.tabIndex=-1;
   const title=document.createElement('h2');title.id='analysisLeaveTitle';title.textContent='Leave Item Analysis?';
   const message=document.createElement('p');message.id='analysisLeaveMessage';
   const detail=document.createElement('p');detail.className='subtle';
   const actions=document.createElement('div');actions.className='leave-actions';
   const field=document.createElement('label'),name=document.createElement('input');
   field.textContent='File name · shown in Recent Documents';name.maxLength=140;field.append(name);
   const save=btn('Save and leave',()=>finish('save'),'btn');
   const discard=btn('Discard draft',()=>finish('discard'),'btn secondary');
   const cancel=btn('Cancel',()=>finish('cancel'),'btn ghost');
   actions.append(save,discard,cancel);panel.append(title,message,detail,field,actions);overlay.append(panel);document.body.append(overlay);
   let resolver=null;const finish=value=>{overlay.classList.add('hidden');const done=resolver;resolver=null;if(done)done(value);};
   overlay.addEventListener('click',event=>{if(event.target===overlay)finish('cancel');});
   document.addEventListener('keydown',event=>{if(overlay.classList.contains('hidden'))return;if(event.key==='Escape'){event.preventDefault();finish('cancel');}else if(event.key==='Tab'){const list=field.hidden?[save,discard,cancel]:[name,save,discard,cancel],first=list[0],last=list[list.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}});
   leavePrompt={overlay,panel,message,detail,field,name,save,discard,cancel,setResolver(fn){resolver=fn;}};
  }
  const p=leavePrompt;
  p.field.hidden=!state.needsName;
  p.name.value=state.needsName?safeName(state.title.replace(/\.(csv|xlsx?|json)$/i,'')):'';
  p.message.textContent=state.newDraft?'Save this new Item Analysis draft before returning Home?':'Save your changes to this Item Analysis before returning Home?';
  p.detail.textContent=state.newDraft?'Your draft is saved locally while you work. Discard removes this new draft.':state.canDiscard===false?'Changes are saved locally, but a safe starting checkpoint is unavailable. Save or cancel to keep the existing workspace safe.':`Your edits are saved locally while you work. Discard restores the version from when you opened “${state.title||'Item Analysis'}”.`;
  p.discard.textContent=state.newDraft?'Discard draft':'Discard changes';p.discard.disabled=state.canDiscard===false;p.discard.title=p.discard.disabled?'A safe discard checkpoint is unavailable.':'';p.overlay.classList.remove('hidden');if(state.needsName){p.name.focus();p.name.select();}else p.cancel.focus();
  return new Promise(resolve=>p.setResolver(resolve));
 }
 async function requestClose(action='save'){
  if(!workspace||closing)return;
  closing=true;const home=document.getElementById('homeNav');home.disabled=true;home.textContent=action==='discard'?'Discarding…':'Saving…';
  const target=frame?.contentWindow;if(!target||!frameReady){resetHomeControl();alert('Item Analysis is still loading. Please wait a moment, then choose Home again.');return;}
  const ack=action==='discard'?'IB_WORKSPACE_DISCARD_READY':'IB_WORKSPACE_CLOSE_READY',type=action==='discard'?'IB_WORKSPACE_DISCARD_REQUEST':'IB_WORKSPACE_CLOSE_REQUEST';
  let settled=false;const onAck=event=>{if(!validFrameMessage(event,target)||event.data?.type!==ack)return;settled=true;window.removeEventListener('message',onAck);clearTimeout(timeout);if(event.data.ok){finishClose();return;}resetHomeControl();alert(event.data.error||'The Item Analysis could not be safely '+(action==='discard'?'discarded.':'saved. Your workspace remains open.'));};
  window.addEventListener('message',onAck);target.postMessage({type,documentName:sessionState.needsName?leavePrompt?.name.value:undefined},(location.origin==='null'||location.protocol==='file:')?'*':location.origin);
  const timeout=setTimeout(()=>{if(settled)return;window.removeEventListener('message',onAck);if(!workspace)return;resetHomeControl();alert('Item Analysis did not respond. Your workspace remains open; nothing was discarded.');},8000);
 }
 async function handleHomeRequest(){
  if(checkingHome||closing)return;
  const opened=workspace;
  checkingHome=true;
  try{
   // A failed startup cannot have received any edits while the frame is inert.
   for(let i=0;i<40&&!frameReady&&opened===workspace;i++)await new Promise(resolve=>setTimeout(resolve,100));
   if(!workspace||workspace!==opened)return;
   if(!frameReady){
    if(confirm('Item Analysis did not finish opening. Return to Home? Your saved documents will stay in place.'))finishClose();
    return;
   }
   const current=await querySessionState();if(workspace!==opened)return;
   if(current.loading){alert('Item Analysis is still loading. Please wait a moment, then choose Home again.');return;}
   sessionState=current;
   const choice=current.changed||current.needsName?await askLeave(current):'save';if(choice==='cancel'||!workspace)return;
   await requestClose(choice==='discard'?'discard':'save');
  }finally{checkingHome=false;}
 }
 const backupStore=kind=>kind==='workspace'?STORE:'itembloom-item-analysis-v1';
 function readRestoreTarget(kind,id){return transaction(['metadata','data'],'readonly',tx=>Promise.all([
  requestResult(tx.objectStore('metadata').get(id)),requestResult(tx.objectStore('data').get(id))
 ]).then(([metadata,data])=>({metadata,data})),backupStore(kind));}
 function commitRestored(prepared,expected){
  const {kind,record}=prepared,id=record.metadata.id;
  return transaction(['metadata','data'],'readwrite',tx=>{
   const a=tx.objectStore('metadata').get(id),b=tx.objectStore('data').get(id);let done=0;
   const write=()=>{if(++done!==2)return;
    if(JSON.stringify({metadata:a.result,data:b.result})!==JSON.stringify(expected)){tx.abort();return;}
    tx.objectStore('metadata').put(record.metadata);
    tx.objectStore('data').put(kind==='workspace'?{id,snapshot:record.snapshot}:{id,payload:record.payload});
   };a.onsuccess=write;b.onsuccess=write;
  },backupStore(kind));
 }
 function restoreChoice(){return new Promise(resolve=>{
  const dialog=document.createElement('dialog'),message=document.createElement('p');
  message.textContent='This backup matches an existing Item Analysis record. Restore as Copy keeps the existing record. Replace overwrites it with this backup.';
  dialog.append(message);
  for(const [value,label] of [['copy','Restore as Copy'],['replace','Replace'],['cancel','Cancel']])dialog.append(btn(label,()=>dialog.close(value)));
  dialog.addEventListener('close',()=>{const value=dialog.returnValue;dialog.remove();resolve(['copy','replace'].includes(value)?value:'cancel');},{once:true});
  document.body.append(dialog);dialog.showModal();dialog.lastElementChild.focus();
 });}
 const restoreInput=document.createElement('input');restoreInput.type='file';restoreInput.accept='.json,application/json';restoreInput.hidden=true;
 const restoreButton=btn('Import/Restore Backup',()=>restoreInput.click());restoreButton.id='restoreAnalysisBackup';upload.before(restoreButton);document.body.append(restoreInput);
 restoreInput.addEventListener('change',async()=>{
  const file=restoreInput.files?.[0];restoreInput.value='';if(!file)return;
  if(workspace){notify('Return Home before restoring a backup.');return;}
  restoreButton.disabled=true;
  try{
   const api=globalThis.ItemBloomBackup;if(file.size>api.MAX_BYTES)throw Error('Backup exceeds the 64 MB restore limit.');
   const decoded=api.decode(await file.text());
   const existing=await readRestoreTarget(decoded.kind,decoded.record.metadata.id);
   const choice=(existing.metadata||existing.data)?await restoreChoice():'new';if(choice==='cancel')return;
   const prepared=api.prepare(decoded,choice,'ib-restore-'+crypto.randomUUID());
   const expected=choice==='copy'?await readRestoreTarget(prepared.kind,prepared.record.metadata.id):existing;
   if(choice==='copy'&&(expected.metadata||expected.data))throw Error('Copy identity already exists. Try again.');
   await commitRestored(prepared,expected);
   const stored=await readRestoreTarget(prepared.kind,prepared.record.metadata.id);
   const wanted={metadata:prepared.record.metadata,data:prepared.kind==='workspace'?{id:prepared.record.metadata.id,snapshot:prepared.record.snapshot}:{id:prepared.record.metadata.id,payload:prepared.record.payload}};
   if(JSON.stringify(stored)!==JSON.stringify(wanted))throw Error('Restored record could not be verified. Keep your backup file.');
   await refreshWorkspaces();document.dispatchEvent(new Event('ib-backup-restored'));
   notify('Item Analysis backup restored and verified'+(choice==='copy'?' as a copy.':'.'));
  }catch(error){notify('Backup restore failed: '+(error?.message||'Storage failed or the existing record changed. No replacement was committed.'));}
  finally{restoreButton.disabled=false;}
 });
 // Capture to replace only the old extraction window action; existing saved extraction views are preserved.
 upload.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();open();},true);
 document.getElementById('homeAnalysisSettings')?.addEventListener('click',()=>{if(workspace)frame?.contentWindow?.postMessage({type:'IB_OPEN_ANALYSIS_SETTINGS'},(location.origin==='null'||location.protocol==='file:')?'*':location.origin);else open('settings=1');});
 document.getElementById('homeNav')?.addEventListener('click',event=>{if(!workspace)return;event.preventDefault();event.stopImmediatePropagation();void handleHomeRequest();},true);
 window.addEventListener('message',event=>{
  if(!workspace||event.source!==frame?.contentWindow||((location.origin==='null'||location.protocol==='file:')?event.origin!=='null'&&event.origin!==location.origin:event.origin!==location.origin))return;
  if(event.data?.type==='IB_DESK'){window.ItemBloomBar?.receive(event.data);return;}
  if(event.data?.type==='IB_SETTINGS_CLOSED'&&new URL(frame.src).searchParams.get('settings')==='1'){
   finishClose();window.ItemBloomPanel?.refresh();window.tosRefresh?.();return;
  }
  if(event.data?.type==='IB_WORKSPACE_READY'){frameReady=true;frame.inert=false;return;}
  if(event.data?.type==='IB_WORKSPACE_SESSION_STATE'){if(event.data.ready===true){frameReady=true;frame.inert=false;}sessionState={...sessionState,...event.data};return;}
  if(event.data?.type==='IB_WORKSPACE_LEAVE_STATE'){const resolve=leaveQueries.get(event.data.requestId);if(resolve){sessionState={...sessionState,...event.data};resolve(event.data);}return;}
  if(event.data?.type==='IB_WORKSPACE_SAVED'){void refreshWorkspaces();return;}
  if(event.data?.type==='IB_TOS_BRIDGE_REQUEST'){
   const {operation,id,requestId}=event.data;
   if(typeof requestId!=='string'||requestId.length>100||!['list','read','defaults','saveDefaults'].includes(operation))return;
   (async()=>{
    let result,ok=true,error='';
    try{
     if(operation==='list')result=window.ItemBloomListAssessments();
      else if(operation==='defaults')result=window.ItemBloomReportDefaults();
      else if(operation==='saveDefaults')result=window.ItemBloomSaveReportDefaults(id);
     else if(typeof id==='string'&&id.length<150)result=await window.ItemBloomReadAssessment(id);
     else throw Error('Invalid TOS assessment ID.');
    }catch(ex){ok=false;error=String(ex?.message||'Unable to read TOS assessment.');}
    if(event.source===frame?.contentWindow)event.source.postMessage({type:'IB_TOS_BRIDGE_RESPONSE',requestId,ok,result,error},(location.origin==='null'||location.protocol==='file:')?'*':location.origin);
   })();
   return;
  }
 });
 window.addEventListener('pageshow',()=>void refreshWorkspaces());
 void refreshWorkspaces();
})();
