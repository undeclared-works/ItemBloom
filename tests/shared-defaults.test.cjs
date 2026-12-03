'use strict';
const s=require('../shared-defaults.js');let scenarios=0,checks=0;
function eq(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify(a)+' != '+JSON.stringify(b));checks++;}
function ok(x){if(!x)throw Error('Assertion failed');checks++;}
function test(name,fn){fn();scenarios++;console.log('PASS '+name);}
const base={region:'Region II',school:'Default school',sy:'2026-2027',preparedName:'UU UUU',preparedRole:'Teacher',recommendedLabel:'Recommending approval:'};
test('Legacy settings migrate with explicit values and preserve TOS preferences',()=>{
 const prefs={theme:'dark',dist:[40,20,20,10,5,5],header:{school:'Old TOS School',preparedName:'Old Teacher'}},legacy={school:'Shared School',teacher:'New Teacher',recommendedBy:'Recommender',recommendedRole:'Head Teacher III',threshold:72,groupPercent:27};
 const next=s.merge(prefs,legacy,base,{});eq(next.header.school,'Shared School');eq(next.header.preparedName,'New Teacher');eq(next.header.recommendedName,'Recommender');eq(next.header.recommendedRole,'Head Teacher III');eq(next.analysisDefaults.threshold,72);eq(next.theme,'dark');eq(next.dist,prefs.dist);eq(next.sharedReportVersion,1);eq(prefs.header.school,'Old TOS School');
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
console.log('Shared defaults acceptance: '+scenarios+' scenarios, '+checks+' assertions passed.');
