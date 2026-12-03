/* Beta 14 formal reporting. All values are projections of the validated analysis, not independent estimates. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.ItemBloomReports=api;})(globalThis,()=>{
'use strict';
const titles={performance:'Class Performance Summary',mastery:'Learning Competency Mastery Report',items:'Overall Item Analysis',distractors:'Distractor Analysis',reliability:'Test Reliability Report',consolidated:'Consolidated Assessment Report',reconstruction:'Test Item Reconstruction Guide',intervention:'Instructional Intervention Plan'};
const order=Object.keys(titles),finite=Number.isFinite,round=x=>finite(x)?Number(x.toFixed(2)):null;
const fmt=x=>finite(x)?x.toFixed(2):'',pct=x=>finite(x)?x.toFixed(2)+'%':'';
const labels={full:'Individual responses',options:'Option frequency counts',correct:'Correct response counts'};
const clean=x=>String(x??'').trim();
function available(a){
 const scored=a.perItem.filter(i=>i.p!==null),cm=a.competencyMastery?.rows.filter(c=>c.mastery!==null)||[],evidence=scored.some(i=>['Review','Improve','Revise','Reject','Discard'].includes(i.action)||i.flags?.some(f=>f.startsWith('Negative')||f.startsWith('Extreme')||f==='Review distractors'));
 const yes=()=>({available:true,reason:'',status:'Available'}),no=(reason,status='Not Available')=>({available:false,reason,status});
 return {performance:yes(),mastery:cm.length?yes():no('Map at least one scored item to a learning competency.'),items:yes(),distractors:(a.optionCountsAvailable||!a.aggregateOnly)&&scored.some(i=>i.options?.length)?yes():no('Option-selection frequencies are required for every selected section.'),reliability:finite(a.kr20)?yes():no(a.reliability?.reason||'Complete learner responses and nonzero binary-score variance required.'),consolidated:a.scope?.sections?.length>1?yes():no('Select at least two sections of the same assessment.','Not Applicable'),reconstruction:evidence?yes():no('No scored items currently have evidence-based Review or Revise recommendations.','Not Applicable'),intervention:cm.length?yes():no('Competency mastery requires mapped scored items.')};
}
function itemNums(map,items,index){return items.filter(i=>i.p!==null&&map[i.item-1]===index).map(i=>i.item).join(', ');}
function table(headers,rows){return {headers,rows};}
function doc(id,parts,notes=[],legends=[]){return {id,title:titles[id],parts,notes,legends};}
function section(title,table,paragraphs=[]){return {title,table,paragraphs};}
function cellKind(header,row,j){const h=String(header||''),k=j===1&&h==='Result'?String(row[0]||''):'';
 if(h==='pᵢqᵢ'||['∑pᵢqᵢ','Binary-score population variance (σ²)'].includes(k))return 'six';
 if(['DL','Di','Corrected r_pb','Option Di','pᵢ','qᵢ'].includes(h)||k==='KR-20')return 'four';
 if(['Upper correct','Lower correct'].includes(h))return 'effective';
 if(['Response %','Weighted mastery','Selection %','Frequency','Percentage','MPS','Current %','Legacy GADGET %'].includes(h)||['Mean percentage score (MPS)','Participation rate','Criterion threshold','Percentage meeting criterion'].includes(k))return 'percent';
 return '';
}
function formatCell(v,header,row,j){const kind=cellKind(header,row,j);return finite(v)?kind==='four'?v.toFixed(4):kind==='six'?v.toFixed(6):kind==='effective'&&!Number.isInteger(v)?v.toFixed(4):kind==='percent'?pct(v):String(v):String(v??'');}
function reliabilityEvidence(a,scored){const n=BigInt(a.examineeCount),sum=scored.reduce((acc,i)=>acc+BigInt(i.correct)*(n-BigInt(i.correct)),0n);
 return {sumPQ:Number(sum)/Number(n*n),variance:a.reliability.variance,k:scored.length,rows:scored.map(i=>[i.item,i.correct,i.p,(a.examineeCount-i.correct)/a.examineeCount,i.correct*(a.examineeCount-i.correct)/(a.examineeCount*a.examineeCount)])};}
function rankMastery(rows){let rank=0,prior=null;return rows.map((c,i)=>{if(i===0||c.mastery!==prior)rank=i+1;prior=c.mastery;return {...c,rank};});}
// Compatibility projection of GADGET MELCS!AJ18 and MELCS SUM!C12:Q12.
const gadgetMasteryLevels=['Mastered','Closely Approximating Mastery','Moving Towards Mastery','Average Mastery','Low Mastery','Very Low Mastery','Absolutely No Mastery'];
const gadgetMasteryLower=[96,86,66,35,16,5,1];
const reportMasteryProfile={preset:'isabela-bea'};
const reportMasteryLegend='Mastered ≥96%; Closely Approximating Mastery 86–<96%; Moving Towards Mastery 66–<86%; Average Mastery 35–<66%; Low Mastery 15–<35%; Very Low Mastery 5–<15%; Absolutely No Mastery 0–<5%.';
function reportMasteryBand(c){if(c.mastery==null)return null;return c.beaMasteryInterpretation??globalThis.ItemBloomStatProfile.band(c.mastery,reportMasteryProfile,'mastery');}
// Reuse the frozen engine's exact integer-ratio classification on the original mapped points. Keep the active response-proficiency scale.
function reportMastery(a,snapshot){if(!a.competencyMastery)return null;const canonical=globalThis.ItemBloomParser.competencyMastery({...a,profile:reportMasteryProfile},snapshot.points,snapshot.linkedAssessment?.rows||[],snapshot.competencyMap||[]);return {...a.competencyMastery,rows:a.competencyMastery.rows.map(c=>({...c,beaMasteryInterpretation:canonical.rows[c.index]?.interpretation??null}))};}
function legacyCompetencyLevel(c){
 if(!Number.isSafeInteger(c.correctResponses)||!Number.isSafeInteger(c.possibleResponses)||c.possibleResponses<=0||c.correctResponses<0||c.correctResponses>c.possibleResponses)return null;
 const earned=BigInt(c.correctResponses)*100n,total=BigInt(c.possibleResponses),band=gadgetMasteryLower.findIndex(v=>earned>=BigInt(v)*total);
 return band<0?null:gadgetMasteryLevels[band];
}
function competencyDistribution(a,legacy=false){
 const assessed=(a.competencyMastery?.rows||[]).filter(c=>c.mastery!==null&&c.possibleResponses>0);
 const activeLevels=gadgetMasteryLevels;
 const current=Object.fromEntries(activeLevels.map(x=>[x,0])),old=Object.fromEntries(gadgetMasteryLevels.map(x=>[x,0]));let omitted=0;
 for(const c of assessed){const band=reportMasteryBand(c);current[band]=(current[band]||0)+1;const l=legacyCompetencyLevel(c);if(l)old[l]++;else omitted++;}
 const n=assessed.length,classified=n-omitted,levels=activeLevels,share=(count,den)=>den?100*count/den:null;
 const data=levels.map(l=>[l,...(Object.hasOwn(current,l)?[current[l],share(current[l],n)]:[null,null]),...(legacy?(Object.hasOwn(old,l)?[old[l],share(old[l],classified)]:[null,null]):[])]);
 data.push(['Total classified',n,share(n,n),...(legacy?[classified,share(classified,classified)]:[])]);
 return {headers:['Mastery level','Current count','Current %',...(legacy?['Legacy GADGET count','Legacy GADGET %']:[])],rows:data,assessed:n,unassessed:(a.competencyMastery?.rows.length||0)-n,legacyOmitted:omitted,legacyClassified:classified};
}
function competencyDistributionSection(a,legacy){
 const v=competencyDistribution(a,legacy),notes=['Current: assigned-point weighted mastery, classified using the seven DepEd BEA mastery levels, independently of the selected statistical preset. '+v.assessed+' assessed competencies; '+v.unassessed+' without scored mapped items (excluded from both denominators).'];
 if(legacy)notes.push('Legacy GADGET: unweighted correct responses ÷ possible responses × 100; lower bounds 96, 86, 66, 35, 16, 5, 1%. Count each classified competency once, then divide each level count by the classified total. '+v.legacyOmitted+' assessed competencies below 1% are excluded by the original formula (not missing assessment data). Percentages are blank if no competency is classified. Source: for_CLASS_SUMMARY!C17:Q17 → MELCS SUM!C12:Q12 → MELCS!AH18/AJ18. Valid ItemBloom mappings are used; historic malformed lookup errors are not reproduced.');
 return section('Total number of competency by proficiency level'+(legacy?' — current and legacy GADGET comparison':''),table(v.headers,v.rows),notes);
}
function reportFields(m,id){return [['Grade',m.grade],['Subject',m.subject],['Section(s)',m.section],['Term',m.term],['Assessment type',m.testType],['School year',m.schoolYear],...(['performance','consolidated','reliability'].includes(id)?[]:[['Examinees',m.examinees],['Scored items',m.scoredItems+' of '+m.items],['Maximum score',m.totalPoints]]),['Data source',m.source],['Methodology version',m.methodologyVersion],['Interpretation preset',m.interpretationPreset],['Date generated',m.generatedDate]].filter(([,v])=>v!==''&&v!=null);}
const signatoryDefs=[['prepared','teacher','Prepared by:'],['checked','checkedBy','Checked by:'],['recommended','recommendedBy','Recommending approval:'],['approved','approvedBy','Approved by:']];
function headerValues(snapshot,settings={}){
 const linked=snapshot.linkedAssessment&&!snapshot.linkedAssessment.manual?snapshot.linkedAssessment:null,h=linked?.header||{},values={};
 for(const k of ['region','division','school','district','town'])values[k]=clean(linked?.reportHeaderVersion===2&&Object.prototype.hasOwnProperty.call(h,k)?h[k]:h[k]||settings[k]||'');
 for(const [prefix,name,label] of signatoryDefs){
  // If a TOS has a signatory, inherit the entire block (including its exact label and position).
  const inherited=clean(h[prefix+'Name']),hasBlock=!!inherited||linked?.reportHeaderVersion===2&&Object.prototype.hasOwnProperty.call(h,prefix+'Name');
  values[name]=hasBlock?inherited:clean(settings[name]);
  values[prefix+'Role']=hasBlock?clean(h[prefix+'Role']):clean(settings[prefix+'Role']);
  values[prefix+'Label']=hasBlock?clean(h[prefix+'Label'])||label:clean(settings[prefix+'Label'])||label;
 }
 return values;
}
function signatures(meta){return signatoryDefs.map(([prefix,name,label])=>[meta[prefix+'Label']||label,meta[name],meta[prefix+'Role']||'']).filter(([,v])=>clean(v));}
function metadata(a,snapshot,settings={}){
 const l=snapshot.linkedAssessment||{},h=l.header||{},scope=a.scope?.sections||[],connected=!!l.id&&!l.manual;
 const section=scope.map(s=>s.name==='Current section'&&scope.length===1&&l.section?l.section:s.name).join(' + ')||clean(snapshot.sectionsText)||clean(l.section);
 const pick=(key,fallback)=>clean(connected&&fallback?fallback:settings[key]||fallback);
 const test=({termexam:'Term examination',summative1:'Summative test 1',summative2:'Summative test 2',other:l.otherTestType}[l.testType]||l.testType);
 const meta={assessment:pick('assessment',l.title||snapshot.data.filename),grade:pick('grade',l.grade),subject:pick('subject',l.subject),term:pick('term',l.term),schoolYear:pick('schoolYear',l.schoolYear||h.sy),testType:pick('testType',test),...headerValues(snapshot,settings),logoData:validLogo(settings.resolvedLogo)?settings.resolvedLogo:validLogo(l.logoData)?l.logoData:validLogo(settings.logoData)?settings.logoData:'',section,examinees:a.examineeCount,items:a.perItem.length,scoredItems:a.perItem.filter(i=>i.p!==null).length,totalPoints:round(a.total),source:scope.length?scope.map(s=>(s.name==='Current section'&&scope.length===1&&l.section?l.section:s.name)+': '+(labels[s.input]||s.input)).join('; '):(a.aggregateOnly?(a.optionCountsAvailable?labels.options:labels.correct):labels.full),methodologyVersion:a.methodology.version,interpretationPreset:a.methodology.interpretation.preset,generatedDate:clean(settings.generatedDate)||new Date().toLocaleDateString('en-CA'),includeNotes:settings.includeNotes===true,repeatTableHeadings:settings.repeatTableHeadings===true,legacyCompetencyComparison:settings.legacyCompetencyComparison===true,orientation:settings.orientation==='portrait'?'portrait':'landscape'};
 if(Number.isSafeInteger(settings.enrolled)&&settings.enrolled>=a.examineeCount)meta.enrolled=settings.enrolled;
 return meta;
}
function validLogo(data){return typeof data==='string'&&data.length<=3000000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data);}
function priorityRows(a,snapshot,threshold){
 const map=snapshot.competencyMap||[],sources=snapshot.reportLearnerSections,rows=snapshot.linkedAssessment?.rows||[];
 let targets=null;
 if(!a.aggregateOnly&&Array.isArray(sources)&&sources.length&&sources.reduce((sum,s)=>sum+s.data.examineeCount,0)===a.examineeCount&&sources.every(s=>!['aggregate','option-counts'].includes(s.data.entryMode))){
  const parser=globalThis.ItemBloomParser;if(parser?.learnerCompetencyEvidence){targets=rows.map(()=>0);for(const s of sources){const values=parser.learnerCompetencyEvidence(s.data,s.key,snapshot.points,snapshot.modes,Array(s.data.itemCount).fill(snapshot.choiceCount),rows,map,threshold);values.forEach((v,i)=>{if(v)targets[i]+=v.below;});}}
 }
 return (a.competencyMastery?.rows||[]).filter(c=>c.mastery!==null&&c.mastery<threshold).slice().sort((x,y)=>x.mastery-y.mastery||x.index-y.index).map(c=>({
  id:String(c.id??c.index),competency:c.text,items:itemNums(map,a.perItem,c.index),mastery:c.mastery,interpretation:c.interpretation,
  strategy:c.mastery<35?'Explicit reteaching; model and guide practice':c.mastery<50?'Small-group guided practice and corrective feedback':'Focused review, worked examples and independent practice',
  activity:'Review the assessed skill using examples; practice aligned tasks; administer a short follow-up assessment.',
  target:targets?targets[c.index]+' of '+a.examineeCount+' examinees scored below '+threshold+'% on this mapped competency; teacher verifies placement.':'Learners in the selected section(s) needing support; teacher verifies placement.',
  timeline:'1–2 weeks (adjust as needed)',responsible:'Subject teacher',success:'At least '+threshold+'% on a comparable competency-aligned follow-up assessment.'
 }));
}
function interventionKey(a,snapshot,threshold){
 return JSON.stringify({scope:(a.scope?.sections||[]).map(s=>[s.id,s.examinees]).sort((x,y)=>String(x[0]).localeCompare(String(y[0]))),threshold,rows:priorityRows(a,snapshot,threshold).map(r=>[r.id,r.competency,r.items,r.mastery,r.target]),methodology:a.methodology.version});
}
function interventionPlan(a,snapshot,settings={}){
 const threshold=finite(settings.interventionThreshold)&&settings.interventionThreshold>=0&&settings.interventionThreshold<=100?settings.interventionThreshold:75;
 const key=interventionKey(a,snapshot,threshold),saved=settings.plan?.key===key?settings.plan.rows:null;
 const rows=priorityRows(a,snapshot,threshold).map(row=>{
  const prior=Array.isArray(saved)?saved.find(s=>s.id===row.id):null;
  if(prior)for(const field of ['strategy','activity','target','timeline','responsible','success'])if(typeof prior[field]==='string')row[field]=prior[field].slice(0,1500);
  return row;
 });
 return {key,threshold,rows,stale:!!settings.plan&&settings.plan.key!==key};
}
function reviewEvidence(i){
 return [i.d!==null?'Di '+i.d.toFixed(4)+' — '+i.discrimination:'',i.pointBiserial!=null?'Corrected r_pb '+i.pointBiserial.toFixed(4):'',...(i.flags||[]).filter(f=>!f.includes('unavailable')&&!f.startsWith('Zero-weight'))].filter(Boolean).join('; ');
}
function build(a,snapshot,settings={},selected=order){
 if(!a||!Array.isArray(a.perItem)||!finite(a.mps)||!finite(a.mean)||!a.methodology)throw Error('Run a valid analysis first.');
 const avail=available(a),meta=metadata(a,snapshot,settings),reports=[],scored=a.perItem.filter(i=>i.p!==null),map=snapshot.competencyMap||[],rows=snapshot.linkedAssessment?.rows||[],plan=interventionPlan(a,snapshot,settings);
 const notesSmall=a.examineeCount<10?['Small population: use statistical indicators cautiously and review content alignment.']:[];
 const full=!a.aggregateOnly,di=full&&a.groupAvailable,options=avail.distractors.available;
 const hasMapping=scored.some(i=>map[i.item-1]!=null&&rows[map[i.item-1]]);
 const interpretation=a.methodology.interpretation,dlNote='Difficulty (DL = correct ÷ examinees): '+interpretation.difficulty+' '+interpretation.reference;
 const diNote='Signed discrimination (Di = upper-group correct proportion − lower-group correct proportion): '+interpretation.discrimination+' Negative values require investigation. Nominal group '+a.groupPercent+'% = '+a.nominalGroupSize+'; actual effective group size '+a.groupSize+' per tail. Boundary ties share fractional membership. '+interpretation.reference;
 const masteryNote='Weighted mastery = earned mapped points ÷ possible mapped points × 100. '+interpretation.mastery+' Response percentage = sum of correct responses ÷ (mapped scored items × examinees) × 100. Proficiency of response percentage: '+interpretation.proficiency+' '+interpretation.reference;
 const add=r=>{if(selected.includes(r.id)&&avail[r.id].available)reports.push(r);};
 const proficiencyBasis=['isabela-bea','deped-bea'].includes(a.profile?.preset)?'DepEd BEA national assessment proficiency scale (2025), adapted for classroom use':a.profile?.preset==='custom'?'Teacher-defined custom proficiency bands':'2026–2027 Item Analysis HTML (historical preset)';
 const metrics=[['Examinees',a.examineeCount],['Scored items',scored.length],['Maximum score',round(a.total)],['Mean score',round(a.mean)],['Mean percentage score (MPS)',a.mps],['Class proficiency (MPS)',a.classProficiency]];
 if(meta.enrolled!==undefined)metrics.unshift(['Enrolled learners',meta.enrolled],['Participation rate',a.examineeCount/meta.enrolled*100]);
 if(full)for(const [k,label] of [['median','Median'],['lowest','Lowest score'],['highest','Highest score'],['range','Range'],['variance','Population variance'],['sd','Population standard deviation']])if(finite(a[k]))metrics.push([label,round(a[k])]);
 if(full&&finite(a.passed))metrics.push(['Criterion threshold',a.threshold],['Meeting criterion',a.passed],['Below criterion',a.below],['Percentage meeting criterion',a.passed/a.examineeCount*100]);
 const performance=[section('Class statistics',table(['Measure','Result'],metrics))];
 if(full&&a.proficiencyCounts)performance.push(section('Learner proficiency',table(['Level','Learners','Percentage'],Object.entries(a.proficiencyCounts).map(([k,v])=>[k,v,v/a.examineeCount*100]))));
 add(doc('performance',performance,['MPS = total weighted earned points ÷ total possible points × 100.',...(full?['Descriptive variance uses the population denominator N.']:[])],['Class proficiency uses MPS'+(full?'; learner levels use individual scores.':'.')+' '+interpretation.proficiency,(full?'Criterion threshold is separate from proficiency. ':'')+proficiencyBasis+'.',...notesSmall]));
 const cm=reportMastery(a,snapshot),reportAnalysis={...a,competencyMastery:cm};
 if(avail.mastery.available){
  const all=rankMastery(cm.rows.filter(c=>c.mastery!==null).slice().sort((x,y)=>x.mastery-y.mastery||x.index-y.index));
  add(doc('mastery',[section('Competencies ranked from lowest to highest mastery',table(['Rank','Learning competency','Items','Correct responses','Possible responses','Response %','Proficiency (response %)','Weighted mastery','Mastery interpretation'],all.map(c=>[c.rank,c.text,itemNums(map,scored,c.index),c.correctResponses,c.possibleResponses,c.responsePercentage,c.responseProficiency,c.mastery,reportMasteryBand(c)])),['Mapped scored items: '+(scored.length-cm.unmapped)+' of '+scored.length+'; unmapped: '+cm.unmapped+'; excluded zero-weight items: '+cm.excluded+'. Competencies without scored mapped items: '+(cm.rows.length-all.length)+'. Rank 1 = lowest observed weighted mastery; ties share rank.']),competencyDistributionSection(reportAnalysis,meta.legacyCompetencyComparison)],[masteryNote.replace(interpretation.mastery,reportMasteryLegend)],['Weighted mastery (seven BEA levels): '+reportMasteryLegend,'Response proficiency: '+interpretation.proficiency,'Response percentage counts correct responses equally; weighted mastery uses assigned points. '+proficiencyBasis+'.',...notesSmall]));
 }
 const combined=a.profile?.preset==='isabela-bea',pb=combined&&scored.some(i=>i.pointBiserial!=null);
 const hasActions=scored.some(i=>i.action!=='More data needed'),ih=['Item',...(hasMapping?['Competency']:[]),'Correct','DL','Difficulty',...(combined?['BEA DL band']:[]),...(di?['Upper correct','Lower correct','Di','Discrimination',...(['isabela-bea','deped-bea'].includes(a.profile?.preset)?['BEA Di band']:[])]:[]),...(pb?['Corrected r_pb']:[]),...(combined&&di?['SDO matrix']:[]),...(hasActions?['Suggested action']:[])];
 const ir=scored.map(i=>[i.item,...(hasMapping?[rows[map[i.item-1]]?.text||'']:[]),i.correct,i.p,i.difficulty,...(combined?[i.beaDifficultyBand]:[]),...(di?[i.upperCorrect,i.lowerCorrect,i.d,i.discrimination||'',...(['isabela-bea','deped-bea'].includes(a.profile?.preset)?[i.beaDiscriminationBand||'']:[])]:[]),...(pb?[i.pointBiserial]:[]),...(combined&&di?[i.indexDecision||'']:[]),...(hasActions?[i.action==='More data needed'?'':i.action]:[])]);
 add(doc('items',[section('Scored items',table(ih,ir),['Recommendations are advisory; teacher confirms final item decisions.',...(di?['Nominal upper/lower group: '+a.groupPercent+'% ('+a.nominalGroupSize+') · '+(a.groupSizeOverride!=null?'Adjusted':'Effective')+' group size per tail: '+a.groupSize+'.']:[])])],[dlNote,...(di?[diNote]:[])],['DL: '+interpretation.difficulty,...(di?['Di: '+interpretation.discrimination,'Upper/lower counts use effective membership; ties may be fractional. Negative Di requires investigation.']:[]),...(combined&&di?['SDO Isabela Session 3 Slide 21 matrix is advisory; negative indices and small samples require review. BEA bands are reporting categories.']:[]),...(pb?['Corrected r_pb uses the unweighted binary rest score; Di cutoffs do not apply.']:[]),...notesSmall]));
 if(options){
  const head=['Item','Option','Accepted answer','Selections','Selection %',...(di?['Option Di']:[]),'Review flags'];
  const data=scored.flatMap(i=>i.options.map(o=>[i.item,o.option,o.accepted?'Yes':'No',o.count,o.frequency,...(di?[o.d]:[]),(o.flags||[]).join('; ')]));
  const parts=[section('Option selection distribution',table(head,data),['Selection percentages use all examinees as denominator. Multiple marks may make percentages sum above 100%.'])];
  if(full&&scored.some(i=>i.multipleCount>0))parts.push(section('Multiple-mark response combinations',table(['Item','Response','Count','Frequency','Full credit'],scored.filter(i=>i.multipleCount>0).flatMap(i=>(i.responseCombinations||[]).filter(o=>o.count>0).map(o=>[i.item,o.response,o.count,o.frequency,o.correct?'Yes':'No'])))));
  add(doc('distractors',parts,[...(di?[diNote]:[])],['Unselected or below 5% distractors warrant review; this is advisory. '+(di?'Nonnegative option Di also warrants review.':'')+' An empty flag cell means no configured flag, not proof of effectiveness.',...notesSmall]));
 }
 if(avail.reliability.available){
  const e=reliabilityEvidence(a,scored),sub='KR-20 = '+e.k+'/('+e.k+' − 1) × (1 − '+e.sumPQ.toFixed(6)+' / '+e.variance.toFixed(6)+') = '+a.kr20.toFixed(4)+' (computed before rounding).';
  add(doc('reliability',[section('Internal consistency',table(['Measure','Result'],[['Examinees',a.examineeCount],['Scored items (k)',e.k],['Scoring basis',a.reliability.basis||'Unweighted binary scores'],['∑pᵢqᵢ',e.sumPQ],['Binary-score population variance (σ²)',e.variance],['KR-20',a.kr20],['Interpretation',a.reliability.interpretation]]),[...(a.kr20<0?['Negative reliability: investigate key accuracy, item relationships and scoring.']:[])]),section('Item variance breakdown',table(['Item','Correct','pᵢ','qᵢ','pᵢqᵢ'],e.rows),['pᵢ = whole-class proportion correct; qᵢ = 1 − pᵢ. Zero-weight items excluded.']),section('Substitution',null,[sub])],['Reference: Kuder & Richardson (1937); UT Austin classroom assessment interpretation.'],['KR-20 = k/(k−1) × (1 − ∑pᵢqᵢ/σ²). Population variance of unweighted binary totals, not weighted-score variance.','Bands: ≥0.90 Excellent; ≥0.80 Very good; ≥0.70 Good; ≥0.60 Somewhat low; >0.50 Revision indicated; ≤0.50 Questionable. Reliability does not establish validity.',...notesSmall]));
 }
 if(avail.consolidated.available){
  const sections=a.scope.sections,compare=sections.map(s=>[s.name,labels[s.input]||s.input,s.examinees,round(s.mean),s.mps]);
  compare.push(['Combined population','Pooled results',a.examineeCount,round(a.mean),a.mps]);
  add(doc('consolidated',[section('Section performance comparison',table(['Section','Input method','Examinees','Mean','MPS'],compare)),section('Pooled class statistics',table(['Measure','Result'],metrics.filter(([k])=>!['Examinees','Mean score','Mean percentage score (MPS)'].includes(k)))),...(cm?.rows.some(c=>c.mastery!==null)?[section('Pooled competency mastery',table(['Learning competency','Response %','Proficiency (response %)','Weighted mastery','Mastery interpretation'],cm.rows.filter(c=>c.mastery!==null).map(c=>[c.text,c.responsePercentage,c.responseProficiency,c.mastery,reportMasteryBand(c)]))),competencyDistributionSection(reportAnalysis,meta.legacyCompetencyComparison)]:[])],['Combined results are recomputed from the selected population and are not an average of section-level percentages or reliability coefficients.',...(avail.mastery.available?[masteryNote.replace(interpretation.mastery,reportMasteryLegend)]:[])],['Proficiency: '+interpretation.proficiency,...(avail.mastery.available?['Weighted mastery (seven BEA levels): '+reportMasteryLegend]:[]),...notesSmall]));
 }
 if(avail.reconstruction.available){
  const flagged=scored.filter(i=>['Review','Improve','Revise','Reject','Discard'].includes(i.action)||i.flags?.some(f=>f.startsWith('Negative')||f.startsWith('Extreme')||f==='Review distractors'));
  const guidance=i=>i.d!==null&&i.d<0?'Verify the key and scoring, wording and alignment before deciding on revision.':i.options?.some(o=>!o.accepted&&o.flags?.length)?'Review plausibility of distractors and question clarity; retain or revise after content review.':'Check cognitive demand, wording, alignment and instructional purpose; revise if warranted.';
  add(doc('reconstruction',[section('Items requiring teacher review',table(['Item',...(hasMapping?['Competency']:[]),'Observed evidence','Recommendation','Proposed review action','Teacher’s final decision / action taken'],flagged.map(i=>[i.item,...(hasMapping?[rows[map[i.item-1]]?.text||'']:[]),reviewEvidence(i),i.action,guidance(i),''])))],[],['Recommendations are advisory; statistical flags alone do not justify automatic deletion or proof of an instructional deficiency.',...notesSmall]));
 }
 if(avail.intervention.available){
  const parts=plan.rows.length?[section('Priority competencies and proposed instructional actions',table(['Learning competency / baseline','Items','Suggested strategy and activity','Target group','Timeline / responsible','Success indicator'],plan.rows.map(r=>[r.competency+'\n'+pct(r.mastery)+' · '+r.interpretation,r.items,r.strategy+'\n'+r.activity,r.target,r.timeline+'\n'+r.responsible,r.success])))]:[section('Intervention priorities',null,['No mapped competency fell below the selected '+plan.threshold+'% planning threshold. Maintain instruction and monitor learning.'])];
  add(doc('intervention',parts,['The planning threshold is editable and separate from the class criterion. Target-group counts, if available, refer to scores on mapped items, not diagnosed learning difficulties.',masteryNote],['Planning threshold: '+plan.threshold+'%; weighted mastery: '+interpretation.mastery,'Proposed interventions require teacher review; results do not establish individual diagnosis.',...notesSmall]));
 }
 return {version:'1.0.0',meta,reports,plan,availability:avail};
}
const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const lines=x=>esc(x).replace(/\r?\n/g,'<br>');
function html(bundle,{landscape=false}={}){
 const m=bundle.meta;
 const content=bundle.reports.map(r=>'<article class="report"><header>'+(validLogo(m.logoData)?'<img class="school-logo" alt="Report logo" src="'+esc(m.logoData)+'">':'')+'<div class="agency"><div class="republic">Republic of the Philippines</div><div class="department">Department of Education</div>'+[m.region,m.division,m.district,m.school,m.town].filter(Boolean).map(esc).join('<br>')+'</div><h1>'+esc(r.title)+'</h1><p class="assessment">'+esc(m.assessment)+'</p></header><table class="meta"><tbody>'+reportFields(m,r.id).map(([k,v])=>'<tr><th>'+esc(k)+'</th><td>'+esc(v)+'</td></tr>').join('')+'</tbody></table>'+r.parts.map(p=>'<section><h2>'+esc(p.title)+'</h2>'+p.paragraphs.map(v=>'<p>'+lines(v)+'</p>').join('')+(p.table?'<table><thead><tr>'+p.table.headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+p.table.rows.map(row=>'<tr>'+row.map((v,j)=>'<td>'+lines(formatCell(v,p.table.headers[j],row,j))+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'')+'</section>').join('')+(r.legends?.length?'<aside class="legend"><h2>Interpretation guide</h2>'+r.legends.map(n=>'<p>'+lines(n)+'</p>').join('')+'</aside>':'')+(m.includeNotes&&r.notes.length?'<aside><h2>Notes and interpretation</h2>'+r.notes.map(n=>'<p>'+lines(n)+'</p>').join('')+'</aside>':'')+(signatures(m).length?'<table class="signatures" role="presentation"><tbody><tr>'+signatures(m).map(([label,v,role])=>'<td><span>'+esc(label)+'</span><b>'+esc(v)+'</b>'+(role?'<span>'+esc(role)+'</span>':'')+'</td>').join('')+'</tr></tbody></table>':'')+'</article>').join('');
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(m.assessment)+' – ItemBloom reports</title><style>@page{size:A4 '+(landscape?'landscape':'portrait')+';margin:12mm 12mm 15mm;@top-left{content:""}@top-center{content:""}@top-right{content:""}@bottom-left{content:""}@bottom-center{content:""}@bottom-right{content:"Page " counter(page) " of " counter(pages);font:8pt Arial,sans-serif;text-align:right}}*{box-sizing:border-box}body{margin:0;color:#151515;background:white;font:10pt Arial,sans-serif;line-height:1.3}.report{max-width:100%;padding:12px}.report+.report{break-before:page;page-break-before:always}header{text-align:center;margin:0 0 8px}.school-logo{width:64px;height:64px;object-fit:contain;display:block;margin:0 auto 5px} .agency{font-size:9pt;line-height:1.35;font-weight:600}.republic{font-weight:400}.department{font-size:13pt;font-family:Georgia,serif;font-weight:700}h1{font-size:15pt;text-transform:uppercase;margin:10px 0 3px}h2{font-size:11pt;margin:12px 0 5px;break-after:avoid;page-break-after:avoid}.assessment{font-weight:600;margin:0}p{margin:5px 0}table{border-collapse:collapse;width:100%;table-layout:auto;margin:5px 0 10px;font-size:9pt}th,td{border:1px solid #555;text-align:left;vertical-align:top;padding:4px;overflow-wrap:anywhere}th{background:#eee;font-weight:700}td:first-child{font-weight:500}thead{display:'+(m.repeatTableHeadings?'table-header-group':'table-row-group')+'}tr{break-inside:avoid;page-break-inside:avoid}.meta{font-size:9pt}.meta th{width:27%;background:white}.meta td,.meta th{border:0;border-bottom:1px solid #bbb;padding:3px 6px}aside{font-size:8.5pt;line-height:1.35} .signatures{width:100%;table-layout:fixed;margin:28px 0 10px;break-inside:avoid!important;page-break-inside:avoid!important}.signatures tbody,.signatures tr,.signatures td{break-inside:avoid!important;page-break-inside:avoid!important}.signatures td{text-align:center;border:0;padding:5px 8px;overflow-wrap:anywhere;vertical-align:top}.signatures b{display:block;border-bottom:1px solid #555;margin:20px 0 3px}.signatures span{display:block;font-size:8pt}footer{font-size:8pt;text-align:center;border-top:1px solid #aaa;margin-top:14px;padding-top:4px}@media print{.report{padding:0}body{print-color-adjust:economy;-webkit-print-color-adjust:economy}th{background:#eee}}</style></head><body>'+content+'</body></html>';
}
return {titles,order,available,metadata,headerValues,signatures,validLogo,interventionPlan,build,html,esc,cellKind,formatCell,reportFields,competencyDistribution,legacyCompetencyLevel};
});
