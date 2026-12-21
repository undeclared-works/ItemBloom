/* Shared assessment profile and data-aware section analysis. Local only. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.ItemBloomAssessment=api;})(globalThis,()=>{
'use strict';
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const levels=['Remembering','Understanding','Applying','Analyzing','Evaluating','Creating'];
const clone=x=>JSON.parse(JSON.stringify(x));
function mappingFromTOS(tos){
 const n=tos?.total,rows=tos?.rows,mat=tos?.itemNumbers;
 check(integer(n,1,500)&&Array.isArray(rows)&&rows.length>0&&rows.length<=100,'Invalid TOS dimensions.');
 check(new Set(rows.map(r=>r.id)).size===rows.length&&rows.every(r=>typeof r.id==='string'&&r.id&&typeof r.text==='string'&&r.text.trim()),'Invalid TOS competencies.');
 check(Array.isArray(mat)&&mat.length===rows.length,'TOS has no verified item placement.');
 const map=Array(n).fill(null),bloom=Array(n).fill(null);
 mat.forEach((row,i)=>{
  check(Array.isArray(row)&&row.length===6,'Invalid cognitive placement.');
  row.forEach((cell,j)=>{check(Array.isArray(cell),'Invalid placement cell.');cell.forEach(num=>{check(integer(num,1,n)&&map[num-1]===null,'Duplicate or out-of-range TOS item '+num+'.');map[num-1]=i;bloom[num-1]=levels[j];});});
 });
 check(map.every(x=>x!==null),'TOS item placement is incomplete.');
 return {map,bloom};
}
function parseItems(raw,n){
 const tokens=String(raw||'').trim().split(/[\s,;]+/).filter(Boolean),out=[];
 for(const token of tokens){const m=token.match(/^(\d+)(?:[-–](\d+))?$/);check(m,'Invalid item range: '+token);const a=Number(m[1]),b=Number(m[2]||m[1]);check(integer(a,1,n)&&integer(b,a,n),'Item outside 1–'+n+': '+token);for(let i=a;i<=b;i++){check(!out.includes(i),'Duplicate item '+i+'.');out.push(i);}}
 return out;
}
function manualMapping(entries,n){
 check(integer(n,1,500)&&Array.isArray(entries)&&entries.length<=100,'Invalid competency list.');
 const rows=[],map=Array(n).fill(null),bloom=Array(n).fill(null);
 entries.forEach((e,i)=>{const name=String(e.text||'').trim();check(name,'Enter wording for competency '+(i+1)+'.');rows.push({id:'manual-c'+(i+1),text:name});for(const num of parseItems(e.items,n)){check(map[num-1]===null,'Item '+num+' belongs to more than one competency.');map[num-1]=i;}});
 return {rows,map,bloom};
}
function rules(snapshot){
 const s=snapshot,n=s?.data?.itemCount;
 check(integer(n,1,500)&&Array.isArray(s.key)&&s.key.length===n&&Array.isArray(s.points)&&s.points.length===n&&Array.isArray(s.modes)&&s.modes.length===n&&integer(s.choiceCount,2,10),'Invalid assessment scoring profile.');
 return {n,key:s.key.map(k=>[...k].sort()),points:s.points.slice(),modes:s.modes.slice(),choiceCount:s.choiceCount};
}
function compatible(base,other){
 const a=rules(base),b=rules(other);
 check(a.n===b.n,'Item count differs.');
 check(JSON.stringify(a.points)===JSON.stringify(b.points)&&JSON.stringify(a.modes)===JSON.stringify(b.modes)&&a.choiceCount===b.choiceCount,'Scoring weights, modes or choice count differ. Reverify the section against the current shared rules.');
 // Correct-count data contains no reconstructable answer key; require an explicit
 // teacher attestation (UI) and reject any supplied conflicting keys.
 for(let i=0;i<a.n;i++)if(a.points[i]>0&&a.key[i].length&&b.key[i].length)check(JSON.stringify(a.key[i])===JSON.stringify(b.key[i]),'Answer key differs at item '+(i+1)+'.');
 if(base.linkedAssessment&&other.linkedAssessment){
  const x=base.linkedAssessment,y=other.linkedAssessment;
  for(const field of ['grade','subject','term','schoolYear','testType','otherTestType'])if(x[field]&&y[field])check(x[field]===y[field],'Assessment '+field+' differs.');
  if(x.id===y.id&&x.itemNumbers&&y.itemNumbers)check(JSON.stringify(x.itemNumbers)===JSON.stringify(y.itemNumbers),'Linked TOS placement revisions differ.');
  if(x.id!==y.id&&!x.manual&&!y.manual)check(false,'Different linked TOS identities.');
 }
 return true;
}
function makeManualData(kind,n,k,title,choiceCount=4){
 check(['full','aggregate','option-counts'].includes(kind)&&integer(n,1,500)&&integer(k,1,500)&&integer(choiceCount,2,10),'Invalid manual section dimensions.');
 const full=kind==='full',correct=kind==='aggregate';
 return {format:'itembloom-normalized-responses',schemaVersion:1,provider:full?'Manual complete responses':correct?'Manual correct counts':'Manual option totals',sourceSchema:full?'Manual learner answers':correct?'Correct responses per item':'Response totals by option',entryMode:kind,filename:String(title||'Manual section'),itemCount:k,examineeCount:n,headers:Array.from({length:k},(_,i)=>'Q'+(i+1)),answerKey:Array.from({length:k},()=>[]),points:Array(k).fill(1),learners:full?Array.from({length:n},(_,i)=>({id:'manual-'+(i+1),name:'Learner '+(i+1),roster:'',nameMissing:true,answers:Array(k).fill('')})):[],correctCounts:correct?Array(k).fill(null):null,optionCounts:kind==='option-counts'?Array.from({length:k},()=>Object.fromEntries(Array.from({length:choiceCount},(_,i)=>[String.fromCharCode(65+i),0]))):null,invalidCells:0,blankCells:full?n*k:0,multiMarkCells:0,missingNameCount:full?n:0,warnings:[]};
}
function sectionName(name,records,except){
 const clean=String(name||'').trim();check(clean&&clean.length<=120,'Enter a section name (up to 120 characters).');
 check(!records.some(s=>s.id!==except&&String(s.name).trim().toLowerCase()===clean.toLowerCase()),'Section name already exists.');return clean;
}
function verifyImportedKey(base,data){
 const r=rules(base);check(data.itemCount===r.n,'Item count differs from the assessment.');
 check(Array.isArray(data.answerKey)&&data.answerKey.length===r.n,'Invalid imported answer key.');
 for(let i=0;i<r.n;i++){const k=data.answerKey[i];check(Array.isArray(k),'Invalid imported answer key at item '+(i+1)+'.');if(k.length&&r.key[i].length)check(JSON.stringify([...k].sort())===JSON.stringify(r.key[i]),'Imported key differs at item '+(i+1)+'. Verify the actual exam and shared key before adding.');}
}
function validateSectionDraft(parser,data,choiceCount){
 const n=data.examineeCount,k=data.itemCount;
 check(integer(n,1,20000)&&integer(k,1,500),'Invalid section dimensions.');
 if(mode(data)==='correct'){
  check(Array.isArray(data.correctCounts)&&data.correctCounts.length===k&&data.correctCounts.every(v=>v===null||integer(v,0,n)),'Correct counts must be blank or whole numbers within the examinee count.');
 }else if(mode(data)==='options'){
  check(Array.isArray(data.optionCounts)&&data.optionCounts.length===k,'Missing option counts.');
  for(const [j,counts] of data.optionCounts.entries()){let sum=0;for(const [o,v] of Object.entries(counts)){check(/^[A-J]$/.test(o)&&integer(v??0,0,n),'Invalid option count at item '+(j+1)+'.');check(o.charCodeAt(0)-64<=choiceCount||!v,'Option outside shared choice range at item '+(j+1)+'.');sum+=v??0;}check(sum<=n,'Option total exceeds examinees at item '+(j+1)+'.');}
 }else{
  check(Array.isArray(data.learners)&&data.learners.length===n,'Learner count mismatch.');
  const ids=new Set();let blanks=0,multiple=0,invalid=0;
  for(const l of data.learners){check(l&&typeof l.id==='string'&&!ids.has(l.id)&&typeof l.name==='string'&&typeof l.roster==='string'&&Array.isArray(l.answers)&&l.answers.length===k,'Invalid learner record.');ids.add(l.id);
   for(const raw of l.answers){const t=parser.responseToken(raw);check(typeof raw==='string','Missing response cell; use an explicit blank.');if(!t.valid)invalid++;else if(!t.value)blanks++;else if(t.multiple)multiple++;}
  }
  data.invalidCells=invalid;data.blankCells=blanks;data.multiMarkCells=multiple;data.missingNameCount=data.learners.filter(l=>l.nameMissing).length;
 }
 return data;
}
function makeSection(parser,base,data,{id,name,previous=null,adoptRules=false}){
 const r=rules(base);check(typeof id==='string'&&id.length&&data.itemCount===r.n,'Section identity or item count differs.');
 const prior=previous?.snapshot;
 const profile=prior&&!adoptRules?rules(prior):r;
 const d=clone(data);validateSectionDraft(parser,d,profile.choiceCount);
 const snapshot={data:d,key:clone(profile.key),originalKey:clone(prior?.originalKey||d.answerKey),points:[...profile.points],modes:[...profile.modes],choiceCount:profile.choiceCount,threshold:base.threshold,groupPercent:base.groupPercent,linkedAssessment:clone((prior&&!adoptRules?prior.linkedAssessment:base.linkedAssessment)||null),competencyMap:clone((prior&&!adoptRules?prior.competencyMap:base.competencyMap)||[]),bloomMap:clone((prior&&!adoptRules?prior.bloomMap:base.bloomMap)||[]),paper:clone(prior?.paper||null),manualMode:d.entryMode==='full'?'full':null,sectionsText:name,edits:clone(prior?.edits||[]),statisticalMethodologyVersion:parser.profiles.version(base.statisticalProfile),statisticalProfile:clone(base.statisticalProfile||{preset:'isabela-bea'}),groupSizeOverride:null,view:'import'};
 if(prior&&mode(d)==='full'){const originals=new Map(prior.data.learners.map(l=>[l.id,l]));for(const l of d.learners){const old=originals.get(l.id);if(old)for(let j=0;j<r.n;j++)if(old.answers[j]!==l.answers[j])snapshot.edits.push({learner:l.id,item:j+1,from:old.answers[j],to:l.answers[j]});}}
 // Keep the exact source answer key intact. Adopting shared rules is an explicit
 // teacher action; correct-count records must be reverified against those rules.
 return {id,name,managed:true,metadata:{...previous?.metadata,id,section:name,filename:d.filename,source:d.provider,itemCount:d.itemCount,learnerCount:d.examineeCount,updatedAt:new Date().toISOString()},snapshot};
}
function mode(d){return d.entryMode==='aggregate'?'correct':d.entryMode==='option-counts'?'options':'full';}
function evaluate(parser,base,sections){
 check(Array.isArray(sections)&&sections.length>0,'Select at least one section.');
 const r=rules(base),n=r.n,ids=new Set(),names=new Set(),learners=[],analyses=[],key=r.key.map(k=>[...k]);
 let population=0,allFull=true,allOptions=true,allHaveOptions=true;
 // Resolve keys before scoring; counts-only inputs do not invent keys.
 for(const section of sections){const s=section.snapshot;check(typeof section.id==='string'&&!ids.has(section.id),'Duplicate section record.');ids.add(section.id);const name=String(section.name||'').trim().toLocaleLowerCase();check(name&&!names.has(name),'Duplicate section name.');names.add(name);compatible(base,s);const b=rules(s);if(section.managed)check(JSON.stringify(r.key)===JSON.stringify(b.key),'Shared key changed for '+section.name+'. Open Edit and explicitly reverify this section against the current scoring rules.');
  for(let j=0;j<n;j++)if(r.points[j]>0&&b.key[j].length){check(!key[j].length||JSON.stringify(key[j])===JSON.stringify(b.key[j]),'Incompatible answer key at item '+(j+1)+'.');key[j]=b.key[j];}
 }
 const choices=Array(n).fill(r.choiceCount),profile=base.statisticalProfile||{preset:'isabela-bea'},adjustment=base.groupSizeOverride??null;
 for(const section of sections){
  const d=section.snapshot.data,m=mode(d);population+=d.examineeCount;
  check(integer(population,1,20000),'Combined examinee limit exceeded.');
  allFull&&=m==='full';allOptions&&=m==='options';allHaveOptions&&=m!=='correct';
  if(m!=='correct')for(let j=0;j<n;j++)check(!r.points[j]||section.snapshot.key[j]?.length,'Section '+section.name+' has a missing answer key at item '+(j+1)+'.');
  const a=m==='full'?parser.score(d,key,r.points,base.threshold,r.modes,choices,base.groupPercent,{profile,learnerScale:base.reportSettings?.learnerScale,groupSizeOverride:sections.length===1?adjustment:null}):parser.scoreAggregate(d,key,r.points,base.threshold,r.modes,choices,base.groupPercent,{profile,learnerScale:base.reportSettings?.learnerScale});
  analyses.push({id:section.id,name:section.name,mode:m,analysis:a});
  if(m==='full')for(const l of d.learners)learners.push({...l,id:section.id+':'+l.id});
 }
 let result;
 if(sections.length===1)result=analyses[0].analysis;
 else if(allFull)result=parser.score({itemCount:n,examineeCount:population,invalidCells:0,learners},key,r.points,base.threshold,r.modes,choices,base.groupPercent,{profile,learnerScale:base.reportSettings?.learnerScale,groupSizeOverride:adjustment});
 else if(allOptions){
  const optionCounts=Array.from({length:n},(_,j)=>{const counts={};for(const section of sections)for(const [o,v] of Object.entries(section.snapshot.data.optionCounts[j]))counts[o]=(counts[o]||0)+Number(v||0);return counts;});
  result=parser.scoreAggregate({entryMode:'option-counts',itemCount:n,examineeCount:population,optionCounts},key,r.points,base.threshold,r.modes,choices,base.groupPercent,{profile,learnerScale:base.reportSettings?.learnerScale});
 }else{
  const correctCounts=Array.from({length:n},(_,j)=>analyses.reduce((sum,s)=>sum+s.analysis.perItem[j].correct,0));
  result=parser.scoreAggregate({entryMode:'aggregate',itemCount:n,examineeCount:population,correctCounts},key,r.points,base.threshold,r.modes,choices,base.groupPercent,{profile,learnerScale:base.reportSettings?.learnerScale});
  if(allHaveOptions){
   check(Array.from({length:n},(_,j)=>analyses.every(s=>JSON.stringify(s.analysis.perItem[j].options.map(o=>o.option))===JSON.stringify(analyses[0].analysis.perItem[j].options.map(o=>o.option)))).every(Boolean),'Section option domains differ; verify response formats before consolidation.');
   result.optionCountsAvailable=true;
   for(const [j,item] of result.perItem.entries()){
    item.options=analyses[0].analysis.perItem[j].options.map(o=>{const count=analyses.reduce((sum,s)=>sum+s.analysis.perItem[j].options.find(x=>x.option===o.option).count,0),flags=[];
     if(!o.accepted){if(!count)flags.push('Unselected');else if(count/population<.05)flags.push('Below 5%');}
     return {option:o.option,accepted:o.accepted,count,frequency:count/population*100,d:null,upperCount:null,lowerCount:null,upperFrequency:null,lowerFrequency:null,flags};});
    item.choices=Object.fromEntries(item.options.map(o=>[o.option,o.count]));item.optionCountsAvailable=true;item.selectionCountsOnly=true;
    if(item.options.some(o=>o.flags.length)){item.flags.push('Review distractors');item.action='Review';item.reason=item.flags.join('; ')+'. Teacher review required.';}
   }
  }
 }
 const rows=base.linkedAssessment?.rows||[],map=base.competencyMap||[];
 if(rows.length)result.competencyMastery=parser.competencyMastery(result,r.points,rows,map);
 result.scope={sections:analyses.map(s=>({id:s.id,name:s.name,input:s.mode,examinees:s.analysis.examineeCount,mean:s.analysis.mean,mps:s.analysis.mps})),examinees:population};
 result.availability=availability(result);
 return result;
}
function availability(a){
 const full=!a.aggregateOnly,option=full||a.optionCountsAvailable,reason='Requires complete individual learner responses for the entire selected population.';
 const val=(available,why)=>({available,reason:available?null:why});
 return {classPerformance:val(true),difficulty:val(true),competencyMastery:val(!!a.competencyMastery?.rows.some(r=>r.mastery!==null),'No scored items mapped to competencies.'),distractorFrequency:val(option,'Option selection frequencies are missing for one or more sections.'),discrimination:val(full&&a.groupAvailable,full?'Insufficient learners or all weighted scores tied.':reason),distractorDiscrimination:val(full&&a.groupAvailable,full?'Upper/lower groups unavailable.':reason),descriptiveDistribution:val(full,reason),reliability:val(a.kr20!==null,a.reliability?.reason||reason),proficiency:val(full,reason),criterion:val(full,reason),recommendations:val(true)};
}
// Export projection deliberately includes only supported data, never the screen-only reasons.
function reportData(a){
 const v=a.availability||availability(a),out={scope:a.scope||null,examinees:a.examineeCount,mean:a.mean,mps:a.mps,total:a.total,methodologyVersion:a.methodology.version,items:a.perItem.filter(i=>i.p!==null).map(i=>({item:i.item,difficulty:i.p,interpretation:i.difficulty,correct:i.correct,...(v.discrimination.available&&i.d!==null?{discrimination:i.d,discriminationInterpretation:i.discrimination}:{}),...(i.pointBiserial!=null?{correctedPointBiserial:i.pointBiserial}:{}),...(v.distractorFrequency.available?{options:i.options.map(o=>({option:o.option,count:o.count,frequency:o.frequency,accepted:o.accepted,...(v.distractorDiscrimination.available&&o.d!==null?{discrimination:o.d}:{})}))}:{}),...(i.action!=='More data needed'?{recommendation:i.action}:{} )}))};
 if(v.descriptiveDistribution.available)Object.assign(out,{median:a.median,sd:a.sd,variance:a.variance,lowest:a.lowest,highest:a.highest,range:a.range});
 if(v.reliability.available)out.kr20={value:a.kr20,interpretation:a.reliability.interpretation,basis:a.reliability.basis};
 if(v.proficiency.available)out.proficiency=a.proficiencyCounts;
 if(v.criterion.available)out.criterion={threshold:a.threshold,passed:a.passed,below:a.below};
 if(v.competencyMastery.available)out.competencyMastery={rows:a.competencyMastery.rows.filter(r=>r.mastery!==null),unmapped:a.competencyMastery.unmapped,excluded:a.competencyMastery.excluded};
 return out;
}
return {mappingFromTOS,parseItems,manualMapping,compatible,evaluate,availability,reportData,mode,makeManualData,sectionName,verifyImportedKey,validateSectionDraft,makeSection};
});
