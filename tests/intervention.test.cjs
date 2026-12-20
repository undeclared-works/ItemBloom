const test=require('node:test'),assert=require('node:assert/strict');
const parser=require('../item-analysis/parser.js'),reports=require('../item-analysis/reports.js'),engine=require('../item-analysis/intervention.js'),office=require('../item-analysis/office-export.js');
function setup(counts=[1,1,1,1],individual=false){
 const key=counts.map(()=>['A']),points=counts.map(()=>1),modes=counts.map(()=>'any'),choices=counts.map(()=>4);
 const learners=Array.from({length:4},(_,i)=>({id:String(i),name:'Private learner '+i,answers:counts.map(n=>i<n?'A':'')}));
 const data={itemCount:4,examineeCount:4,invalidCells:0,blankCells:0,entryMode:individual?'full':'aggregate',filename:'Local',correctCounts:counts,learners:individual?learners:[]};
 const s={data,key,points,modes,choiceCount:4,threshold:75,linkedAssessment:{id:'tos',title:'Test',rows:[{id:'a',text:'Write Python code'},{id:'b',text:'Draw vector graphics'}]},competencyMap:[0,0,1,1]};
 const a=parser[individual?'score':'scoreAggregate'](data,key,points,75,modes,choices,27,{profile:{preset:'isabela-bea'}});
 return {a,s};
}
test('automatic eligibility follows mastery bands. A different decimal goal does not change eligibility',()=>{
 const {a,s}=setup([1,1,2,2]);s.threshold=82.5;
 const plan=engine.build(a,s);assert.equal(plan.threshold,82.5);assert.deepEqual(plan.rows.map(x=>x.id),['a']);
 const custom=engine.build(a,s,{linkSuccess:false,interventionThreshold:80.25});
 assert.equal(custom.threshold,80.25);assert.equal(custom.rows.length,1);
 assert.equal(plan.rows[0].count,undefined);assert.equal(plan.unique,undefined);
 assert.ok(plan.issues.some(x=>x.field==='target'));
});
test('overlapping learner groups use a unique header count',()=>{
 const {a,s}=setup(undefined,true),plan=engine.build(a,s);
 assert.equal(plan.rows.length,2);assert.deepEqual(plan.rows.map(r=>r.count),[3,3]);assert.equal(plan.unique,3);
 assert.equal(plan.rows[0].chosen[0].name,'Private learner 1');
 const payload=engine.aiPayload(plan);
 assert.ok(!JSON.stringify(payload).includes('Private learner'));
 assert.throws(()=>engine.validateAI({entries:[]},payload));
 assert.equal(engine.validateAI({entries:payload.map(x=>({id:x.id,skills:'Reasoning',activity:'Practice'}))},payload).length,2);
});
test('questionable items are withheld without changing original results and confirmation goes stale',()=>{
 const {a,s}=setup([0,2,4,4]);a.perItem[0].d=-.2;
 const original=JSON.stringify(a),p=engine.build(a,s);
 assert.equal(p.rows.length,0);assert.equal(p.all[0].baseline,25);assert.equal(p.all[0].mastery,50);
 const strategy={reviews:{1:{signature:p.reviews[0].signature,decision:'valid'}}};
 assert.equal(engine.build(a,s,{strategy}).rows.length,1);
 assert.equal(JSON.stringify(a),original);s.key[0]=['B'];assert.equal(engine.build(a,s,{strategy}).rows.length,0);
 s.paper={questions:[{number:2,stem:'Which is not never true?',warnings:[]}]};
 assert.equal(engine.build(a,s).reviews[1].pending,true);
});
test('manual selections persist, no automatic enhancement, original and teacher fields stay separate',()=>{
 const {a,s}=setup([4,4,3,4]);assert.equal(engine.build(a,s).rows.length,0);
 const strategy={entries:{'lc:b':{include:true,mode:'whole',locked:true,values:{activity:'Teacher activity'}}}};
 const plan=engine.build(a,s,{strategy});assert.equal(plan.rows[0].values.activity,'Teacher activity');assert.ok(plan.rows[0].objective>87.5);assert.equal(plan.unique,4);
 const bundle=reports.build(a,s,{strategy},['intervention']);
 const table=bundle.reports[0].parts.at(-1).table;
 assert.equal(table.headers.length,10);assert.equal(table.headers[2],'Target Clientele');assert.equal(table.rows[0][2],'Whole class (4)');
 assert.match(reports.html(bundle),/Teacher activity/);
 for(const k of ['docx','xlsx'])assert.ok(office[k](bundle,true).length>500);
});
