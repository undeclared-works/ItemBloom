/* Versioned interpretation profiles. The original GADGET MELCS SUM workbook has not been recovered. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.ItemBloomStatProfile=api;})(globalThis,()=>{
'use strict';
const DEFAULT='gadget-supplied',LEGACY='legacy-v1',CUSTOM='custom';
const names={difficulty:['Very Difficult','Difficult','Average','Easy','Very Easy'],discrimination:['Poor','Marginal','Reasonably Good','Satisfactory Good','Very Good'],mastery:['Least Mastered','Moving Towards Mastery','Nearly Mastered','Mastered','Highly Mastered'],proficiency:['Below Basic','Developing','Approaching Proficiency','Proficient','Advanced']};
const actions=['Reject','Revise','Improve','Retain','Retain'];
const supplied={difficulty:[10,25,76,91],discrimination:[.11,.20,.30,.40],mastery:[35,50,75,90],proficiency:[75,80,85,90]};
const clone=x=>JSON.parse(JSON.stringify(x)),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function normalize(raw={preset:DEFAULT}){
 if(!raw||typeof raw!=='object'||!['gadget-supplied','legacy-v1','custom'].includes(raw.preset))throw Error('Invalid statistical interpretation preset.');
 if(raw.preset!==CUSTOM)return {preset:raw.preset};
 const out={preset:CUSTOM,cutoffs:{}};
 for(const kind of Object.keys(names)){
  const a=raw.cutoffs?.[kind],max=kind==='discrimination'?1:100,min=kind==='discrimination'?-1:0;
  if(!Array.isArray(a)||a.length!==4||a.some((x,i)=>!Number.isFinite(x)||x<=min||x>max||i>0&&x<=a[i-1]))throw Error('Four strictly increasing '+kind+' cutoffs are required within '+min+' to '+max+'.');
  out.cutoffs[kind]=a.slice();
 }
 return out;
}
function thresholds(raw,kind){const p=normalize(raw);return (p.preset===CUSTOM?p.cutoffs[kind]:supplied[kind]).slice();}
function label(raw){const p=normalize(raw);return p.preset===LEGACY?'Legacy ItemBloom 1.0 (Ebel & Frisbie; corrected DL)':p.preset===CUSTOM?'Custom teacher-defined ranges':'GADGET 2022 — user-supplied Di/DL ranges';}
function band(value,raw,kind){if(value==null)return null;const p=normalize(raw);if(p.preset===LEGACY&&kind==='difficulty'){return names.difficulty[[.09,.24,.75,.90,1].findIndex(x=>value<=x)]||null;}if(p.preset===LEGACY&&kind==='discrimination')return value<0?'Poor — negative':value<.2?'Poor':value<.3?'Marginal':value<.4?'Good':'Very good';const a=thresholds(p,kind);return names[kind][a.filter(min=>value>=(kind==='difficulty'?min/100:min)).length];}
function decision(value,raw){if(value==null)return null;const p=normalize(raw);if(p.preset===LEGACY)return null;return actions[thresholds(p,'discrimination').filter(min=>value>=min).length];}
function rangeText(raw,kind){const p=normalize(raw);if(p.preset===LEGACY&&kind==='difficulty')return '0–9% Very Difficult; >9–24% Difficult; >24–75% Average; >75–90% Easy; >90–100% Very Easy.';if(p.preset===LEGACY&&kind==='discrimination')return '<0.20 Poor; 0.20–<0.30 Marginal; 0.30–<0.40 Good; ≥0.40 Very good. Negative values separately flagged.';
 const a=thresholds(p,kind),unit=kind==='discrimination'?'':'%',fmt=x=>String(x)+unit;
 return names[kind].map((name,i)=>(i===0?'<'+fmt(a[0]):i===4?'≥'+fmt(a[3]):fmt(a[i-1])+'–<'+fmt(a[i]))+' '+name+(kind==='discrimination'?' / '+actions[i]:'')).join('; ')+'.';
}
function description(raw){const p=normalize(raw);return {preset:label(p),difficulty:rangeText(p,'difficulty'),discrimination:rangeText(p,'discrimination'),mastery:rangeText(p,'mastery'),proficiency:rangeText(p,'proficiency'),reference:p.preset===DEFAULT?'Di/DL supplied by teacher from GADGET TIA-REFERENCES on 2026-12-03. MELCS SUM original formulas/bands unverified; mastery and proficiency ranges provisionally from 2026–2027 HTML. DL extends Very Easy to 100% (supplied table stops at 95%); continuous lower-bound cutoffs close decimal gaps without rounding.':p.preset===LEGACY?'Previous approved ItemBloom 1.0 profile; proficiency and mastery adapted from 2026–2027 HTML.':'Teacher-defined thresholds; verify against applicable source before claiming official alignment.'};}
return {DEFAULT,LEGACY,CUSTOM,names,actions,normalize,thresholds,label,band,decision,rangeText,description,supplied:clone(supplied)};
});
