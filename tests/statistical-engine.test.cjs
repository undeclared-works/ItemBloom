'use strict';
const api=require('../item-analysis/parser.js');
let checks=0,scenarios=0;
function eq(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify(a)+' != '+JSON.stringify(b));checks++;}
function near(a,b){if(!Number.isFinite(a)||Math.abs(a-b)>1e-10)throw Error(a+' != '+b);checks++;}
function reject(fn){let failed=false;try{fn();}catch{failed=true;}if(!failed)throw Error('Expected rejection');checks++;}
function test(name,fn){fn();scenarios++;console.log('PASS '+name);}
function score(rows,o={}){
 const k=o.k??rows[0]?.length??2;
 return api.score({itemCount:k,examineeCount:o.N??rows.length,invalidCells:o.invalid??0,learners:rows.map(answers=>({answers}))},o.key??Array.from({length:k},()=>['A']),o.points??Array(k).fill(1),o.threshold??70,o.modes??Array(k).fill('any'),o.choices??Array(k).fill(4),o.group??27,{profile:o.profile??{preset:'gadget-supplied'},groupSizeOverride:o.adjusted??null});
}
const balanced=[['A','A'],['A','B'],['B','A'],['B','B']];
test('Whole-class DL and descriptive statistics including zero',()=>{
 const a=score(balanced);eq(a.totals,[2,1,1,0]);eq(a.perItem.map(i=>i.p),[.5,.5]);near(a.mean,1);near(a.mps,50);near(a.sd,Math.sqrt(.5));near(a.variance,.5);near(a.median,1);eq([a.lowest,a.highest,a.range],[0,2,2]);eq([a.passed,a.below],[1,3]);
});
test('Difficulty boundaries and whole-class denominator',()=>{
 for(const [p,label] of [[0,'Very Difficult'],[9,'Very Difficult'],[10,'Difficult'],[24,'Difficult'],[25,'Average'],[75,'Average'],[76,'Easy'],[90,'Easy'],[91,'Very Easy'],[100,'Very Easy']]){
 const a=score(Array.from({length:100},(_,i)=>[i<p?'A':'B',i<50?'A':'B']));near(a.perItem[0].p,p/100);eq(a.perItem[0].difficulty,label);}
});
test('Discrimination interpretation boundaries',()=>{
 for(const [d,label] of [[-1,'Poor — negative'],[-.001,'Poor — negative'],[0,'Poor'],[.199999,'Poor'],[.2,'Marginal'],[.29999,'Marginal'],[.3,'Good'],[.39999,'Good'],[.4,'Very good'],[1,'Very good']])eq(api.classifyDiscrimination(d,{preset:'legacy-v1'}),label);
});
test('Kelley nominal group sizes',()=>{
 for(const [n,g] of [[1,0],[2,1],[3,1],[9,2],[10,3],[20,5],[30,8],[33,9],[38,10],[40,11],[100,27]])eq(score(Array.from({length:n},(_,i)=>[i%2?'A':'B','A'])).groupSize,g);
});
test('Fractional boundary ties invariant to row order',()=>{
 const rows=[['A','A'],['A','B'],['B','A'],['B','A'],['B','B'],['B','B']];
 const a=score(rows),b=score([rows[0],rows[2],rows[1],rows[3],rows[4],rows[5]]);
 eq(a.boundaryTies,true);eq(a.perItem.map(i=>i.d),b.perItem.map(i=>i.d));near(a.perItem[0].d,2/3);near(a.perItem[1].d,5/6);near(a.perItem[0].upperCorrect,4/3);near(a.perItem[0].lowerCorrect,0);
});
test('Negative discrimination survives small-population warning',()=>{
 const a=score([['B','A','A'],['B','A','A'],['A','B','B'],['A','B','B']]);eq(a.perItem[0].d,-1);eq(a.perItem[0].flags.some(f=>f.startsWith('Negative')),true);eq(a.perItem[0].flags.some(f=>f.startsWith('Small')),true);
});
test('Small N, identical totals and exact decimal ties',()=>{
 eq(score([['A']]).perItem[0].d,null);
 const a=score(Array.from({length:7},()=>['A','B']));eq(a.sd,0);eq(a.kr20,null);eq(a.perItem[0].d,null);
 const d=score([['A','A','B'],['B','B','A']],{points:[.1,.2,.3]});eq(d.totals,[.3,.3]);eq(d.perItem[0].d,null);eq(d.sd,0);
});
test('Distractor frequencies, unselected options and signed Di',()=>{
 const a=score([...Array(10).fill(['A','A']),...Array(10).fill(['B','B'])]);
 const b=a.perItem[0].options.find(o=>o.option==='B'),c=a.perItem[0].options.find(o=>o.option==='C');near(b.frequency,50);near(b.d,-1);eq(b.flags,[]);eq(c.count,0);eq(c.flags,['Unselected']);
 const options=score(Array.from({length:100},(_,i)=>[i<5?'B':i<9?'C':'A',i<50?'A':'B'])).perItem[0].options;
 eq(options.find(o=>o.option==='B').flags.includes('Below 5%'),false);eq(options.find(o=>o.option==='C').flags.includes('Below 5%'),true);
});
test('KR20 known examples, negative and unequal weights',()=>{
 near(score(balanced).kr20,0);near(score([['A','A'],['A','A'],['B','B'],['B','B']]).kr20,1);
 const a=score([['A','A'],['A','B'],['B','A'],['A','B'],['B','A'],['B','B']]);near(a.kr20,-1);eq(a.reliability.negative,true);
 near(score(balanced,{points:[7,3]}).kr20,0);eq(score([['A'],['B']]).kr20,null);eq(score([['A','A'],['A','A']]).kr20,null);
});
test('Reliability interpretation boundaries',()=>{
 for(const [r,label] of [[-.2,'Questionable'],[.5,'Questionable'],[.500001,'Revision indicated'],[.6,'Somewhat low'],[.7,'Good'],[.8,'Very good'],[.9,'Excellent'],[1,'Excellent']])eq(api.classifyReliability(r),label);
});
test('Zero-weight exclusion and explicit blanks',()=>{
 const a=score([['A','A'],['B','A']],{points:[1,0]});eq(a.perItem[1].p,null);eq(a.perItem[1].d,null);eq(a.kr20,null);eq(a.perItem[1].options[0].count,2);
 const b=score([['',''],['A','']]);eq(b.totals,[0,1]);eq(b.perItem[1].blankCount,2);eq(b.perItem[1].p,0);
});
test('Any / All and response combinations',()=>{
 const a=score([['A','AB'],['AB','A'],['B','ABC'],['C','BA']],{key:[['A','B'],['A','B']],modes:['any','all']});
 eq(a.totals,[2,0,1,1]);eq(a.perItem[1].options[0].count,4);eq(a.perItem[1].responseCombinations.find(c=>c.response==='AB').count,2);eq(a.perItem[1].responseCombinations.find(c=>c.response==='AB').correct,true);
});
test('True/False and numeric domains',()=>{
 const a=score([['T'],['F'],['']],{key:[['T']]});eq(a.perItem[0].options.map(o=>o.option),['T','F']);eq(a.totals,[1,0,0]);
 const b=score([['0'],['1'],['3']],{key:[['0']]});eq(b.perItem[0].options.map(o=>o.option),['0','1','2','3']);eq(b.totals,[1,0,0]);
});
test('Exact criterion boundary and separate proficiency',()=>{
 const a=score([['A','B'],['B','A']],{points:[29,71],threshold:29});eq(a.pct,[29,71]);eq(a.passed,2);
 for(const [v,label] of [[0,'Below Basic'],[74.999,'Below Basic'],[75,'Developing'],[80,'Approaching Proficiency'],[85,'Proficient'],[90,'Advanced'],[100,'Advanced']])eq(api.classifyPercent(v,'proficiency',{preset:'gadget-supplied'}),label);
 const b=score([['A','B'],['B','B']],{points:[7,3],threshold:70});eq(b.passed,1);eq(b.proficiencyCounts['Below Basic'],2);
});
test('Counts-only capabilities do not invent learner statistics',()=>{
 const a=api.scoreAggregate({entryMode:'option-counts',itemCount:2,examineeCount:10,optionCounts:[{A:5,B:4},{A:8}]},[['A'],['A']],[1,2],70,['any','any'],[4,4]);near(a.mean,2.1);near(a.mps,70);eq(a.kr20,null);eq(a.sd,null);eq(a.proficiency,null);eq(a.perItem[0].d,null);eq(a.perItem[0].unanswered,1);
 const b=api.scoreAggregate({entryMode:'aggregate',itemCount:2,examineeCount:10,correctCounts:[5,8]},null,[1,2],70,null,[4,4]);near(b.mps,70);eq(b.perItem[0].options,[]);
});
test('Competency mastery, unmapped, unassessed and invalid mapping',()=>{
 const a=score(balanced,{points:[1,3]});const c=api.competencyMastery(a,[1,3],[{text:'C1'},{text:'C2'}],[0,0]);near(c.rows[0].mastery,50);eq(c.rows[0].interpretation,'Nearly Mastered');eq(c.rows[1].mastery,null);
 eq(api.competencyMastery(a,[1,3],[{text:'C1'}],[0]).unmapped,1);reject(()=>api.competencyMastery(a,[1,3],[{text:'C1'}],[1,0]));
 for(const [v,label] of [[34.999,'Least Mastered'],[35,'Moving Towards Mastery'],[50,'Nearly Mastered'],[75,'Mastered'],[90,'Highly Mastered']])eq(api.classifyPercent(v,'mastery',{preset:'gadget-supplied'}),label);
 const b=api.scoreAggregate({entryMode:'aggregate',itemCount:1,examineeCount:20,correctCounts:[7]},null,[1],70,null,[4],27,{profile:{preset:'gadget-supplied'}});eq(api.competencyMastery(b,[1],[{text:'C1'}],[0]).rows[0].interpretation,'Moving Towards Mastery');
});
test('Malformed inputs and unsafe weights rejected',()=>{
 for(const [rows,o] of [[[],{k:2}],[[['A','A']],{N:2}],[[['A','A'],['A']],{}],[[['A','A','A']],{k:2}],[[['A',undefined]],{}],[[['A',null]],{}],[[['A',{}]],{}],[[['Z','A']],{}],[[['E','A']],{}],[[['A','A']],{key:[['Z'],['A']]}],[[['A','A']],{points:[Number.MAX_VALUE,Number.MAX_VALUE]}],[[['A','A']],{points:[0,0]}],[[['A','A']],{points:[-1,1]}],[[['A','A']],{points:[1e-13,1]}],[[['A','A']],{threshold:NaN}],[[['A','A']],{group:51}]])reject(()=>score(rows,o));
});
test('Aggregate validation rejects invalid and unsupported input',()=>{
 const go=(counts,key=['A'],mode='any')=>api.scoreAggregate({entryMode:'option-counts',itemCount:1,examineeCount:10,optionCounts:[counts]},[key],[1],70,[mode],[4]);
 reject(()=>go({A:9,B:2}));reject(()=>go({A:-1}));reject(()=>go({A:2.5}));reject(()=>go({E:1}));reject(()=>go({A:5},['T']));reject(()=>go({A:5},['A','B'],'all'));
});
test('Source records remain unchanged; serializable output',()=>{
 const data={itemCount:2,examineeCount:4,learners:balanced.map(answers=>({answers:[...answers]})),invalidCells:0};const before=JSON.stringify(data);
 const a=api.score(data,[['A'],['A']],[1,1],70,['any','any'],[4,4]);eq(JSON.stringify(data),before);eq(JSON.parse(JSON.stringify(a)).methodology.version,'1.3.0');
});
test('Supplied GADGET discrimination boundaries and advisory decisions',()=>{
 for(const [d,label,action] of [[-1,'Poor','Reject'],[0,'Poor','Reject'],[.10,'Poor','Reject'],[.109999,'Poor','Reject'],[.11,'Marginal','Revise'],[.19,'Marginal','Revise'],[.20,'Reasonably Good','Improve'],[.29,'Reasonably Good','Improve'],[.30,'Satisfactory Good','Retain'],[.39,'Satisfactory Good','Retain'],[.40,'Very Good','Retain'],[1,'Very Good','Retain']]){
  eq(api.classifyDiscrimination(d,{preset:'gadget-supplied'}),label);eq(api.profiles.decision(d,{preset:'gadget-supplied'}),action);
 }
 const a=score([['B','A','A'],['B','A','A'],['A','B','B'],['A','B','B']]);eq(a.perItem[0].action,'Reject');eq(a.perItem[0].flags.some(f=>f.startsWith('Negative')),true);eq(a.perItem.length,3);
});
test('DL continuous boundaries and 96–100% extension, legacy preserved',()=>{
 for(const [p,label] of [[.09999,'Very Difficult'],[.1,'Difficult'],[.24999,'Difficult'],[.25,'Average'],[.75999,'Average'],[.76,'Easy'],[.90999,'Easy'],[.91,'Very Easy'],[.95,'Very Easy'],[.96,'Very Easy'],[1,'Very Easy']])eq(api.classifyDifficulty(p,{preset:'gadget-supplied'}),label);
 eq(api.classifyDifficulty(.095,{preset:'legacy-v1'}),'Difficult');eq(api.classifyDifficulty(.095,{preset:'gadget-supplied'}),'Very Difficult');
 const rows=Array.from({length:1000},(_,i)=>[i<905?'A':'B','A']);eq(score(rows).perItem[0].difficulty,'Easy');
});
test('Manual adjusted group count 100/27/32 and invalid sizes',()=>{
 const rows=Array.from({length:100},(_,i)=>[i<50?'A':'B',i<30?'A':'B']);const a=score(rows,{adjusted:32});eq(a.examineeCount,100);eq(a.nominalGroupSize,27);eq(a.groupSize,32);eq(a.groupSizeOverride,32);near(a.perItem[0].d,1);reject(()=>score(rows,{adjusted:51}));reject(()=>score(rows,{adjusted:0}));reject(()=>score(rows,{adjusted:2.5}));eq(score(rows).groupSize,27);
});
test('Custom cutoffs, exact class PL and competency response percentage independent of weighted mastery',()=>{
 const custom={preset:'custom',cutoffs:{difficulty:[10,30,70,90],discrimination:[.05,.15,.25,.35],mastery:[30,45,65,85],proficiency:[60,70,80,90]}};
 eq(api.classifyDiscrimination(.16,custom),'Reasonably Good');eq(api.classifyDifficulty(.25,custom),'Difficult');
 const a=api.scoreAggregate({entryMode:'aggregate',itemCount:2,examineeCount:10,correctCounts:[10,2]},null,[1,3],70,null,[4,4],27,{profile:custom});
 near(a.mps,40);eq(a.classProficiency,'Below Basic');const c=api.competencyMastery(a,[1,3],[{id:'c',text:'Skill'}],[0,0]).rows[0];eq(c.correctResponses,12);eq(c.possibleResponses,20);near(c.responsePercentage,60);eq(c.responseProficiency,'Developing');near(c.mastery,40);eq(c.interpretation,'Moving Towards Mastery');
 const b=api.scoreAggregate({entryMode:'aggregate',itemCount:1,examineeCount:20,correctCounts:[17]},null,[1],70,null,[4]);eq(b.classProficiency,'Proficient');
 reject(()=>api.profiles.normalize({...custom,cutoffs:{...custom.cutoffs,difficulty:[10,10,70,90]}}));reject(()=>api.profiles.normalize({preset:'unknown'}));
});
test('DepEd default proficiency, mastery and facility boundaries',()=>{
 for(const [v,label] of [[0,'Not Proficient'],[24.99,'Not Proficient'],[25,'Low Proficient'],[49.99,'Low Proficient'],[50,'Nearly Proficient'],[75,'Proficient'],[90,'Highly Proficient'],[100,'Highly Proficient']])eq(api.classifyPercent(v,'proficiency'),label);
 for(const [v,label] of [[0,'Absolutely No Mastery'],[5,'Very Low Mastery'],[15,'Low Mastery'],[35,'Average Mastery'],[66,'Moving Towards Mastery'],[86,'Closely Approximating Mastery'],[96,'Mastered']])eq(api.classifyPercent(v,'mastery'),label);
 for(const [v,label] of [[0,'Very Difficult'],[.21,'Difficult'],[.41,'Average'],[.61,'Easy'],[.81,'Very Easy']])eq(api.classifyDifficulty(v,{preset:'deped-bea'}),label);
 eq(api.classifyDiscrimination(.15),'Poor');eq(api.classifyDiscrimination(.25),'Marginal');eq(api.classifyDiscrimination(.35),'Reasonably Good');eq(api.classifyDiscrimination(.40),'Very Good');
 eq(api.profiles.beaDiBand(-.1),'≤0');eq(api.profiles.beaDiBand(.31),'0.31–<0.46');eq(api.profiles.beaDiBand(.61),'≥0.61');
 const a=score(balanced,{profile:{preset:'deped-bea'}});eq(a.classProficiency,'Nearly Proficient');eq(a.methodology.version,'1.2.0');eq(a.proficiencyCounts['Highly Proficient'],1);eq(a.proficiencyCounts['Not Proficient'],1);
 eq(api.profiles.info.group.links.some(x=>x[1].includes('h0057123')),true);eq(api.profiles.info.criterion.links.length,0);
});
test('Combined SDO matrix, BEA bands, corrected point-biserial and safeguards',()=>{
 const p={preset:'isabela-bea'};eq(api.profiles.normalize(),p);for(const [v,label] of [[0,'Difficult'],[.24999,'Difficult'],[.25,'Average'],[.75999,'Average'],[.76,'Easy'],[1,'Easy']])eq(api.classifyDifficulty(v,p),label);
 for(const [d,acts] of [[-.2,['Discard','Improve','Discard']],[.19,['Discard','Improve','Discard']],[.2,['Improve','Improve','Improve']],[.3,['Improve','Retain','Improve']],[.4,['Improve','Retain','Improve']]])['Difficult','Average','Easy'].forEach((x,i)=>eq(api.profiles.matrixDecision(x,d),acts[i]));
 const positive=score(Array.from({length:10},(_,i)=>i<5?['A','A']:['B','B']),{profile:p});near(positive.perItem[0].pointBiserial,1);eq(positive.perItem[0].action,'Retain');eq(positive.perItem[0].beaDifficultyBand,'41–<61%');
 const negative=score(Array.from({length:10},(_,i)=>i<5?['A','B']:['B','A']),{profile:p});near(negative.perItem[0].pointBiserial,-1);eq(negative.perItem[0].d,null);eq(negative.perItem[0].action,'Review');eq(negative.perItem[0].indexDecision,null);
 const constant=score(Array.from({length:10},(_,i)=>['A',i<5?'A':'B']),{profile:p});eq(constant.perItem[0].pointBiserial,null);eq(constant.perItem[1].pointBiserial,null);
 const small=score(balanced,{profile:p});eq(small.perItem[0].action,'Review');eq(small.perItem[0].flags.some(x=>x.startsWith('Small sample')),true);eq(small.reliability.smallSample,true);
 const aggregate=api.scoreAggregate({entryMode:'aggregate',itemCount:1,examineeCount:33,correctCounts:[17]},null,[1],70,null,[4]);eq(aggregate.perItem[0].pointBiserial,null);eq(aggregate.perItem[0].indexDecision,null);eq(aggregate.perItem[0].action,'More data needed');near(aggregate.perItem[0].p,17/33);
});
console.log('Statistical acceptance: '+scenarios+' scenarios, '+checks+' assertions passed.');
