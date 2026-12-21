// Workspace preferences are local UI state. Never add them to assessment snapshots.
(() => {
 const $=id=>document.getElementById(id),body=document.body;
 const make=(tag,cls,label)=>{const n=document.createElement(tag);n.className=cls;if(label)n.textContent=label;return n};
 function button(label,fn){const b=make('button','deskBtn',label);b.type='button';b.onclick=fn;return b}
 // Local HTML frames can have separate opaque origins even in the same folder.
 const local=location.protocol==='file:'||location.origin==='null';
 const send=(target,action,value)=>target?.postMessage({type:'IB_DESK',action,value},local?'*':location.origin);
 const childFrame=()=>$('analysisWorkspace')?.querySelector('iframe');
 const host=()=>{
  if(window===parent)return window.ItemBloomBar;
  if(!local){try{return parent.ItemBloomBar}catch{}}
  return {
   sync:()=>send(parent,'visible',window.ItemBloomPanel?.visible()),
   theme:value=>send(parent,'theme',value),
   key(e){
    if(e.key==='F11'||e.key==='Escape'&&body.classList.contains('deskFocus')){
     e.preventDefault();send(parent,'focusKey',e.key);
    }
   },
   set title(value){send(parent,'title',value)}
  };
 };
 const narrow=matchMedia('(max-width: 800px)');
 const read=id=>{try{return JSON.parse(localStorage.getItem('ib.view20.'+id))||{}}catch{return {}}};
 const write=(id,data)=>{if(id)try{localStorage.setItem('ib.view20.'+id,JSON.stringify({...read(id),...data}))}catch{}};
 function hints(){
  const label=make('label','deskHint'),box=make('input','');
  box.type='checkbox';box.id='showAreas';box.checked=!!read('appearance').hints;
  const apply=()=>{
   body.classList.toggle('showAreas',box.checked);
   $('livePaper')?.contentDocument?.body?.classList.toggle('showAreas',box.checked);
  };
  box.onchange=()=>{write('appearance',{hints:box.checked});apply()};
  label.append(box,'Show editable areas');apply();return label;
 }
 function group(title,...controls){
  const g=make('div','deskGroup');g.append(make('div','deskLabel',title),...controls);return g;
 }
 function fold(title,...controls){
  const key=(body.classList.contains('analysisDesk')?'analysis.':'tos.')+title;
  const section=make('details','deskFold'),summary=make('summary','deskLabel',title);
  section.open=read('folds')[key]!==false;
  section.append(summary,...controls);
  section.ontoggle=()=>write('folds',{[key]:section.open});
  return section;
 }
 // Keep native cancel handlers, validation and unsaved-change prompts intact.
 function decorate(dialog){
  if(!dialog.open||dialog.querySelector('.popupX'))return;
  let x=dialog.querySelector('.dialoghead .close');
  if(!x){
   x=button('×',()=>{
    if(dialog.requestClose)dialog.requestClose();
    else if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();
   });
   dialog.append(x);
  }
  x.classList.add('popupX');x.setAttribute('aria-label','Close');x.title='Close';
 }
 new MutationObserver(changes=>{
  for(const change of changes)if(change.target.matches('dialog[open]'))decorate(change.target);
 }).observe(body,{subtree:true,attributes:true,attributeFilter:['open']});
 for(const id of ['helpClose','analysisClose']){
  const b=$(id);if(b){b.classList.add('popupX');b.textContent='×';b.setAttribute('aria-label','Close')}
 }
 for(const id of ['fileActionCancel','saveConflictCancel','leaveCancel']){
  const cancel=$(id);if(!cancel)continue;
  const x=button('×',()=>cancel.click());x.className='popupX';x.setAttribute('aria-label','Close');
  cancel.closest('form,[role="dialog"]').append(x);
 }
 function panel(nav){
  const shield=button('Close menu',()=>show(false));shield.className='deskShield';body.append(shield);
  nav.classList.add('deskNav');nav.id='deskNav';
  const visible=()=>!body.classList.contains('deskClosed');
  const show=(on,remember=false)=>{
   body.classList.toggle('deskClosed',!on);
   if(remember&&!narrow.matches)write(api.id,{closed:!on});
   host()?.sync();
  };
  const api={id:null,visible,show,load(id){
   api.id=id;const prefs=read(id);
   host()?.theme(prefs.theme);
   show(!narrow.matches&&!prefs.closed);return prefs;
  },toggle(){show(!visible(),true);if(visible()&&narrow.matches)nav.querySelector('button:enabled')?.focus()}};
  narrow.addEventListener('change',()=>show(!narrow.matches&&!read(api.id).closed));
  nav.addEventListener('click',e=>{if(narrow.matches&&e.target.closest('button'))show(false)});
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&narrow.matches&&visible())show(false);
  });
  window.ItemBloomPanel=api;
  show(!narrow.matches);
  return api;
 }
 function header(){
  let expanded=false;
  const proxy={visible:()=>expanded,toggle:()=>send(childFrame()?.contentWindow,'toggle')};
  const bar=document.querySelector('.nav-top'),active=()=>{
   const frame=childFrame();
   if(!frame)return window.ItemBloomPanel;
   if(!local){try{return frame.contentWindow?.ItemBloomPanel||proxy}catch{}}
   return proxy;
  };
  const logo=bar.querySelector('.brand');
  logo.setAttribute('role','button');logo.tabIndex=0;logo.title='Return to Home';logo.setAttribute('aria-label','ItemBloom Home');
  logo.onclick=()=>{if(!body.matches('.home-mode:not(.analysis-mode)'))$('homeNav').click()};
  logo.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();logo.click()}};
  const menu=button('☰',()=>active()?.toggle()),focus=button('Focus',()=>toggleFocus());
  menu.setAttribute('aria-label','Toggle workspace menu');menu.title='Show or hide sidebar';
  focus.title='Focus mode (F11) · Esc to exit';
  const name=make('span','deskName');bar.prepend(menu);bar.firstElementChild.nextElementSibling.after(name,focus);
  const sync=()=>{
   const a=active();menu.setAttribute('aria-expanded',String(!!a?.visible()));
   focus.setAttribute('aria-pressed',String(body.classList.contains('deskFocus')));
  };
  function toggleFocus(){
   const on=body.classList.toggle('deskFocus');
   if(active()===proxy)send(childFrame()?.contentWindow,'focus',on);
   else childFrame()?.contentDocument?.body?.classList.toggle('deskFocus',on);
   focus.textContent=on?'Exit focus':'Focus';sync();
  }
  const key=e=>{
   if(body.matches('.home-mode:not(.analysis-mode)')||document.querySelector('dialog[open],.help-overlay:not(.hidden)'))return;
   if(e.key==='F11'||e.key==='Escape'&&body.classList.contains('deskFocus')){e.preventDefault();toggleFocus()}
  };
  const exit=button('Exit focus · Esc',toggleFocus);exit.id='deskExit';body.append(exit);
  const theme=value=>{
   const v=['sage','dark','campus'].includes(value)?value:draftStorage.readText('itembloom-tos-theme')||'campus';
   body.dataset.theme=v;$('themeSelect').value=v;
  };
  $('themeSelect').addEventListener('change',()=>{
   if(active()===proxy)shareTheme(true);
   else if(!body.matches('.home-mode:not(.analysis-mode)'))write(active()?.id,{theme:body.dataset.theme});
  });
  function shareTheme(remember=false){
   const style=getComputedStyle(body),tokens={};
   for(const token of ['step-strip','step-current','step-text','step-marker','ui-bg','ui-card','ui-text','ui-heading','ui-hero','ui-accent','ui-soft','ui-line','ui-field','ui-muted'])
    tokens['--'+token]=style.getPropertyValue('--'+token);
   send(childFrame()?.contentWindow,'appearance',{theme:body.dataset.theme,remember,tokens});
  }
  // The integration layer verifies the sending window and origin.
  function receive({action,value}){
   if(action==='visible'){expanded=value===true;sync()}
   if(action==='title'){name.textContent=String(value||'Item Analysis').slice(0,180)}
   if(action==='theme')theme(value);
   if(action==='theme'||action==='connected'){shareTheme();send(childFrame()?.contentWindow,'focus',body.classList.contains('deskFocus'))}
   if(action==='focusKey'&&(value==='F11'||value==='Escape'&&body.classList.contains('deskFocus')))toggleFocus();
  }
  window.ItemBloomBar={sync,key,name,theme,receive};
  document.addEventListener('keydown',key);
  new MutationObserver(()=>{
   if(body.matches('.home-mode:not(.analysis-mode)')&&body.classList.contains('deskFocus'))toggleFocus();
   if(body.matches('.home-mode:not(.analysis-mode)')){theme();window.ItemBloomPanel.id=null;}
   if(!body.matches('.analysis-mode'))name.textContent=$('documentName').textContent;
  }).observe(body,{attributes:true,attributeFilter:['class']});
  new MutationObserver(()=>{if(!body.matches('.analysis-mode'))name.textContent=$('documentName').textContent}).observe($('documentName'),{childList:true});
 }
 function tos(){
  header();
  const slider=$('homeTransparency');
  slider.value=read('appearance').transparency??50;
  const applyGlass=()=>{
    body.style.setProperty('--home-alpha',String((100-slider.valueAsNumber)/100));
    $('glassValue').textContent=slider.value+'%';
    slider.setAttribute('aria-valuetext',slider.value+'% transparent');
  };
  slider.oninput=()=>{applyGlass();write('appearance',{transparency:slider.valueAsNumber})};
  applyGlass();
  const nav=document.querySelector('.stepbar'),tools=$('tosTools');
  const api=panel(nav),zoom=document.querySelector('.zoom-controls');
  const exportTools=fold('Output',$('printPDF'),$('exportCSV'),$('openAnswerSheet'));
  exportTools.classList.add('tosOutput');
  const file=group('File',$('historyActions'),$('editorSave'),$('editorSaveAs'),$('nextStep'));
  const workspace=tools.querySelector('[data-screen="4"]');
  tools.prepend(make('div','deskLabel','Workspace'));
  const edit=fold('Edit assessment',...Array.from(tools.querySelectorAll('button')).filter(b=>b!==workspace));
  workspace.after($('switchEdit'),$('tosLock'),hints(),edit);

  const scroll=make('div','deskScroll');
  scroll.append(tools,exportTools);nav.append(scroll,file);
  $('undoAction').append('Undo');$('redoAction').append('Redo');
  $('fitPreview').textContent='Fit width';
  const fit=button('Fit page',()=>{fitWhenResized=true;api.fitPage=true;fitPreviewToViewport()});
  fit.id='fitSheet';$('fitPreview').before(fit);
  $('fitPreview').addEventListener('click',()=>api.fitPage=false,true);
  zoom.prepend(document.querySelector('.result-controls .help-icon'),document.querySelector('.tosState'),document.querySelector('.preview-meta-line'),$('saveIndicator'));
  $('previewViewport').after(zoom);
  const more=make('details','deskMore');more.append(make('summary','','More tools'),$('openAnswerSheet'),document.querySelector('.preview-zoom-meta'));
  exportTools.append(more);
  api.refresh=()=>{
   const id='tos.'+state.assessmentId;
   if(api.id!==id){
    const prefs=api.load(id);api.fitPage=prefs.zoom==='page';fitWhenResized=typeof prefs.zoom!=='number';
    zoomPercent=fitWhenResized?100:prefs.zoom;
   }
   $('tosNotes').hidden=!(state.draftNotes?.length||state.tosTeacherNotes||state.draftMatrix);
   nav.classList.toggle('isReport',screen===4);
  };
  api.saveZoom=()=>write(api.id,{zoom:fitWhenResized?(api.fitPage?'page':'width'):zoomPercent});
  if(screen>=0)api.refresh();
 }
 function analysis({tools,fit,fitPage,reset,details}){
  body.classList.add('analysisDesk');
  const nav=make('nav','');nav.setAttribute('aria-label','Workspace commands');
  const reports=document.querySelector('.tabs'),commands=document.querySelector('.layout>.workTools');
  body.prepend(nav);const api=panel(nav);
  const info=$('analysisFileBar'),history=make('div','analysisPair'),office=make('div','analysisPair');
  history.id='analysisHistory';history.append($('undoKey'),$('redoKey'));
  office.id='officeActions';
  for(const label of ['Word','Excel']){
   const exportButton=make('button','light','Export '+label);exportButton.id='export'+label;
   office.append(exportButton);
  }
  const status=make('div','');status.id='exportStatus';status.setAttribute('role','status');
  const out=group('File & output',history,info,$('openReports'),office,status);
  const scroll=make('div','deskScroll');
  const workspace=group('Workspace',$('tab-analysis'),hints());
  reports.querySelector('.step-row').remove();
  scroll.append(workspace,fold('Data & setup',commands),fold('Reports',reports));nav.append(scroll,out);
  const snap=$('snapshotLabel');commands.append(snap);
  snap.tabIndex=0;snap.setAttribute('role','button');snap.title='Show or hide snapshot details';
  snap.onclick=()=>snap.setAttribute('aria-expanded',String(snap.classList.toggle('expanded')));
  snap.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();snap.click()}};

  const label=$('analysisDocumentName');
  const bar=host();
  if(bar&&!bar.name)send(parent,'connected');
  if(bar){
   const rename=()=>{if(bar.name)bar.name.textContent=label.textContent;else bar.title=label.textContent};
   new MutationObserver(rename).observe(label,{childList:true});rename();
   document.addEventListener('keydown',e=>{if(!document.querySelector('dialog[open]'))bar.key(e)});
  }else{
   const toggle=button('☰ Menu',()=>api.toggle());toggle.id='standaloneMenu';body.prepend(toggle);
  }
  const stats=button('Item details',()=>{
   details.open=!details.open;
   if(details.open)details.scrollIntoView({block:'start'});
   else document.querySelector('.layout').scrollTop=0;
  });
  stats.hidden=true;
  stats.id='deskDetails';
  commands.append(stats);
  const fitAll=button('Fit page',fitPage);fit.textContent='Fit width';fit.before(fitAll);
  const counter=make('span','deskCounter');counter.id='deskCounter';
  tools.classList.add('deskStatus');tools.prepend(counter,$('liveScore'));$('livePaper').after(tools);

  const observer=new ResizeObserver(()=>reset());observer.observe($('livePaper'));
  return api;
 }
 window.ItemBloomDesk={analysis,write,key:e=>host()?.key(e)};
 if($('tosTools'))tos();
})();
