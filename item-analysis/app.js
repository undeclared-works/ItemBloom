/* ItemBloom import module UI. Standalone offline prototype; no requests or external dependencies. */
(() => {
'use strict';
const parser=globalThis.ItemBloomParser,assessment=globalThis.ItemBloomAssessment,reports=globalThis.ItemBloomReports,office=globalThis.ItemBloomOffice;
const $=id=>document.getElementById(id);
const state={data:null,key:[],points:[],modes:[],choiceCount:4,originalKey:[],undo:[],redo:[],view:'import',query:'',analysis:null,threshold:75,groupPercent:27,statisticalProfile:{preset:'isabela-bea'},groupSizeOverride:null,edits:[],linkedAssessment:null,competencyMap:[],paper:null,manualMode:null,sectionsText:'',bloomMap:[],attachedSections:[],scopeIds:[],reportSettings:{}};
function syncParentTheme(shared){try{const parentBody=shared?null:window.parent.document.body,source=shared?{getPropertyValue:key=>shared.tokens[key]}:getComputedStyle(parentBody),root=document.documentElement,theme=(shared?.theme||parentBody?.dataset.theme)||'campus';document.body.dataset.theme=theme;for(const [from,to] of [['--step-strip','--step-strip'],['--step-current','--step-current'],['--step-text','--step-text'],['--step-marker','--step-marker'],['--ui-bg','--bg'],['--ui-card','--surface'],['--ui-text','--text'],['--ui-heading','--heading'],['--ui-hero','--hero'],['--ui-accent','--accent'],['--ui-soft','--soft'],['--ui-line','--border'],['--ui-field','--field'],['--ui-muted','--muted'],['--ui-bg','--report-bg'],['--ui-card','--report-card'],['--ui-text','--report-text'],['--ui-heading','--report-heading'],['--ui-muted','--report-muted'],['--ui-line','--report-line'],['--ui-accent','--report-accent'],['--ui-field','--report-field'],['--ui-soft','--report-soft']]){const value=source.getPropertyValue(from).trim();if(value)root.style.setProperty(to,value);}root.style.setProperty('--button-ink',theme==='sage'?'#fff':'#172e48');}catch{}}
syncParentTheme();
try{if(window.parent!==window){const observer=new MutationObserver(syncParentTheme);observer.observe(window.parent.document.body,{attributes:true,attributeFilter:['data-theme']});}}catch{}
const get=id=>$(id);
let editingLearnerId=null;
const multipleEntryMode=new Set();
function el(tag, attrs={},text){const n=document.createElement(tag);Object.entries(attrs).forEach(([k,v])=>{if(k==='class')n.className=v;else n.setAttribute(k,v)});if(text!==undefined)n.textContent=String(text);return n;}
function clear(node){node.replaceChildren();}
const decimal=x=>Number.isFinite(x)?x.toFixed(2):'—';
const percentText=x=>Number.isFinite(x)?decimal(x)+'%':'N/A';
const HISTORY_LIMIT=100;
let loadingWorkspace=false, saveTimer=null, saveSerial=Promise.resolve(true), dirtyRevision=0, persistedRevision=0, queuedRevision=0, lastSaveOk=true;
let workspaceId=null,workspaceBaseline=null,workspaceGeneration=0,conflictBlocked=false,sessionCheckpointId=null,sessionChanged=false,sessionNewDraft=false,sessionCanDiscard=true;
const shared=globalThis.ItemBloomDefaults;
function localAnalysisDefaults(){try{if(window.parent!==window&&typeof window.parent.ItemBloomReportDefaults==='function')return window.parent.ItemBloomReportDefaults().settings;}catch{}try{return shared.read(shared.readStorage(localStorage,shared.KEY),shared.readStorage(localStorage,shared.LEGACY));}catch{return {};}}
function numericDefault(v,lo,hi,fallback){return Number.isFinite(v)&&v>=lo&&v<=hi?v:fallback;}
function reportDefaults(){
 const saved=localAnalysisDefaults(),out={...saved};for(const k of ['threshold','groupPercent','bloomDistribution','numbering','statisticalProfile'])delete out[k];return out;
}
async function initialReportDefaults(){const local=reportDefaults();try{const parent=await requestTOS('defaults');if(parent?.settings){const {threshold,groupPercent,bloomDistribution,numbering,statisticalProfile,...values}=parent.settings;return values;}}catch{}return local;}
async function imagePNG(source){
 if(!reports.validLogo(source))throw Error('Choose a valid PNG, JPEG or WebP image.');
 return new Promise((resolve,reject)=>{const img=new Image();img.onerror=()=>reject(Error('Logo image could not be decoded.'));img.onload=()=>{try{const scale=Math.min(1,512/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);const data=canvas.toDataURL('image/png');if(!reports.validLogo(data))throw Error('Logo exceeds storage limits.');resolve(data);}catch(e){reject(e);}};img.src=source;});
}
function dataURL(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Unable to read logo.'));reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);});}
function defaultLogo(){return shared.defaultLogo;}
async function resolveReportLogo(snapshot,settings){
 const l=snapshot.linkedAssessment,linked=l&&!l.manual;
 const localLogo=Array.isArray(settings.localOverrides)&&settings.localOverrides.includes('logoData');
 if(linked&&l.reportHeaderVersion===2&&!localLogo)return l.logoData?imagePNG(l.logoData):defaultLogo();
 const raw=localLogo?settings.logoData:linked&&l.logoData?l.logoData:settings.logoData;
 return raw?imagePNG(raw):defaultLogo();
}


function sectionsDisplay(text){
 const arr=String(text||'').split(/[,;\n]+/).map(v=>v.trim()).filter(Boolean);
 if(!arr.length)return '';
 const clean=[...new Set(arr)];
 return clean.length>1?'Combined ('+clean.join(' + ')+')':clean[0];
}
function recordContext(){
 const linked=state.linkedAssessment||{};
 const manual=sectionsDisplay(state.sectionsText||'');
 const section=manual||(linked.section||'');
 const grade=String(linked.grade||'').replace(/^GRADE\s+/i,'Grade ').trim();
 return [grade,section,linked.subject||''].filter(Boolean).join(' · ');
}
let documentName='',documentCreated='',savingDocument=false;
function showDocumentState(){
 const visible=!!state.data&&!!workspaceId;
 $('analysisFileBar').hidden=!visible;
 if(!visible)return;
 $('analysisDocumentName').textContent=documentName||'Untitled Item Analysis';
 $('documentStatus').textContent=!lastSaveOk?'Save failed':sessionChanged||!documentName?'Draft':'Saved';
 $('saveDocumentAs').disabled=!sessionCheckpointId||!documentName;
 $('saveDocumentAs').title=$('saveDocumentAs').disabled?'Save the original before making a copy.':'Save an independent copy';
}
function askDocumentName(copy){
 return new Promise(resolve=>{
   const dialog=el('dialog',{class:'ib-report-dialog','aria-label':'Name Item Analysis'});
   const form=el('form',{method:'dialog',class:'dialogbody'});
   const label=el('label',{},'File name');
   const field=el('input',{maxlength:'140',required:'required'});
   field.value=copy?documentName.slice(0,130)+' (Copy)':String(state.data.filename||'Item Analysis').replace(/\.(csv|xlsx?|json)$/i,'').slice(0,140);
   label.append(field);
   const cancel=el('button',{type:'button',class:'light'},'Cancel');
   cancel.onclick=()=>dialog.close();
   form.append(el('h2',{},copy?'Save As':'Save Item Analysis'),label,el('p',{},'This name will appear in Recent Documents.'),cancel,el('button',{type:'submit',value:'save'},copy?'Save Copy':'Save'));
   dialog.append(form);document.body.append(dialog);
   dialog.onclose=()=>{const answer=dialog.returnValue==='save'?field.value:null;dialog.remove();resolve(answer);};
   dialog.showModal();field.select();
 });
}
async function commitAnalysis(copy=false,provided,leaving=false){
 if(savingDocument||loadingWorkspace||!state.data)return false;
 savingDocument=true;
 const generation=workspaceGeneration,id=workspaceId,api=globalThis.ItemBloomWorkspace;
 const main=document.querySelector('main');
 const previous=main.inert,nav=$('deskNav'),navPrevious=nav.inert;main.inert=nav.inert=true;
 try{
   const name=provided??(copy||!documentName?await askDocumentName(copy):documentName);
   if(name===null||generation!==workspaceGeneration)return false;
   if(copy&&!sessionCheckpointId)throw Error('Save the original first.');
   if(!await flushWorkspace()||generation!==workspaceGeneration||workspaceId!==id||conflictBlocked)return false;
   const oldToken=sessionCheckpointId;
   if(copy||!documentName){
     const record=await api.commit({id,name,copy,expected:workspaceBaseline,checkpoint:copy?oldToken:null});
     if(copy){
       workspaceId=record.metadata.id;desk.id='analysis.'+workspaceId;
       state.scopeIds=record.snapshot.scopeIds;
       renderSectionPanel();
     }
     workspaceBaseline=globalThis.ItemBloomSaveGuard.fingerprint(record);
     documentName=record.metadata.documentName;
     documentCreated=record.metadata.createdAt||documentCreated;
   }
   sessionCheckpointId=null;sessionNewDraft=false;sessionChanged=false;
   if(!leaving){
     try{sessionCheckpointId=await api.checkpoint(workspaceId);}catch{sessionCheckpointId=null;}
   }
   sessionCanDiscard=!!sessionCheckpointId;
   if(oldToken&&!copy)await api.clearCheckpoint(oldToken).catch(()=>{});
   publishSessionState();
   return true;
 }finally{main.inert=previous;nav.inert=navPrevious;savingDocument=false;showDocumentState();}
}
function explicitSave(copy){commitAnalysis(copy).catch(error=>alert(error.message));}
$('saveDocument').onclick=()=>explicitSave(false);
$('saveDocumentAs').onclick=()=>explicitSave(true);
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&state.data){
   e.preventDefault();
   if(!document.querySelector('dialog[open]'))explicitSave(e.shiftKey);
 }
});

function safeWorkspaceMeta(){
 if(!state.data)return null;
 const linked=state.linkedAssessment||{};
 return {documentName,createdAt:documentCreated,draft:documentName?'no':'yes',sectionSummary:state.attachedSections.length?String(state.attachedSections.length+1)+' sections':'',id:workspaceId,source:state.data.provider||state.data.sourceSchema||'Imported',filename:state.data.filename||'Results',linkedAssessmentTitle:linked.title||'',grade:linked.grade||'',subject:linked.subject||'',section:sectionsDisplay(state.sectionsText)||linked.section||'',term:linked.term||'',schoolYear:linked.schoolYear||'',testType:linked.testType||'',otherTestType:linked.otherTestType||'',itemCount:state.data.itemCount,learnerCount:state.data.examineeCount,updatedAt:new Date().toISOString()};
}
function showSaveFailure(){showDocumentState();
 let status=$('localSaveStatus');
 if(!status){
  status=el('p',{id:'localSaveStatus',class:'notice',role:'status'});
  const retry=el('button',{type:'button',class:'light'},'Retry save');
  retry.addEventListener('click',()=>{conflictBlocked=false;void flushWorkspace();});
  status.append(el('span',{},'Local save failed. Keep this workspace open and retry before closing or replacing it. '),retry);
  document.querySelector('main').prepend(status);
 }
 status.hidden=false;
}
function clearVerifiedSaveWarning(){
 if(loadingWorkspace||conflictBlocked||!lastSaveOk||dirtyRevision!==persistedRevision)return;
 const status=$('localSaveStatus');if(status)status.hidden=true;
}
function currentWorkspaceSnapshot(){return {data:state.data,key:state.key,originalKey:state.originalKey,points:state.points,modes:state.modes,choiceCount:state.choiceCount,threshold:state.threshold,groupPercent:state.groupPercent,statisticalProfile:state.statisticalProfile,groupSizeOverride:state.groupSizeOverride,edits:state.edits,linkedAssessment:state.linkedAssessment,competencyMap:state.competencyMap,paper:state.paper,manualMode:state.manualMode,sectionsText:state.sectionsText,statisticalMethodologyVersion:parser.profiles.version(state.statisticalProfile),bloomMap:state.bloomMap,attachedSections:state.attachedSections,scopeIds:state.scopeIds,reportSettings:state.reportSettings,view:state.view};}
async function resolveWorkspaceConflict(error){
 conflictBlocked=true;clearTimeout(saveTimer);saveTimer=null;
 const api=globalThis.ItemBloomWorkspace,guard=globalThis.ItemBloomSaveGuard;
 const choice=await guard.choose('A newer Item Analysis workspace exists. Your pending edits were preserved in a recovery copy. Choose Reload latest, Save as Copy, or Cancel to keep editing.');
 const recovery=await api.load(error.recoveryId);
 if(!recovery)throw Error('Recovery copy is unavailable; keep this editor open.');
 recovery.metadata={...recovery.metadata,...safeWorkspaceMeta(),id:error.recoveryId,filename:(safeWorkspaceMeta().filename||'Analysis')+(choice==='copy'?' (Copy)':' (Recovery)')};
 const recovered=currentWorkspaceSnapshot();recovered.scopeIds=recovered.scopeIds.map(id=>id===workspaceId?error.recoveryId:id);await api.save(recovery.metadata,recovered,recovery.baseline);
 if(choice==='cancel'){showSaveFailure();return false;}
 const id=choice==='copy'?error.recoveryId:workspaceId;
 await loadWorkspace(id);clearVerifiedSaveWarning();return true;
}
async function saveWorkspace(){
 if(conflictBlocked)return false;
 if(loadingWorkspace||!state.data||!workspaceId)return true;
 if(dirtyRevision<=Math.max(persistedRevision,queuedRevision))return saveSerial;
 const meta=safeWorkspaceMeta();
 const rev=dirtyRevision;queuedRevision=rev;
 const snapshot=currentWorkspaceSnapshot(),generation=workspaceGeneration;
 saveSerial=saveSerial.catch(()=>false).then(async()=>{
  if(generation!==workspaceGeneration||conflictBlocked){if(queuedRevision===rev)queuedRevision=persistedRevision;return false;}
  try{
   // IndexedDB performs its own structured clone on put(); avoid a duplicate full-sized clone.
   workspaceBaseline=await globalThis.ItemBloomWorkspace.save(meta,snapshot,workspaceBaseline)??workspaceBaseline;
   persistedRevision=Math.max(persistedRevision,rev);lastSaveOk=true;
   clearVerifiedSaveWarning();
   // The Home list refreshes once on close, not after each keystroke/save.
   return true;
  }catch(error){
   lastSaveOk=false;if(queuedRevision===rev)queuedRevision=persistedRevision;console.error('Local workspace save failed:',error);
   if(error?.code==='SAVE_CONFLICT'){try{return await resolveWorkspaceConflict(error)}catch(recoveryError){console.error('Conflict recovery failed:',recoveryError);}}
   showSaveFailure();
   return false;
  }
 });
 return saveSerial;
}
function publishSessionState(){showDocumentState();if(window.parent!==window)window.parent.postMessage({type:'IB_WORKSPACE_SESSION_STATE',ready:!loadingWorkspace,changed:sessionChanged,newDraft:sessionNewDraft,canDiscard:sessionCanDiscard,needsName:!!state.data&&!documentName,title:documentName||state.data?.filename||'Item Analysis'},tosTargetOrigin);}
function scheduleWorkspaceSave(){
 if(loadingWorkspace||!state.data||!workspaceId)return;
 logChange();sessionChanged=true;publishSessionState();dirtyRevision++;
 clearTimeout(saveTimer);saveTimer=setTimeout(()=>{saveTimer=null;void saveWorkspace();},950);
}
async function flushWorkspace(){
 clearTimeout(saveTimer);saveTimer=null;
 await saveSerial;
 while(state.data&&workspaceId&&dirtyRevision>persistedRevision){
  if(!await saveWorkspace())return false;
 }
 return dirtyRevision===persistedRevision&&lastSaveOk;
}

async function loadWorkspace(id){
 loadingWorkspace=true;
 try{
 const record=await globalThis.ItemBloomWorkspace.load(id);
 if(!record)throw Error('Saved Item Analysis record not found.');
 const a=record.snapshot;let checkpointReady=false;try{checkpointReady=await globalThis.ItemBloomWorkspace.checkpoint(record.metadata.id);}catch(error){console.warn('Discard checkpoint unavailable:',error);}
 setCSV(a.data,true);workspaceId=record.metadata.id;restoreView();
 documentName=record.metadata.draft==='yes'?'':ItemBloomDocuments.nameOf(record.metadata);
 documentCreated=record.metadata.createdAt||record.metadata.updatedAt||'';workspaceBaseline=record.baseline;sessionCheckpointId=checkpointReady||null;sessionNewDraft=false;sessionCanDiscard=checkpointReady;sessionChanged=false;conflictBlocked=false;dirtyRevision=0;persistedRevision=0;queuedRevision=0;lastSaveOk=true;
 state.key=a.key.map(x=>[...x]);state.originalKey=a.originalKey.map(x=>[...x]);state.points=[...a.points];state.modes=[...a.modes];state.choiceCount=a.choiceCount;state.threshold=Number(a.threshold??75);state.groupPercent=Number(a.groupPercent??27);state.statisticalProfile=parser.profiles.normalize(a.statisticalProfile||{preset:'legacy-v1'});state.groupSizeOverride=a.groupSizeOverride??null;state.edits=a.edits||[];state.linkedAssessment=a.linkedAssessment||null;state.competencyMap=a.competencyMap||[];state.bloomMap=a.bloomMap||[];state.reportSettings={learnerScale:'profile',...a.reportSettings};
 if(state.reportSettings.linkSuccess===undefined&&Number.isFinite(state.reportSettings.interventionThreshold))state.reportSettings.linkSuccess=false;state.attachedSections=a.attachedSections||[];state.scopeIds=(a.scopeIds||[]).filter(id=>id===workspaceId||state.attachedSections.some(s=>s.id===id));state.paper=a.paper||null;state.manualMode=a.manualMode||null;state.sectionsText=String(a.sectionsText||'');$('analysisSections').value=state.sectionsText||state.linkedAssessment?.section||'';state.undo=[];state.redo=[];state.analysis=null;
 $('passThreshold').value=state.threshold;$('groupPercent').value=String(state.groupPercent);renderChoiceCount();updateHistoryButtons();renderImport();switchView('import');await refreshAssessmentOptions();renderPaperPreview();recalculate();if(state.analysis&&!sourceReview()){switchView('analysis');}
 }finally{resetChanges();loadingWorkspace=false;sessionChanged=false;publishSessionState();}
}

