/* TOS workspace. The report and print portal share the same table. */
function tosMetadata(){
 if(state.draftMatrix)state.tosRationaleStale=true;
 persist();
 if(result)renderTOS(result);
}
function tosRemember(){
 // Preserve only the last compatible matrix, without recursively copying older checkpoints.
 if(!state.draftMatrix||state.placementReview||!result)return;
 const {draftMatrix,placementProvenance,draftNotes,tosRationaleStale,tosAdjustments,numbering}=state;
 state.tosPrevious=structuredClone({draftMatrix,placementProvenance,draftNotes,tosRationaleStale,tosAdjustments,numbering,ids:state.rows.map(r=>r.id)});
}
(()=>{
 'use strict';
 const tool=n=>document.querySelector('#tosTools [data-screen="'+n+'"]');
 // Bind semantic report regions after every render, including undo and read-only opens.
 const paper=$('printArea');
 function wireReport(){
  if(readOnly){
   paper.querySelectorAll('[data-tos-go]').forEach(node=>{
    for(const attr of ['data-tos-go','tabindex','aria-label','title'])node.removeAttribute(attr);
   });
   return;
  }
  const region=(node,action,tab=true)=>{
   const label=action==='add'?'Add competency':tool(action).textContent.trim();
   node.dataset.tosGo=action;
   node.title=(readOnly?'Edit · ':'')+label;
   if(tab){node.tabIndex=0;node.setAttribute('aria-label',label)}
  };
  region(paper.querySelector('.tos-meta'),0);
  region(paper.querySelector('.deped-header'),3);
  region(paper.querySelector('.exam-title'),0);
  region($('signatures'),3);
  const table=paper.querySelector('table.printtable');
  for(const row of table.rows){
   const inHeader=row.parentElement===table.tHead;
   let column=inHeader&&row.sectionRowIndex>0?5:0;
   for(const cell of row.cells){
    region(cell,column<3?'add':column<5?0:2,inHeader&&row.sectionRowIndex===0&&[0,3,5].includes(column));
    column+=cell.colSpan;
   }
  }
 }
 function activateRegion(ev){
  if(screen!==4||ev.target.closest('button,.tosEdit'))return;
  const zone=ev.target.closest('[data-tos-go]');if(!zone)return;
  const action=zone.dataset.tosGo;
  
  if(readOnly||placementEditEnabled)return;
  if(action==='add')$('tosAdd').click();else tool(action).click();
 }
 paper.addEventListener('click',activateRegion);
 paper.addEventListener('keydown',ev=>{
  if(ev.target.matches('[data-tos-go]')&&['Enter',' '].includes(ev.key)){ev.preventDefault();activateRegion(ev)}
 });
 const empty=rows=>rows.length===1&&!rows[0].text.trim()&&!rows[0].week;
 const makeBtn=(name,action,cls='btn secondary compact')=>{
   const b=e('button',name,cls);b.type='button';b.onclick=action;return b;
 };
 function popup(title){
   const d=e('dialog',undefined,'tosDialog');
   d.setAttribute('aria-label',title);
   const h=e('div',undefined,'tosLine');
   const close=makeBtn('×',()=>d.close(),'btn popupX');
   close.setAttribute('aria-label','Close');h.append(e('h2',title),close);d.append(h);
   document.body.append(d);d.onclose=()=>d.remove();return d;
 }
 function allocation(rows){
   const total=Number(state.total),notes=[];
   const days=rows.map(r=>Number(r.days));
   const weights=normal(days,total,notes,'contact time');
   enforceCoverage(weights.q,days,weights.expected,total,notes);
   return {total,days,rowTotals:weights.q,notes};
 }
 function edit(i){
   if(readOnly||placementEditEnabled)return;
   if(screen!==4){goScreen(4);if(screen!==4)return;}
   const rows=empty(state.rows)?[]:state.rows.slice();
   const add=i==null;
   if(add)i=rows.length;
   if(add&&rows.length>=draftPolicy.MAX_ROWS)return showMessage('Maximum 100 competencies.');
   const original=rows[i];
   const r=original?{...original}:{id:newId(),week:'',days:1,text:''};
   rows[i]=r;
   const d=popup(add?'Add Competency':'Edit Competency '+(i+1));
   const form=e('form'),fields=e('div',undefined,'tosLine');
   function field(label,key,type,parent){
     const wrap=e('label',label),x=e(type==='textarea'?'textarea':'input');
     if(type!=='textarea')x.type=type;
     x.name=key;x.value=r[key];x.required=key!=='week';
     wrap.append(x);parent.append(wrap);return x;
   }
   const wording=field('Learning competency','text','textarea',form);
   wording.maxLength=draftPolicy.MAX_TEXT;wording.rows=4;
   field('Week','week','text',fields).maxLength=12;
   const days=field('Contact '+(state.contactUnit==='hours'?'hours':'days'),'days','number',fields);
   days.min=0;days.max=10000;days.step='any';
   const count=e('output');count.setAttribute('aria-live','polite');
   function preview(){
     r.days=days.value;
     try{
       const q=allocation(rows);
       count.textContent=days.value&&days.validity.valid?q.rowTotals[i]+' of '+q.total+' items':'Enter valid contact time';
     }catch{count.textContent='Set total items in Assessment Settings';}
   }
   days.oninput=preview;preview();fields.append(count);form.append(fields);
   const actions=e('div',undefined,'tosLine');
   const save=makeBtn(add?'Add Competency':'Apply changes',null,'btn');save.type='submit';
   form.onsubmit=ev=>{
     ev.preventDefault();
     if(!wording.value.trim()){wording.focus();return;}
     r.week=form.elements.week.value;r.text=wording.value.trim();
     const structural=add||Number(original.days)!==Number(r.days);
     state.rows=rows;
     if(structural)invalidate();else if(original.text!==r.text)tosMetadata();else persist();
     d.close();refresh(i);
   };
   if(!add){
     function move(delta){
       rows[i]=original;rows.splice(i,1);rows.splice(i+delta,0,original);
       state.rows=rows;invalidate();d.close();refresh(i+delta);
     }
     const up=makeBtn('↑ Move up',()=>move(-1)),down=makeBtn('↓ Move down',()=>move(1));
     up.disabled=!i;down.disabled=i===rows.length-1;
     const copy=makeBtn('Duplicate',()=>{
       rows[i]=original;rows.splice(i+1,0,{...original,id:newId()});
       state.rows=rows;invalidate();d.close();refresh(i+1);
     });
     copy.disabled=rows.length>=draftPolicy.MAX_ROWS;
     actions.append(up,down,copy);
     form.oninput=()=>{up.disabled=down.disabled=copy.disabled=true;};
   }
   actions.append(save);form.append(actions);d.append(form);d.showModal();wording.focus();
 }
 function remove(i){
   if(readOnly||!confirm('Delete competency '+(i+1)+'? You can undo this change.'))return;
   state.rows.splice(i,1);
   // Keep the empty starter row required by the existing file format.
   if(!state.rows.length)state.rows=[{id:newId(),week:'',text:'',days:1}];
   invalidate();refresh();
 }
 $('tosAdd').onclick=()=>edit();
 const lock=makeBtn('Lock editing',()=>{
   if(readOnly||screen!==4||saving||saveCommandBusy)return;
   lockedDirty=hasUnsavedChanges();
   readOnly=true;updateModeUI();refresh();
   $('switchEdit').focus();
 });
 function syncLock(){
   lock.hidden=readOnly;
   updateHistoryControls();
   const rail=$('deskNav');
   if(!rail)return;
   rail.classList.toggle('locked',readOnly);
   for(const b of rail.querySelectorAll('button:not(#switchEdit,[data-screen="4"])')){
     if(readOnly){if(!b.disabled)b.dataset.lockedByView='1';b.disabled=true}
     else if(b.dataset.lockedByView){delete b.dataset.lockedByView;b.disabled=false}
   }
   rail.querySelector('.deskMore').inert=readOnly;
 }
 lock.id='tosLock';$('exportCSV').before(lock);
 const status=e('span',undefined,'tosState');
 $('resultSubtitle').before(status);
 const guide=$('previewPlaceholder');
 const current=()=>readOnly?'Read-only':'Finalized';
 function refresh(focusRow){
   if(screen<0)return;
   $('tosAdd').disabled=readOnly||placementEditEnabled;
   $('backStep').hidden=true;$('backStep').style.display='none';
   $('nextStep').textContent=screen===4?(readOnly?'Home':'Save and exit'):'Return to TOS';
   $('nextStep').disabled=placementEditEnabled;
   $('stepProgress').textContent=screen===4?'Table of Specifications':tool(screen)?.textContent||'';
   syncLock();
   if(screen!==4)return;
   result=null;
   let warning='';
   try{
     const q=computeQuotas();
     if(state.draftMatrix){
       if(!placementRowsMatch(q))warning='Competency list changed. Review the retained placements.';
       else if(!finalizeDraft())warning='Review retained counts in Item Placement.';
     }
   }catch(ex){warning=ex.message;}
   const blank=empty(state.rows);
   if(!result){
     let q;
     try{q=allocation(state.rows);}catch{q={days:state.rows.map(()=>0),total:0,rowTotals:state.rows.map(()=>0)};}
     let colTotals=Array(6).fill(0);
     try{colTotals=normal(state.dist.map(Number),q.total,[],'targets').q;}catch{}
     renderTOS({...q,colTotals,numbers:state.rows.map(()=>Array.from({length:6},()=>[])),
       source:'Placement pending',issues:[],aiNotes:[],changes:[]});
     if(blank){$('tosBody').replaceChildren();$('tosFoot').replaceChildren();}
     $('report').replaceChildren();
   }
   updatePreviewAccess();
   guide.classList.toggle('hidden',!blank||readOnly);
   guide.textContent='Start with Add Competency or Assessment Settings. Items update as you enter contact time.';
   $('resultSubtitle').textContent=warning||[state.grade,state.subject,state.total+' items',result?'Check cognitive demand before printing.':'Choose Item Placement when ready.'].filter(Boolean).join(' · ');
   status.textContent=result?current():state.draftMatrix?'Review required':'Pending';
   tool(2).dataset.note=result?'':state.draftMatrix?'Review':'Pending';
   status.dataset.kind=result?'ok':state.draftMatrix?'review':'pending';
   syncLock();
   $('report').classList.add('hidden');
   if(!readOnly)Array.from($('tosBody').rows).forEach((tr,i)=>{
     const buttons=e('span',undefined,'tosEdit');
     const pencil=makeBtn('✎',()=>edit(i),'tosPencil'),trash=makeBtn('🗑',()=>remove(i),'tosDelete');
     pencil.title='Edit competency '+(i+1);trash.title='Delete competency '+(i+1);
     for(const b of [pencil,trash])b.setAttribute('aria-label',b.title);
     buttons.append(pencil,trash);tr.cells[0].append(buttons);
   });
   wireReport();
   requestAnimationFrame(()=>{fitPreviewToViewport();if(Number.isInteger(focusRow))$('tosBody').rows[focusRow]?.scrollIntoView({block:'nearest'});});
 }
 window.tosRefresh=refresh;
 $('switchEdit').addEventListener('click',()=>refresh());
 $('manualStart').onclick=()=>{
   if(readOnly||!placementEditEnabled)return;
   if(state.draftMatrix&&!confirm('Replace placements with blank manual counts?'))return;
   tosRemember();
   checkpointOnEdit=false;state.draftMatrix=state.rows.map(()=>Array(6).fill(0));
   state.placementReview=null;state.placementProvenance={origin:'manual',edited:false,balanced:false};
   state.draftSource='Manual placement';state.draftNotes=[];state.tosAdjustments=[];state.tosRationaleStale=false;
   result=null;persist();renderDraftEditor();setPlacementEdit(true);
   $('draftBody').querySelector('input')?.focus();
 };
 $('restoreMatrix').onclick=()=>{
   if(readOnly||!placementEditEnabled)return;
   try{
     const q=computeQuotas(),{ids,...prev}=structuredClone(state.tosPrevious);
     if(JSON.stringify(ids)!==JSON.stringify(state.rows.map(r=>r.id)))throw Error('Restore the previous competency order first.');
     if(prev.draftMatrix.length!==ids.length||prev.draftMatrix.some(r=>r.length!==6||r.some(v=>!Number.isSafeInteger(v)||v<0||v>500)))throw Error('Invalid checkpoint.');
     check(prev.draftMatrix,numberCells(prev.draftMatrix,prev.numbering),q);
     if(!confirm('Restore the previous placement counts and numbering?'))return;
     setPlacementEdit(false);tosRemember();Object.assign(state,prev,{placementReview:null,tosRationaleStale:true});persist();renderDraftEditor();finalizeDraft();
   }catch(ex){showMessage('Cannot restore. '+ex.message);}
 };
 $('tosNotes').onclick=()=>{
   const d=popup('Placement Notes');
   const lines=[];
   if(state.tosRationaleStale||state.placementReview)lines.push('Review these notes. Inputs or placements have changed.');
   if(!state.draftMatrix)lines.push('No items assigned yet.');
   else lines.push(placementSource(),placementExplanation());
   lines.push('Item counts follow the share of contact time. Whole items go to the largest remaining fractions, with coverage adjusted where possible.');
   if(state.placementProvenance?.origin==='local')lines.push('Forced distribution fills each competency from the Bloom level with the largest remaining target.');
   try{lines.push(...computeQuotas().notes);}catch{}
   lines.push(...state.draftNotes,...(Array.isArray(state.tosAdjustments)?state.tosAdjustments:[]));
   const content=e('div',undefined,'tosNotesText');
   for(const line of lines)content.append(e('p',String(line)));
   const label=e('label','Teacher notes'),notes=e('textarea');
   notes.maxLength=4000;notes.rows=4;notes.readOnly=readOnly;
   notes.value=state.tosTeacherNotes||'';label.append(notes);
   const actions=e('div',undefined,'tosLine');
   const text=()=>['Placement Notes',reportTitle(),...lines,'Teacher notes',notes.value].join('\n\n');
   actions.append(makeBtn('Copy notes',async()=>{try{await copyText(text());}catch{showMessage('Copy unavailable. Export notes instead.');}}),
     makeBtn('Export notes',()=>download(text(),'placement-notes.txt','text/plain')));
   if(!readOnly)actions.append(makeBtn('Save notes',()=>{state.tosTeacherNotes=notes.value;if(persist()!==false)d.close();},'btn'));
   d.append(content,label,actions);d.showModal();
 };
})();

// Optional Gemini Interactions request. The key never crosses the frame boundary.
window.ItemBloomSuggestPlan=async prompt=>{
 if($('aiMode').value!=='direct'||!$('apiKey').value.trim())throw Error('Configure the direct Gemini connection in TOS or use the copy and paste option.');
 const model=$('geminiModel').value.trim();
 if(!/^gemini-[a-z0-9][a-z0-9.-]{1,70}$/.test(model))throw Error('Select a valid Gemini model.');
 const request=geminiRequest(model,prompt);
 request.response_format.schema={type:'object',properties:{entries:{type:'array',items:{type:'object',properties:{id:{type:'string'},skills:{type:'string'},activity:{type:'string'}},required:['id','skills','activity']}}},required:['entries']};
 const res=await fetch(GEMINI_URL,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':$('apiKey').value.trim()},body:JSON.stringify(request),signal:AbortSignal.timeout(90000)});
 if(!res.ok)throw Error('Gemini request failed (HTTP '+res.status+'). Try copy and paste.');
 return decodeGeminiInteraction(await res.json());
};
