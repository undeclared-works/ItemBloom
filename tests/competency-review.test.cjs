const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const parser=require('../item-analysis/parser.js'),reports=require('../item-analysis/reports.js');
function setup(points=[1,1,1,1],countsOnly=false){
 const data={itemCount:4,examineeCount:4,invalidCells:0,entryMode:countsOnly?'aggregate':'full',correctCounts:[4,2,1,1],
 learners:countsOnly?[]:['AAAA','AABB','ABBB','ABBB'].map((s,i)=>({id:'l'+i,name:'Synthetic '+i,roster:'00'+i,answers:[...s]}))};
 const key=points.map(()=>['A']),modes=points.map(()=>'any'),choices=points.map(()=>4);
 const analysis=parser[countsOnly?'scoreAggregate':'score'](data,key,points,75,modes,choices);
 const state={analysis,data,key,points,threshold:75,modes,choiceCount:4,reportSettings:{},sectionsText:'Demo',linkedAssessment:{rows:[{id:'s1',text:'Skill'},{id:'s2',text:'Skill'}]},competencyMap:[0,0,1,1]};
 return state;
}
function report(s){
 return reports.build(s.analysis,s,s.reportSettings,['performance','mastery']).reports.find(r=>r.id==='mastery').parts[0].table;
}
test('Equal points use one percentage, keep row identity and preserve underlying proficiency',()=>{
 const s=setup(),t=report(s);
 assert.equal(t.headers.length,7);assert.equal(t.headers.at(-2),'Mastery (%)');
 assert.deepEqual(t.competencyIndexes,[1,0]);assert.deepEqual(t.rows.map(r=>r.slice(-2)),[[25,'Low Mastery'],[75,'Moving Towards Mastery']]);
 const h=reports.html(reports.build(s.analysis,s,{},['mastery']));
 assert.match(h,/data-competency="1"/);assert.match(h,/25.00%/);assert.doesNotMatch(h,/Proficiency \(response %\)|Synthetic/);
 assert.equal(reports.reportMastery(s.analysis,s).rows[0].responseProficiency,'Proficient');
});
test('Unequal points keep distinct percentages, zero weights are ignored, ties share ranks',()=>{
 const s=setup([1,3,1,1]),t=report(s);
 assert.equal(t.headers.length,8);assert.deepEqual(t.rows[1].slice(-3),[75,62.5,'Average Mastery']);
 assert.equal(report(setup([2,0,2,2])).headers.length,7);
 const a=setup();a.competencyMap=[0,0,0,0];a.analysis.perItem.forEach(x=>x.correct=2);a.competencyMap=[0,0,1,1];
 assert.deepEqual(report(a).rows.map(r=>r[0]),[1,1]);
});
function review(state,index){
 const code=fs.readFileSync(require.resolve('../item-analysis/app.js'),'utf8');
 const el=(tag,attrs={},textContent='')=>({tag,attrs,textContent,classList:{add(){}},children:[],append(...children){this.children.push(...children)},replaceChildren(){this.children=[]},add(){const n=el();this.append(n);return n},insertRow(){return this.add()},insertCell(){return this.add()},createTHead(){return this.add()},createTBody(){return this.add()}});
 const form=el('form');let save;
 const context={state,reports,parser,el,workspaceId:'main',currentWorkspaceSnapshot:()=>state,selectedSections:()=>[{id:'main',snapshot:state}],decimal:n=>n.toFixed(2),columnDialog:(title,render,apply)=>{save=apply;render(form,()=>{})},scheduleWorkspaceSave(){},paintReport(){}};
 new Function(...Object.keys(context),code.slice(code.indexOf('function reviewCompetency('),code.indexOf('function planColumn('))+';reviewCompetency('+index+')')(...Object.values(context));
 const flat=n=>[n,...(n.children||[]).flatMap(flat)];
 return {save,all:()=>flat(form),text:()=>flat(form).map(x=>x.textContent).join(' ')};
}
test('Review shows weighted individual evidence and rolls, isolates draft and respects excluded items',()=>{
 const s=setup([1,3,1,1]),before=JSON.stringify(s.analysis),ui=review(s,0);
 assert.match(ui.text(),/Synthetic 2 002 Demo 1 \/ 4 25.00% Below/);
 const choice=ui.all().filter(x=>x.tag==='select')[1];choice.value='exclude';choice.onchange();
 assert.match(ui.text(),/Synthetic 2 002 Demo 1 \/ 1 100.00% Met/);
 const pick=ui.all().find(x=>x.tag==='input');pick.checked=true;pick.onchange();
 assert.deepEqual(s.reportSettings,{});ui.save();
 assert.equal(s.reportSettings.strategy.entries['lc:s1'].include,true);
 assert.equal(s.reportSettings.strategy.reviews[2].decision,'exclude');
 assert.equal(JSON.stringify(s.analysis),before);
});
test('Counts-only review does not infer learner identities',()=>{
 const ui=review(setup([1,1,1,1],true),1);
 assert.match(ui.text(),/Individual responses are required/);assert.doesNotMatch(ui.text(),/Synthetic/);
});
test('Negative discrimination is withheld until confirmed without changing original scores',()=>{
 const s=setup();s.analysis.perItem[0].d=-.2;
 const ui=review(s,0);
 assert.match(ui.text(),/Negative discrimination/);
 assert.match(ui.text(),/1 of 2 items/);
 const choice=ui.all().find(x=>x.tag==='select');
 choice.value='valid';choice.onchange();
 assert.match(ui.text(),/2 of 2 items/);
 assert.equal(report(s).rows[1].at(-2),75);
});