function snapshotKeyEditor(){return {key:state.key.map(a=>[...a]),points:[...state.points],modes:[...state.modes],choiceCount:state.choiceCount};}
function sameSnapshot(a,b){return JSON.stringify(a)===JSON.stringify(b);}
// Keep identity, disk checkpoints and view state outside the document history.
const changes={past:[],future:[],last:null,field:null,at:0,replaying:false};
function historyImage(){
 const {view,...data}=currentWorkspaceSnapshot();
 data.scopeIds=data.scopeIds.map(id=>id===workspaceId?null:id);
 return JSON.stringify(data);
}
function resetChanges(){
 changes.past=[];changes.future=[];changes.field=null;
 changes.last=state.data?historyImage():null;updateHistoryButtons();
}
function updateHistoryButtons(){
 for(const [id,stack,label] of [['undoKey',changes.past,'Undo'],['redoKey',changes.future,'Redo']]){
  $(id).disabled=!stack.length;$(id).title=label+' · '+stack.length+' available';
 }
 $('analysisHistory').hidden=!state.data;
}
function logChange(){
 if(changes.replaying)return;
 const now=historyImage();
 if(now===changes.last)return;
 const active=document.activeElement;
 const field=active?.matches('input[type=text],input[type=number],textarea')?active:null;
 if(changes.last&&!(field&&field===changes.field&&Date.now()-changes.at<800)){
  changes.past.push(changes.last);
  let size=0;
  for(let i=changes.past.length-1;i>=0;i--){
   size+=changes.past[i].length;
   if(changes.past.length-i>HISTORY_LIMIT||(size>12000000&&i<changes.past.length-1)){changes.past.splice(0,i+1);break}
  }
 }
 changes.last=now;changes.field=field;changes.at=Date.now();changes.future=[];updateHistoryButtons();
}
function travel(from,to){
 if(!from.length||loadingWorkspace||changes.replaying||document.querySelector('dialog[open]'))return;
 changes.replaying=true;
 try{
  const view=state.view;
  to.push(changes.last);changes.last=from.pop();changes.field=null;
  const image=JSON.parse(changes.last);image.scopeIds=image.scopeIds.map(id=>id??workspaceId);
  image.points=image.points.map(v=>v===null?NaN:v);
  Object.assign(state,image,{analysis:null});
  clearTimeout(liveTimer);epoch++;snapshotUndo=null;invalidOptionInputs.clear();
  pendingTOS=null;pendingPaper=null;editingLearnerId=null;multipleEntryMode.clear();
  $('passThreshold').value=state.threshold;$('groupPercent').value=state.groupPercent;
  $('analysisSections').value=state.sectionsText||state.linkedAssessment?.section||'';
  renderChoiceCount();renderImport();renderAnswerKeyPreview();void refreshAssessmentOptions();
  switchView(view==='analysis'||view==='edit'&&isAggregate()?'import':view);
  recalculate();
  if(view==='analysis'&&state.analysis&&!sourceReview())switchView('analysis');
  updateHistoryButtons();scheduleWorkspaceSave();
 }finally{changes.replaying=false}
}
function undoKeyEdit(){travel(changes.past,changes.future)}
function redoKeyEdit(){travel(changes.future,changes.past)}
function historyPush(before){return !sameSnapshot(before,snapshotKeyEditor())}
function keyNotice(message){$('keyActionMessage').textContent=message;}
function updateAnalysisAction(){const valid=!!state.data&&(isAggregate()?validAggregate():validKey()),savedOnly=state.scopeIds.length>0&&!state.scopeIds.includes(workspaceId);$('tab-analysis').disabled=!state.data||(!valid&&!savedOnly);$('tab-analysis').title=valid||savedOnly?'View the current report.':readinessMessage(false);}
let pendingTOS=null,pendingPaper=null,liveTimer,epoch=0,snapshotUndo=null;
const defaultReports=['performance','mastery','items','reliability','consolidated','intervention'];
const picks=new Map();
function chosenReports(available){
 const wanted=Array.isArray(state.reportSettings.selected)?state.reportSettings.selected:defaultReports;
 const valid=reports.order.filter(id=>available[id].available);
 const selected=valid.filter(id=>wanted.includes(id));
 return selected.length?selected:valid.slice(0,1);
}
function proficiencyChecks(value,changed,compact=false){
 const box=el('fieldset',{class:'proficiencyChecks'});
 box.append(el('legend',{},'Learner & class proficiency'));
 const opts=['gadget','bea'].map(key=>{
  const band=parser.learnerBands(key);
  return [key,compact?band.shortTitle:band.title];
 });
 opts.push(['profile','Follow statistical preset']);
 const inputs=new Map(),note=el('small',{role:'status'});
 function sync(next){
  value=next;
  for(const [key,tick] of inputs){tick.checked=next===key||(next==='both'&&key!=='profile');tick.parentNode.hidden=key==='profile'&&next!=='profile'&&compact}
  note.textContent='';
 }
 for(const [key,name] of opts){
  const tick=el('input',{type:'checkbox',value:key}),label=el('label');
  if(key!=='profile'){
   const title=parser.learnerBands(key).title;
   label.title=title;tick.setAttribute('aria-label',title);
  }
  inputs.set(key,tick);label.append(tick,name);box.append(label);
  tick.onchange=()=>{
   let next;
   if(key==='profile')next=tick.checked?'profile':null;
   else next=inputs.get('gadget').checked?(inputs.get('bea').checked?'both':'gadget'):inputs.get('bea').checked?'bea':null;
   if(!next){sync(value);note.textContent='Keep one method selected.';return}
   sync(next);changed(next);
  };
 }
 box.append(note);sync(value);
 return {box,sync,get value(){return value}};
}
const reportScales=proficiencyChecks('both',value=>{
 state.reportSettings.learnerScale=value;
 invalidateAnalysis();recalculate();scheduleWorkspaceSave();
},true);
function updateChoices(available){
 const selected=available?chosenReports(available):[];
 for(const [id,tick] of picks){
  tick.disabled=!available?.[id].available;
  tick.checked=selected.includes(id);
  tick.parentNode.title=tick.disabled?(available?.[id].reason||'Complete results to view reports.'):'Include in preview and export';
 }
 reportScales.box.hidden=!selected.some(id=>id==='performance'||id==='consolidated');
 const scale=state.reportSettings?.learnerScale||'both';
 reportScales.sync(scale);
 $('selectReports').disabled=!selected.length;
 return selected;
}
function chooseReports(){
 const ids=[...picks].filter(([,tick])=>tick.checked&&!tick.disabled).map(([id])=>id);
 if(!ids.length){
  updateChoices(reports.available(state.analysis,currentWorkspaceSnapshot()));
  $('pageSubtitle').textContent='Keep at least one report selected.';return;
 }
 state.reportSettings.selected=ids;scheduleWorkspaceSave();
 scrollByReport.clear();
 if(state.view==='analysis')void paintReport();else viewReport();
}
for(const id of reports.order){
 const line=el('label',{class:'reportPick'}),tick=el('input',{type:'checkbox',id:'pick-'+id});
 tick.disabled=true;tick.onchange=chooseReports;picks.set(id,tick);
 line.append(tick,id==='intervention'?'Strategic Intervention Plan':reports.titles[id]);$('finalChoices').append(line);if(id==='performance')line.after(reportScales.box);
}
$('selectReports').onclick=()=>{for(const tick of picks.values())tick.checked=!tick.disabled;chooseReports()};
function snapshotInfo(){
 const t=state.linkedAssessment||pendingTOS;
 $('snapshotLabel').textContent=!t?'No TOS · map competencies for mastery and planning':t.manual?'Manual mapping':
 (pendingTOS?'Pending results · ':'Snapshot · ')+(t.sourceFile||t.title)+(t.importedAt?' · '+new Date(t.importedAt).toLocaleString():'')+(t.localMappingOverride?' · locally edited':'');
 if(pendingPaper)$('snapshotLabel').textContent+=' · '+pendingPaper.filename;
 $('restoreSnapshot').hidden=!snapshotUndo;
}
function sourceReview(){
 if(!state.data||!selectedSections().some(s=>s.id===workspaceId))return false;
 const d=state.data,r=d.keyReview;
 return (d.provider==='ZipGrade'&&d.scoringConfirmation!==JSON.stringify({key:state.key,points:state.points,modes:state.modes}))||
 !!(r&&(r.ambiguousSources.length||r.items.some(x=>x.status==='conflicting'))&&d.keyReviewConfirmation!==JSON.stringify(state.key));
}
function liveControls(){
 const active=!!state.data;
 $('tab-import').lastElementChild.textContent=active?'Edit Results':'＋ Add Results';
 $('editLive').hidden=!active||isAggregate();
 $('layoutButton').hidden=$('profileButton').hidden=!active;
 snapshotInfo();
 const missing=active&&state.data.entryMode!=='aggregate'?state.key.filter((v,i)=>state.points[i]!==0&&!v.length).length:0;
 $('tab-key').dataset.note=missing?missing+' missing':'';
 $('tab-key').classList.toggle('reviewNeeded',!!missing);
 const on=state.view==='analysis';
 $('tab-analysis').classList.toggle('active',on);
 if(on)$('tab-analysis').setAttribute('aria-current','page');else $('tab-analysis').removeAttribute('aria-current');
 if(!state.analysis)updateChoices(null);
}
function recalculate(){
 clearTimeout(liveTimer);
 if(!state.data)return;
 updateAnalysisAction();liveControls();
 if($('tab-analysis').disabled){$('liveScore').textContent=readinessMessage(false);return;}
 try{
  const a=state.analysis=computeScope();
  updateChoices(sourceReview()?null:reports.available(a,currentWorkspaceSnapshot()));
  const blanks=selectedSections().reduce((n,s)=>n+(s.snapshot.data.blankCells||0),0);
  $('liveScore').textContent=(sourceReview()?'Provisional · verify scoring in Item Analysis · ':'')+a.examineeCount+' learners · MPS '+decimal(a.mps)+'%'+
   (a.aggregateOnly?' · Counts only':blanks?' · '+blanks+' blanks count as incorrect':' · '+a.passed+' passed');
  if(state.view==='analysis'){renderAnalysis();void paintReport();}
 }catch(err){state.analysis=null;$('openReports').disabled=true;$('liveScore').textContent=err.message;}
}
function invalidateAnalysis(){
 state.analysis=null;setOutput(null);updateChoices(null);epoch++;$('livePaper').hidden=true;
 $('analysisDetails').hidden=true;$('openReports').disabled=true;
 updateAnalysisAction();clearTimeout(liveTimer);$('liveScore').textContent='Updating…';
 liveTimer=setTimeout(recalculate,90);
}
async function paintReport(){
 const a=state.analysis,token=++epoch,frame=$('livePaper');
 liveControls();frame.hidden=true;setOutput(null);
 $('analysisDetails').hidden=detailBox.hidden=$('deskDetails').hidden=false;
 detailBox.open=false;
 $('pageTitle').textContent='My Reports';
 $('pageSubtitle').textContent=a?.scope?.sections?.map(s=>s.name).join(' · ')||'Selected sections';
 if(!a||sourceReview())return;
 try{
  const snapshot={...currentWorkspaceSnapshot(),workspaceId,reportLearnerSections:selectedSections().map(s=>s.snapshot)};
  const available=reports.available(a,snapshot);
  const selected=updateChoices(available);
  if(!selected.length){$('pageSubtitle').textContent='No reports available for this selection.';return;}
  const prefs={...await initialReportDefaults(),...state.reportSettings};
  const resolvedLogo=await resolveReportLogo(snapshot,prefs).catch(()=>defaultLogo());
  if(token!==epoch||a!==state.analysis||state.view!=='analysis')return;
  const bundle=reports.build(a,snapshot,{...prefs,resolvedLogo},selected);
  // The parent binds accessible editing actions. The report itself cannot run scripts or load remote content.
  const policy=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src 'self' data:">`;
  const html=reports.html(bundle,{landscape:prefs.orientation!=='portrait',preview:true});
  if(!html.includes('<head>'))throw Error('Missing report header.');
  frame.pendingOutput={bundle,landscape:prefs.orientation!=='portrait',token};
  frame.srcdoc=html.replace('<head>','<head>'+policy+'<meta name="render-id" content="'+token+'">');
  frame.hidden=false;
  if(selected.includes('intervention')){
   const pending=bundle.plan.reviews.filter(r=>r.pending).length;
   $('pageSubtitle').textContent=pending?pending+' flagged items withheld · Click the competency column to review.':bundle.plan.rows.length+' selected competencies · '+(bundle.plan.unique??'Unconfirmed')+' target learners';
  }
 }catch(err){if(token===epoch)$('liveScore').textContent='Preview unavailable. '+err.message;}
}
function viewReport(){
 if(!state.analysis)recalculate();
 if(!state.analysis)return;
 performAnalysis();
}
function rememberMapping(){
 snapshotUndo={linkedAssessment:state.linkedAssessment,competencyMap:state.competencyMap,bloomMap:state.bloomMap};
}
$('restoreSnapshot').onclick=()=>{
 if(!snapshotUndo||!confirm('Restore the previous mapping in this analysis?'))return;
 const previous=snapshotUndo;rememberMapping();Object.assign(state,previous);
 $('analysisSections').value=state.sectionsText||state.linkedAssessment?.section||'';
 invalidateAnalysis();scheduleWorkspaceSave();renderImport();void refreshAssessmentOptions();
};
$('snapshotButton').onclick=()=>pickSource();
async function pickSource(paper=null,key='',known=''){
 const generation=workspaceGeneration;
 const d=el('dialog',{id:'snapshotPicker','aria-label':'Import TOS / Test Paper'}),body=el('div',{class:'dialogbody'});
 const select=el('select',{'aria-label':'Saved TOS'}),status=el('p',{role:'status'},'Loading assessments…');
 const cancel=el('button',{class:'light'},'Close'),apply=el('button',{class:'primary'},'Import snapshot');
 apply.disabled=true;cancel.onclick=()=>d.close();d.onclose=()=>d.remove();
 d.oncancel=e=>{if(cancel.disabled)e.preventDefault()};
 const browse=el('button',{type:'button',class:'light'},paper?'Use paper only':'Choose test paper…');
 browse.onclick=()=>{
  if(generation!==workspaceGeneration)return d.close();
  if(paper){
   if(!confirm('Import just the paper? Check that any current mapping matches these questions.'))return;
   acceptPaper(paper);
  }else $('testPaperFile').click();
  d.close();
 };
 if(paper)apply.textContent='Import both';
 body.append(el('h2',{},paper?'Link test paper to a TOS':'Import TOS / Test Paper'),
  el('p',{},paper?paper.filename+' · '+(known?'Check the linked TOS or select a replacement.':'Choose its TOS once for this device.'):'Choose a saved TOS or a DOCX, TXT or text PDF. Source files stay unchanged.'),select,status,apply,browse,cancel);
 d.append(body);document.body.append(d);d.showModal();
 try{
  const list=await requestTOS('list');
  for(const t of list){const o=el('option',{value:t.id},t.title+' · '+t.total+' items');o.disabled=!!state.data&&t.total!==state.data.itemCount;select.append(o);}
  if(paper){
   select.prepend(el('option',{value:''},'Select the matching TOS…'));
   select.value=known&&[...select.options].some(o=>o.value===known&&!o.disabled)?known:'';
   select.onchange=()=>apply.disabled=!select.value;
  }else select.selectedIndex=[...select.options].findIndex(o=>!o.disabled);
  apply.disabled=!select.value;
  status.textContent=!list.length?'Connect an assessment folder or save a TOS first.':state.data?'Only assessments with '+state.data.itemCount+' items can be imported.':'Results must have the same item count.';
  apply.onclick=async()=>{
   if(generation!==workspaceGeneration)return d.close();
   apply.disabled=cancel.disabled=browse.disabled=select.disabled=true;
   try{if(await chooseAssessment(select.value,paper,key))d.close();else status.textContent=$('linkedAssessmentNotice').textContent;}
   finally{apply.disabled=cancel.disabled=browse.disabled=select.disabled=false;}
  };
 }catch(err){status.textContent=err.message;}
};
$('layoutButton').onclick=()=>void openAnalysisSettings();
$('profileButton').onclick=editCompetencies;
$('editLive').onclick=()=>openIndividualEditor();
$('analysisView').prepend($('analysisDetails').querySelector('.inline-top'));
$('analysisView').querySelector('.inline-top>div').hidden=true;
const paperView=$('livePaper'),liveTools=el('div',{class:'workTools'});
const liveSlider=el('input',{type:'range',min:25,max:200,step:1,'aria-label':'Report zoom'});
const liveValue=el('output'),liveFit=el('button',{class:'light'},'Fit');
liveTools.append(liveFit,liveSlider,liveValue);paperView.before(liveTools);
let liveScale=null,fitWhole=false;
const scrollByReport=new Map();
const detailBox=el('details',{class:'deskBreakdown'});
$('analysisDetails').before(detailBox);
detailBox.append(el('summary',{},'Item statistics and recommendations'),$('analysisDetails'));
const desk=ItemBloomDesk.analysis({tools:liveTools,fit:liveFit,details:detailBox,
 fitPage:()=>{fitWhole=true;zoomPaper(null);},
 reset:()=>{if(!paperView.hidden&&liveScale===null)zoomPaper(null);}
});
function restoreView(){
 scrollByReport.clear();
 const prefs=desk.load('analysis.'+workspaceId);

 liveScale=typeof prefs.zoom==='number'?prefs.zoom:null;
 fitWhole=prefs.zoom==='page';
}
function pageNumber(){
 const pages=[...paperView.contentDocument.querySelectorAll('article.report')];
 const page=pages.filter(p=>p.getBoundingClientRect().top<paperView.clientHeight/2).length;
 $('deskCounter').textContent=pages.length?'Page '+Math.max(1,page)+' of '+pages.length:'';
}
function zoomKeys(event,reset){
 if((event.ctrlKey||event.metaKey)&&event.key==='0'){
  event.preventDefault();reset();return true;
 }
}
function zoomPaper(request,x=0,y=0){
 const doc=paperView.contentDocument;if(!doc?.body)return;
 const scroll=doc.scrollingElement||doc.documentElement;
 const old=Number(doc.body.style.zoom)||1;
 const left=(scroll.scrollLeft+x)/old,top=(scroll.scrollTop+y)/old;
 if(!doc.querySelector('article.report')||!paperView.clientWidth)return;
 if(request!=null)fitWhole=false;
 // Center the scaled page inside its own viewport without shifting print output.
 doc.body.style.marginInline='auto';
 const ratio=request??Math.min((paperView.clientWidth-18)/Math.max(1,doc.body.offsetWidth),
  fitWhole?(paperView.clientHeight-10)/doc.querySelector('article.report').offsetHeight:Infinity);
 const percent=Math.max(25,Math.min(200,Math.round(100*ratio)));
 liveScale=request==null?null:percent/100;
 doc.body.style.zoom=String(percent/100);liveSlider.value=String(percent);liveValue.textContent=percent+'%';
 scroll.scrollLeft=request==null?0:left*percent/100-x;
 scroll.scrollTop=top*percent/100-y;
 pageNumber();
 if(workspaceId)ItemBloomDesk.write('analysis.'+workspaceId,{zoom:liveScale??(fitWhole?'page':'width')});
}
liveFit.onclick=()=>{fitWhole=false;zoomPaper(null)};
liveSlider.oninput=()=>zoomPaper(Number(liveSlider.value)/100);
window.addEventListener('resize',()=>{if(state.view==='analysis'&&!paperView.hidden&&liveScale===null)zoomPaper(null);});
document.addEventListener('keydown',e=>{if(state.view==='analysis'&&!document.querySelector('dialog[open]'))zoomKeys(e,()=>zoomPaper(1));});
// Only the interactive frame receives these handlers. No controls enter print or Office output.
function bindPaperDrag(doc){
 let start=null,suppress=false;
 const root=doc.documentElement,scroller=doc.scrollingElement;
 doc.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.isPrimary===false||e.pointerType==='touch')return;
  suppress=false;
  start={id:e.pointerId,x:e.clientX,y:e.clientY,left:scroller.scrollLeft,top:scroller.scrollTop};
 });
 doc.addEventListener('pointermove',e=>{
  if(!start||e.pointerId!==start.id)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(!suppress){
   if(Math.hypot(dx,dy)<5)return;
   suppress=true;root.classList.add('grabbing');
   if(root.hasPointerCapture&&e.isTrusted)root.setPointerCapture(e.pointerId);
  }
  scroller.scrollTo(start.left-dx,start.top-dy);
 });
 function end(){start=null;root.classList.remove('grabbing')}
 for(const name of ['pointerup','pointercancel','lostpointercapture'])doc.addEventListener(name,end);
 doc.defaultView.addEventListener('blur',end);
 doc.addEventListener('dragstart',e=>e.preventDefault());
 doc.addEventListener('click',e=>{
  if(!suppress||e.detail===0)return;
  e.stopImmediatePropagation();e.preventDefault();suppress=false;
 },true);
}
function columnDialog(title,render,apply){
 const d=el('dialog',{class:'columnDialog','aria-label':title}),form=el('form',{class:'dialogbody'});
 const error=el('p',{role:'alert'}),save=el('button',{type:'submit',class:'primary'},'Apply');
 let dirty=false;
 const changed=()=>{dirty=true};
 form.append(el('h2',{},title));render(form,changed);
 form.append(error);if(apply)form.append(save);
 form.oninput=changed;
 d.oncancel=e=>{if(dirty&&!confirm('Discard changes to this column?'))e.preventDefault()};
 d.onclose=()=>d.remove();
 form.onsubmit=e=>{
  e.preventDefault();
  if(!apply)return;
  try{apply();d.close()}catch(err){error.textContent=err.message}
 };
 d.append(form);document.body.append(d);d.showModal();
}
// Build this view only on request. Learner identities never enter the printable table.
function reviewCompetency(index){
 const a=state.analysis,sections=selectedSections(),draft=structuredClone(state.reportSettings);
 const snapshot={...currentWorkspaceSnapshot(),workspaceId,reportLearnerSections:sections.map(s=>s.snapshot)};
 const cfg=draft.strategy??={entries:{},reviews:{}};
 cfg.entries??={};cfg.reviews??={};
 const compute=()=>reports.interventionPlan(a,snapshot,draft);
 const original=reports.reportMastery(a,snapshot).rows[index];
 if(!original)return;
 columnDialog('Competency review',(form,changed)=>{
  form.classList.add('competencyReview');
  form.append(el('h3',{},original.text),el('p',{},'Reported mastery · '+decimal(original.mastery)+'% · '+reports.reportMasteryBand(original)));
  const items=el('div'),summary=el('div'),people=el('div');
  const include=el('input',{type:'checkbox'}),label=el('label',{class:'planCheck'});
  label.append(include,'Include in intervention plan');
  const auto=el('button',{type:'button',class:'light'},'Use automatic selection');
  form.append(items,summary,label,auto,people);
  function refresh(){
   const plan=compute(),row=plan.all.find(r=>r.index===index);
   const key='lc:'+row.id;
   const saveChoice=value=>{
    if(value==null){if(cfg.entries[key])delete cfg.entries[key].include}
    else (cfg.entries[key]??={}).include=value;
    changed();refresh();
   };
   include.checked=row.included;
   include.disabled=!row.usable.length&&!row.included;
   include.onchange=()=>saveChoice(include.checked);
   auto.hidden=row.saved.include===undefined;auto.onclick=()=>saveChoice(null);
   items.replaceChildren();summary.replaceChildren();people.replaceChildren();
   for(const x of row.evidence){
    const item=a.perItem[x.number-1],line=el('div',{class:'evidenceLine'});
    const choice=el('select',{'aria-label':'Review item '+x.number});
    for(const [v,name] of [['',x.reasons.length?'Needs review':'Use item'],['valid','Confirmed valid'],['exclude','Exclude from evidence'],['review','Flag for review']])choice.append(el('option',{value:v},name));
    choice.value=x.decision||'';
    choice.onchange=()=>{
     if(choice.value)cfg.reviews[x.number]={signature:x.signature,decision:choice.value};
     else delete cfg.reviews[x.number];
     changed();refresh();
    };
    line.append(el('span',{},'Q'+x.number+' · '+item.difficulty+' · '+decimal(item.p*100)+'% correct'),choice);
    if(x.stem)line.append(el('small',{},x.stem));
    if(x.reasons.length||x.pending||x.excluded)line.append(el('small',{class:x.pending?'notice':'subtle'},(x.pending?'Pending review. ':x.excluded?'Excluded. ':'')+x.reasons.join(' ')));
    items.append(line);
   }
   summary.append(el('p',{},row.usable.length?'Intervention evidence · '+row.usable.length+' of '+row.evidence.length+' items · '+decimal(row.mastery)+'%':'No usable items. Review the flagged questions before recommending support.'));
   if(row.usable.length!==row.evidence.length)summary.append(el('p',{class:'subtle'},'Pending and excluded items do not count toward intervention. Reported scores stay unchanged.'));
   if(!plan.full){people.append(el('p',{},'Individual responses are required to identify learners and compute their scores.'));return}
   if(!row.usable.length)return;
   const eligible=new Set(row.usable.map(x=>x.number));
   const map=a.perItem.map(x=>eligible.has(x.item)?0:null);
   const below=new Set(row.recommended),chosen=new Set(row.chosen.map(p=>p.id));
   people.append(el('h3',{},below.size+' of '+a.examineeCount+' below '+state.threshold+'%'));
   if(row.mode!=='auto')people.append(el('p',{class:'subtle'},row.target+' · The selected group may differ from learners below the threshold.'));
   const wrap=el('div',{class:'learnerScroll'}),table=el('table'),head=table.createTHead().insertRow();
   for(const name of ['Learner','Roll no.','Section','Score','Percentage','Status'])head.append(el('th',{scope:'col'},name));
   const body=table.createTBody(),records=[];
   let pos=0;
   for(const section of sections){
    const s=section.snapshot;
    const result=parser.learnerCompetencyEvidence(s.data,s.key,state.points,state.modes,Array(state.data.itemCount).fill(state.choiceCount),[original],map,state.threshold,false,true)[0];
    const assigned=section.id===workspaceId?state.sectionsText.trim():section.name;
    s.data.learners.forEach((l,j)=>{
     const person=plan.people[pos++],score=result.scores[j];
     const low=below.has(person.id);
     const status=(low?'Below':'Met')+(row.included&&chosen.has(person.id)?' · Targeted':'');
     records.push({low,values:[l.nameMissing?'Learner '+pos+' (unnamed)':person.name,l.roster&&l.roster!=='0'?l.roster:'—',assigned||l.section||state.linkedAssessment?.section||'—',score.earned+' / '+score.possible,decimal(score.percent)+'%',status]});
    });
   }
   for(const entry of records.sort((x,y)=>Number(y.low)-Number(x.low))){
    const tr=body.insertRow();for(const value of entry.values)tr.insertCell().textContent=value;
   }
   wrap.append(table);people.append(wrap);
  }
  refresh();
 },()=>{
  if(a!==state.analysis)throw Error('Results changed. Reopen this competency.');
  state.reportSettings.strategy=cfg;scheduleWorkspaceSave();void paintReport();
 });
}
function planColumn(field,title,index){
 const draft=structuredClone(state.reportSettings),a=state.analysis;
 const snapshot={...currentWorkspaceSnapshot(),workspaceId,reportLearnerSections:selectedSections().map(s=>s.snapshot)};
 const compute=()=>reports.interventionPlan(a,snapshot,draft);
 const selected=compute().rows[index]?.id;
 columnDialog(title,(form,changed)=>{
  if(field==='row'||field==='baseline')form.classList.add('planRow');
  ItemBloomPlanEditor(form,draft,compute,changed,()=>{
   const d=form.closest('dialog');
   if(d.dispatchEvent(new Event('cancel',{cancelable:true}))){d.close();switchView('key')}
  },{field,selected});
 },()=>{
  if(state.analysis!==a)throw Error('Results changed. Reopen this column.');
  if(!draft.strategy)return;
  state.reportSettings.strategy=draft.strategy;scheduleWorkspaceSave();void paintReport();
 });
}
function scoreColumn(title,rows,col,byItem){
 const a=state.analysis,d=state.data,scope=selectedSections();
 const local=scope.length===1&&scope[0].id===workspaceId;
 const ids=byItem?[...new Set(rows.map(r=>Number(r.cells[0].textContent)).filter(n=>Number.isInteger(n)&&n>0&&n<=d.itemCount))]:[];
 const counts=d.entryMode==='aggregate',inputs=[],options=[],responses=[];
 const optionTotals=isOptionCounts()&&/selection|option|frequency/i.test(title);
 const responseList=!isAggregate()&&ids.length===1&&/correct|selection|frequency|^DL$/i.test(title);
 const canEdit=local&&ids.length>0;
 columnDialog(title,form=>{
  form.append(el('p',{class:'subtle'},'Calculated from '+a.examineeCount+' examinees · '+a.perItem.filter(x=>x.p!==null).length+' scored items. '+(canEdit?'Edit the source below to recalculate.':'Only source data can change calculated results.')));
  for(const row of rows){
   const cell=row.cells[col];if(!cell)continue;
   const line=el('div',{class:'columnValue'});
   const label=byItem?'Q'+row.cells[0].textContent+(row.closest('[data-report="distractors"]')?' · '+row.cells[1].textContent:''):row.cells[0].textContent;
   line.append(el('span',{},label),el('strong',{},cell.textContent||'—'));form.append(line);
  }
  if(canEdit)for(const n of ids){
   const j=n-1;
   if(optionTotals){
    for(let i=0;i<state.choiceCount;i++){
     const letter=String.fromCharCode(65+i);
     const label=el('label',{},'Q'+n+' · Option '+letter);
     const input=el('input',{type:'number',min:0,max:d.examineeCount,required:'',step:1});
     input.value=d.optionCounts[j][letter]||0;
     label.append(input);form.append(label);options.push({j,letter,input});
    }
    continue;
   }
   const label=el('label',{},'Q'+n+(counts?' · Number correct':' · Accepted answer(s)'));
   const input=counts?el('input',{type:'number',min:0,max:d.examineeCount,step:1,required:''}):el('input',{type:'text',maxlength:40});
   input.value=counts?d.correctCounts[j]:state.key[j].join(', ');
   label.append(input);form.append(label);inputs.push({j,input});
   if(!counts)form.append(el('small',{},state.points[j]+' pt · '+(state.modes[j]==='all'?'All required':'Any one')+' · Separate choices with commas.'));
  }
  if(canEdit&&responseList){
   const j=ids[0]-1,list=el('details');list.append(el('summary',{},'Responses for Q'+(j+1)));
   for(const learner of d.learners){
    const label=el('label',{},learner.name),input=el('input',{maxlength:20});
    input.value=learner.answers[j];label.append(input);list.append(label);
    responses.push({learner,j,input});
   }
   form.append(list);
  }
  const link=(text,fn)=>{const b=el('button',{type:'button',class:'light'},text);b.onclick=()=>{
    const dialog=form.closest('dialog');if(!dialog.dispatchEvent(new Event('cancel',{cancelable:true})))return;
    dialog.close();fn();
  };form.append(b)};
  if(!counts&&local&&!ids.length)link('Review scoring rules',()=>switchView('key'));
  link(local?'Review results':'Review sections',()=>switchView('import'));
 },canEdit?()=>{
  if(a!==state.analysis)throw Error('Results changed. Reopen this column.');
  if(optionTotals){
   const totals=new Map();
   for(const {j,input} of options){
    totals.set(j,(totals.get(j)||0)+input.valueAsNumber);
    if(totals.get(j)>d.examineeCount)throw Error('Q'+(j+1)+' exceeds the number of examinees.');
   }
   for(const {j,letter,input} of options)d.optionCounts[j][letter]=input.valueAsNumber;
   invalidateAnalysis();renderAggregateGrid();refreshReadiness();scheduleWorkspaceSave();
  }else if(counts){
   for(const {j,input} of inputs)d.correctCounts[j]=input.valueAsNumber;
   invalidateAnalysis();renderAggregateGrid();refreshReadiness();scheduleWorkspaceSave();
  }else{
   const key=structuredClone(state.key);
   for(const {j,input} of inputs){
    const values=[...new Set(input.value.trim().toUpperCase().split(/[ ,/]+/).filter(Boolean))].sort();
    if((!values.length&&state.points[j]>0)||values.some(v=>!/^[A-JT]$/.test(v)||v==='T'&&!isTrueFalseItem(j)||!keyWithinChoices(v,j)))throw Error('Check the accepted choices for Q'+(j+1)+'.');
    key[j]=values;
   }
   const edits=[];
   for(const {learner,j,input} of responses){
    if(input.value===learner.answers[j])continue;
    const parsed=parser.responseToken(input.value);
    if(!parsed.valid||[...parsed.value].some(v=>v==='T'&&!isTrueFalseItem(j)||!keyWithinChoices(v,j)))throw Error('Check the response for '+learner.name+'.');
    edits.push({learner,j,value:parsed.value});
   }
   if(edits.length){
    for(const {learner,j,value} of edits){
     state.edits.push({learner:learner.id,item:j+1,from:learner.answers[j],to:value});
     learner.answers[j]=value;
    }
    updateResponseSummary();renderResponseGrid();scheduleWorkspaceSave();
   }
   editorMutation(()=>state.key=key);
   if(sourceReview())switchView('key');
  }
 }:null);
}
// Keep learner identities out of report HTML, print, Word and Excel.
function showProficiencyGroup(view,level,title){
 const a=state.analysis;
 if(!a?.proficiency)return;
 const records=[];
 let index=0;
 for(const section of selectedSections()){
  const primary=section.id===workspaceId;
  const assigned=primary?state.sectionsText.trim():section.name;
  for(const learner of section.snapshot.data.learners){
   const i=index++;
   if(view.levels[i]!==level)continue;
   const sectionName=assigned||learner.section||state.linkedAssessment?.section||'—';
   const name=learner.nameMissing?'Learner '+(i+1)+' (unnamed)':learner.name;
   const roll=learner.roster&&learner.roster!=='0'?learner.roster:'—';
   records.push([name,roll,sectionName,a.totals[i]+' / '+a.total,decimal(a.pct[i])+'%']);
  }
 }
 if(index!==a.examineeCount||records.length!==view.counts[level]){
  alert('Results have changed. Reopen My Reports to refresh the list.');return;
 }
 const dialog=el('dialog',{class:'learnerList','aria-label':title});
 const body=el('div',{class:'dialogbody'});
 body.append(el('h2',{},title),el('p',{class:'subtle'},records.length+' of '+a.examineeCount+' learners · Passing threshold '+a.threshold+'%'));
 if(records.length){
  const wrap=el('div',{class:'learnerScroll'}),table=el('table');
  const head=table.createTHead().insertRow();
  for(const name of ['Learner','Roll no.','Section','Score','Percentage'])head.append(el('th',{scope:'col'},name));
  const rows=table.createTBody();
  for(const record of records){
   const row=rows.insertRow();
   for(const value of record)row.insertCell().textContent=value;
  }
  wrap.append(table);body.append(wrap);
  if(records.some(r=>r.includes('—')))body.append(el('p',{class:'subtle'},'— indicates a missing roll number or section.'));
 }else body.append(el('p',{},'No learners in this range.'));
 const close=el('button',{type:'button',class:'light'},'Close');
 close.onclick=()=>dialog.close();body.append(close);
 dialog.onclose=()=>dialog.remove();
 dialog.append(body);document.body.append(dialog);dialog.showModal();
}
function sectionColumn(){
 const field=el('input',{maxlength:180});field.value=$('analysisSections').value;
 columnDialog('Sections',form=>{
  const label=el('label',{},'Current section');label.append(field);form.append(label);
  for(const s of state.attachedSections)form.append(el('p',{},s.name));
 },()=>{
  if(state.attachedSections.some(s=>s.name.trim().toLowerCase()===(field.value.trim()||'Current section').toLowerCase()))throw Error('Choose a unique section name.');
  $('analysisSections').value=field.value;$('analysisSections').dispatchEvent(new Event('change'));
 });
}

