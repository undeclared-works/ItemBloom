const test=require('node:test'),assert=require('node:assert/strict');
const parser=require('../item-analysis/parser.js'),defaults=require('../shared-defaults.js');
const reports=require('../item-analysis/reports.js');
function score(scale){
 const scores=[0,149,150,159,160,169,170,179,180,200];
 const data={itemCount:200,examineeCount:scores.length,invalidCells:0,learners:scores.map(score=>({answers:Array.from({length:200},(_,i)=>i<score?'A':'B')}))};
 return parser.score(data,Array(200).fill(['A']),Array(200).fill(1),75,Array(200).fill('any'),Array(200).fill(4),27,{learnerScale:scale});
}
test('GADGET uses exact individual percentages and leaves all other results intact',()=>{
 const a=score('gadget'),b=score('bea');
 assert.deepEqual(a.proficiencyCounts,{Beginning:2,Developing:2,'Approaching Proficiency':2,Proficient:2,Advanced:2});
 assert.equal(a.proficiency[1],'Beginning');
 for(const key of ['learnerBand','proficiency','proficiencyCounts','proficiencyViews','classProficiency']){delete a[key];delete b[key]}
 assert.deepEqual(a,b);
});
test('New records default to both methods, older profiles retain prior bands',()=>{
 assert.equal(defaults.read({},{}).learnerScale,'both');
 assert.equal(defaults.read(defaults.merge({},{},{},{learnerScale:'gadget'}),{}).learnerScale,'gadget');
 assert.equal(defaults.read(defaults.merge({},{},{},{learnerScale:'bea'}),{}).learnerScale,'bea');
 assert.deepEqual(score().proficiency,score('bea').proficiency);
 assert.equal(parser.learnerBands('profile',{preset:'legacy-v1'}).labels[0],'Below Basic');
 const a=score('gadget');
 const html=reports.html(reports.build(a,{data:{itemCount:200},reportSettings:{}},{},['performance']));
 assert.doesNotMatch(html,/GADGET 2022/);assert.match(html,/DepEd Order No. 31, s. 2012 and DepEd Order No. 73, s. 2012/);assert.match(html,/Beginning \(0–&lt;75%\)/);
});
test('Dual report counts each learner once per scale, including with mastery selected',()=>{
 const a=score('both'),g=score('gadget'),b=score('bea');
 assert.deepEqual(a.proficiencyViews,[g.proficiencyViews[0],b.proficiencyViews[0]]);
 assert.equal(a.passed,g.passed);
 const snapshot={data:{itemCount:200},points:Array(200).fill(1),linkedAssessment:{rows:[{id:'r',text:'Test skill'}]},competencyMap:Array(200).fill(0),reportSettings:{learnerScale:'both'}};
 const bundle=reports.build(a,snapshot,{},['performance','mastery']);
 assert.equal(bundle.reports.length,2);
 const html=reports.html(bundle);
 assert.match(html,/DepEd BEA · DepEd Order No. 024, s. 2022, Table 11/);
 assert.doesNotMatch(html,/GADGET 2022/);
 for(const v of a.proficiencyViews){
  assert.equal(Object.values(v.counts).reduce((x,y)=>x+y,0),10);
  assert.ok(html.includes('data-scale="'+v.method+'"'));
  assert.ok(html.includes('Class proficiency · '+reports.esc(v.band.shortTitle)));
 }
 assert.equal(defaults.read(defaults.merge({},{},{},{learnerScale:'both'}),{}).learnerScale,'both');
});
test('Counts only show both class results without individual classifications',()=>{
 const a=parser.scoreAggregate({entryMode:'aggregate',itemCount:1,examineeCount:10,correctCounts:[7]},null,[1],75,null,[4],27,{learnerScale:'both'});
 assert.deepEqual(a.proficiencyViews.map(v=>v.classLevel),['Beginning','Nearly Proficient']);
 assert.equal(a.proficiency,null);
 assert.ok(a.proficiencyViews.every(v=>!v.levels&&!v.counts));
});
test('Report checkboxes keep at least one method and preserve saved choices',()=>{
 const code=require('node:fs').readFileSync(require.resolve('../item-analysis/app.js'),'utf8');
 const el=(tag,attrs={})=>({tag,...attrs,children:[],setAttribute(k,v){this[k]=v},append(...nodes){for(const node of nodes)if(typeof node==='object'){this.children.push(node);node.parentNode=this}}});
 const create=new Function('el','parser',code.slice(code.indexOf('function proficiencyChecks('),code.indexOf('const reportScales='))+';return proficiencyChecks')(el,parser);
 const changes=[],ui=create('gadget',v=>changes.push(v),true);
 const [g,b]=ui.box.children.filter(n=>n.tag==='label').map(n=>n.children[0]);
 const click=x=>{x.checked=!x.checked;x.onchange()};
 assert.ok(g.checked&&!b.checked);
 click(b);assert.equal(ui.value,'both');
 click(g);click(b);assert.ok(!g.checked&&b.checked);
 click(g);click(b);assert.deepEqual(changes,['both','bea','both','gadget']);
 ui.sync('both');assert.ok(g.checked&&b.checked);
});
