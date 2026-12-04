'use strict';
const parser=require('../item-analysis/parser.js'),api=require('../item-analysis/assessment.js'),backup=require('../item-analysis/backup.js');
let scenarios=0,checks=0;
function eq(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify(a)+' != '+JSON.stringify(b));checks++;}
function near(a,b){if(!Number.isFinite(a)||Math.abs(a-b)>1e-10)throw Error(a+' != '+b);checks++;}
function reject(f){let ok=false;try{f()}catch{ok=true;}if(!ok)throw Error('Expected rejection');checks++;}
function test(name,f){f();scenarios++;console.log('PASS '+name);}
const tos={id:'tos1',title:'Test',total:3,rows:[{id:'a',text:'First'},{id:'b',text:'Second'}],itemNumbers:[[[1],[],[3],[],[],[]],[[2],[],[],[],[],[]]]};
function snap(rows,kind='full',counts=null,options=null){const n=rows.length||4,k=3,keys=[['A'],['A'],['A']];
return {data:{format:'itembloom-normalized-responses',schemaVersion:1,itemCount:k,examineeCount:n,entryMode:kind,learners:rows.map((answers,i)=>({id:'l'+i,name:'Learner '+i,roster:'',answers})),correctCounts:counts,optionCounts:options,invalidCells:0,blankCells:0,provider:'Manual',filename:'Test',warnings:[],headers:['Q1','Q2','Q3'],answerKey:keys,points:[1,1,1]},key:keys,originalKey:keys,points:[1,1,1],modes:['any','any','any'],choiceCount:4,threshold:70,groupPercent:27,linkedAssessment:tos,competencyMap:[0,1,0],view:'import'};
}
const A=snap([['A','A','A'],['A','B','B']]),B=snap([['B','B','B'],['A','A','B'],['A','B','A']]),C=snap([],'aggregate',[3,2,1]),O=snap([],'option-counts',null,[{A:3,B:1},{A:2,B:2},{A:1,B:3}]);
const section=(id,snapshot)=>({id,name:id,snapshot});
const pool=(...sections)=>api.evaluate(parser,A,sections);
test('Exact TOS map and cognitive levels',()=>{const m=api.mappingFromTOS(tos);eq(m.map,[0,1,0]);eq(m.bloom,['Remembering','Remembering','Applying']);reject(()=>api.mappingFromTOS({...tos,itemNumbers:[[[1],[],[1],[],[],[]],[[2],[],[],[],[],[]]]}));});
test('Manual ranges and partial mappings',()=>{const m=api.manualMapping([{text:'LC1',items:'1–2'},{text:'LC2',items:''}],3);eq(m.map,[0,0,null]);eq(m.rows.length,2);eq(api.parseItems('1, 3-5',5),[1,3,4,5]);reject(()=>api.parseItems('4-2',5));reject(()=>api.parseItems('0',5));reject(()=>api.manualMapping([{text:'A',items:'1'},{text:'B',items:'1'}],3));});
test('Pooled full responses, unequal section sizes',()=>{const p=pool(section('A',A),section('B',B));eq(p.examineeCount,5);near(p.mps,8/15*100);eq(p.totals,[3,1,0,2,2]);eq(p.perItem.map(i=>i.correct),[4,2,2]);eq(p.scope.sections.map(s=>s.examinees),[2,3]);eq(p.availability.discrimination.available,true);eq(p.availability.reliability.available,true);near(p.competencyMastery.rows[0].mastery,60);});
test('Single section and selected subset',()=>{const p=pool(section('B',B));eq(p.examineeCount,3);near(p.mps,4/9*100);eq(p.scope.sections.length,1);});
test('Mixed correct-count/full: no fabricated learner statistics',()=>{const p=pool(section('A',A),section('C',C));eq(p.examineeCount,6);near(p.mps,10/18*100);eq(p.availability.reliability.available,false);eq(p.availability.distractorFrequency.available,false);eq(p.availability.competencyMastery.available,true);const r=api.reportData(p);eq('kr20' in r,false);eq('proficiency' in r,false);eq('sd' in r,false);eq('options' in r.items[0],false);eq(JSON.stringify(r).includes('Not Available'),false);});
test('Option totals and mixed full/option selection frequencies',()=>{const o=pool(section('O',O));eq(o.availability.distractorFrequency.available,true);eq(o.availability.discrimination.available,false);const p=pool(section('A',A),section('O',O));eq(p.examineeCount,6);eq(p.availability.distractorFrequency.available,true);near(p.perItem[0].options.find(o=>o.option==='A').frequency,5/6*100);eq(p.availability.distractorDiscrimination.available,false);eq('discrimination' in api.reportData(p).items[0].options[0],false);});
test('Correct counts without answer key',()=>{const c={...C,key:[[],[],[]]};const p=api.evaluate(parser,c,[section('C',c)]);near(p.mps,50);eq(p.availability.reliability.available,false);});
test('Conflicting key, weights, TOS identity, duplicate sections rejected',()=>{reject(()=>pool(section('A',A),section('B',{...B,key:[['B'],['A'],['A']]})));reject(()=>pool(section('A',A),section('B',{...B,points:[2,1,1]})));reject(()=>pool(section('A',A),section('B',{...B,linkedAssessment:{...tos,id:'other'}})));reject(()=>pool(section('A',A),section('A',B)));});
test('Backup preserves snapshots; copied scope identity',()=>{const meta=(id,s)=>({id,itemCount:3,learnerCount:s.data.examineeCount});const record={metadata:meta('a',A),snapshot:{...A,scopeIds:['a','b'],attachedSections:[{id:'b',name:'B',metadata:meta('b',B),snapshot:B}]}};const decoded=backup.decode(backup.exportWorkspace(record));eq(decoded.record.snapshot.attachedSections[0].snapshot.data.examineeCount,3);eq(backup.prepare(decoded,'copy','new').record.snapshot.scopeIds,['new','b']);reject(()=>backup.decode({...record,snapshot:{...record.snapshot,scopeIds:['missing']}}));});
test('Unmapped competency omitted in report projection',()=>{const s={...A,competencyMap:[null,null,null]},p=api.evaluate(parser,s,[section('A',s)]);eq(p.availability.competencyMastery.available,false);eq('competencyMastery' in api.reportData(p),false);});
test('Direct manual section creation for all input modes, no mutation',()=>{
 for(const kind of ['full','aggregate','option-counts']){
  const d=api.makeManualData(kind,4,3,'New section',4);eq(d.examineeCount,4);eq(d.itemCount,3);
  const before=JSON.stringify(d),s=api.makeSection(parser,A,d,{id:'new-'+kind,name:kind,adoptRules:true});eq(s.managed,true);eq(s.snapshot.key,A.key);eq(JSON.stringify(d),before);eq(s.metadata.learnerCount,4);
  if(kind==='aggregate'){eq(s.snapshot.data.correctCounts,[null,null,null]);reject(()=>pool(s));}
 }
});
test('Direct section editing preserves source and logs answer corrections',()=>{
 const d=api.makeManualData('full',2,3,'S',4),s=api.makeSection(parser,A,d,{id:'s',name:'S',adoptRules:true});
 const changed=JSON.parse(JSON.stringify(s.snapshot.data));changed.learners[0].answers=['A','B',''];changed.learners[0].name='Learner';changed.learners[0].nameMissing=false;
 const next=api.makeSection(parser,A,changed,{id:'s',name:'S renamed',previous:s});eq(s.snapshot.data.learners[0].answers,['','','']);eq(next.snapshot.edits.map(e=>[e.item,e.from,e.to]),[[1,'','A'],[2,'','B']]);eq(next.snapshot.data.blankCells,4);eq(next.snapshot.data.missingNameCount,1);eq(next.snapshot.originalKey,s.snapshot.originalKey);
});
test('Scoring change requires explicit section reverification',()=>{
 const d=api.makeManualData('aggregate',4,3,'S');d.correctCounts=[3,2,1];const s=api.makeSection(parser,A,d,{id:'s',name:'S',adoptRules:true});
 const changed={...A,key:[['B'],['A'],['A']]};reject(()=>api.evaluate(parser,changed,[s]));
 const original=JSON.stringify(s);const updated=api.makeSection(parser,changed,d,{id:'s',name:'S',previous:s,adoptRules:true});near(api.evaluate(parser,changed,[updated]).mps,50);eq(JSON.stringify(s),original);eq(updated.snapshot.data.correctCounts,[3,2,1]);eq(updated.snapshot.key,changed.key);
});
test('Reject duplicate section name, wrong import dimensions, conflicting imported key and invalid counts',()=>{
 const existing=[{id:'s',name:'Sapphire'}];reject(()=>api.sectionName(' sapphire ',existing,'other'));eq(api.sectionName(' Sapphire ',existing,'s'),'Sapphire');reject(()=>api.verifyImportedKey(A,{...A.data,itemCount:4}));reject(()=>api.verifyImportedKey(A,{...A.data,answerKey:[['B'],['A'],['A']]}));api.verifyImportedKey(A,A.data);
 const d=api.makeManualData('aggregate',4,3,'S');d.correctCounts=[5,0,1];reject(()=>api.makeSection(parser,A,d,{id:'s',name:'S',adoptRules:true}));
 const o=api.makeManualData('option-counts',4,3,'S');o.optionCounts[0]={A:3,B:2};reject(()=>api.makeSection(parser,A,o,{id:'s',name:'S',adoptRules:true}));
});
test('Direct managed section survives backup and restores independently',()=>{
 const d=api.makeManualData('aggregate',4,3,'S');d.correctCounts=[3,2,1];const s=api.makeSection(parser,A,d,{id:'s',name:'S',adoptRules:true});
 const record={metadata:{id:'a',itemCount:3,learnerCount:2},snapshot:{...A,attachedSections:[s],scopeIds:['s']}},restored=backup.decode(backup.exportWorkspace(record)).record;
 eq(restored.snapshot.attachedSections[0].managed,true);eq(restored.snapshot.scopeIds,['s']);near(api.evaluate(parser,restored.snapshot,restored.snapshot.attachedSections).mps,50);
});
test('Pooled population uses adjusted tail count, section summaries do not reuse it',()=>{
 const base={...A,statisticalProfile:{preset:'gadget-supplied'},groupSizeOverride:2};
 const p=api.evaluate(parser,base,[section('A',A),section('B',B)]);eq(p.nominalGroupSize,1);eq(p.groupSize,2);eq(p.scope.examinees,5);
 reject(()=>api.evaluate(parser,base,[section('A',A)]));
 const m=api.evaluate(parser,base,[section('A',A),section('C',C)]);eq(m.aggregateOnly,true);eq(m.groupAvailable,false);
});
console.log('Unified assessment acceptance: '+scenarios+' scenarios, '+checks+' assertions passed.');