$('livePaper').onload=()=>{
 const doc=paperView.contentDocument;
 if(!doc?.body||paperView.hidden||Number(doc.querySelector('meta[name=render-id]')?.content)!==epoch)return;
 // Paginate from the parent so the preview can keep its script-free policy.
 const {landscape,bundle}=paperView.pendingOutput;
 reports.paginateReports(landscape?297:210,landscape?210:297,bundle.meta.repeatTableHeadings===true,doc);
 setOutput(paperView.pendingOutput);
 zoomPaper(liveScale);
 const shown='final';
 const pos=scrollByReport.get(shown);
 if(pos)doc.scrollingElement.scrollTo(pos.x,pos.y);
 pageNumber();
 doc.addEventListener('scroll',()=>{
  if(doc!==paperView.contentDocument||paperView.hidden||state.view!=='analysis')return;
  const scroller=doc.scrollingElement;
  scrollByReport.set(shown,{x:scroller.scrollLeft,y:scroller.scrollTop});
  pageNumber();
 },{passive:true});
 doc.addEventListener('keydown',ItemBloomDesk.key);
 doc.addEventListener('wheel',e=>{
  if(!(e.ctrlKey||e.metaKey)||!e.deltaY)return;
  e.preventDefault();zoomPaper(Number(liveSlider.value)/100+(e.deltaY<0?.05:-.05),e.clientX,e.clientY);
 },{passive:false});
 doc.addEventListener('keydown',e=>zoomKeys(e,()=>zoomPaper(1)));
 const style=doc.createElement('style');
 bindPaperDrag(doc);
 style.textContent='@media screen{.showAreas .rowEdit[data-edit],.rowEdit[data-edit]:hover{outline:none;box-shadow:inset 0 1px #327bc4,inset 0 -1px #327bc4}.hotColumn.rowEdit{box-shadow:inset 0 2px #327bc4,inset 0 -2px #327bc4}}@media print{body.preview-mode{zoom:1!important;margin:0!important}}@media screen{html,body{cursor:grab;user-select:none;-webkit-user-select:none}html.grabbing *{cursor:grabbing!important}.hotColumn{background:#e6f2ff!important}[data-edit]{cursor:pointer}.showAreas [data-edit]{outline:1px dashed #2977c9;outline-offset:-1px;background:#499ce80d}[data-edit]:is(:hover,:focus-visible){outline:2px solid #327bc4;outline-offset:-2px;background:#499ce81a}}';
 doc.head.append(style);doc.body.classList.toggle('showAreas',$('showAreas').checked);
 function edit(node,label,fn){
  node.title=label;node.tabIndex=0;node.dataset.edit=label;node.setAttribute('aria-label',label);
  const activate=()=>{if(doc===paperView.contentDocument&&!paperView.hidden&&state.analysis)fn()};
  node.onclick=activate;
  node.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();activate()}};
 }
 const settings=()=>void openAnalysisSettings();
 doc.querySelectorAll('header,aside').forEach(n=>edit(n,'Report settings',settings));
 
 const metaKeys={'Grade':'grade','Grade Level':'grade','Subject':'subject','Learning Area':'subject','Term':'term','Assessment type':'testType','School year':'schoolYear','School':'school','Teacher':'teacher','School Head':'approvedBy','Interpretation preset':'profile'};
 function metric(title,value){
  if(/criterion|threshold|^passed$|passing rate/i.test(title))return openAnalysisSettings('threshold');
  if(/^Class proficiency/i.test(title))return openAnalysisSettings('learnerScale');
  if(/proficiency|interpretation/i.test(title))return openAnalysisSettings('proficiency');
  if(/target learner/i.test(title))return planColumn('target',title);
  if(/^(Class|Section\(s\))$/.test(title))return sectionColumn();
  if(Object.hasOwn(metaKeys,title))return openAnalysisSettings(metaKeys[title]);
  return scoreColumn(title+' · '+value,[],0,false);
 }
 for(const table of doc.querySelectorAll('.meta-six,.metric-grid')){
  for(const row of table.rows)for(let i=0;i<row.cells.length;i+=2){
   const pair=[row.cells[i],row.cells[i+1]],title=pair[0].textContent.trim();
   if(title)for(const cell of pair)edit(cell,title,()=>metric(title,pair[1].textContent));
  }
 }
 doc.querySelectorAll('.signatures').forEach(block=>edit(block,'Edit signatories',()=>openAnalysisSettings('sign')));
 for(const section of doc.querySelectorAll('article section')){
  const id=section.closest('article').dataset.report;
  if(id==='intervention'){
   const title=section.querySelector('h2').textContent;
   const key=title==='Objective'?'evidence':title.startsWith('Objective of')?'objective':'baseline';
   section.querySelectorAll('h2,p').forEach(n=>edit(n,title,()=>planColumn(key,title)));
  }
  for(const table of section.querySelectorAll('table:not(.metric-grid)')){
   const rows=Array.from(table.tBodies[0].rows);
   if(id==='intervention'){
    const priorities=()=>planColumn('baseline','Intervention priorities');
    for(const cell of table.tHead?.rows[0]?.cells||[])edit(cell,'Intervention priorities',priorities);
    for(const row of rows){
     edit(row.cells[0],'Review competencies and items',priorities);
     const block=Array.from(row.cells).slice(1);
     const open=()=>planColumn('row','Intervention details',Number(row.dataset.sourceRow??row.sectionRowIndex));
     for(const cell of block){
      edit(cell,'Edit intervention details',open);
      cell.classList.add('rowEdit');
      cell.onmouseenter=()=>block.forEach(n=>n.classList.add('hotColumn'));
      cell.onmouseleave=()=>block.forEach(n=>n.classList.remove('hotColumn'));
      if(cell!==block[0])cell.tabIndex=-1;
     }
    }
    continue;
   }
   const distribution=id==='performance'&&table.dataset.scale&&state.analysis.proficiencyViews.find(v=>v.method===table.dataset.scale);
   if(distribution)edit(section.querySelector('h2'),'Change learner proficiency scale',()=>openAnalysisSettings('learnerScale'));
   const levels=distribution?distribution.band.labels.slice().reverse():[];
   const item=['items','reconstruction','distractors'].includes(id);
   for(const head of table.tHead?.rows[0].cells||[]){
    const col=head.cellIndex,title=head.textContent.trim();
    const cells=[head,...rows.map(row=>row.cells[col]).filter(Boolean)];
    for(const cell of cells){
     const row=cell.parentElement;
     const hover=on=>cells.forEach(c=>c.classList.toggle('hotColumn',on));
     cell.onmouseenter=()=>hover(true);cell.onmouseleave=()=>hover(false);
     if(distribution){
      if(col===0)edit(cell,'Learner proficiency settings',()=>openAnalysisSettings('learnerScale'));
      else{
       edit(cell,'View learners · '+title,()=>showProficiencyGroup(distribution,levels[col-1],distribution.band.shortTitle+' · '+title));
       if(cell!==head)cell.tabIndex=-1;
      }
      continue;
     }
     if(title==='Mastery interpretation'&&cell!==head&&row.hasAttribute('data-competency')){
      cell.onmouseenter=cell.onmouseleave=null;
      edit(cell,'Review competency · '+row.cells[id==='mastery'?1:0].textContent+' · '+cell.textContent,()=>reviewCompetency(Number(row.dataset.competency)));
      continue;
     }
     edit(cell,title,()=>{
      const subset=cell===head?rows:[row];

      const ranked=id==='mastery'&&table.tHead.rows[0].cells[0].textContent==='Rank';
      if(ranked||title==='Competency'){
       const itemIndex=Number(row.cells[0].textContent)-1;
       const index=ranked?Number(row.dataset.competency):state.competencyMap[itemIndex];
       return editCompetencies('column',cell===head?undefined:index);
      }
      if(table.classList.contains('competency-distribution'))return openAnalysisSettings('mastery');
      if(/proficiency/i.test(title)||table.classList.contains('compact-table')&&id==='performance'&&!section.querySelector('.competency-distribution'))return openAnalysisSettings('proficiency');
      if(/^(Di|Upper correct|Lower correct|Option Di|Discrimination|BEA Di band)$/i.test(title))return openAnalysisSettings('discrimination');
      if(/^(Difficulty|BEA DL band)$/i.test(title))return openAnalysisSettings('difficulty');
      if(id==='consolidated'&&title==='Section')return sectionColumn();
      scoreColumn(title,subset,col,item);
     });
    }
   }
  }
 }
};

function editorMutation(mutator,notice){
 const before=snapshotKeyEditor();mutator();
 if(!historyPush(before))return false;
 if(state.choiceCount<minimumChoiceCount())state.choiceCount=minimumChoiceCount();
 invalidateAnalysis();renderKeys();refreshReadiness();renderAnswerKeyPreview();
 if(notice)keyNotice(notice);scheduleWorkspaceSave();return true;
}
// The choices floor covers both the accepted key and observed marked options.
// T/F rows use a separate response kind; an ambiguous stand-alone F is treated
// conservatively as option F unless a true/false T appears in that same item.
function minimumChoiceCount(){
 if(!state.data)return 2;
 let required=2;
 for(let j=0;j<state.data.itemCount;j++){
  const counts=state.data.optionCounts?.[j]||{};
  const values=[...state.key[j],...state.data.learners.map(l=>l.answers[j]),...Object.entries(counts).filter(([letter,n])=>Number(n)>0).map(([letter])=>letter)].map(x=>String(x||'').toUpperCase());
  const trueFalse=values.some(x=>x==='T');
  const numeric=values.filter(x=>/^\d+$/.test(x));
  if(numeric.length){const zeroBased=numeric.includes('0');for(const x of numeric)required=Math.max(required,Number(x)+(zeroBased?1:0));}
  for(const value of values){
   if(!/^[A-J]+$/.test(value))continue;
   for(const letter of value){
    if(letter==='F'&&trueFalse&&value.length===1)continue;
    required=Math.max(required,letter.charCodeAt(0)-64);
   }
  }
 }
 return Math.max(2,Math.min(10,required));
}
function renderChoiceCount(){
 const min=minimumChoiceCount(),sel=$('choiceCount');
 for(const option of sel.options)option.disabled=Number(option.value)<min;
 sel.value=String(state.choiceCount);
 $('choiceCountHint').textContent=min>2?`Minimum ${min} choices: current key or learner answers include option ${String.fromCharCode(min+64)}.`:'Minimum 2 choices. Default 4.';
}

