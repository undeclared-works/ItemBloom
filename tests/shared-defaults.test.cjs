'use strict';
const s=require('../shared-defaults.js');let scenarios=0,checks=0;
function eq(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify(a)+' != '+JSON.stringify(b));checks++;}
function ok(x){if(!x)throw Error('Assertion failed');checks++;}
function test(name,fn){fn();scenarios++;console.log('PASS '+name);}
const base={region:'Region II',school:'Default school',sy:'2026-2027',preparedName:'UU UUU',preparedRole:'Teacher',recommendedLabel:'Recommending approval:'};
test('Legacy settings migrate with explicit values and preserve TOS preferences',()=>{
 const prefs={theme:'dark',dist:[40,20,20,10,5,5],header:{school:'Old TOS School',preparedName:'Old Teacher'}},legacy={school:'Shared School',teacher:'New Teacher',recommendedBy:'Recommender',recommendedRole:'Head Teacher III',threshold:72,groupPercent:27};
 const next=s.merge(prefs,legacy,base,{});eq(next.header.school,'Shared School');eq(next.header.preparedName,'New Teacher');eq(next.header.recommendedName,'Recommender');eq(next.header.recommendedRole,'Head Teacher III');eq(next.analysisDefaults.threshold,72);eq(next.theme,'dark');eq(next.dist,undefined);eq(next.tosDefaults.bloomDistribution,[40,20,20,10,5,5]);eq(next.sharedReportVersion,1);eq(prefs.header.school,'Old TOS School');
 eq(s.read(next,{...legacy,school:'Stale'},base).school,'Shared School');eq(s.headerFor(next,legacy,base).sy,'2026-2027');
});
test('Both modules receive shared school identity, custom logo and signatories',()=>{
 const next=s.merge({}, {}, base,{school:'Test School',teacher:'Prepared Person',recommendedBy:'Recommending Person',schoolYear:'2027-2028',logoData:s.defaultLogo,includeNotes:false,orientation:'landscape',threshold:75});
 const ia=s.read(next,{},base),tos=s.headerFor(next,{},base);eq(ia.school,tos.school);eq(ia.teacher,tos.preparedName);eq(ia.recommendedBy,tos.recommendedName);eq(ia.schoolYear,tos.sy);eq(ia.logoData,next.logoData);eq(ia.threshold,75);eq(tos.threshold,undefined);
});
test('Explicit blank signatory and logo reset, invalid values rejected',()=>{
 const first=s.merge({}, {},base,{teacher:'Teacher',logoData:s.defaultLogo});const second=s.merge(first,{},base,{teacher:'',logoData:''});eq(second.header.preparedName,'');eq(second.logoData,null);eq(s.read(second,{},base).logoData,'');
 for(const bad of [{logoData:'https://example.com/x.png'},{threshold:101},{groupPercent:0},{includeNotes:'true'},{orientation:'invalid'}]){let rejected=false;try{s.merge(second,{},base,bad)}catch{rejected=true;}ok(rejected);}
});
test('Bundled original PNG requires no fetch',()=>{ok(s.validLogo(s.defaultLogo));ok(s.defaultLogo.startsWith('data:image/png;base64,iVBORw0KGgo'));ok(s.defaultLogo.length>19000);});
test('New TOS defaults disregard last encoded Bloom quotas; placement alone is remembered',()=>{
 const previous={dist:[10,10,20,20,20,20],theme:'sage',header:{school:'Shared school'}};
 eq(s.read(previous,{},base).bloomDistribution,[40,20,20,10,5,5]);
 const settings=s.merge(previous,{},base,{bloomDistribution:[30,30,10,10,10,10],numbering:'vertical'});
 const edited=s.placementPreference(settings,'horizontal');eq(s.read(edited,{},base).bloomDistribution,[30,30,10,10,10,10]);eq(s.read(edited,{},base).numbering,'horizontal');eq(s.read(settings,{},base).numbering,'vertical');
 eq(edited.theme,'sage');eq(edited.header.school,'Shared school');
 let rejected=false;try{s.merge(settings,{},base,{bloomDistribution:[30,30,10,10,10,9]})}catch{rejected=true;}ok(rejected);
});
test('Explicit statistical preset persisted; invalid custom profile rejected',()=>{
 const custom={preset:'custom',cutoffs:{difficulty:[10,25,76,91],discrimination:[.11,.2,.3,.4],mastery:[35,50,75,90],proficiency:[75,80,85,90]}};
 eq(s.read({}, {},base).statisticalProfile,{preset:'isabela-bea'});const next=s.merge({}, {},base,{statisticalProfile:custom});eq(s.read(next,{},base).statisticalProfile,custom);let rejected=false;try{s.merge(next,{},base,{statisticalProfile:{preset:'custom',cutoffs:{}}})}catch{rejected=true;}ok(rejected);
});
test('Default rationale and proposed framework are documented independently of active computation',()=>{const profiles=require('../item-analysis/statistical-profile.js');eq(profiles.normalize(),{preset:'isabela-bea'});eq(profiles.recommendedFramework.length,7);ok(profiles.recommendedFramework.every(x=>x.title&&x.basis&&x.why&&x.limitation&&x.source&&Array.isArray(x.links)));ok(profiles.recommendedFramework.some(x=>x.limitation.includes('not an exact reproduction')));ok(profiles.info.proficiency.links.some(x=>x[1].includes('dp2025.25')));ok(Object.values(profiles.info).every(x=>x.rationale));});
test('Repeat table headings is opt-in and saved as Boolean',()=>{eq(s.read({}, {},base).repeatTableHeadings,false);const on=s.merge({}, {},base,{repeatTableHeadings:true});eq(s.read(on,{},base).repeatTableHeadings,true);const off=s.merge(on,{},base,{repeatTableHeadings:false});eq(s.read(off,{},base).repeatTableHeadings,false);let rejected=false;try{s.merge(on,{},base,{repeatTableHeadings:'true'})}catch{rejected=true;}ok(rejected);});
test('Legacy competency comparison is opt-in and saved',()=>{eq(s.read({}, {},base).legacyCompetencyComparison,false);const on=s.merge({}, {},base,{legacyCompetencyComparison:true});eq(s.read(on,{},base).legacyCompetencyComparison,true);const off=s.merge(on,{},base,{legacyCompetencyComparison:false});eq(s.read(off,{},base).legacyCompetencyComparison,false);let rejected=false;try{s.merge(on,{},base,{legacyCompetencyComparison:'true'})}catch{rejected=true;}ok(rejected);});
console.log('Shared defaults acceptance: '+scenarios+' scenarios, '+checks+' assertions passed.');
