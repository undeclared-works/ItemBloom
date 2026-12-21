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
 for(const key of ['learnerBand','proficiency','proficiencyCounts']){delete a[key];delete b[key]}
 assert.deepEqual(a,b);
});
test('New records default to GADGET, older profiles retain prior bands',()=>{
 assert.equal(defaults.read({},{}).learnerScale,'gadget');
 assert.equal(defaults.read(defaults.merge({},{},{},{learnerScale:'bea'}),{}).learnerScale,'bea');
 assert.deepEqual(score().proficiency,score('bea').proficiency);
 assert.equal(parser.learnerBands('profile',{preset:'legacy-v1'}).labels[0],'Below Basic');
 const a=score('gadget');
 const html=reports.html(reports.build(a,{data:{itemCount:200},reportSettings:{}},{},['performance']));
 assert.match(html,/GADGET 2022/);assert.match(html,/Beginning \(0–&lt;75%\)/);
});