function switchView(name){
 if(!state.data && name!=='import')return;
 if(name==='analysis'&&!state.analysis)return;
 if(name==='edit'&&(!state.data?.learners?.length||isAggregate()))return;
 state.view=name;liveControls();
 document.body.dataset.workView=name;
 $('deskDetails').hidden=name!=='analysis';
 $('officeActions').hidden=$('openReports').hidden=name!=='analysis';
 if(name!=='analysis')setOutput(null);
 for(const id of ['tab-import','tab-key','editLive'])$(id).classList.toggle('active',state.data&&({import:'tab-import',key:'tab-key',edit:'editLive'})[name]===id);
 (name==='analysis'?liveTools:$('liveBar')).prepend($('liveScore'));
 document.querySelector('.layout').scrollTop=0;
 const names={import:['Import Exam Results','Edit results here. The report updates automatically.'],edit:['Edit Individual Responses','Select a learner and edit the answers in a compact, three-column layout.'],key:['Answer Key Editor','Verify accepted answers and point values.'],analysis:['Item Analysis','All statistics refer to the current imported assessment.']};
 for(const id of ['import','edit','key','analysis'])$(id+'View').classList.toggle('hide',id!==name);
 const current=name==='edit'?'import':name;
 for(const step of document.querySelectorAll('.tabs [data-view]:not(#tab-analysis)')){
  const active=step.dataset.view===current;
  step.classList.toggle('active',active);
  if(active)step.setAttribute('aria-current','step');else step.removeAttribute('aria-current');
 }
 $('pageTitle').textContent=names[name][0];$('pageSubtitle').textContent=names[name][1]+(recordContext()?' · '+recordContext():'');
 if(name==='import'&&isAggregate())renderAggregateGrid();
 if(name==='edit')renderIndividualEditor();if(name==='key')renderKeys();if(name==='analysis'){renderAnalysis();void paintReport();}
}
function isTrueFalseItem(j){return state.key[j].includes('T')||state.data.learners.some(l=>l.answers[j]==='T');}
function keyWithinChoices(letter,j){return !(/^[A-J]$/.test(letter))||(letter==='F'&&isTrueFalseItem(j))||letter.charCodeAt(0)-64<=state.choiceCount;}
function isAggregate(){return state.data?.entryMode==='aggregate'||state.data?.entryMode==='option-counts'}
function isOptionCounts(){return state.data?.entryMode==='option-counts'}
const invalidOptionInputs=new Set();
function optionCount(value){if(value==null||typeof value==='string'&&!value.trim())return 0;if(typeof value!=='number'&&typeof value!=='string')return NaN;const n=Number(value);return Number.isSafeInteger(n)&&n>=0?n:NaN;}
function validAggregate(){
 if(!isAggregate()||invalidOptionInputs.size)return false;
 if(!state.points.every(x=>Number.isFinite(x)&&x>=0)||!state.points.some(x=>x>0))return false;
 const data=state.data;
 if(!isOptionCounts())return data.correctCounts?.length===data.itemCount&&data.correctCounts.every(x=>Number.isInteger(x)&&x>=0&&x<=data.examineeCount);
 if(!state.key.every((keys,j)=>state.points[j]===0||(keys.length>0&&keys.every(k=>keyWithinChoices(k,j))&&state.modes[j]!=='all')))return false;
 return data.optionCounts?.length===data.itemCount&&data.optionCounts.every((counts,j)=>{
  let sum=0;for(let i=0;i<state.choiceCount;i++){
   const val=optionCount(counts?.[String.fromCharCode(65+i)]);
   if(!Number.isFinite(val)||val>data.examineeCount)return false;
   sum+=val;
  }
  return sum<=data.examineeCount;
 });
}
function validKey(){const d=state.data;return d&&d.invalidCells===0&&state.key.length===d.itemCount&&state.key.every((ks,j)=>state.points[j]===0||(ks.length>0&&ks.every(a=>keyWithinChoices(a,j))))&&state.points.every(x=>Number.isFinite(x)&&x>=0)&&state.points.some(x=>x>0);}
function readinessMessage(valid){
 if(valid)return isOptionCounts()?'Option totals validated (empty = zero). Difficulty and option frequencies only.':isAggregate()?'Correct counts complete. Analysis updates automatically.':'Ready for local item analysis.';
 const d=state.data;if(!d)return 'Import or enter results to begin.';
 if(d.invalidCells>0)return `${d.invalidCells} unrecognized response(s) must be corrected before analysis.`;
 if(state.points.some(x=>!Number.isFinite(x)||x<0))return 'Enter a valid, nonnegative point value for every item.';
 if(!state.points.some(x=>x>0))return 'At least one item must have a point value greater than zero.';
 if(isOptionCounts()){
  if(invalidOptionInputs.size)return 'Correct the highlighted option-count fields.';
  return 'Check that every scored item has a key, uses “Any one,” and that each item’s option counts do not exceed the examinee total.';
 }
 if(isAggregate())return 'Enter every item’s correct count, including 0, within the examinee total.';
 const missing=state.key.findIndex((keys,i)=>state.points[i]>0&&(!keys.length||!keys.every(a=>keyWithinChoices(a,i))));
 if(missing>=0)return `Complete or correct the answer key for item ${missing+1}; verify its choice count.`;
 return 'Review the response data and answer key before analysis.';
}
function refreshReadiness(){const valid=isAggregate()?validAggregate():validKey();const has=state.data!==null;
 $('tab-key').disabled=!has;updateAnalysisAction();
 const count=state.key.filter((a,i)=>state.points[i]===0||(a.length>0&&a.every(t=>keyWithinChoices(t,i)))).length;
 if(has){const selectedSavedOnly=state.scopeIds.length>0&&!state.scopeIds.includes(workspaceId),message=selectedSavedOnly?'Ready to analyze the selected saved section(s); the current section is excluded.':readinessMessage(valid);$('keyCount').textContent=state.data.entryMode==='aggregate'?'Optional':`${count} / ${state.data.itemCount}`;$('keySummary').textContent=state.data.entryMode==='aggregate'?'The entered counts determine the number correct for each item.':`${count} of ${state.data.itemCount} items have a valid key or zero points`;$('readyText').textContent=message;$('tab-analysis').title=message;}
}
function displayWarnings(){const a=$('alertBox');clear(a);if(!state.data.warnings.length){a.className='notice ok';a.textContent='Response data verified.';return;}
 a.className='notice';const title=el('b',{},`${state.data.warnings.length} original import notice(s)`);a.appendChild(title);
 const list=el('ul');state.data.warnings.slice(0,8).forEach(w=>list.appendChild(el('li',{},w)));a.appendChild(list);
 if(state.data.warnings.length>8)a.appendChild(el('p',{},`Plus ${state.data.warnings.length-8} additional notices.`));
}
function renderImport(){const d=state.data; if(!d){$('emptyState').classList.remove('hide');$('resultsState').classList.add('hide');return;}
 $('emptyState').classList.add('hide');$('resultsState').classList.remove('hide');
 $('fileDetails').textContent=`${d.filename || 'Imported file'} · ${d.sourceSchema||d.provider} · Imported locally`+(recordContext()?' · '+recordContext():'');
 $('itemCount').textContent=d.itemCount;$('learnerCount').textContent=d.examineeCount;
 $('fieldCount').textContent=isAggregate()?'Counts only':`${d.blankCells} / ${d.invalidCells}`;
 $('aggregateWrap').classList.toggle('hide',!isAggregate());$('gridWrap').classList.toggle('hide',isAggregate());$('manualRowActions').classList.toggle('hide',state.manualMode==='full'?false:true);
 $('responseSectionTitle').textContent=isOptionCounts()?'Total responses per item':isAggregate()?'Correct responses per item':'Learner Response Table';
 $('aggregateHelp').textContent=isOptionCounts()?'Enter how many examinees selected each option. Leave a box blank for zero (0). Counts must be nonnegative and the sum for one item cannot exceed the examinee count. Unaccounted responses are treated as unanswered/other. These counts support difficulty and mean percentage only, not learner-group discrimination.':'Correct-count entry. Enter how many examinees answered each item correctly.';
 $('goEditResponses').classList.toggle('hide',isAggregate()||!d.learners?.length);
 $('searchLearner').closest('label').classList.toggle('hide',isAggregate());
 const correctOnly=d.entryMode==='aggregate';
 $('tab-key').lastElementChild.textContent=correctOnly?'Answer Key (optional)':'Answer Key';
 $('goEditKey').textContent=correctOnly?'✎ Optional answer key & points':'✎ Edit answer key & points';
 displayWarnings();refreshReadiness();renderAnswerKeyPreview();if(isAggregate())renderAggregateGrid();else renderResponseGrid();renderPaperPreview();renderSectionPanel();
}
function renderAnswerKeyPreview(){const parent=$('answerKeyPreview');clear(parent);state.key.forEach((choices,i)=>{const item=el('span',{class:'keychip'},`Q${i+1}: ${choices.length?choices.join(' / '):'?'}`);if(state.points[i]!==1)item.appendChild(el('small',{},` · ${state.points[i]} pt`));if(state.modes[i]==='all')item.appendChild(el('small',{},' · All required')); parent.appendChild(item);});}
let responseRowPage=0,responseItemPage=0;
const RESPONSE_ROWS=Number.MAX_SAFE_INTEGER,RESPONSE_ITEMS=500;
function renderResponseGrid(){const d=state.data;if(!d)return;
 const thead=$('responseGrid').querySelector('thead'),tbody=$('responseGrid').querySelector('tbody');clear(thead);clear(tbody);
 responseItemPage=Math.max(0,Math.min(responseItemPage,Math.ceil(d.itemCount/RESPONSE_ITEMS)-1));
 const itemStart=responseItemPage*RESPONSE_ITEMS,itemEnd=Math.min(d.itemCount,itemStart+RESPONSE_ITEMS);
 const headers=el('tr');['#','Learner name','Roster no.',...d.headers.slice(itemStart,itemEnd)].forEach((v,i)=>headers.appendChild(el('th', {class:i===0?'number':i===1?'name':''},v)));
 thead.appendChild(headers);
 const query=state.query.trim().toLowerCase();
 const matches=d.learners.filter(x=>!query||x.name.toLowerCase().includes(query)||x.roster.toLowerCase().includes(query));
 responseRowPage=Math.max(0,Math.min(responseRowPage,Math.ceil(matches.length/RESPONSE_ROWS)-1));
 const rowStart=responseRowPage*RESPONSE_ROWS;
 matches.slice(rowStart,rowStart+RESPONSE_ROWS).forEach((l,offset)=>{
 const index=d.learners.indexOf(l);
 const tr=el('tr');tr.appendChild(el('td',{class:'number'},String(index+1)));
 if(state.manualMode==='full'){
  const nameCell=el('td',{class:'name'}),nameInput=el('input',{type:'text',class:'ib-learner-field',placeholder:'Learner name (optional)','aria-label':`Learner ${index+1} name`,maxlength:'120'});nameInput.value=l.nameMissing?'':l.name;
  nameInput.addEventListener('change',()=>{const value=nameInput.value.trim();l.name=value||`Learner ${index+1}`;l.nameMissing=!value;invalidateAnalysis();scheduleWorkspaceSave();});nameCell.append(nameInput);tr.append(nameCell);
  const idCell=el('td'),idInput=el('input',{type:'text',class:'ib-roster-field',placeholder:'Optional','aria-label':`Learner ${index+1} roster number`,maxlength:'35'});idInput.value=l.roster;idInput.addEventListener('change',()=>{l.roster=idInput.value.trim();scheduleWorkspaceSave();});idCell.append(idInput);tr.append(idCell);
 }else{tr.appendChild(el('td',{class:'name'},l.name));tr.appendChild(el('td',{},l.roster||'—'));}
 l.answers.slice(itemStart,itemEnd).forEach((a,offset)=>{const j=itemStart+offset;const ok=parser.responseToken(a).valid;const td=el('td',{class:!ok?'invalid':!a?'blank':parser.responseToken(a).multiple?'multimark':''});if(state.manualMode==='full'){
   const select=el('select',{class:'ib-answer-select','aria-label':`Learner ${index+1}, item ${j+1}`});
   for(const val of ['',...Array.from({length:state.choiceCount},(_,n)=>String.fromCharCode(65+n))]){const option=el('option',{value:val},val||'—');select.append(option);}
   select.append(el('option',{value:'__multi__'},'Multiple…'));
   // Keep focus and scroll position across edits, including custom multiple marks.
   let custom;
   function displayChoice(value){
    custom?.remove();
    if(value&&![...select.options].some(opt=>opt.value===value)){
     custom=el('option',{value},value);
     select.insertBefore(custom,select.lastElementChild);
    }
    select.value=value;
   }
   displayChoice(a);
   select.addEventListener('change',()=>{
    let value=select.value;
    if(value==='__multi__'){
     const raw=prompt(`Enter selected options for ${l.name}, item ${j+1} (e.g. AC):`,l.answers[j]||'');
     if(raw===null){select.value=l.answers[j];return;}
     const parsed=parser.responseToken(raw);
     if(!parsed.valid||!parsed.value||parsed.value.length<2){alert('Select two or more valid option letters, such as AC.');select.value=l.answers[j];return;}
     value=parsed.value;
    }
    const old=l.answers[j];
    displayChoice(value);
    if(old===value)return;
    l.answers[j]=value;
    const prev=parser.responseToken(old),next=parser.responseToken(value);
    d.blankCells+=Number(!value)-Number(!old);
    d.invalidCells+=Number(!next.valid)-Number(!prev.valid);
    d.multiMarkCells=(d.multiMarkCells||0)+Number(!!next.multiple)-Number(!!prev.multiple);
    td.className=!next.valid?'invalid':!value?'blank':next.multiple?'multimark':'';
    invalidateAnalysis();refreshReadiness();$('fieldCount').textContent=`${d.blankCells} / ${d.invalidCells}`;
    scheduleWorkspaceSave();
   });td.append(select);
  }else{const btn=el('button',{type:'button',class:'answerbutton',title:`Edit ${l.name} Q${j+1}${parser.responseToken(a).multiple?' (multiple marks; currently incorrect)':''}`,'aria-label':`Edit response for ${l.name}, question ${j+1}`},a||'—');btn.addEventListener('click',()=>openIndividualEditor(l.id,j));td.appendChild(btn);}tr.appendChild(td);});tbody.appendChild(tr);
 });
 $('pageInfo').textContent=matches.length?`Learners ${rowStart+1}–${Math.min(rowStart+RESPONSE_ROWS,matches.length)} of ${matches.length}; items ${itemStart+1}–${itemEnd} of ${d.itemCount}`:'No matching learner';
 $('gridPrevRows').disabled=responseRowPage===0;$('gridNextRows').disabled=rowStart+RESPONSE_ROWS>=matches.length;
 $('gridPrevItems').disabled=responseItemPage===0;$('gridNextItems').disabled=itemEnd>=d.itemCount;
}
function openIndividualEditor(learnerId=null,itemIndex=0){
 if(!state.data?.learners?.length||isAggregate())return;
 editingLearnerId=learnerId||editingLearnerId||state.data.learners[0].id;
 switchView('edit');
 if(itemIndex>=0){const row=$('edit-item-'+(itemIndex+1));if(row)row.scrollIntoView({block:'nearest'});}
}
function currentEditingLearner(){return state.data?.learners.find(l=>l.id===editingLearnerId)||state.data?.learners[0]||null;}
function updateResponseSummary(){const d=state.data;d.blankCells=d.learners.reduce((sum,row)=>sum+row.answers.filter(a=>!a).length,0);d.invalidCells=d.learners.reduce((sum,row)=>sum+row.answers.filter(a=>!parser.responseToken(a).valid).length,0);d.multiMarkCells=d.learners.reduce((sum,row)=>sum+row.answers.filter(a=>parser.responseToken(a).multiple).length,0);invalidateAnalysis();refreshReadiness();}
function setIndividualAnswer(l,j,value){
 const parsed=parser.responseToken(value);if(!parsed.valid)return;
 const old=l.answers[j];if(old===parsed.value)return;
 l.answers[j]=parsed.value;state.edits.push({learner:l.id,item:j+1,from:old,to:parsed.value});
 updateResponseSummary();scheduleWorkspaceSave();renderIndividualEditor();
}
function renderIndividualEditor(){
 const learners=state.data?.learners||[];if(!learners.length)return;
 const learner=currentEditingLearner();editingLearnerId=learner.id;
 const picker=$('editLearnerSelect');picker.replaceChildren();
 for(let n=0;n<learners.length;n++){const l=learners[n],opt=el('option',{value:String(n)},`${n+1}. ${l.name||'Learner '+(n+1)}${l.roster?' · #'+l.roster:''}`);picker.append(opt);}
 const idx=learners.indexOf(learner);picker.value=String(idx);
 $('editPrevLearner').disabled=idx===0;$('editNextLearner').disabled=idx===learners.length-1;
 $('editLearnerName').value=learner.nameMissing?'':learner.name;
 $('editLearnerRoster').value=learner.roster||'';
 $('editLearnerProgress').textContent=`Learner ${idx+1} of ${learners.length}`;
 const grid=$('editResponseCards');grid.replaceChildren();
 const columnsCount=window.matchMedia('(max-width:750px)').matches?1:window.matchMedia('(max-width:1150px)').matches?2:3;
 const perColumn=Math.ceil(state.data.itemCount/columnsCount);
 const columns=Array.from({length:columnsCount},()=>{const col=el('div',{class:'key-card-column'});grid.append(col);return col;});
 const choices=Array.from({length:state.choiceCount},(_,j)=>String.fromCharCode(65+j));
 for(let j=0;j<state.data.itemCount;j++){
  const current=String(learner.answers[j]||'');
  const card=el('section',{id:`edit-item-${j+1}`,class:'key-card ib-edit-answer-card',role:'group','aria-label':`Item ${j+1} response`});
  card.append(el('span',{class:'key-card-title'},String(j+1)));
  const opts=el('div',{class:'ib-edit-choices'});
  const trueFalse=isTrueFalseItem(j)||current==='T'||current==='F';
  const validChoices=[...new Set([...choices,...(trueFalse?['T','F']:[]),...current.replace(/[^A-J]/g,'').split('')])].filter(Boolean);
  const multi=current.length>1&&/^[A-J]+$/.test(current),modeKey=learner.id+':'+j;
  const multiToggle=el('label',{class:'ib-multi-toggle',title:'Enable multiple marks for this item'}),multiInput=el('input',{type:'checkbox','aria-label':`Allow multiple marks for item ${j+1}`});multiInput.checked=multi||multipleEntryMode.has(modeKey);multiInput.disabled=trueFalse;
  multiInput.addEventListener('change',()=>{if(multiInput.checked)multipleEntryMode.add(modeKey);else multipleEntryMode.delete(modeKey);});
  multiToggle.append(multiInput,el('span',{},'Multiple'));
  // A card switch changes how the next click behaves without silently changing a response.
  for(const option of validChoices){
   const marked=current.includes(option),btn=el('button',{type:'button',class:'choice'+(marked?' selected':''),'aria-pressed':String(marked),'aria-label':`Item ${j+1}, mark ${option}`},option);
   btn.addEventListener('click',()=>{
    const multiMode=multiInput.checked&&!trueFalse;
    let next;
    if(multiMode){next=marked?current.replace(option,''):[...new Set((current+option).split(''))].sort().join('');}
    else next=marked&&current.length===1?'':option;
    setIndividualAnswer(learner,j,next);
   });opts.append(btn);
  }
  const clearBtn=el('button',{type:'button',class:'ib-clear-answer','aria-label':`Clear response for item ${j+1}`,title:'Clear answer'},'×');clearBtn.addEventListener('click',()=>setIndividualAnswer(learner,j,''));
  card.append(opts,multiToggle,clearBtn);columns[Math.floor(j/perColumn)].append(card);
 }
 $('editResponseStatus').textContent=`${learner.answers.filter(Boolean).length} of ${state.data.itemCount} responses entered · ${state.data.blankCells} blank cells in all learners`;
}
function editAnswer(learner,j){const old=learner.answers[j];const raw=prompt(`Response for ${learner.name}, Q${j+1} (A–J, T/F, or blank):`,old);if(raw===null)return;const v=parser.responseToken(raw);if(!v.valid){alert('Unrecognized answer value. Use A–J, T, F, or leave blank.');return;}if(v.value===old)return;learner.answers[j]=v.value;state.edits.push({learner:learner.id,item:j+1,from:old,to:v.value});const d=state.data;d.invalidCells=d.learners.reduce((s,l)=>s+l.answers.filter(a=>!parser.responseToken(a).valid).length,0);d.blankCells=d.learners.reduce((s,l)=>s+l.answers.filter(a=>!a).length,0);d.warnings=d.warnings.filter(w=>!w.includes('unrecognized answer cell(s)')&&!w.includes('blank learner response(s)')&&!w.includes('manual response correction'));if(d.invalidCells)d.warnings.push(`${d.invalidCells} unrecognized answer cell(s). Please correct them.`);if(d.blankCells)d.warnings.push(`${d.blankCells} blank learner response(s); scored as incorrect.`);d.warnings.push(`${state.edits.length} manual response correction(s) in this session.`);invalidateAnalysis();renderImport();scheduleWorkspaceSave();}

function scoreAggregate(){
 return parser.scoreAggregate(state.data,state.key,state.points,state.threshold,state.modes,Array(state.data.itemCount).fill(state.choiceCount),state.groupPercent,{profile:state.statisticalProfile,learnerScale:state.reportSettings.learnerScale,groupSizeOverride:state.groupSizeOverride});
}
function renderAggregateGrid(){const wrap=$('aggregateGrid');clear(wrap);if(!isAggregate())return;const d=state.data;
 if(isOptionCounts()){
  wrap.className='ib-option-counts-columns';
  const columnsCount=window.matchMedia('(max-width:750px)').matches?1:window.matchMedia('(max-width:1150px)').matches?2:3;
  const perColumn=Math.ceil(d.itemCount/columnsCount);
  const columns=Array.from({length:columnsCount},()=>{const column=el('div',{class:'ib-count-column'});wrap.append(column);return column;});
  d.optionCounts.forEach((counts,j)=>{
   const item=el('section',{class:'ib-option-count-card',role:'group','aria-label':`Responses for item ${j+1}`});
   const header=el('div',{class:'ib-count-head'});header.append(el('strong',{},String(j+1)),el('span',{class:'subtle'},state.key[j]?.length?'Key: '+state.key[j].join(' / '):'Set key in Answer Key'));
   const row=el('div',{class:'ib-option-count-fields'});
   let total=0;
   for(let i=0;i<state.choiceCount;i++){
    const letter=String.fromCharCode(65+i),value=counts?.[letter];
    const label=el('label',{},letter),input=el('input',{type:'number',min:'0',max:String(d.examineeCount),step:'1','aria-label':`Item ${j+1} option ${letter} response count`,placeholder:'—'});
    input.value=Number(value)>0?String(value):''; // Blank displays as zero without visual clutter.
    input.title='Blank means zero';
    input.addEventListener('keydown',event=>{if(event.key==='-'||event.key==='e'||event.key==='E'){event.preventDefault();}});
    const field=j+':'+letter;
    const check=()=>{const v=optionCount(input.value);const valid=!input.validity.badInput&&Number.isFinite(v)&&v<=d.examineeCount;if(valid){invalidOptionInputs.delete(field);counts[letter]=v;}else invalidOptionInputs.add(field);input.setCustomValidity(valid?'':`Enter a whole number from 0 to ${d.examineeCount}.`);invalidateAnalysis();refreshReadiness();return valid;};
    if(invalidOptionInputs.has(field))input.setCustomValidity('Re-enter a valid whole number.');
    input.addEventListener('input',check);
    input.addEventListener('change',()=>{
     if(!check()){input.reportValidity();return;}
     counts[letter]=optionCount(input.value);invalidateAnalysis();refreshReadiness();renderAggregateGrid();scheduleWorkspaceSave();
    });label.append(input);row.append(label);
    total+=optionCount(value);
   }
   const footer=el('div',{class:'ib-count-foot'},!Number.isFinite(total)?'⚠ Invalid option count':total>d.examineeCount?`⚠ Total ${total} exceeds ${d.examineeCount}`:`Unanswered / other: ${d.examineeCount-total}`);
   if(total>d.examineeCount)footer.classList.add('ib-invalid');
   item.append(header,row,footer);columns[Math.floor(j/perColumn)].append(item);
  });
  updateAggregateValidation();return;
 }
 wrap.className='aggregate-grid';
 d.correctCounts.forEach((count,j)=>{const label=el('label',{class:'ib-count-cell'},`Q${j+1}`),input=el('input',{type:'number',min:'0',max:String(d.examineeCount),step:'1','aria-label':`Number correct for question ${j+1}`});input.value=count===null?'':count;
  input.addEventListener('input',()=>{
   const value=input.valueAsNumber;
   const valid=Number.isInteger(value)&&value>=0&&value<=d.examineeCount;
   input.setCustomValidity(valid||(!input.value&&!input.validity.badInput)?'':`Enter a whole number from 0 to ${d.examineeCount}.`);
   d.correctCounts[j]=valid?value:null;
   invalidateAnalysis();
   refreshReadiness();
   updateAggregateValidation();
   scheduleWorkspaceSave();
  });
  label.append(input);wrap.append(label);
 });
 updateAggregateValidation();
}
function updateAggregateValidation(){if(!isAggregate())return;const d=state.data;
 if(isOptionCounts()){
  const complete=d.optionCounts.filter(counts=>{
   let sum=0;for(let j=0;j<state.choiceCount;j++){const n=optionCount(counts?.[String.fromCharCode(65+j)]);if(!Number.isInteger(n)||n<0)return false;sum+=n;}return sum<=d.examineeCount;
  }).length;
  $('aggregateValidation').textContent=`${complete} / ${d.itemCount} items valid · Blank boxes count as 0 · Each item’s option total must not exceed ${d.examineeCount}. Remaining responses are unanswered/other.`;
  return;
 }
 const filled=d.correctCounts.filter(x=>Number.isInteger(x)&&x>=0&&x<=d.examineeCount).length;$('aggregateValidation').textContent=`${filled} of ${d.itemCount} correct-count entries complete.`;
}
let manualStartMode='full';
function openManual(kind){$('uploadDialog').close();manualStartMode=kind;$('manualTitle').textContent=kind==='full'?'Enter complete learner responses':kind==='aggregate'?'Enter correct responses only':'Enter total responses per choice';$('manualDescription').textContent=kind==='full'?'Enter each examinee’s answers in the individual response editor.':kind==='aggregate'?'Enter how many examinees answered each item correctly.':'Record how many examinees selected A, B, C, D (and additional configured options) for each item.';$('manualNotes').textContent=kind==='full'?'The answer key will be entered separately. Blank answers are scored incorrect.':kind==='aggregate'?'Enter a count for every item, including an explicit zero. No answer key is required.':'Option totals allow difficulty and distractor selection frequencies. They do not identify learner scores, discrimination, passing rates or reliability. Every item needs its correct key.';$('manualDialog').showModal();}
async function createManual(kind,n,k,title){const values=Array.from({length:k},()=>[]);const isFull=kind==='full';const learners=isFull?Array.from({length:n},(_,i)=>({id:`manual-${i+1}`,name:`Learner ${i+1}`,roster:'',nameMissing:true,answers:Array(k).fill('')})):[];
 const data={format:'itembloom-normalized-responses',schemaVersion:1,provider:kind==='full'?'Manual complete responses':kind==='aggregate'?'Manual correct counts':'Manual option totals',sourceSchema:kind==='full'?'Manual learner answers':kind==='aggregate'?'Correct responses per item':'Response totals by option',entryMode:kind,filename:title||'Untitled manual analysis',itemCount:k,examineeCount:n,headers:Array.from({length:k},(_,i)=>'Q'+(i+1)),answerKey:values,points:Array(k).fill(1),learners,correctCounts:kind==='aggregate'?Array(k).fill(null):null,optionCounts:kind==='option-counts'?Array.from({length:k},()=>({A:0,B:0,C:0,D:0})):null,invalidCells:0,blankCells:isFull?n*k:0,multiMarkCells:0,missingNameCount:isFull?n:0,warnings:kind==='option-counts'?['Option totals cannot identify individual learner scores, discrimination or reliability. Multiple-mark response patterns require complete learner responses.']:kind==='aggregate'?['Correct-count-only data does not contain individual learner answers.']:['Manual entries are not imported from a grading provider. Review the answer key and unentered responses before analysis.']};
 if(!await replaceCSV(data)){alert('The current workspace could not be saved. Keep it open and retry saving before creating another.');return false;}
 state.manualMode=isFull?'full':null;renderImport();scheduleWorkspaceSave();return true;
}
function addManualLearner(){if(state.manualMode!=='full')return;const d=state.data;if(d.examineeCount>=500)return alert('Maximum 500 learners in manual entry.');const n=d.examineeCount+1;d.learners.push({id:'manual-'+n,name:'Learner '+n,roster:'',nameMissing:true,answers:Array(d.itemCount).fill('')});d.examineeCount=n;d.blankCells+=d.itemCount;renderImport();invalidateAnalysis();scheduleWorkspaceSave();}
// Iframe-safe TOS bridge. Never access window.parent properties directly: file:// may give each frame an opaque origin.
const tosRequests=new Map();let tosRequestSequence=0;
const tosTargetOrigin=(location.origin==='null'||location.protocol==='file:')?'*':location.origin;
function requestTOS(operation,id){
 if(window.parent===window)return Promise.resolve(operation==='list'?[]:null);
 return new Promise((resolve,reject)=>{
  const requestId='tos-'+(++tosRequestSequence)+'-'+Math.random().toString(36).slice(2);
  const timeout=setTimeout(()=>{tosRequests.delete(requestId);reject(Error('TOS link request timed out. Open Item Analysis from ItemBloom Home and try Refresh list.'));},5000);
  tosRequests.set(requestId,{resolve,reject,timeout});
  window.parent.postMessage({type:'IB_TOS_BRIDGE_REQUEST',operation,id,requestId},tosTargetOrigin);
 });
}
async function refreshAssessmentOptions(){const select=$('linkedAssessment');if(!select)return;const old=state.linkedAssessment?.id||'';select.replaceChildren(el('option',{value:''},'Not connected'));if(state.linkedAssessment)select.append(el('option',{value:old},state.linkedAssessment.title+' (retained snapshot)'));
 try{const options=await requestTOS('list');for(const a of options){if(a.id===old)continue;const option=el('option',{value:a.id},`${a.title} (${a.total} items${a.saved?' · saved':' · draft'})`);option.disabled=!!state.data&&a.total!==state.data.itemCount;select.append(option);}select.value=[...select.options].some(o=>o.value===old)?old:'';$('linkedAssessmentNotice').textContent=options.length?'Select a matching assessment, or leave this optional. Exact item placements are retrieved automatically; verify the mapping.':'No available TOS assessments. Save or connect an assessment on the Home screen first.';}
 catch(ex){$('linkedAssessmentNotice').textContent='TOS linkage unavailable: '+ex.message;}
}
async function chooseAssessment(id,paper=null,key="",auto=false){
 const old=state.linkedAssessment?.id||'',generation=workspaceGeneration;
 if(!id){if(state.linkedAssessment&&!confirm('Disconnect the assessment profile and remove its competency mapping? Existing TOS and section source records remain unchanged.')){$('linkedAssessment').value=old;return;}rememberMapping();state.linkedAssessment=null;state.competencyMap=[];state.bloomMap=[];$('analysisSections').value=state.sectionsText;invalidateAnalysis();scheduleWorkspaceSave();renderImport();return;}
 try{const detail=structuredClone(await requestTOS('read',id));if(generation!==workspaceGeneration)return;if(!detail||detail.id!==id)throw Error('TOS is unavailable.');detail.importedAt=new Date().toISOString();if(state.data&&detail.total!==state.data.itemCount)throw Error('Item count differs.');const mapping=assessment.mappingFromTOS(detail);
 if(paper&&!matchesPaper(paper,detail.total))throw Error('Question numbers must match the TOS. Review the paper before linking.');
 if((!auto||state.linkedAssessment||pendingTOS||state.competencyMap.length)&&!confirm('Use '+detail.title+' and its exact item placements? Verify that this is the examination actually administered. Existing competency mapping will be replaced; original TOS is unchanged.')){$('linkedAssessment').value=old;return;}
 if(!state.data){if(!paper&&pendingPaper&&!matchesPaper(pendingPaper,detail.total)){if(!confirm('This TOS has a different item count. Remove the pending paper?'))return;pendingPaper=null}pendingTOS=detail;if(paper)acceptPaper(paper,key,id);snapshotInfo();return true;}
 if(!state.sectionsText.trim()&&detail.section&&state.attachedSections.some(s=>s.name.trim().toLowerCase()===detail.section.trim().toLowerCase()))throw Error('The TOS section duplicates an attached section. Name the primary section before linking.');if(!state.sectionsText.trim())$('analysisSections').value=detail.section||'';rememberMapping();state.linkedAssessment=detail;state.competencyMap=mapping.map;state.bloomMap=mapping.bloom;if(paper)acceptPaper(paper,key,id);invalidateAnalysis();scheduleWorkspaceSave();renderImport();$('linkedAssessmentNotice').textContent='Connected to '+detail.title+' · exact competency and Bloom placements copied.';void refreshAssessmentOptions();return true;
 }catch(ex){$('linkedAssessment').value=old;$('linkedAssessmentNotice').textContent='Unable to link: '+ex.message;}
}
function editCompetencies(mode,index){
 if(!state.data)return;
 const dialog=el('dialog'),box=el('div',{class:'dialogbody'}),list=el('div'),status=el('p',{class:'notice',role:'status'}),fields={};
 box.append(el('h2',{},'Assessment profile and competency mapping'));
 const prior=state.linkedAssessment||{};
 for(const [k,label] of [['title','Assessment title'],['grade','Grade'],['subject','Subject'],['term','Term'],['schoolYear','School year'],['testType','Test type']]){
  const l=el('label',{},label),i=el('input',{type:'text',maxlength:'120'});i.value=prior[k]||(k==='title'?state.data.filename:'')||'';l.append(i);box.append(l);fields[k]=i;
 }
 box.append(el('p',{class:'subtle'},'Enter exact item numbers or ranges (e.g. 1–5, 12). Leave items unmapped if necessary. The source TOS is never edited.'));
 function add(row={},items=''){
  const wrap=el('div',{class:'ib-optional-panel'}),wording=el('textarea',{rows:'2',placeholder:'Learning competency'}),nums=el('input',{placeholder:'1-5, 12'}),remove=el('button',{type:'button',class:'light'},'Remove');wording.value=row.text||'';nums.value=items;remove.onclick=()=>wrap.remove();wrap.append(wording,nums,remove);list.append(wrap);
 }
 for(const [i,row] of (prior.rows||[]).entries())add(row,state.competencyMap.map((v,j)=>v===i?j+1:null).filter(Boolean).join(', '));
 const plus=el('button',{type:'button',class:'light'},'+ Add competency'),save=el('button',{type:'button',class:'primary'},'Save profile'),cancel=el('button',{type:'button',class:'light'},'Cancel');
 plus.onclick=()=>add();cancel.onclick=()=>dialog.close();
 save.onclick=()=>{try{
  const entries=[...list.children].map(w=>({text:w.querySelector('textarea').value,items:w.querySelector('input').value}));
  const m=assessment.manualMapping(entries,state.data.itemCount),meta=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]));
  if(!meta.title)throw Error('Enter an assessment title.');
  if(prior.id&&!prior.manual){
   // Keep source TOS snapshot and stable row IDs; any changes are local overrides.
   if(!confirm('Save these local mapping overrides? The original TOS will not change.'))return;
   const oldRows=prior.rows||[],nextRows=m.rows.map((row,i)=>({...row,id:oldRows[i]?.text===row.text?oldRows[i].id:crypto.randomUUID()}));
   state.linkedAssessment={...prior,...meta,sourceRows:prior.sourceRows||prior.rows,rows:nextRows,localMappingOverride:true};
   state.bloomMap=m.map.map((v,j)=>v!==null&&nextRows[v].id===oldRows[state.competencyMap[j]]?.id?state.bloomMap[j]||null:null);
  }else{state.linkedAssessment={id:prior.id||'manual-'+crypto.randomUUID(),manual:true,total:state.data.itemCount,...meta,rows:m.rows};state.bloomMap=m.bloom;}
  state.competencyMap=m.map;invalidateAnalysis();scheduleWorkspaceSave();renderImport();void refreshAssessmentOptions();dialog.close();
 }catch(e){status.textContent=e.message;}};
 if(mode==='column'){
  box.firstChild.textContent='Competencies and mapped items';
  for(const v of Object.values(fields))v.parentNode.style.display='none';
  if(Number.isInteger(index)&&list.children[index]){
   plus.hidden=true;
   Array.from(list.children).forEach((n,i)=>{
    if(i!==index)n.style.display='none';
    n.querySelector('button').hidden=true;
   });
  }
 }
 box.append(list,plus,status,save,cancel);dialog.append(box);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
