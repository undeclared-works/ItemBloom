const test=require('node:test');
const assert=require('node:assert/strict');
require('../documents.js');
const docs=globalThis.ItemBloomDocuments;

test('display names are independent of the original import and unique after normalization',()=>{
  const entry={id:'one',documentName:'Grade 8',filename:'import.csv'};
  assert.equal(docs.nameOf(entry),'Grade 8');
  assert.equal(docs.nameOf({fileName:'Term 2.ibassessment.json'}),'Term 2');
  assert.equal(docs.validate(' Grade   8 ',[entry],'one'),'Grade 8');
  for(const name of ['grade  8',' ','../test','a'.repeat(141)])
    assert.throws(()=>docs.validate(name,[entry],'two'));
});

test('Save As remaps only the active assessment and isolates nested edits',()=>{
  const source={metadata:{id:'a',filename:'source.csv'},snapshot:{scopeIds:['a','b'],counts:[2]}};
  const copy=docs.copyOf(source,'c','New name','2026-12-20');
  copy.snapshot.counts[0]=0;
  assert.deepEqual(copy.snapshot.scopeIds,['c','b']);
  assert.equal(copy.metadata.filename,'source.csv');
  assert.equal(copy.metadata.id,'c');
  assert.deepEqual(source.snapshot,{scopeIds:['a','b'],counts:[2]});
  assert.throws(()=>docs.copyOf(source,'a','Other'));
});

test('recent, pinned, search and recoverable trash share one list',()=>{
  const rows=[
    {key:'1',type:'TOS',name:'Unit 10',meta:{updatedAt:'2026-12-01'}},
    {key:'2',type:'Item Analysis',name:'Unit 2',meta:{subject:'ICT',updatedAt:'2026-12-02'}},
    {key:'3',type:'TOS',name:'Archived',meta:{}}
  ];
  const flags={1:{pin:true},3:{trash:true,pin:true}};
  const keys=options=>docs.select(rows,{flags,...options}).map(x=>x.key);
  assert.deepEqual(keys(),['1','2']);
  assert.deepEqual(keys({filter:'Pinned'}),['1']);
  assert.deepEqual(keys({filter:'Trash'}),['3']);
  assert.deepEqual(keys({filter:'Item Analysis',query:'ict UNIT'}),['2']);
  flags[1]={opened:Date.parse('2026-12-10')};
  assert.deepEqual(keys({order:'modified'}),['2','1']);
  assert.deepEqual(keys(),['1','2']);
  flags[3].trash=false;
  assert.deepEqual(keys({filter:'TOS'}),['3','1']);
});
