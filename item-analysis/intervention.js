// Intervention evidence is a separate projection. No mutation of scores, answer keys or source TOS.
(function(root){
'use strict';
const parser=root.ItemBloomParser||(typeof require==='function'&&require('./parser.js'));
const eligible=new Set(['Absolutely No Mastery','No Mastery','Very Low Mastery','Low Mastery','Least Mastered']);
const fields={skills:'Targeted 21st Century Skills',schedule:'Schedule',length:'Proposed Length of Intervention',activity:'Strategic Plan / Activity',responsible:'Person Responsible',date:'Start Date',monitor:'In-Charge of Intervention Monitoring',success:'Success Indicator / Expected Outcome'};
const fmt=n=>Number(n.toFixed(2))+'%';
function reviewItem(item,s,a){
 const j=item.item-1,qs=(s.paper?.questions||[]).filter(q=>q.number===item.item),q=qs.length===1?qs[0]:null;
 const reasons=[],key=s.key?.[j]||[];
 const distractor=(item.options||[]).filter(o=>!o.accepted&&o.count).sort((x,y)=>y.count-x.count)[0];
 if(item.d<0)reasons.push('Negative discrimination ('+item.d.toFixed(3)+')');
 if(item.p<.5&&distractor&&distractor.count>item.correct)reasons.push('Option '+distractor.option+' was chosen more often than a correct answer. Verify the key and distractor.');
 const sources=s.reportLearnerSections?.length?s.reportLearnerSections:[s];
 if(sources.some(x=>x.data?.keyReview?.items?.[j]?.status==='conflicting'||(x.key?.[j]?.length&&key.length&&String(x.key[j])!==String(key))))reasons.push('Conflicting answer keys');
 if(qs.length>1||q&&(q.warnings?.length||!q.stem?.trim()||/\b(not|never|except)\b.*\b(not|never|except)\b/i.test(q.stem)))reasons.push('Check question wording, numbering and extraction');
 if(q?.options&&Object.keys(q.options).length&&key.some(k=>!Object.hasOwn(q.options,k)))reasons.push('Check the answer key against the available choices.');
 const signature=JSON.stringify([a.examineeCount,item.correct,item.d,key,q?.stem,q?.options,reasons,
  item.options?.map(o=>[o.option,o.count]),a.scope?.sections?.map(section=>section.name)]);
 const prior=s.reportSettings?.strategy?.reviews?.[item.item];
 const decision=prior?.signature===signature?prior.decision:'';
 return {number:item.item,signature,decision,reasons,stem:q?.stem||'',level:s.bloomMap?.[j],missed:a.examineeCount-item.correct,distractor,
   pending:decision==='review'||(!decision&&!!reasons.length),excluded:decision==='exclude'};
}
function suggest(text,items){
 const focus=[...items].sort((a,b)=>b.missed-a.missed)[0],stem=focus?.stem||'';
 const content=stem+' '+text;
 const rules=[
 [/debug|conditional|loop|programming|python|algorithm|code\b/i,'Critical thinking, computational thinking','Trace a short program, predict its output and correct one error. Test the correction with a different input.'],
 [/vector|draw|illustrat|graphic|design|artwork/i,'Creativity, digital literacy','Model the drawing tools, guide learners through a simple design and ask them to create and refine an original illustration.'],
 [/calculat|equation|fraction|solve|ratio\b|compute/i,'Problem-solving, critical thinking','Work through one example aloud. Have pairs compare methods, solve a parallel problem independently and verify their result.'],
 [/read|writ|explain|interpret|summari|argument|text\b/i,'Communication, information literacy','Read a short example together. Mark supporting details and ask learners to explain their reasoning in their own words.'],
 [/investigat|experiment|hypothes|scientific/i,'Inquiry, collaboration','Model a prediction and a fair test. Have teams record observations and defend a conclusion with evidence.'],
 [/analy|compar|evaluat|differentiat/i,'Critical thinking, communication','Compare two contrasting examples. Have learners identify differences and justify their choice using a clear criterion.'],
 [/identify|define|list|remember/i,'Information literacy, communication','Sort examples and non-examples together. Ask learners to identify the features and explain a new example independently.']];
 const [,skills,task]=rules.find(([pattern])=>pattern.test(stem))||rules.find(([pattern])=>pattern.test(content+' '+focus?.level))||[null,'Critical thinking, problem-solving','Model the skill in a familiar situation. Guide paired practice and give feedback before independent application.'];
 const review=focus?.missed?'Review item '+focus.number+(focus.distractor?' and discuss why option '+focus.distractor.option+' is unsuitable':'')+'. ':'';
 return {skills,activity:review+task+' Check understanding with a new task aligned to “'+text.slice(0,180)+'”.'};
}
function build(a,s,settings={},meta={}){
 const cfg=settings.strategy||{},legacy=settings.plan?.rows||[];
 const threshold=settings.linkSuccess===false?settings.interventionThreshold:(s.threshold??a.threshold??75);
 const goal=Number.isFinite(threshold)?threshold:75;
 const rows=s.linkedAssessment?.rows||[],map=s.competencyMap||[],all=[],reviews=[];
 const snap={...s,reportSettings:settings};
 const evidenceMap=a.perItem.map((item,j)=>{
  if(item.p===null||map[j]==null)return null;
  const review=reviewItem(item,snap,a);reviews.push(review);
  return review.pending||review.excluded?null:map[j];
 });
 const original=rows.length?parser.competencyMastery(a,s.points,rows,map).rows:[];
 const verified=rows.length?parser.competencyMastery(a,s.points,rows,evidenceMap).rows:[];
 const sources=s.reportLearnerSections||[s];
 const full=!a.aggregateOnly&&sources.every(x=>x.data?.learners?.length)&&sources.reduce((n,x)=>n+x.data.learners.length,0)===a.examineeCount;
 const people=[],duplicates=new Set(),names=new Set();
 if(full)sources.forEach((x,i)=>{
  const group=a.scope?.sections?.[i],prefix=group?.name||x.sectionsText||'Class';
  const below=parser.learnerCompetencyEvidence(x.data,x.key,s.points,s.modes,Array(s.data.itemCount).fill(s.choiceCount),rows,evidenceMap,s.threshold??75,true).map(g=>new Set(g?.members||[]));
  x.data.learners.forEach((l,k)=>{
   const name=l.name||'Learner '+(k+1),norm=name.trim().toLowerCase();
   if(names.has(norm))duplicates.add(norm);names.add(norm);
   people.push({id:JSON.stringify([group?.id===s.workspaceId?'primary':group?.id||i,l.id??k]),name,label:prefix+' · '+name,below:below.map(g=>g.has(k))});
  });
 });
 const union=new Set(),issues=[];
 let unknown=false,whole=false;
 for(const c of verified){
  const id=String(c.id??c.index),saved=cfg.entries?.['lc:'+id]||{},prior=Array.isArray(legacy)?legacy.find(x=>x.id===id):null;
  const evidence=reviews.filter(r=>map[r.number-1]===c.index),usable=evidence.filter(r=>!r.pending&&!r.excluded);
  const auto=eligible.has(c.interpretation),included=saved.include??(prior?true:auto);
  const recommended=people.filter(p=>p.below[c.index]).map(p=>p.id);
  const mode=saved.mode||(full?'auto':'manual');
  const picked=new Set(mode==='group'?saved.people||[]:recommended);
  const chosen=people.filter(p=>mode==='whole'||picked.has(p.id));
  const count=mode==='whole'?a.examineeCount:full?chosen.length:saved.count;
  const target=mode==='whole'?'Whole class ('+count+')':full?(mode==='group'?'Selected group':'Individual learners')+' ('+count+')':saved.clientele?saved.clientele+' ('+(count??'—')+')':'Specify target learners';
  const objective=saved.locked&&Number.isFinite(saved.lockedGoal)?saved.lockedGoal:c.mastery!=null&&c.mastery>=goal?Math.min(100,Math.ceil(c.mastery+5)):goal;
  const defaults={...suggest(c.text,usable),schedule:'',length:'2 hours',date:'',responsible:meta.teacher||'',monitor:meta.checkedBy||'',
   success:'Achieve at least '+fmt(objective)+' mastery on a comparable post-intervention assessment.'};
  const values={...defaults,...(prior?{activity:[prior.strategy,prior.activity].filter(Boolean).join('\n'),responsible:prior.responsible,schedule:prior.timeline,success:prior.success}:{}),...saved.values};
  const data={id,competency:c.text,index:c.index,baseline:original[c.index].mastery,mastery:c.mastery,interpretation:c.interpretation,auto,included,evidence,usable,defaults,values,mode,count,target,chosen,recommended,saved,objective,
   basis:usable.some(x=>x.stem)&&full?'Detailed':usable.length?'Partial':'Basic'};
  all.push(data);
  if(!included)continue;
  const warn=(field,message)=>issues.push({id,field,message:'LC '+(c.index+1)+' · '+message});
  if(saved.post&&(!Number.isFinite(Number(saved.post))||Number(saved.post)<0||Number(saved.post)>100))warn('post','Enter a post-check result between 0 and 100%.');
  if(!usable.length)warn('review','No verified scored items. Review the evidence or deselect this competency.');
  if(usable.length&&usable.length<=2&&!saved.confirmLimited)warn('review','Only one or two scored items. Verify with supplementary assessment.');
  if(!Number.isInteger(count)||count<1||count>a.examineeCount||(!full&&mode!=='whole'&&!saved.clientele?.trim()))warn('target','Specify the target learners and count.');
  if(mode==='whole')whole=true;
  if(!full&&mode!=='whole')unknown=true;
  for(const p of chosen)union.add(p.id);
  for(const [field,label] of Object.entries(fields))if(!String(values[field]||'').trim())warn(field,'Complete '+label+'.');
  if(values.date&&(!/^\d{4}-\d\d-\d\d$/.test(values.date)||!Number.isFinite(Date.parse(values.date))||new Date(values.date).toISOString().slice(0,10)!==values.date))warn('date','Check start date.');
 }
 all.sort((x,y)=>(x.mastery??Infinity)-(y.mastery??Infinity)||x.index-y.index);
 const selected=all.filter(r=>r.included);
 for(const r of reviews.filter(r=>r.pending))issues.push({field:'review',number:r.number,message:'Review item '+r.number+' before using it.'});
 const unique=whole?a.examineeCount:unknown?(selected.length===1?selected[0].count:cfg.uniqueCount):union.size;
 if(unknown&&!whole&&selected.length>1&&(!Number.isSafeInteger(unique)||unique<Math.max(...selected.map(r=>r.count||0))||unique>Math.min(a.examineeCount,selected.reduce((n,r)=>n+(r.count||0),0))))issues.push({field:'unique',message:'Verify the unduplicated learner count across competencies.'});
 if(duplicates.size&&selected.length&&!cfg.confirmDuplicates)issues.push({field:'unique',message:'Check repeated learner names before confirming the count.'});
 const context=[meta.assessment,meta.subject,meta.term,meta.schoolYear].filter(Boolean).join(' · ');
 const why=selected.some(r=>r.auto)?'The item analysis identified competencies requiring instructional support.':'The teacher selected competencies for further support after reviewing the item analysis.';
 return {all,rows:selected,people,duplicates,issues,unique,full,threshold:goal,reviews,
 evidence:cfg.evidence||((context?context+'. ':'')+why)+' The plan uses the reviewed assessment evidence.',
 objective:cfg.objective||'To improve learners’ mastery of the selected competencies through guided practice, targeted feedback and follow-up assessment.'};
}
function aiPayload(plan){
 return plan.rows.map(r=>({id:'LC'+(r.index+1),competency:r.competency,successTarget:r.objective,items:r.usable.map(x=>({number:x.number,level:x.level,question:x.stem.slice(0,500),missed:x.missed,commonDistractor:x.distractor?.option}))}));
}
function validateAI(value,request){
 if(!Array.isArray(value?.entries)||!request.length||value.entries.length!==request.length)throw Error('Return one entry for every selected competency.');
 const ids=new Set(request.map(x=>x.id));
 return value.entries.map(x=>{
  if(!ids.delete(x?.id)||!['skills','activity','success'].every(k=>typeof x[k]==='string'&&x[k].trim()&&x[k].length<=1500))throw Error('Check IDs, skills, activities and success indicators. Each field must contain 1–1500 characters.');
  return {id:x.id,skills:x.skills.trim(),activity:x.activity.trim(),success:x.success.trim()};
 });
}
const api={build,fields,aiPayload,validateAI};
root.ItemBloomIntervention=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