function sectionRecords(){return [currentSection(),...state.attachedSections];}
function renderSectionEditor(previous=null){
 if(!state.data)return;
 const generation=workspaceGeneration,base=currentWorkspaceSnapshot(),k=state.data.itemCount,dialog=el('dialog',{class:'ib-section-editor','aria-label':previous?'Edit section':'Add section'}),body=el('div',{class:'dialogbody'}),status=el('p',{class:'notice',role:'status'}),name=el('input',{maxlength:'120',placeholder:'Section name'}),kind=el('select'),number=el('input',{type:'number',min:'1',max:'500',step:'1'}),setup=el('div',{class:'ib-section-setup'}),editor=el('div'),summary=el('p',{class:'subtle'}),save=el('button',{type:'button',class:'primary'},'Save section'),cancel=el('button',{type:'button',class:'light'},'Cancel'),adopt=el('input',{type:'checkbox'}),adoptLabel=el('label',{class:'ib-inline-actions'}),file=el('input',{type:'file',accept:'.csv,.xlsx,.xls'}),make=el('button',{type:'button',class:'light'},'Create manual sheet'),fileLabel=el('label',{class:'dropzone ib-section-drop'},'Drop one EvalBee or ZipGrade results file here, or choose a file (CSV or Excel, up to 15 MB).');
 let draft=previous?structuredClone(previous.snapshot.data):null,page=0,itemPage=0,busy=false,imported=false,baseline=previous;
 name.value=previous?.name||'';number.value='33';
 for(const [value,label] of [['aggregate','Correct responses only'],['option-counts','Total responses per option'],['full','Complete individual responses']])kind.append(el('option',{value},label));
 const label=(text,node)=>{const l=el('label',{},text);l.append(node);return l;};
 fileLabel.append(file);setup.append(label('Input type',kind),label('Examinees',number),make,fileLabel);
 adoptLabel.append(adopt,document.createTextNode(' Use current shared answer key, points and scoring rules (reverify correct counts if rules changed).'));
 adopt.checked=!previous;adopt.disabled=!previous;
 body.append(el('h2',{},previous?'Edit section':'Add section'),el('p',{class:'subtle'},k+' items · same actual examination and item numbering. Section edits are local; original imported files and separate saved records are unchanged.'),label('Section name',name));
 if(!previous)body.append(setup);
 body.append(adoptLabel,summary,editor,status,save,cancel);dialog.append(body);document.body.append(dialog);
 function setBusy(on){busy=on;save.disabled=on||!draft;make.disabled=on;file.disabled=on;}
 function showDraft(){
  clear(editor);save.disabled=!draft||busy;if(!draft){summary.textContent='Choose a manual input type or import a results file.';return;}
  const d=draft,m=assessment.mode(d),n=d.examineeCount;summary.textContent=n+' examinees · '+(m==='correct'?'correct counts only':m==='options'?'option totals':'individual responses')+' · '+d.filename;
  const pager=el('div',{class:'ib-inline-actions'}),prev=el('button',{type:'button',class:'light'},'← Previous'),next=el('button',{type:'button',class:'light'},'Next →'),count=el('span',{class:'subtle'}),wrap=el('div',{class:'gridwrap'}),table=el('table'),head=el('thead'),tbody=el('tbody'),hr=el('tr');
  const size=m==='full'?5:25,length=m==='full'?n:k;page=Math.min(page,Math.max(0,Math.ceil(length/size)-1));const from=page*size,to=Math.min(length,from+size);
  prev.disabled=page===0;next.disabled=to===length;prev.onclick=()=>{page--;showDraft();};next.onclick=()=>{page++;showDraft();};count.textContent=(from+1)+'–'+to+' of '+length;
  pager.append(prev,next,count);editor.append(pager);head.append(hr);table.append(head,tbody);wrap.append(table);editor.append(wrap);
  function cell(tr,node){const td=el('td');td.append(node);tr.append(td);}
  function countInput(value,description,onchange,blankMeansZero){
   const x=el('input',{type:'number',min:'0',max:String(n),step:'1','aria-label':description,placeholder:blankMeansZero?'0':'Required'});x.value=value==null?'':String(value);
   x.onchange=()=>{const raw=x.value.trim(),v=raw===''?(blankMeansZero?0:null):Number(raw);if(x.validity.badInput||v!==null&&(!Number.isInteger(v)||v<0||v>n)){status.textContent='Enter a whole number from 0 to '+n+'.';x.value=value==null?'':String(value);return;}onchange(v);value=v;status.textContent='';};return x;
  }
  if(m==='full'){
   const fromItem=itemPage*10,toItem=Math.min(k,fromItem+10),ip=el('div',{class:'ib-inline-actions'}),left=el('button',{type:'button',class:'light'},'← Items'),right=el('button',{type:'button',class:'light'},'Items →');left.disabled=itemPage===0;right.disabled=toItem===k;left.onclick=()=>{itemPage--;showDraft();};right.onclick=()=>{itemPage++;showDraft();};ip.append(left,right,el('span',{class:'subtle'},'Items '+(fromItem+1)+'–'+toItem));editor.insertBefore(ip,wrap);
   for(const t of ['#','Learner','Roster',...Array.from({length:toItem-fromItem},(_,j)=>'Q'+(fromItem+j+1))])hr.append(el('th',{},t));
   for(let i=from;i<to;i++){const l=d.learners[i],tr=el('tr'),nm=el('input',{maxlength:'120','aria-label':'Learner '+(i+1)+' name'}),ro=el('input',{maxlength:'35','aria-label':'Learner '+(i+1)+' roster'});nm.value=l.nameMissing?'':l.name;ro.value=l.roster;nm.onchange=()=>{l.name=nm.value.trim()||'Learner '+(i+1);l.nameMissing=!nm.value.trim();};ro.onchange=()=>{l.roster=ro.value.trim();};tr.append(el('td',{},i+1));cell(tr,nm);cell(tr,ro);
    for(let j=fromItem;j<toItem;j++){const x=el('input',{maxlength:'15','aria-label':'Learner '+(i+1)+' item '+(j+1),class:'ib-section-answer'});x.value=l.answers[j];x.onchange=()=>{const t=parser.responseToken(x.value);if(!t.valid){status.textContent='Unrecognized response. Use A–J, T/F, numeric or blank.';x.value=l.answers[j];return;}l.answers[j]=t.value;x.value=t.value;status.textContent='';};cell(tr,x);}tbody.append(tr);
   }
  }else{
   const opts=Array.from({length:state.choiceCount},(_,i)=>String.fromCharCode(65+i));for(const t of ['Item',...(m==='correct'?['Correct responses']:opts)])hr.append(el('th',{},t));
   for(let j=from;j<to;j++){const tr=el('tr');tr.append(el('td',{},j+1));if(m==='correct')cell(tr,countInput(d.correctCounts[j],'Correct count item '+(j+1),v=>d.correctCounts[j]=v,false));else for(const o of opts)cell(tr,countInput(d.optionCounts[j][o]??0,'Item '+(j+1)+' option '+o,v=>d.optionCounts[j][o]=v,true));tbody.append(tr);}
  }
 }
 make.onclick=()=>{try{if(draft&&!confirm('Replace this unsaved section draft?'))return;draft=assessment.makeManualData(kind.value,Number(number.value),k,name.value||'Manual section',state.choiceCount);imported=false;page=itemPage=0;status.textContent='';showDraft();}catch(e){status.textContent=e.message;}};
 file.onchange=()=>{const chosen=file.files?.[0];file.value='';void importSectionFile(chosen);};
 for(const type of ['dragenter','dragover'])fileLabel.addEventListener(type,event=>{
  event.preventDefault();event.dataTransfer.dropEffect=busy?'none':'copy';
  if(!busy)fileLabel.classList.add('dragging');
 });
 fileLabel.addEventListener('dragleave',event=>{if(!fileLabel.contains(event.relatedTarget))fileLabel.classList.remove('dragging');});
 fileLabel.addEventListener('drop',event=>{
  event.preventDefault();fileLabel.classList.remove('dragging');
  if(busy)return;
  const files=event.dataTransfer.files;
  if(files.length!==1){status.textContent='Drop one results file at a time.';return;}
  void importSectionFile(files[0]);
 });
 async function importSectionFile(chosen){if(!chosen||busy)return;if(draft&&!confirm('Replace this unsaved section draft?'))return;setBusy(true);try{
  if(!/\.(csv|xlsx|xls)$/i.test(chosen.name)||chosen.size>parser.MAX_BYTES)throw Error('Choose a CSV or Excel results file within the 15 MB limit.');
  const data=/\.csv$/i.test(chosen.name)?parser.extract(await chosen.text(),chosen.name):await globalThis.ItemBloomExcel.normalize(chosen,parser,selectResultSheet);
  if(!data||generation!==workspaceGeneration||!dialog.open)return;
  assessment.verifyImportedKey(base,data);draft=data;imported=true;page=itemPage=0;status.textContent='Imported locally. Verify the shared answer key and maximum point values before saving.';
 }catch(e){status.textContent=e.message;}finally{setBusy(false);if(dialog.open)showDraft();}}
 cancel.onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 save.onclick=()=>{if(busy||!draft)return;try{
  if(generation!==workspaceGeneration)throw Error('The assessment workspace changed.');
  const id=previous?.id||'sec-'+crypto.randomUUID(),nm=assessment.sectionName(name.value,sectionRecords(),id);
  if(!previous&&state.attachedSections.length>=100)throw Error('Maximum 100 additional sections.');
  if(sectionRecords().filter(s=>s.id!==id).reduce((sum,s)=>sum+s.snapshot.data.examineeCount,0)+draft.examineeCount>20000)throw Error('Combined examinee limit of 20,000 exceeded.');
  const shared=currentWorkspaceSnapshot();if(imported)assessment.verifyImportedKey(shared,draft);
  if(previous&&adopt.checked&&!confirm('Reverify this section against the current shared scoring rules. Correct-response-only totals may need correction if the answer key changed. Continue?'))return;
  if(!previous&&!confirm('Confirm that this section took the same actual examination with matching item numbers and shared scoring rules, and has no overlapping examinees. Imported points are not verified maximum weights. Continue?'))return;
  const record=assessment.makeSection(parser,shared,draft,{id,name:nm,previous:baseline,adoptRules:adopt.checked});
  if(previous)state.attachedSections=state.attachedSections.map(s=>s.id===id?record:s);else state.attachedSections=[...state.attachedSections,record];
  if(!previous)state.scopeIds=[id];invalidateAnalysis();refreshReadiness();scheduleWorkspaceSave();renderSectionPanel();dialog.close();
 }catch(e){status.textContent=e.message;}};
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});showDraft();dialog.showModal();
}
function currentSection(){
 const name=state.sectionsText.trim()||state.linkedAssessment?.section||'Current section';
 return {id:workspaceId,name,snapshot:currentWorkspaceSnapshot()};
}
function removeSection(s,current){
 const primary=s.id===current.id,next=state.attachedSections[0];
 if(!next)return;
 if(primary){
  try{assessment.compatible(currentWorkspaceSnapshot(),next.snapshot)}
  catch(e){return alert('Check scoring for '+next.name+' before making it the primary section. '+e.message)}
 }
 if(!confirm('Remove '+s.name+' ('+s.snapshot.data.examineeCount+' responses) from this analysis? '+(primary?next.name+' becomes primary. ':'')+'Review target counts after removal. Source files stay unchanged.'))return;
 const drop=primary?next.id:s.id;
 state.attachedSections=state.attachedSections.filter(x=>x.id!==drop);
 state.scopeIds=state.scopeIds.filter(id=>id!==s.id).map(id=>id===drop?current.id:id);
 if(!state.scopeIds.length)state.scopeIds=[current.id];
 if(primary){
  const a=structuredClone(next.snapshot);
  Object.assign(state,{data:a.data,originalKey:a.originalKey||a.data.answerKey||structuredClone(state.key),edits:a.edits||[],manualMode:a.manualMode||null,sectionsText:next.name,query:''});
  $('analysisSections').value=next.name;$('searchLearner').value='';
  editingLearnerId=null;invalidOptionInputs.clear();multipleEntryMode.clear();responseRowPage=responseItemPage=0;
 }
 const cfg=state.reportSettings.strategy;
 if(cfg){
  delete cfg.uniqueCount;delete cfg.confirmDuplicates;
  for(const x of Object.values(cfg.entries||{})){
   delete x.count;
   if(x.people)x.people=x.people.flatMap(id=>{
    try{const [section,learner]=JSON.parse(id);
     if(section===(primary?'primary':drop))return [];
     return [primary&&section===drop?JSON.stringify(['primary',learner]):id];
    }catch{return []}
   });
  }
 }
 invalidateAnalysis();renderImport();scheduleWorkspaceSave();
}
function renderSectionPanel(){
 const box=$('sectionPanel');clear(box);if(!state.data)return;
 const current=currentSection();
 box.append(el('p',{class:'subtle'},'Primary section: '+current.name+' · '+state.data.examineeCount+' examinees. Add or edit sections here; imported and attached records are local copies. Select one or more sections for analysis. Shared scoring changes require section reverification.'));
 const records=[current,...state.attachedSections];
 const all=el('button',{type:'button',class:'light'},'Select all sections');all.onclick=()=>{state.scopeIds=records.map(s=>s.id);invalidateAnalysis();refreshReadiness();scheduleWorkspaceSave();renderSectionPanel();};box.append(all);
 for(const s of records){
  const row=el('div',{class:'ib-inline-actions'}),label=el('label'),tick=el('input',{type:'checkbox'});tick.checked=state.scopeIds.length?state.scopeIds.includes(s.id):s.id===current.id;
  tick.onchange=()=>{const selected=state.scopeIds.length?[...state.scopeIds]:[current.id];state.scopeIds=tick.checked?[...new Set([...selected,s.id])]:selected.filter(x=>x!==s.id);if(!state.scopeIds.length)state.scopeIds=[current.id];invalidateAnalysis();refreshReadiness();scheduleWorkspaceSave();renderSectionPanel();};
  label.append(tick,document.createTextNode(' '+s.name+' · '+s.snapshot.data.examineeCount));row.append(label);if(s.id!==current.id){const d=s.snapshot.data,missing=assessment.mode(d)==='correct'?d.correctCounts.filter(v=>v===null).length:d.invalidCells||0;if(missing)row.append(el('span',{class:'subtle'},missing+' incomplete / invalid entries'));try{assessment.compatible(currentWorkspaceSnapshot(),s.snapshot);if(s.managed&&JSON.stringify(s.snapshot.key.map(k=>[...k].sort()))!==JSON.stringify(state.key.map(k=>[...k].sort())))throw Error('Shared key changed');}catch(e){row.append(el('span',{class:'subtle'},'Review scoring rules'));}}
  if(s.id!==current.id){const edit=el('button',{type:'button',class:'light'},'Edit');edit.onclick=()=>renderSectionEditor(s);row.append(edit); }
  if(records.length>1){
   const remove=el('button',{type:'button',class:'light sectionRemove'},'Remove section');
   remove.onclick=()=>removeSection(s,current);
   row.append(remove);
  }else row.append(el('small',{},'Keep one section. Add another before removing this one.'));
  box.append(row);
 }
}
async function attachSection(){
 try{
 const generation=workspaceGeneration,api=globalThis.ItemBloomWorkspace,records=(await api.list()).filter(m=>m.id!==workspaceId&&!state.attachedSections.some(s=>s.id===m.id));if(generation!==workspaceGeneration)return;
 if(!records.length)return alert('No other saved Item Analysis records. Create and save another section first, then reopen this workspace.');
 const dialog=el('dialog'),body=el('div',{class:'dialogbody'}),select=el('select'),name=el('input',{placeholder:'Section name',maxlength:'120'}),status=el('p',{class:'notice',role:'status'}),add=el('button',{type:'button',class:'primary'},'Attach section'),cancel=el('button',{type:'button',class:'light'},'Cancel');
 for(const m of records)select.append(el('option',{value:m.id},[m.grade,m.section,m.subject,m.filename,m.learnerCount+' examinees'].filter(Boolean).join(' · ')));
 const update=()=>{name.value=records.find(m=>m.id===select.value)?.section||'';};select.onchange=update;update();
 cancel.onclick=()=>dialog.close();add.onclick=async()=>{add.disabled=true;try{
  const record=await api.load(select.value);if(generation!==workspaceGeneration)throw Error('Workspace changed.');if(!record)throw Error('Record is missing.');
  const s=record.snapshot,nm=name.value.trim();if(!nm||[currentSection(),...state.attachedSections].some(x=>x.name.trim().toLowerCase()===nm.toLowerCase()))throw Error('Enter a unique section name.');
  assessment.compatible(currentWorkspaceSnapshot(),s);
  if(s.attachedSections?.length&&!confirm('This saved assessment contains additional sections. Attach its primary section only?'))return;const copy={...s};delete copy.attachedSections;delete copy.scopeIds;
  if(!confirm('Confirm this is the same actual examination, exact item numbering, answer key and scoring rules, with no overlapping examinees. Counts-only results cannot be independently checked against a key. Attach a local snapshot?'))return;
  const section={id:record.metadata.id,name:nm,metadata:record.metadata,snapshot:copy};
  assessment.evaluate(parser,currentWorkspaceSnapshot(),[section]);
  if(state.attachedSections.length>=100)throw Error('Maximum 100 additional sections.');if(sectionRecords().reduce((n,s)=>n+s.snapshot.data.examineeCount,0)+s.data.examineeCount>20000)throw Error('Combined examinee limit exceeded.');state.attachedSections=[...state.attachedSections,section];invalidateAnalysis();refreshReadiness();scheduleWorkspaceSave();renderSectionPanel();dialog.close();
 }catch(e){status.textContent=e.message;}finally{add.disabled=false;}};
 body.append(el('h2',{},'Attach saved section'),select,name,status,add,cancel);dialog.append(body);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 }catch(e){alert(e.message);}
}
function selectedSections(){const current=currentSection(),ids=state.scopeIds.length?state.scopeIds:[current.id];return [current,...state.attachedSections].filter(s=>ids.includes(s.id));}
function computeScope(){
 const selected=selectedSections();if(selected.length===1&&selected[0].id===workspaceId){
  const a=isAggregate()?scoreAggregate():parser.score(state.data,state.key,state.points,state.threshold,state.modes,Array(state.data.itemCount).fill(state.choiceCount),state.groupPercent,{profile:state.statisticalProfile,learnerScale:state.reportSettings.learnerScale,groupSizeOverride:state.groupSizeOverride});
  a.scope={sections:[{id:workspaceId,name:selected[0].name,input:assessment.mode(state.data),examinees:a.examineeCount,mean:a.mean,mps:a.mps}],examinees:a.examineeCount};return a;
 }
 return assessment.evaluate(parser,currentWorkspaceSnapshot(),selected);
}
function renderPaperPreview(){const box=$('paperPreview');if(!box)return;clear(box);const paper=state.paper;if(!paper){box.classList.add('hide');$('paperStatus').textContent='No test paper linked';return;}box.classList.remove('hide');
 globalThis.ItemBloomPaperParser.validateQuestions(paper.questions,state.data?.itemCount);
 const warnings=paper.questions.filter(q=>q.warnings.length),match=paper.questions.length===state.data?.itemCount&&new Set(paper.questions.map(q=>q.number)).size===state.data?.itemCount&&paper.questions.every(q=>q.number>=1&&q.number<=state.data.itemCount);
 $('paperStatus').textContent=`${paper.filename} · ${paper.questions.length} recognized questions · ${warnings.length} needing review${match?'':' · Item count mismatch'}`;
 const details=el('details',{class:'ib-paper-results'}),summary=el('summary',{},`Review ${paper.questions.length} recognized questions (${warnings.length} flagged)`);details.append(summary);
 for(const note of paper.notes||[])details.append(el('p',{class:'notice info'},note));
 if(!match)details.append(el('p',{class:'notice info'},`Item count differs from the current ${state.data.itemCount}-item assessment. Verify missing or duplicated questions.`));
 for(const q of paper.questions){const row=el('div',{class:'ib-paper-row'}),label=el('span',{},`Q${q.number} · ${q.stem.slice(0,92)}${q.stem.length>92?'…':''}`),edit=el('button',{type:'button',class:'light'},'Edit');if(q.warnings.length)label.append(el('strong',{class:'ib-paper-flag'},' ⚠ '+q.warnings.join(', ')));edit.addEventListener('click',()=>editPaperQuestion(paper.questions.indexOf(q)));row.append(label,edit);details.append(row);}box.append(details);
}
let paperEditing=null;
function editPaperQuestion(index){paperEditing=index;const q=state.paper?.questions[index];if(!q)return;$('paperEditTitle').textContent='Question '+q.number;$('paperEditNumber').value=q.number;$('paperEditStem').value=q.stem;const area=$('paperEditOptions');clear(area);for(const letter of [...new Set([...Array.from({length:state.choiceCount},(_,i)=>String.fromCharCode(65+i)),...Object.keys(q.options)])]){const label=el('label',{class:'ib-paper-label'},letter+'.'),text=el('textarea',{rows:'2','data-letter':letter});text.value=q.options[letter]||'';label.append(text);area.append(label);}if(q.duplicateOptions?.length)area.append(el('p',{},'Duplicate source options (first occurrence retained): '+q.duplicateOptions.map(o=>o.letter+'. '+o.text).join(' | ')));$('paperEditDialog').showModal();}
function savePaperQuestion(){const q=state.paper?.questions[paperEditing];if(!q)return;const number=Number($('paperEditNumber').value);if(!Number.isInteger(number)||number<1||number>500){alert('Enter an item number from 1 to 500.');return;}if(number!==q.number&&!confirm('Map this parsed question from item '+q.number+' to item '+number+'? Answer keys and learner scores will remain unchanged.'))return;q.number=number;q.stem=$('paperEditStem').value.trim();q.options={};$('paperEditOptions').querySelectorAll('[data-letter]').forEach(text=>{if(text.value.trim())q.options[text.dataset.letter]=text.value.trim();});q.reviewed=true;$('paperEditDialog').close();renderPaperPreview();scheduleWorkspaceSave();}
function setCSV(data,deferRender=false){clearTimeout(liveTimer);epoch++;snapshotUndo=null;invalidOptionInputs.clear();responseRowPage=0;responseItemPage=0;workspaceGeneration++;state.edits=[];state.linkedAssessment=null;state.competencyMap=[];state.bloomMap=[];state.reportSettings={};state.attachedSections=[];state.scopeIds=[];state.paper=null;state.manualMode=data.entryMode==='full'?'full':null;state.sectionsText=String(data.section||'');$('analysisSections').value=state.sectionsText;state.data=data;state.key=data.answerKey.map(a=>[...a]);state.originalKey=data.answerKey.map(a=>[...a]);state.points=[...data.points];state.undo=[];state.redo=[];state.query='';state.analysis=null;const defaults=localAnalysisDefaults();state.threshold=numericDefault(defaults.threshold,0,100,75);state.groupPercent=numericDefault(defaults.groupPercent,1,50,27);state.statisticalProfile=parser.profiles.normalize(defaults.statisticalProfile);state.groupSizeOverride=null;state.reportSettings=reportDefaults();state.reportSettings.learnerScale??='both';state.modes=Array(data.itemCount).fill('any');
 const maxAnswer=minimumChoiceCount();
 state.choiceCount=Math.max(4,maxAnswer);renderChoiceCount();updateHistoryButtons();keyNotice('');
 if(state.choiceCount>4)data.warnings.push(`Detected option ${String.fromCharCode(64+state.choiceCount)}; the answer choices setting was adjusted from the default 4 to ${state.choiceCount}.`);
 editingLearnerId=null;multipleEntryMode.clear();$('searchLearner').value='';$('passThreshold').value=String(state.threshold);$('groupPercent').value=String(state.groupPercent);updateAnalysisAction();if(!deferRender){refreshReadiness();renderImport();switchView('import');}
 if(!loadingWorkspace){documentName='';documentCreated=new Date().toISOString();workspaceBaseline=null;sessionCheckpointId=null;sessionNewDraft=true;sessionCanDiscard=true;sessionChanged=false;conflictBlocked=false;workspaceId='ib-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);restoreView();renderSectionPanel();resetChanges();scheduleWorkspaceSave();void refreshAssessmentOptions();}
 }
let replacingWorkspace=false;
async function replaceCSV(data){
 if(replacingWorkspace||loadingWorkspace)return false;
 replacingWorkspace=true;
 try{
  if(!await flushWorkspace())return false;
  if(pendingTOS&&pendingTOS.total!==data.itemCount&&!confirm('The TOS has '+pendingTOS.total+' items and these results have '+data.itemCount+'. Continue without the TOS?'))return false;
  const staged=pendingTOS?.total===data.itemCount?pendingTOS:null;
  const paper=pendingPaper;
  if(paper&&!matchesPaper(paper,data.itemCount)&&!confirm('Question numbers differ. Continue without the paper?'))return false;
  pendingPaper=null;pendingTOS=null;
  setCSV(data);
  if(paper&&matchesPaper(paper,data.itemCount))acceptPaper(paper);
  if(staged){
   const m=assessment.mappingFromTOS(staged);state.linkedAssessment=staged;state.competencyMap=m.map;state.bloomMap=m.bloom;
   $('analysisSections').value=state.sectionsText||staged.section||'';renderImport();void refreshAssessmentOptions();scheduleWorkspaceSave();
  }
  recalculate();if(state.analysis&&!sourceReview()&&!data.entryMode)switchView('analysis');
  return true;
 }finally{replacingWorkspace=false;}
}
function showUpload(){ $('uploadError').classList.add('hide');$('fileInput').value='';$('uploadDialog').showModal();}
function selectResultSheet(candidates){return new Promise(resolve=>{
 const dialog=el('dialog',{'aria-labelledby':'sheetChoiceTitle'}),title=el('h2',{id:'sheetChoiceTitle'},'Choose result worksheet');
 const label=el('label',{},'Worksheet to import'),select=el('select',{'aria-label':'Result worksheet'});
 select.append(el('option',{value:''},'Select a worksheet…'));
 candidates.forEach(c=>select.append(el('option',{value:String(c.index)},c.name+' · '+c.examineeCount+' learners · '+c.itemCount+' items')));
 label.append(select);const accept=el('button',{type:'button'},'Import selected worksheet'),cancel=el('button',{type:'button',class:'light'},'Cancel');accept.disabled=true;
 const finish=value=>{dialog.close();dialog.remove();resolve(value);};select.addEventListener('change',()=>accept.disabled=select.value==='');accept.addEventListener('click',()=>{if(select.value!=='')finish(Number(select.value));});cancel.addEventListener('click',()=>finish(null));dialog.addEventListener('cancel',event=>{event.preventDefault();finish(null);});
 dialog.append(title,el('p',{},'Several worksheets contain learner responses. Choose the intended assessment; other result sheets will not supply answer keys.'),label,accept,cancel);document.body.append(dialog);dialog.showModal();select.focus();
});}
async function readFile(file){
 if(!file)return;if(!/\.(?:csv|xlsx|xls)$/i.test(file.name)){setError('Please choose a ZipGrade/EvalBee CSV or Excel file (.csv, .xlsx or XML .xls).');return;}
 if(file.size>parser.MAX_BYTES){setError('The selected file is larger than 15 MB.');return;}
 try{const data=/\.csv$/i.test(file.name)?parser.extract(await file.text(),file.name):await globalThis.ItemBloomExcel.normalize(file,parser,selectResultSheet);if(!data)return;if(await replaceCSV(data))$('uploadDialog').close();else setError('The current workspace could not be saved. Close this dialog and retry saving before replacing it.');}
 catch(e){setError(e.message||'Unable to read the file.');}
}
function setError(message){$('uploadError').textContent=message;$('uploadError').classList.remove('hide');}
function renderKeys(){
 const grid=$('keyRows'),wrap=grid.parentElement;const scroll=wrap.scrollTop;
 clear(grid);const d=state.data;if(!d)return;
 renderChoiceCount();updateHistoryButtons();
 const numberOfColumns=window.matchMedia('(max-width:750px)').matches?1:window.matchMedia('(max-width:1150px)').matches?2:3;
 const itemsPerColumn=Math.ceil(d.itemCount/numberOfColumns);
 const columns=Array.from({length:numberOfColumns},()=>{const column=el('div',{class:'key-card-column'});grid.appendChild(column);return column;});
 for(let i=0;i<d.itemCount;i++){
  const card=el('section',{class:'key-card',id:`key-row-${i+1}`,role:'group','aria-label':`Answer key item ${i+1}`});
  const title=el('div',{class:'key-card-top'});
  title.appendChild(el('span',{class:'key-card-title'},String(i+1)));
  card.appendChild(title);
  const choices=el('div',{class:'key-card-choices'});
  const allowed=Array.from({length:state.choiceCount},(_,j)=>String.fromCharCode(65+j));
  const unexpected=state.key[i].filter(v=>!allowed.includes(v)&&v!=='T'&&v!=='F');
  const trueFalse=[...state.key[i],...d.learners.map(l=>l.answers[i])].some(v=>v==='T');
  const options=[...allowed,...(trueFalse?['T',...(allowed.includes('F')?[]:['F'])]:[]),...unexpected];
  for(const option of [...new Set(options)]){
   const outside=unexpected.includes(option);
   const btn=el('button',{type:'button',class:'choice'+(state.key[i].includes(option)?' selected':'')+(outside?' out-of-range':''),title:outside?'Outside chosen option count: click to remove':'Toggle accepted answer','aria-pressed':String(state.key[i].includes(option)),'aria-label':`Item ${i+1}, accept option ${option}`},option+(outside?' ⚠':''));
   btn.addEventListener('click',()=>{editorMutation(()=>{if(state.key[i].includes(option))state.key[i]=state.key[i].filter(x=>x!==option);else state.key[i]=[...state.key[i],option].sort();},`Item ${i+1} answer updated.`);});
   choices.appendChild(btn);
  }
  const controls=el('div',{class:'key-card-controls'});
  const modeLabel=el('label',{'class':'key-mode-label'});const select=el('select',{'aria-label':`Scoring rule for item ${i+1}`,class:'scoring-mode'});
  for(const [value,label] of [['any','Any one'],['all','All required']]){const option=el('option',{value},label);if(state.modes[i]===value)option.selected=true;select.appendChild(option);}
  select.addEventListener('change',()=>{if(isOptionCounts()&&select.value==='all'){alert('All required cannot be calculated from option totals because we do not know which options each learner marked together. Enter complete learner responses for this scoring rule.');select.value=state.modes[i];return;}editorMutation(()=>{state.modes[i]=select.value;},`Item ${i+1} scoring rule updated.`)});modeLabel.appendChild(select);controls.appendChild(modeLabel);
  const pointLabel=el('label',{'class':'key-points-label'});const input=el('input',{type:'number',min:'0',max:'1000',step:'0.5','aria-label':`Points for item ${i+1}`});input.value=state.points[i];
  let focusedSnapshot=null;
  input.addEventListener('focus',()=>{focusedSnapshot=snapshotKeyEditor();});
  input.addEventListener('input',()=>{const v=input.value.trim();state.points[i]=v===''?NaN:Number(v);invalidateAnalysis();refreshReadiness();updateKeyStatus();});
  input.addEventListener('change',()=>{if(!focusedSnapshot)focusedSnapshot=snapshotKeyEditor();if(historyPush(focusedSnapshot))keyNotice(`Item ${i+1} points changed. Undo available.`);focusedSnapshot=null;renderAnswerKeyPreview();scheduleWorkspaceSave();});
  pointLabel.appendChild(input);controls.appendChild(pointLabel);card.append(title,choices,controls);
  const columnIndex=Math.floor(i/itemsPerColumn);columns[columnIndex].appendChild(card);
 }
 wrap.scrollTop=scroll;
 updateKeyStatus();
}
function updateKeyStatus(){const missing=state.key.reduce((arr,k,i)=>{if(state.points[i]>0&&!k.length)arr.push(i+1);return arr;},[]);
 const outOfRange=state.key.flatMap((ks,i)=>ks.some(k=>!keyWithinChoices(k,i))?[i+1]:[]);
 $('keyStatus').textContent=isOptionCounts()?'Choose the official key and point values for each item. Use Any one; All required cannot be inferred from per-option totals.':isAggregate()?'The answer key is optional for correct-count entry. You can adjust item points here.':outOfRange.length?`Key option beyond ${state.choiceCount} choices on item(s): ${outOfRange.slice(0,12).join(', ')}. Increase the number of choices or remove those keys.`:!missing.length?'All scored items have a valid key. Any one = one alternative; All required = exact full set of marks.':`Missing keys on ${missing.length} scored item(s): ${missing.slice(0,18).join(', ')}${missing.length>18?'…':''}. Complete them before analyzing.`;
 $('keyStatus').className='notice '+(missing.length||outOfRange.length?'info':'ok');
}
// Confirmation describes the teacher's current rules; source earned evidence stays intact.
function confirmSourceScoring(){
 if(!confirmExcelKeyReview())return false;
 if(state.data.provider!=='ZipGrade')return true;
 const rules=JSON.stringify({key:state.key,points:state.points,modes:state.modes});
 if(state.data.scoringConfirmation===rules)return true;
 if(!confirm('ZipGrade Points are earned points, not verified maximum item weights. The export does not establish maximum weights or partial-credit rules.\n\nCurrent maximum item points: '+state.points.join(', ')+'.\nReview weights (including zero-point items), accepted answers, and Any one / All required in the Answer Key Editor.\n\nOK confirms intentional rescoring with these current rules; results may differ from ZipGrade. Cancel returns to the editor.'))return false;
 state.data.scoringConfirmation=rules;scheduleWorkspaceSave();return true;
}
function confirmExcelKeyReview(){
 const review=state.data.keyReview;
 if(!review||(!review.ambiguousSources.length&&!review.items.some(item=>item.status==='conflicting')))return true;
 const key=JSON.stringify(state.key);
 if(state.data.keyReviewConfirmation===key)return true;
 if(!confirm('This workbook contains ambiguous or conflicting answer-key sources. Unlabeled rows were not accepted and conflicts were left blank. Verify the official answers in the Answer Key Editor.\n\nCurrent key: '+state.key.map((k,i)=>(i+1)+': '+k.join('/')).join(', ')+'\n\nOK confirms these teacher-verified answers. Cancel returns to the editor.'))return false;
 state.data.keyReviewConfirmation=key;scheduleWorkspaceSave();return true;
}
function performAnalysis(){if(!state.data)return;clearTimeout(liveTimer);const pending=selectedSections().filter(s=>s.id!==workspaceId);const blankWarnings=pending.filter(s=>s.snapshot.manualMode==='full'&&s.snapshot.data.blankCells>0).map(s=>s.name+': '+s.snapshot.data.blankCells+' blank response cells');if(blankWarnings.length&&!confirm(blankWarnings.join('\n')+'\nBlanks count as incorrect. Continue?'))return;if(selectedSections().length&&selectedSections().every(s=>s.id!==workspaceId)){try{recalculate();if(state.analysis)switchView('analysis');scheduleWorkspaceSave();}catch(e){invalidateAnalysis();switchView('import');alert(e.message);}return;}if(isAggregate()){if(!validAggregate()){switchView('import');refreshReadiness();return;}if(isOptionCounts()&&!state.data.optionCounts.some(counts=>Object.values(counts).some(x=>Number(x)>0))&&!confirm('All answer-option response counts are blank or zero. This will report an MPS of 0%. Continue anyway?'))return;try{recalculate();if(state.analysis)switchView('analysis');}catch(e){invalidateAnalysis();switchView('import');alert(e.message);}return;}if(!validKey()){switchView('key');updateKeyStatus();return;}
 if(!confirmSourceScoring()){switchView('key');return;}
 if(state.manualMode==='full'&&state.data.blankCells>0&&!confirm(`${state.data.blankCells} response cells are blank and will count as incorrect. Continue to Item Analysis?`))return;
 try{recalculate();if(state.analysis)switchView('analysis');}
 catch(e){invalidateAnalysis();switchView('key');alert(e.message);}
}
function renderStatisticalDetails(a){
 const box=$('statisticalDetails');clear(box);if(a.scope)box.append(el('p',{class:'subtle'},'Analysis scope: '+a.scope.sections.map(s=>s.name+' ('+s.examinees+')').join(' + ')));
 box.append(el('p',{class:'subtle'},'Median: '+decimal(a.median)+' · Low: '+decimal(a.lowest)+' · High: '+decimal(a.highest)+' · Range: '+decimal(a.range)+' · Population variance: '+decimal(a.variance)));
 box.append(el('p',{class:'subtle'},'KR-20: '+(a.reliability.interpretation||'Unavailable')+' · '+([a.reliability.reason||a.reliability.basis||'',a.reliability.smallSample?'Small sample — interpret cautiously.':''].filter(Boolean).join(' · '))));
 if(a.proficiencyCounts)for(const v of a.proficiencyViews)box.append(el('p',{class:'subtle'},'Learner proficiency · '+v.band.title+' · '+Object.entries(v.counts).map(([name,n])=>name+' '+n).join(' · ')));
 if(state.linkedAssessment?.rows?.length){
  try{
   a.competencyMastery=parser.competencyMastery(a,state.points,state.linkedAssessment.rows,state.competencyMap);
   const cm=a.competencyMastery;box.append(el('h3',{},'Competency mastery'));
   box.append(el('p',{class:'subtle'},cm.unmapped+' scored item(s) unmapped; '+cm.excluded+' zero-weight item(s) excluded.'));
   const snap=currentWorkspaceSnapshot(),weighted=reports.hasUnequalWeights(a,snap);
   const table=el('table',{class:'detailtable'}),head=el('tr');
   for(const h of ['Competency','Items','Correct / possible responses',...(weighted?['Response %','Weighted mastery (%)']:['Mastery (%)']),'Mastery interpretation'])head.append(el('th',{},h));
   table.append(head);
   for(const c of reports.reportMastery(a,snap).rows){
    const tr=el('tr');
    for(const v of [c.text,c.itemCount,c.itemCount?c.correctResponses+' / '+c.possibleResponses:'—',...(weighted?[percentText(c.responsePercentage)]:[]),percentText(c.mastery),reports.reportMasteryBand(c)||'Not assessed'])tr.append(el('td',{},v));
    table.append(tr);
   }
   box.append(table);
  }catch(e){a.competencyMastery=null;box.append(el('p',{class:'notice'},'Competency mastery unavailable: '+e.message));}
 }else{a.competencyMastery=null;box.append(el('p',{class:'subtle'},'Link a TOS or enter competencies and item placements to compute mastery.'));}
 a.availability=assessment.availability(a);for(const [k,v] of Object.entries(a.availability))if(!v.available)box.append(el('p',{class:'subtle'},k.replace(/([A-Z])/g,' $1')+' — Not Available: '+v.reason));
 const details=el('details'),summary=el('summary',{},'Statistical methodology and references');details.append(summary);
 for(const [name,value] of Object.entries(a.methodology))if(name!=='references'&&name!=='interpretation')details.append(el('p',{class:'subtle'},name+': '+value));
 for(const [name,value] of Object.entries(a.methodology.interpretation))details.append(el('p',{class:'subtle'},name+': '+value));
 details.append(el('p',{class:'subtle'},'KR-20: ≤0.50 questionable; >0.50–<0.60 revision indicated; 0.60–<0.70 somewhat low; 0.70–<0.80 good; 0.80–<0.90 very good; ≥0.90 excellent . Lower bounds inclusive for proficiency and mastery.'));
 details.append(el('p',{class:'subtle'},'DL = correct/N; Di = upper correct/group size − lower correct/group size; MPS = earned/possible × 100; KR-20 = k/(k−1) × (1 − Σp(1−p)/population variance of binary totals); weighted competency mastery = mapped earned/mapped possible points × 100; competency response percentage = sum of correct responses ÷ (mapped scored items × examinees) × 100; provisional PL = interpretation of percentage. No automatic item deletion.')); 
 for(const url of a.methodology.references){const p=el('p',{class:'subtle'}),link=el('a',{href:url,target:'_blank',rel:'noopener noreferrer'},url);p.append(link);details.append(p);}box.append(details);
}
function renderAnalysis(){const a=state.analysis;if(!a)return;
 const cards=[{v:String(a.examineeCount),l:'Examinees'},{v:String(state.data.itemCount),l:'Items'},{v:decimal(a.mps)+'%',l:'MPS'},...a.proficiencyViews.map(view=>({v:view.classLevel,l:'Class proficiency · '+view.band.shortTitle})),{v:decimal(a.mean)+' / '+decimal(a.total),l:'Mean score'},{v:decimal(a.sd),l:'Population SD'},{v:Number.isFinite(a.kr20)?a.kr20.toFixed(4):'—',l:'KR-20 (unweighted binary)'}];
 const sum=$('analysisSummary');clear(sum);cards.forEach(c=>{const card=el('div',{class:'metric'});card.append(el('strong',{},c.v),el('small',{},c.l));sum.append(card)});
 $('passCounts').textContent=a.aggregateOnly?'Option/correct counts do not reveal which answers belong to each learner. Individual passing rates and reliability are unavailable.':`${a.passed} reached ${a.threshold}% · ${a.below} below (${decimal(a.passed/a.examineeCount*100)}% passed)`;
 $('passThreshold').disabled=!!a.aggregateOnly;
 $('groupPercent').disabled=!!a.aggregateOnly;
 $('groupInfo').textContent=a.aggregateOnly?'Upper/lower groups require complete learner responses. The 27% setting does not apply to counts-only input.':`${a.examineeCount} tested · ${a.groupPercent}% nominal: ${a.nominalGroupSize} · ${a.groupSizeOverride!=null?'Adjusted':'Effective'} group size: ${a.groupSize} per tail.${!a.groupAvailable?' Discrimination unavailable (insufficient learners or identical scores).':a.boundaryTies?' Boundary ties share fractional membership; results are independent of row order.':''}`;
 $('countsFormula').textContent=a.aggregateOnly?`Class MPS = ${(a.correctPoints??a.mean*a.examineeCount).toFixed(2)} correct points ÷ ${(a.possiblePoints??a.total*a.examineeCount).toFixed(2)} possible points × 100 = ${decimal(a.mps)}%. This is the mean across all examinees, not a discrimination index.`:'';
 $('countsFormula').hidden=!a.aggregateOnly;
 $('analysisLimitations').textContent=a.optionCountsAvailable?'Difficulty and selection frequencies are calculated from option totals. Learner scores, passing rates, discrimination and reliability require individual responses. Multiple-mark response combinations cannot be inferred.':a.aggregateOnly?'Difficulty, weighted class mean and mapped competency mastery can be calculated from correct counts; distractors and learner-level statistics are unavailable.': 'Rule-based recommendations are advisory. Review each item, its question text when supplied, and the actual response distribution.';
 renderStatisticalDetails(a);
 const counts={Retain:0,Improve:0,Discard:0,Revise:0,Reject:0,Review:0,'More data needed':0};a.perItem.forEach(i=>{counts[i.action]=(counts[i.action]||0)+1;});
 const summary=$('decisionSummary');clear(summary);
 for(const key of (a.aggregateOnly?['Review','More data needed']:(a.profile?.preset==='isabela-bea'?['Retain','Improve','Discard','Review','More data needed']:['Retain','Improve','Revise','Reject','Review','More data needed']))){const box=el('div',{class:'actionbox '+({Retain:'success',Improve:'warning',Revise:'warning',Review:'warning',Reject:'danger',Discard:'danger'}[key]||'')});box.append(el('b',{},counts[key]),el('span',{},key));summary.appendChild(box);}
 const tbody=$('itemTable').querySelector('tbody');clear(tbody);
 const filter=$('actionFilter').value;
 a.perItem.filter(i=>filter==='All'||(filter==='attention'?i.action!=='Retain'||i.flags?.some(f=>f.startsWith('Negative')||f.startsWith('Extreme')||f==='Review distractors'):i.action===filter)).forEach(i=>{
 const tr=el('tr',{tabindex:'0',role:'button','aria-label':`Inspect item ${i.item}`});
 for(const v of [i.item,i.p===null?'N/A':i.p.toFixed(4)+' · '+i.difficulty,i.d===null?'N/A':i.d.toFixed(4)+' · '+i.discrimination,i.p===null?'N/A':i.correct, i.action]){
 const td=el('td',{class:typeof v==='string'&&['Retain','Improve','Discard','Revise','Reject','Review'].includes(v)?`chip ${v}`:''},v);tr.appendChild(td);}
 tr.addEventListener('click',()=>showItem(i));tr.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showItem(i);}});tbody.appendChild(tr);
 });
 if(!tbody.childNodes.length){const tr=el('tr');const td=el('td',{colspan:'5'},'No items in this category.');tr.appendChild(td);tbody.appendChild(tr);}
}
function showItem(item){$('inspectTitle').textContent=`Item ${item.item} — ${item.action}`;
 $('inspectSub').textContent=`Difficulty ${item.p===null?'N/A':decimal(item.p)} · Discrimination ${item.d===null?'N/A':decimal(item.d)}`;
 const body=$('inspectBody');clear(body);if(['isabela-bea','deped-bea'].includes(state.analysis.profile?.preset)&&item.beaDiscriminationBand)body.append(el('p',{class:'subtle'},'BEA Di reporting band: '+item.beaDiscriminationBand+' (separate from research-based recommendation).'));if(state.analysis.profile?.preset==='isabela-bea'){if(item.beaDifficultyBand)body.append(el('p',{class:'subtle'},'BEA facility reporting band: '+item.beaDifficultyBand));if(item.tailDifficulty!=null)body.append(el('p',{class:'subtle'},'Training tail-only facility (comparison): '+(100*item.tailDifficulty).toFixed(4)+'%'));body.append(el('p',{class:'subtle'},'Corrected point-biserial: '+(item.pointBiserial==null?'Not available — requires variation in item and rest scores and complete responses.':item.pointBiserial.toFixed(6))));if(item.indexDecision)body.append(el('p',{class:'subtle'},'SDO matrix: '+item.indexDecision+' (advisory).'));}if(item.p!==null)body.append(el('p',{class:'subtle'},'DL = '+item.correct+' ÷ '+state.analysis.examineeCount+' = '+item.p.toFixed(6)+' ('+(item.p*100).toFixed(2)+'%). '+item.difficulty));
 if(!item.aggregateOnly&&item.d!==null){body.appendChild(el('p',{class:'subtle'},`Upper group: ${decimal(item.upperCorrect)}/${state.analysis.groupSize} effective correct · Lower group: ${decimal(item.lowerCorrect)}/${state.analysis.groupSize} effective correct · ${state.analysis.groupPercent}% nominal group setting · Di = ${decimal(item.upperCorrect)} ÷ ${state.analysis.groupSize} − ${decimal(item.lowerCorrect)} ÷ ${state.analysis.groupSize} = ${item.d.toFixed(6)}`));}
 const paperQuestion=globalThis.ItemBloomPaperParser.uniqueQuestion(state.paper?.questions,item.item);
 if(!paperQuestion&&state.paper?.questions?.some(q=>q.number===item.item))body.append(el('p',{class:'notice'},'Conflicting test-paper numbers: review the parsed questions before linking this item.'));
 if(paperQuestion){const paper=el('div',{class:'ib-paper-in-inspect'});paper.append(el('h3',{},`Question ${item.item}`),el('p',{},paperQuestion.stem||'Stem not extracted'));for(const [letter,choice] of Object.entries(paperQuestion.options||{}))paper.appendChild(el('p',{},`${letter}. ${choice}`));body.appendChild(paper);}
 const p=el('p',{class:'detailtext'},item.reason);body.appendChild(p);
 if(state.linkedAssessment?.rows?.length){const label=el('label',{class:'ib-competency-chooser'},'Learning competency: '),sel=el('select');sel.append(el('option',{value:''},'Not mapped'));state.linkedAssessment.rows.forEach((row,i)=>{const opt=el('option',{value:String(i)},`${i+1}. ${row.text.slice(0,90)}`);sel.append(opt);});sel.value=state.competencyMap[item.item-1]==null?'':String(state.competencyMap[item.item-1]);sel.addEventListener('change',()=>{state.competencyMap[item.item-1]=sel.value===''?null:Number(sel.value);state.bloomMap[item.item-1]=null;renderStatisticalDetails(state.analysis);scheduleWorkspaceSave();});label.append(sel);body.append(label);}
 if(item.options?.length){
  body.append(el('h3',{},'Option effectiveness'));
  const table=el('table',{class:'detailtable'}),head=el('tr');
  for(const h of ['Option','Selected','Frequency','Upper %','Lower %','Signed Di','Review'])head.append(el('th',{},h));table.append(head);
  for(const o of item.options){const tr=el('tr');for(const v of [o.option+(o.accepted?' (key)':''),o.count,percentText(o.frequency),percentText(o.upperFrequency),percentText(o.lowerFrequency),decimal(o.d),o.flags.join('; ')||'—'])tr.append(el('td',{},v));table.append(tr);}body.append(table);
  if(item.selectionCountsOnly)body.append(el('p',{class:'subtle'},'Pooled selection counts may include multiple marks; combinations cannot be reconstructed.'));if(item.multipleCount)body.append(el('p',{class:'subtle'},'Multiple selections are counted once per selected option; frequencies may sum above 100%. Exact response combinations are listed separately.'));
 }
 if(item.aggregateOnly){
  body.appendChild(el('p',{class:'subtle'},`Correct answers: ${item.correct} of ${state.analysis.examineeCount}.`));
  if(!item.optionCountsAvailable){body.appendChild(el('p',{class:'subtle'},'No answer-option distribution exists in this legacy correct-count record.'));$('itemDialog').showModal();return;}
  body.appendChild(el('h3',{},'Answer-option totals'));
  const t=el('table',{class:'detailtable'}),header=el('tr');header.append(el('th',{},'Response'),el('th',{},'Examinees'),el('th',{},'Accepted?'));t.append(header);
  Object.entries(item.choices).forEach(([choice,count])=>{const r=el('tr');r.append(el('td',{},choice),el('td',{},count),el('td',{},state.key[item.item-1].includes(choice)?'Yes':''));t.append(r);});body.append(t);
  body.appendChild(el('p',{class:'subtle'},'Group discrimination and learner reliability cannot be derived from option totals.'));
  $('itemDialog').showModal();return;
 }
 body.appendChild(el('h3',{},'Answer distribution'));
 const t=el('table',{class:'detailtable'}),header=el('tr');header.append(el('th',{},'Response'),el('th',{},'Learners'),el('th',{},'Key?'));t.appendChild(header);
 Object.entries(item.choices).sort((a,b)=>a[0].localeCompare(b[0])).forEach(([val,n])=>{const tr=el('tr'),combo=item.responseCombinations?.find(x=>x.response===val);tr.append(el('td',{},val),el('td',{},n),el('td',{},combo?.correct?'Yes':''));t.appendChild(tr);});body.appendChild(t);
 body.appendChild(el('p',{class:'subtle'},'The teacher must confirm whether the item is suitable. “Reject” is an advisory index recommendation, never automatic deletion. Review flags remain independent of the index recommendation.'));
 $('itemDialog').showModal();
}
$('editLearnerSelect').addEventListener('change',e=>{const row=state.data?.learners[Number(e.target.value)];if(row){editingLearnerId=row.id;renderIndividualEditor();}});
$('editPrevLearner').addEventListener('click',()=>{const rows=state.data?.learners||[],idx=rows.findIndex(l=>l.id===editingLearnerId);if(idx>0){editingLearnerId=rows[idx-1].id;renderIndividualEditor();}});
$('editNextLearner').addEventListener('click',()=>{const rows=state.data?.learners||[],idx=rows.findIndex(l=>l.id===editingLearnerId);if(idx>=0&&idx<rows.length-1){editingLearnerId=rows[idx+1].id;renderIndividualEditor();}});
$('editLearnerName').addEventListener('change',e=>{const l=currentEditingLearner();if(!l)return;const name=e.target.value.trim();l.name=name||`Learner ${state.data.learners.indexOf(l)+1}`;l.nameMissing=!name;state.data.missingNameCount=state.data.learners.filter(v=>v.nameMissing).length;invalidateAnalysis();renderIndividualEditor();renderResponseGrid();scheduleWorkspaceSave();});
$('editLearnerRoster').addEventListener('change',e=>{const l=currentEditingLearner();if(!l)return;l.roster=e.target.value.trim();renderIndividualEditor();renderResponseGrid();scheduleWorkspaceSave();});
$('editBackResults').addEventListener('click',()=>{renderImport();switchView('import');});
$('editDone').addEventListener('click',()=>{renderImport();switchView('import');});
$('openImport').addEventListener('click',showUpload);
$('browseFile').addEventListener('click',()=>$('fileInput').click());$('fileInput').addEventListener('change',e=>readFile(e.target.files[0]));
const zone=$('dropZone');zone.addEventListener('click',e=>{if(e.target!==$('browseFile')&&!e.target.closest('button'))$('fileInput').click();});zone.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target===zone){e.preventDefault();$('fileInput').click();}});
['dragenter','dragover'].forEach(t=>zone.addEventListener(t,e=>{e.preventDefault();zone.classList.add('dragging');}));
['dragleave','drop'].forEach(t=>zone.addEventListener(t,e=>{e.preventDefault();zone.classList.remove('dragging');}));
zone.addEventListener('drop',e=>readFile(e.dataTransfer.files[0]));
$('searchLearner').addEventListener('input',e=>{state.query=e.target.value;responseRowPage=0;renderResponseGrid();});
for(const [id,rows,step] of [['gridPrevRows',true,-1],['gridNextRows',true,1],['gridPrevItems',false,-1],['gridNextItems',false,1]])$(id).addEventListener('click',()=>{if(rows)responseRowPage+=step;else responseItemPage+=step;renderResponseGrid();});
$('choiceCount').addEventListener('change',e=>{
 const requested=Number(e.target.value),minimum=minimumChoiceCount();
 if(requested<minimum){e.target.value=String(state.choiceCount);keyNotice(`Cannot select ${requested} choices: the current key or learner responses require at least ${minimum}.`);return;}
 editorMutation(()=>{state.choiceCount=requested;},`Number of choices set to ${requested}.`);
});
$('goEditKey').addEventListener('click',()=>switchView('key'));$('goEditResponses').addEventListener('click',()=>openIndividualEditor());$('backResults').addEventListener('click',()=>switchView('import'));$('cancelKey').addEventListener('click',()=>switchView('import'));
$('saveKey').addEventListener('click',()=>{refreshReadiness();if(isAggregate()||validKey())viewReport();else switchView('import');});
$('findItemButton').addEventListener('click',()=>{const i=Number($('findItem').value);const row=$(`key-row-${i}`);if(row){row.scrollIntoView({behavior:'smooth',block:'center'});row.style.outline='2px solid #57a678';setTimeout(()=>{row.style.outline='';},1500)}});
$('undoKey').addEventListener('click',undoKeyEdit);
$('redoKey').addEventListener('click',redoKeyEdit);
$('resetImportedKey').addEventListener('click',()=>{
 if(state.originalKey.every((arr,i)=>JSON.stringify(arr)===JSON.stringify(state.key[i]))){keyNotice('The answer key already matches the imported original.');return;}
 if(!confirm('Restore all accepted answers exactly as imported? Current points and scoring rules will be kept. You can Undo this reset.'))return;
 editorMutation(()=>{state.key=state.originalKey.map(arr=>[...arr]);},'Original imported answer key restored. Points and scoring rules were preserved; Undo is available.');
});
$('resetPoints').addEventListener('click',()=>{editorMutation(()=>state.points.fill(1),'All item points set to 1. Undo available.');});
// Respect native text-field Undo; provide keyboard shortcuts outside text inputs.
document.addEventListener('keydown',e=>{if(e.defaultPrevented||!(e.ctrlKey||e.metaKey)||e.altKey||document.querySelector('dialog[open]'))return;
 if(e.target.closest('input, textarea, select, [contenteditable]'))return;
 const k=e.key.toLowerCase();if(k==='z'){e.preventDefault();if(e.shiftKey)redoKeyEdit();else undoKeyEdit();}
 else if(k==='y'){e.preventDefault();redoKeyEdit();}
});
$('applyBulkKey').addEventListener('click',()=>{const raw=$('bulkKeyInput').value.trim();const tokens=raw.split(/[\s,]+/).filter(Boolean);if(tokens.length!==state.data.itemCount){$('bulkStatus').textContent=`Expected ${state.data.itemCount} keys; found ${tokens.length}. Nothing changed.`;return;}const parsed=tokens.map(parser.keyToken);if(parsed.some(x=>x===null||!x.length)){$('bulkStatus').textContent='Invalid key format. Nothing changed.';return;}const required=parsed.flatMap(arr=>arr).reduce((highest,letter)=>Math.max(highest,/^[A-J]$/.test(letter)?letter.charCodeAt(0)-64:2),2);
 const modified=editorMutation(()=>{state.key=parsed;if(required>state.choiceCount)state.choiceCount=required;},`Complete answer key updated. Undo available.`);
 $('bulkStatus').textContent=modified?`Keys applied. ${required>4?'Choice count expanded if needed. ':''}Undo is available.`:'Keys already match the current answer key.';});
// The live WYSIWYG document and Office exports share one report selection.
let outputBundle=null;
function setOutput(bundle){
 outputBundle=bundle;
 for(const id of ['openReports','exportWord','exportExcel'])$(id).disabled=!bundle;
 $('exportStatus').textContent='';
}
function exportSelected(kind){
 if(!outputBundle||paperView.hidden||!state.analysis||state.view!=='analysis')return;
 try{
  if(kind==='print'){
   paperView.contentWindow.focus();paperView.contentWindow.print();return;
  }
  const {bundle,landscape}=outputBundle;
  const word=kind==='word';
  const data=word?office.docx(bundle,landscape):office.xlsx(bundle);
  const mime=word?'wordprocessingml.document':'spreadsheetml.sheet';
  const blob=new Blob([data],{type:'application/vnd.openxmlformats-officedocument.'+mime});
  const url=URL.createObjectURL(blob),link=el('a',{href:url});
  link.download='ItemBloom-'+(bundle.meta.assessment||'Assessment').replace(/[^A-Za-z0-9_-]+/g,'-').slice(0,80)+'-reports.'+(word?'docx':'xlsx');
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }catch(err){$('exportStatus').textContent='Could not prepare output. '+err.message}
}
$('openReports').onclick=()=>exportSelected('print');
$('exportWord').onclick=()=>exportSelected('word');
$('exportExcel').onclick=()=>exportSelected('excel');
async function openAnalysisSettings(focus){
 const globalMode=!state.data,generation=workspaceGeneration,globalDefaults=globalMode?await requestTOS('defaults').then(v=>v?.settings||localAnalysisDefaults()).catch(()=>localAnalysisDefaults()):await initialReportDefaults();if(generation!==workspaceGeneration)return;
 const old=globalMode?globalDefaults:{...globalDefaults,...state.reportSettings},linked=!globalMode&&state.linkedAssessment&&!state.linkedAssessment.manual?state.linkedAssessment:null,reportOverrides=globalMode?{}:(state.reportSettings||{}),priorOverrides=new Set(Array.isArray(reportOverrides.localOverrides)?reportOverrides.localOverrides:[]);
 const dialog=el('dialog',{class:'ib-report-dialog ib-analysis-settings','aria-label':'Item Analysis settings'}),body=el('div',{class:'dialogbody'}),status=el('p',{class:'notice',role:'status'}),grid=el('div',{class:'ib-report-fields'}),fields={},signs=el('div',{class:'ib-report-fields'}),out=el('div',{class:'ib-report-fields'}),save=el('button',{type:'button',class:'primary'},globalMode?'Save defaults':'Save settings'),close=el('button',{type:'button',class:'light'},'Close');
 const label=(name,node)=>{const l=el('label',{},name);l.append(node);return l;};
 const input=(name,value,type='text',extra={})=>{const node=el('input',{type,'aria-label':name,maxlength:'180',...extra});node.value=value??'';return node;};
 const linkedDefaults=reports.headerValues({linkedAssessment:linked},linked?globalDefaults:old),inherited={...linkedDefaults};if(linked)for(const key of priorOverrides)if(Object.prototype.hasOwnProperty.call(reportOverrides,key))inherited[key]=reportOverrides[key];
 const defaults=globalMode?globalDefaults:localAnalysisDefaults();
 const threshold=globalMode?numericDefault(defaults.threshold,0,100,75):state.threshold,groupPercent=globalMode?numericDefault(defaults.groupPercent,1,50,27):state.groupPercent;
 body.append(el('h2',{},globalMode?'ItemBloom — Assessment and report settings':'Item Analysis — Assessment settings'),el('p',{class:'subtle'},globalMode?'New records always start from these defaults, not the last encoded information. Only the TOS item placement sequence is remembered when changed in the editor. Existing saved records and recovery drafts remain unchanged.':'Changes apply to this assessment’s reports only. Values from a connected TOS are copied in as starting values; edits here do not change the source TOS.'));
 const passInput=input('Passing threshold (%)',threshold,'number',{min:'0',max:'100',step:'any'});
 const usePassing=el('input',{type:'checkbox'});usePassing.checked=old.linkSuccess!==false;
 const goalInput=input('Intervention success target (%)',old.interventionThreshold??threshold,'number',{min:'0',max:'100',step:'any'});
 const goalLabel=label('Intervention success target (%)',goalInput);
 const syncGoal=()=>{goalLabel.hidden=usePassing.checked;goalLabel.style.display=usePassing.checked?'none':'';};
 usePassing.onchange=syncGoal;syncGoal();
 body.append(el('h3',{},'Passing and intervention targets'),label('Passing threshold (%)',passInput),label('Use the same target for intervention success',usePassing),goalLabel,el('p',{class:'subtle'},'Automatic competency selection uses mastery levels. Individual recommendations use the passing threshold on reviewed items.'));
 let bloomInputs=[],numbering=null;
 if(globalMode){const placement=el('div',{class:'ib-report-fields'}),labels=['Remembering','Understanding','Applying','Analyzing','Evaluating','Creating'];body.append(el('h3',{},'Table of Specifications defaults'),el('p',{class:'subtle'},'Default Bloom allocation for new assessments. Changing the allocation inside an assessment does not change these defaults. The item placement sequence is remembered when changed in the TOS editor.'));
 bloomInputs=labels.map((n,i)=>{const v=input('Default '+n+' (%)',defaults.bloomDistribution?.[i]??[40,20,20,10,5,5][i],'number',{min:'0',max:'100',step:'any'});placement.append(label(n+' (%)',v));return v;});numbering=el('select',{'aria-label':'Item placement sequence'});for(const [v,t] of [['vertical','Downward by Bloom level'],['horizontal','Horizontal by competency']])numbering.append(el('option',{value:v},t));numbering.value=defaults.numbering||'vertical';placement.append(label('Item placement sequence',numbering));const restore=el('button',{type:'button',class:'light'},'Restore Bloom defaults');restore.onclick=()=>bloomInputs.forEach((v,i)=>v.value=[40,20,20,10,5,5][i]);body.append(placement,restore);}
 const profileAPI=parser.profiles,profileSelect=el('select',{'aria-label':'Statistical interpretation preset'}),profileInfo=el('div',{class:'subtle'}),cutoffGrid=el('div',{class:'ib-report-fields'}),cutoffInputs={};
 let currentProfile=profileAPI.normalize(globalMode?defaults.statisticalProfile:state.statisticalProfile);
 for(const [value,text] of [['isabela-bea','SDO Isabela 2026 + DepEd BEA + CTT (default)'],['deped-bea','DepEd BEA + research-based CTT (historical)'],['gadget-supplied','Historical item analysis ranges (2022)'],['legacy-v1','Legacy ItemBloom 1.0'],['custom','Custom interpretation ranges']])profileSelect.append(el('option',{value},text));
 profileSelect.value=currentProfile.preset;body.append(el('h3',{},'Statistical interpretation presets'),label('Interpretation preset',profileSelect),profileInfo,cutoffGrid);
 const learnerNote=el('p',{class:'subtle'});
 const learnerSelect=proficiencyChecks(old.learnerScale||(globalMode?'both':'profile'),()=>showScale());
 function showScale(){
  const value=learnerSelect.value;
  learnerNote.textContent=(value==='both'?['gadget','bea']:[value]).map(method=>{
   const band=parser.learnerBands(method,currentProfile);
   return band.shortTitle+' · '+band.labels.map((name,i)=>name+' '+(band.cuts[i-1]??0)+(i<band.cuts.length?'–<'+band.cuts[i]:'–100')+'%').join(' · ');
  }).join(' / ')+'. Class levels use MPS. Passing is assessed separately.';
 }
 profileSelect.addEventListener('change',showScale);
 body.append(learnerSelect.box,learnerNote);showScale();
 const override=input('Adjusted number of high / low group',globalMode?'':state.groupSizeOverride??'','number',{min:'1',max:'10000',step:'1',placeholder:'Automatic'});
 const groupPreview=el('p',{class:'subtle',role:'status'});function updateGroupPreview(){if(globalMode)return;const selected=selectedSections(),n=selected.reduce((sum,s)=>sum+s.snapshot.data.examineeCount,0),nominal=n>=2?Math.max(1,Math.min(Math.floor(n/2),Math.round(n*groupPercent/100))):0;groupPreview.textContent='Selected examinees: '+n+' · nominal per tail: '+nominal+' · adjusted per tail: '+(override.value.trim()||nominal)+(selected.some(s=>assessment.mode(s.snapshot.data)!=='full')?' · Discrimination not available for mixed/aggregate data.':'');}override.addEventListener('input',updateGroupPreview);updateGroupPreview();
 if(!globalMode)body.append(label('Adjusted number per upper/lower group (optional)',override),groupPreview,el('p',{class:'subtle'},'Blank uses the nominal percentage. Manual adjustment is applied to the selected population only; it must not exceed half the examinees. The legacy 27-to-32 adjustment rule has not been verified.'));
 function referenceLink(title,url){const line=el('div',{}),link=el('a',{href:url,target:'_blank',rel:'noopener noreferrer','data-reference-url':url},title);line.append(link);return line;}
 function renderProfile(){clear(profileInfo);clear(cutoffGrid);const descriptions=profileAPI.description(currentProfile);profileInfo.append(el('p',{},descriptions.preset),el('p',{},descriptions.reference));for(const key of ['difficulty','discrimination','mastery','proficiency','group','reliability','pointBiserial','distractor','criterion','intervention']){const item=profileAPI.info[key],details=el('details',{class:'ib-method-info'}),summary=el('summary',{'aria-label':'About '+item.title},'ⓘ '+item.title);details.append(summary,el('p',{},item.formula));if(descriptions[key])details.append(el('p',{},descriptions[key]));if(item.rationale)details.append(el('p',{},'Why this method or benchmark: '+item.rationale));details.append(el('p',{},['isabela-bea','deped-bea'].includes(currentProfile.preset)||!['difficulty','discrimination','mastery','proficiency'].includes(key)?item.note:'Historical/custom interpretation selected; the cited DepEd and research scales are comparison references, not the active cutoffs. The underlying formula is unchanged.'));for(const [title,url] of item.links){details.append(referenceLink(title,url));}profileInfo.append(details);}
 const framework=el('details',{class:'ib-method-info'}),frameworkSummary=el('summary',{'aria-label':'About recommended combined framework'},'ⓘ Why the combined framework is recommended');framework.append(frameworkSummary,el('p',{},currentProfile.preset===profileAPI.DEFAULT?'Rationale for the active DepEd BEA + SDO Isabela + CTT default.':'Rationale for the recommended default; another preset is currently selected.'));for(const item of profileAPI.recommendedFramework){const part=el('details',{class:'ib-method-info'});part.append(el('summary',{},item.title),el('p',{},'Basis: '+item.basis),el('p',{},'Why recommended: '+item.why),el('p',{},'Limitations: '+item.limitation),el('p',{},'Reference: '+item.source));for(const [title,url] of item.links)part.append(referenceLink(title,url));framework.append(part);}profileInfo.append(framework);
 if(currentProfile.preset==='custom')for(const kind of ['difficulty','discrimination','mastery','proficiency']){cutoffInputs[kind]=profileAPI.thresholds(currentProfile,kind).map((v,i)=>{const n=input(kind+' lower bound '+(i+1),v,'number',{step:'any',min:kind==='discrimination'?'-1':'0',max:kind==='discrimination'?'1':'100'});cutoffGrid.append(label(kind+' — '+profileAPI.names[kind][i+1]+' minimum',n));return n;});}
 }
 function getProfile(){if(profileSelect.value!=='custom')return profileAPI.normalize({preset:profileSelect.value});const cutoffs=Object.fromEntries(Object.keys(profileAPI.names).map(k=>[k,cutoffInputs[k].map(n=>{if(!n.value.trim())throw Error('Enter every custom interpretation cutoff.');return Number(n.value);})]));return profileAPI.normalize({preset:'custom',cutoffs});}
 profileSelect.onchange=()=>{currentProfile=profileSelect.value==='custom'?profileAPI.normalize({preset:'custom',cutoffs:profileAPI.supplied}):profileAPI.normalize({preset:profileSelect.value});renderProfile();};renderProfile();
 const meta=linked||state.linkedAssessment||{};
 const identityDefaults={
  assessment:meta.title||state.data?.filename,
  grade:meta.grade||globalDefaults.grade,
  subject:meta.subject||globalDefaults.subject,
  term:meta.term||globalDefaults.term,
  schoolYear:meta.schoolYear||meta.header?.sy||globalDefaults.schoolYear,
  testType:meta.testType||globalDefaults.testType,
 };
 if(!globalMode){
  body.append(el('h3',{},'Assessment identity'));
  const identities=el('div',{class:'ib-report-fields'});
  for(const [k,n] of [['assessment','Assessment title'],['grade','Grade level'],['subject','Subject'],['term','Term'],['schoolYear','School year'],['testType','Assessment type']]){
   const fallback=identityDefaults[k]||'',v=input(n,priorOverrides.has(k)?reportOverrides[k]:linked?fallback:old[k]||fallback);fields[k]=v;identities.append(label(n,v));
  }body.append(identities);
  body.append(el('p',{class:'subtle'},'Section(s): '+sectionRecords().map(s=>s.name).join(' + ')+'. Edit the primary or additional section names in Results.'));
 }
 for(const [k,n] of [['region','Region'],['division','Schools division'],['district','District'],['school','School'],['town','Municipality / location']]){
  const v=input(n,inherited[k]);fields[k]=v;grid.append(label(n,v));
 }
 if(globalMode){const v=input('School year',old.schoolYear);fields.schoolYear=v;grid.append(label('School year',v));}
 body.append(el('h3',{},'School header and logo'),grid);
 let logoData=linked?(priorOverrides.has('logoData')?old.logoData||'':''):old.logoData||'',logoBusy=false,logoTouched=false;
 const logo=el('img',{class:'ib-settings-logo',alt:'Current report logo'}),file=el('input',{type:'file',accept:'image/png,image/jpeg,image/webp'}),reset=el('button',{type:'button',class:'light'},'Restore DepEd logo'),logoStatus=el('p',{class:'subtle'});
 function showLogo(){logo.src=logoData||linked?.logoData||defaultLogo();logoStatus.textContent=logoData?'Custom logo (local report setting).':linked?.logoData?'Logo copied from the connected TOS.':'Default DepEd seal.';}
 file.onchange=async()=>{const selected=file.files?.[0];if(!selected)return;logoBusy=true;save.disabled=true;try{if(selected.size>500*1024)throw Error('Select an image under 500 KB.');const candidate=await imagePNG(await dataURL(selected));if(candidate.length>700000)throw Error('Processed logo exceeds the portable size limit; choose a smaller image.');logoData=candidate;logoTouched=true;showLogo();status.textContent='';}catch(e){status.textContent=e.message;}finally{logoBusy=false;save.disabled=false;file.value='';}};
 reset.onclick=()=>{logoData=linked?defaultLogo():'';logoTouched=true;showLogo();};showLogo();body.append(logo,label('Replace logo',file),reset,logoStatus);
 body.append(el('h3',{},'Signatories'));
 for(const [prefix,name,title] of [['prepared','teacher','Prepared by'],['checked','checkedBy','Checked by'],['recommended','recommendedBy','Recommending approval'],['approved','approvedBy','Approved by']]){
  const card=el('div',{class:'ib-settings-signature'});card.append(el('strong',{},title));for(const [k,n] of [[prefix+'Label','Label'],[name,'Name'],[prefix+'Role','Position']]){const v=input(title+' — '+n,inherited[k]);fields[k]=v;card.append(label(n,v));}signs.append(card);
 }
 body.append(signs,el('h3',{},'Report output'));
 const orientation=el('select',{'aria-label':'Paper orientation'});for(const [v,t] of [['portrait','A4 portrait'],['landscape','A4 landscape']])orientation.append(el('option',{value:v},t));orientation.value=old.orientation||'landscape';const notes=el('input',{type:'checkbox','aria-label':'Include formulas and interpretation notes'});notes.checked=old.includeNotes===true;const repeat=el('input',{type:'checkbox','aria-label':'Repeat table headings on succeeding pages'});repeat.checked=old.repeatTableHeadings===true;const legacyCompare=el('input',{type:'checkbox','aria-label':'Compare legacy competency mastery'});legacyCompare.checked=old.legacyCompetencyComparison===true;
 out.append(label('Paper orientation',orientation),label('Repeat table headings on succeeding pages',repeat),label('Compare legacy competency mastery',legacyCompare),label('Include formulas and interpretation notes',notes));body.append(out,el('p',{class:'subtle'},'Page numbers are printed at bottom right. Keep the browser’s own Headers and footers off. Excel repeats headings only on single-table sheets; multi-table sheets retain their own headings. Essential interpretation guides are always included. The legacy comparison uses equal item weight and the original seven cutoffs; scores below 1% are disclosed as excluded. It does not change the active methodology.'));
 let editsPending=false;
 dialog.addEventListener('input',()=>{editsPending=true;});
 dialog.addEventListener('change',()=>{editsPending=true;});
 reset.addEventListener('click',()=>{editsPending=true;});
 async function closeSettings(){
  if(logoBusy||save.disabled)return;
  if(!globalMode&&editsPending&&!(await saveSettings()))return;
  dialog.close();
 }
 close.onclick=closeSettings;
 dialog.addEventListener('cancel',event=>{event.preventDefault();void closeSettings();});
 save.onclick=saveSettings;
 async function saveSettings(){if(logoBusy||save.disabled)return false;try{
  if(generation!==workspaceGeneration)throw Error('The assessment changed. Reopen Settings.');if(globalMode&&fields.schoolYear?.value.trim()&&!/^\d{4}-\d{4}$/.test(fields.schoolYear.value.trim()))throw Error('Use YYYY-YYYY for the school year.');
  if(!globalMode&&focus==='learnerScale'){
   state.reportSettings={...state.reportSettings,learnerScale:learnerSelect.value};
   invalidateAnalysis();scheduleWorkspaceSave();save.disabled=true;
   const ok=await flushWorkspace();save.disabled=false;
   status.textContent=ok?'Settings saved. The report updates automatically.':'Save failed. Retry before closing.';
   if(ok)editsPending=false;
   return ok;
  }
  const numeric=(node,lo,hi)=>{const n=Number(node.value);if(!node.value.trim()||!Number.isFinite(n)||n<lo||n>hi)throw Error('Enter '+node.getAttribute('aria-label')+' from '+lo+' to '+hi+'.');return n;};
  const statisticalProfile=getProfile(),adjusted=override.value.trim()===''?null:Number(override.value);if(adjusted!==null&&(!Number.isSafeInteger(adjusted)||adjusted<1||adjusted>10000))throw Error('Adjusted group size must be a whole number from 1 to 10000.');if(!globalMode&&adjusted!==null){const selected=selectedSections(),n=selected.reduce((sum,s)=>sum+s.snapshot.data.examineeCount,0);if(selected.every(s=>assessment.mode(s.snapshot.data)==='full')&&adjusted>Math.floor(n/2))throw Error('Adjusted group size cannot exceed '+Math.floor(n/2)+' for the selected population.');}const next={...old,learnerScale:learnerSelect.value,...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()])),orientation:orientation.value,includeNotes:notes.checked,repeatTableHeadings:repeat.checked,legacyCompetencyComparison:legacyCompare.checked,logoData,linkSuccess:usePassing.checked,interventionThreshold:numeric(usePassing.checked?passInput:goalInput,0,100)};
  if(linked){const baseline={...identityDefaults,...linkedDefaults};const local=new Set(priorOverrides);for(const [k,v] of Object.entries(fields)){if(v.value.trim()===String(baseline[k]??'').trim())local.delete(k);else local.add(k);}if(logoTouched){if(logoData===String(linked.logoData||''))local.delete('logoData');else local.add('logoData');}next.localOverrides=[...local];}else delete next.localOverrides;
  if(globalMode){delete next.plan;delete next.selected;delete next.enrolled;save.disabled=true;const bloomDistribution=bloomInputs.map(node=>numeric(node,0,100));if(!shared.validDistribution(bloomDistribution))throw Error('Bloom percentages must total 100%.');const values={...next,threshold:numeric(passInput,0,100),groupPercent,bloomDistribution,numbering:numbering.value,statisticalProfile};if(window.parent!==window)await requestTOS('saveDefaults',values);else{const prefs=shared.readStorage(localStorage,shared.KEY),legacy=shared.readStorage(localStorage,shared.LEGACY),encoded=JSON.stringify(shared.merge(prefs,legacy,{},values));localStorage.setItem(shared.KEY,encoded);if(localStorage.getItem(shared.KEY)!==encoded)throw Error('Unable to verify saved defaults.');}save.disabled=false;status.textContent='Default settings saved locally for TOS and Item Analysis.';}
  else{const passing=numeric(passInput,0,100);const changed=passing!==state.threshold||adjusted!==state.groupSizeOverride||JSON.stringify(statisticalProfile)!==JSON.stringify(state.statisticalProfile);state.threshold=passing;$('passThreshold').value=String(passing);state.reportSettings=next;state.statisticalProfile=statisticalProfile;state.groupSizeOverride=adjusted;invalidateAnalysis();scheduleWorkspaceSave();save.disabled=true;const ok=await flushWorkspace();status.textContent=ok?'Settings saved.'+(changed?' The report updates automatically.':''):'Save failed. Retry before closing.';save.disabled=false;if(!ok)return false;}
  editsPending=false;return true;
 }catch(e){status.textContent=e.message;save.disabled=false;return false;}}
 if(typeof focus==='string'&&!globalMode){
  const keep=new Set([body.firstChild]);
  const include=node=>{while(node&&node.parentElement!==body)node=node.parentElement;if(node)keep.add(node)};
  if(focus==='learnerScale'){
   include(learnerSelect.box);include(learnerNote);body.firstChild.textContent='Proficiency reporting';
  }else if(focus==='threshold'){
   [passInput,usePassing,goalInput].forEach(include);body.firstChild.textContent='Passing and intervention targets';
  }else if(['profile','difficulty','proficiency','discrimination','mastery'].includes(focus)){
   include(profileSelect);include(cutoffGrid);
   if(focus==='discrimination'){include(override);include(groupPreview)}
   body.firstChild.textContent=focus==='profile'?'Interpretation preset':focus[0].toUpperCase()+focus.slice(1)+' settings';
   const filterBands=()=>{
    for(const label of cutoffGrid.children)label.hidden=focus!=='profile'&&!label.textContent.toLowerCase().startsWith(focus);
   };
   filterBands();profileSelect.addEventListener('change',filterBands);
  }else if(focus==='sign'){
   include(signs);body.firstChild.textContent='Signatories';
  }else if(fields[focus]){
   const field=fields[focus],wrap=field.closest('.ib-settings-signature')||field.parentElement;
   include(wrap);body.firstChild.textContent=field.getAttribute('aria-label');
   for(const sibling of wrap.parentElement.children)if(sibling!==wrap)sibling.hidden=true;
  }
  if(keep.size>1)for(const n of body.children)if(!keep.has(n))n.hidden=true;
  dialog.classList.add('columnSettings');
 }
 if(globalMode&&params.get('settings')==='1')dialog.addEventListener('close',()=>window.parent.postMessage({type:'IB_SETTINGS_CLOSED'},tosTargetOrigin),{once:true});
 body.append(status,save,close);dialog.append(body);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
$('tab-analysis').addEventListener('click',()=>viewReport());$('backKey').addEventListener('click',()=>switchView('key'));
$('actionFilter').addEventListener('change',renderAnalysis);
$('passThreshold').addEventListener('change',e=>{const raw=e.target.value.trim(),n=Number(raw);if(!raw||!Number.isFinite(n)||n<0||n>100){e.target.value=state.threshold;return;}state.threshold=n;invalidateAnalysis();scheduleWorkspaceSave();});
$('groupPercent').addEventListener('change',e=>{const raw=e.target.value.trim(),n=Number(raw);if(!raw||!Number.isFinite(n)||n<1||n>50){e.target.value=String(state.groupPercent);$('groupInfo').textContent='Enter a percentage from 1 to 50. The recommended default is 27%.';return;}state.groupPercent=n;invalidateAnalysis();scheduleWorkspaceSave();});
$('closeItem').addEventListener('click',()=>$('itemDialog').close());$('dismissItem').addEventListener('click',()=>$('itemDialog').close());
['import','key'].forEach(v=>$('tab-'+v).addEventListener('click',()=>v==='import'&&!state.data?showUpload():switchView(v)));
$('manualFullStart').addEventListener('click',()=>openManual('full'));
$('manualCountsStart').addEventListener('click',()=>openManual('option-counts'));
$('manualCorrectStart').addEventListener('click',()=>openManual('aggregate'));
$('editCompetencies').addEventListener('click',editCompetencies);$('attachSection').addEventListener('click',()=>void attachSection());$('addSection').addEventListener('click',()=>renderSectionEditor());
$('updateTOSLink').addEventListener('click',()=>{if(state.linkedAssessment&&!state.linkedAssessment.manual)void chooseAssessment(state.linkedAssessment.id);});
$('closeManual').addEventListener('click',()=>$('manualDialog').close());$('cancelManual').addEventListener('click',()=>$('manualDialog').close());
$('manualSetupForm').addEventListener('submit',async e=>{e.preventDefault();const k=Number($('manualItems').value),n=Number($('manualExaminees').value);if(!Number.isInteger(k)||k<1||k>500||!Number.isInteger(n)||n<1||n>500)return alert('Choose 1–500 items and 1–500 examinees.');if(await createManual(manualStartMode,n,k,$('manualLabel').value.trim()))$('manualDialog').close();});
$('addManualLearner').addEventListener('click',addManualLearner);
$('refreshTOSLinks').addEventListener('click',()=>void refreshAssessmentOptions());
$('analysisSections').addEventListener('change',e=>{
 const value=e.target.value.trim().slice(0,180);const effective=value||state.linkedAssessment?.section||'Current section';if(state.attachedSections.some(s=>s.name.trim().toLowerCase()===effective.toLowerCase())){alert('Section name already exists.');e.target.value=state.sectionsText;return;}state.sectionsText=value;invalidateAnalysis();
 if(state.data){invalidateAnalysis();renderImport();scheduleWorkspaceSave();}
});
$('linkedAssessment').addEventListener('change',e=>void chooseAssessment(e.target.value));
$('importTestPaper').addEventListener('click',()=>$('testPaperFile').click());
function matchesPaper(paper,count){
 const numbers=new Set(paper.questions.map(q=>q.number));
 return numbers.size===count&&paper.questions.length===count&&paper.questions.every(q=>Number.isInteger(q.number)&&q.number>=1&&q.number<=count);
}
function acceptPaper(paper,key,id){
 if(key&&id)try{localStorage.setItem(key,id)}catch{}
 if(!state.data){pendingPaper=paper;snapshotInfo();return}
 state.paper=paper;if(!id){invalidateAnalysis();renderPaperPreview();scheduleWorkspaceSave();}
}
$('testPaperFile').addEventListener('change',async e=>{
 const file=e.target.files?.[0],generation=workspaceGeneration;if(!file)return;e.target.value='';
 try{
  const paper=await globalThis.ItemBloomPaperParser.parse(file);
  let key='',known='';
  try{
   const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
   key='ib.paperTos.'+Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
   known=localStorage.getItem(key);
  }catch{}
  if(generation!==workspaceGeneration)return;
  const id=paper.tosId||known,current=state.linkedAssessment||pendingTOS;
  if(id&&current?.id===id&&matchesPaper(paper,current.total)){acceptPaper(paper,key,id);if(state.data){invalidateAnalysis();renderPaperPreview();scheduleWorkspaceSave()}return}
  if(id&&await chooseAssessment(id,paper,key,true))return;
  if(generation===workspaceGeneration)void pickSource(paper,key,id);
 }catch(ex){$('paperStatus').textContent='Test paper not imported: '+ex.message;alert($('paperStatus').textContent)}
});
$('paperEditClose').addEventListener('click',()=>$('paperEditDialog').close());$('paperEditSave').addEventListener('click',savePaperQuestion);
updateHistoryButtons();switchView('import');
const params=new URLSearchParams(location.search);
const announceWorkspaceReady=()=>window.parent!==window&&window.parent.postMessage({type:'IB_WORKSPACE_READY'},tosTargetOrigin);
if(params.has('record'))loadWorkspace(params.get('record')).catch(error=>{
 console.error(error);alert('Unable to open saved Item Analysis: '+error.message);
}).finally(announceWorkspaceReady);
else if(params.get('settings')==='1')void openAnalysisSettings().finally(announceWorkspaceReady);
else{if(params.get('import')==='1')showUpload();announceWorkspaceReady();}
window.addEventListener('message',async event=>{
 if(event.source!==window.parent)return;
 if(location.origin!=='null'&&location.protocol!=='file:'&&event.origin!==location.origin)return;
 if((location.origin==='null'||location.protocol==='file:')&&event.origin!=='null'&&event.origin!==location.origin)return;
 if(event.data?.type==='IB_DESK'){
  const {action,value}=event.data;
  if(action==='toggle')desk.toggle();
  if(action==='focus')document.body.classList.toggle('deskFocus',value===true);
  if(action==='appearance'&&['campus','sage','dark'].includes(value?.theme)){
   syncParentTheme(value);
   if(value.remember)ItemBloomDesk.write(desk.id,{theme:value.theme});
  }
  return;
 }
 if(event.data?.type==='IB_OPEN_ANALYSIS_SETTINGS'){void openAnalysisSettings();return;}
 if(event.data?.type==='IB_WORKSPACE_LEAVE_QUERY'){window.parent.postMessage({type:'IB_WORKSPACE_LEAVE_STATE',requestId:event.data.requestId,loading:loadingWorkspace||savingDocument,changed:sessionChanged,newDraft:sessionNewDraft,canDiscard:sessionCanDiscard,needsName:!!state.data&&!documentName,title:documentName||state.data?.filename||'Item Analysis'},tosTargetOrigin);return;}
 if(event.data?.type==='IB_TOS_BRIDGE_RESPONSE'){
  const pending=tosRequests.get(event.data.requestId);if(!pending)return;clearTimeout(pending.timeout);tosRequests.delete(event.data.requestId);
  if(event.data.ok)pending.resolve(event.data.result);else pending.reject(Error(event.data.error||'TOS linkage failed.'));return;
 }
 if(event.data?.type==='IB_WORKSPACE_CLOSE_REQUEST'){
  let saved;
  try{saved=state.data&&!documentName?await commitAnalysis(false,event.data.documentName,true):await flushWorkspace();}
  catch(error){window.parent.postMessage({type:'IB_WORKSPACE_CLOSE_READY',ok:false,error:error.message},tosTargetOrigin);return;}
  if(saved){if(sessionCheckpointId)try{await globalThis.ItemBloomWorkspace.clearCheckpoint(sessionCheckpointId);}catch{}sessionChanged=false;publishSessionState();}
  window.parent.postMessage({type:'IB_WORKSPACE_CLOSE_READY',ok:saved,dirty:dirtyRevision>persistedRevision},tosTargetOrigin);return;
 }
 if(event.data?.type==='IB_WORKSPACE_DISCARD_REQUEST'){
  try{clearTimeout(saveTimer);saveTimer=null;await saveSerial.catch(()=>false);if(sessionNewDraft){if(workspaceId)await globalThis.ItemBloomWorkspace.remove(workspaceId);}else if(sessionCheckpointId){if(!await globalThis.ItemBloomWorkspace.restoreCheckpoint(workspaceId,sessionCheckpointId,workspaceBaseline))throw Error('The saved starting version is unavailable.');await globalThis.ItemBloomWorkspace.clearCheckpoint(sessionCheckpointId);}else throw Error('A safe discard checkpoint was unavailable. Save or cancel instead.');dirtyRevision=persistedRevision=queuedRevision=0;lastSaveOk=true;sessionChanged=false;sessionNewDraft=false;sessionCanDiscard=true;publishSessionState();window.parent.postMessage({type:'IB_WORKSPACE_DISCARD_READY',ok:true},tosTargetOrigin);}
  catch(error){window.parent.postMessage({type:'IB_WORKSPACE_DISCARD_READY',ok:false,error:String(error?.message||'Unable to discard this session safely.')},tosTargetOrigin);}return;
 }
});
window.ItemBloomAnalysisUpdateState=()=>({open:true,loading:loadingWorkspace,editing:['edit','key'].includes(state.view),saving:queuedRevision>persistedRevision,dirty:sessionChanged||dirtyRevision>persistedRevision,saveFailed:!lastSaveOk});
if('serviceWorker' in navigator&&globalThis.ItemBloomPWAUpdate){
 globalThis.ItemBloomPWAUpdate.install({serviceWorker:navigator.serviceWorker,scriptURL:new URL('../sw.js',location.href).href,
  ready:()=>false,freeze:()=>{},reload:()=>{}});
}
window.addEventListener('beforeunload',event=>{
 if(dirtyRevision>persistedRevision||!lastSaveOk||sessionChanged){event.preventDefault();event.returnValue='';}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)void flushWorkspace();});
window.addEventListener('pagehide',()=>{if(saveTimer||dirtyRevision>persistedRevision){clearTimeout(saveTimer);saveTimer=null;void saveWorkspace();}});
})();
