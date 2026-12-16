const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../budget-engine.js');

const finiteDeep=(o,path='')=>{
  if(typeof o=='number')assert.ok(Number.isFinite(o),`non-finite number at ${path}`);
  else if(o&&typeof o=='object')for(const k in o)finiteDeep(o[k],path+'.'+k);
};
const at=(p,s,years)=>p.scenarios[s].summary.find(x=>x.years==years);
const ms=(p,s,key)=>p.scenarios[s].milestones.find(m=>m.key==key);

test('salary only produces a full 50/30/20 budget, timeline and both scenarios',()=>{
  const p=E.plan({salary:6000});
  assert.equal(p.ok,true);
  assert.deepEqual([p.budget.needs,p.budget.wants,p.budget.save],[3000,1800,1200]);
  assert.deepEqual(p.input.horizons,[1,3]);
  for(const s of ['happy','worst'])assert.equal(p.scenarios[s].summary.length,2);
  assert.ok(ms(p,'happy','starter').month<ms(p,'happy','ef').month);
  assert.ok(ms(p,'happy','ef').month<ms(p,'happy','goal0').month);
  assert.ok(ms(p,'happy','goal0').month<=ms(p,'happy','invest').month);
  assert.ok(at(p,'happy',3).netWorth>at(p,'worst',3).netWorth);
  finiteDeep(p);
});

test('is deterministic',()=>{
  const i={salary:4321,savings:900,debt:{balance:3000,apr:22},goals:[{name:'Trip',target:5000}]};
  assert.deepEqual(E.plan(i),E.plan(i));
});

test('emergency fund month matches a hand calculation at 0% cash return',()=>{
  // Needs 3000/month, 6-month fund = 18000, saving 1200/month with no growth = 15 months.
  const p=E.plan({salary:6000,goals:[],assumptions:{happy:{cashReturn:0,inflation:0,salaryGrowth:0}}});
  assert.equal(ms(p,'happy','starter').month,3);
  assert.equal(ms(p,'happy','ef').month,15);
  assert.equal(ms(p,'happy','invest').month,16);
});

test('very low salary still works and stays finite',()=>{
  const p=E.plan({salary:1});
  assert.equal(p.ok,true);
  finiteDeep(p);
  assert.ok(at(p,'happy',1).totalSaved>=0);
});

test('0% investment return grows investments by contributions only',()=>{
  const p=E.plan({salary:5000,savings:100000,goals:[],assumptions:{happy:{investReturn:0,cashReturn:0,inflation:0,salaryGrowth:0}}});
  const s=at(p,'happy',3);
  assert.ok(Math.abs(s.investValue-s.investIn)<1e-6);
  // Starting savings beyond the 6-month fund (15000) plus 1000/month for 36 months.
  assert.ok(Math.abs(s.investValue-(85000+36*1000))<1e-6);
});

test('unreachable goal reports no month and a warning',()=>{
  const p=E.plan({salary:3000,savePct:1,goals:[{name:'Island',target:1e9}]});
  assert.equal(p.scenarios.happy.goals[0].month,null);
  assert.ok(p.warnings.some(w=>w.includes('Island')));
  assert.equal(ms(p,'happy','invest'),undefined);
});

test('essentials exceeding salary gives zero savings, a warning and growing shortfall debt',()=>{
  const p=E.plan({salary:2000,essentials:2500});
  assert.equal(p.budget.save,0);
  assert.equal(p.budget.wants,0);
  assert.equal(p.budget.deficit,500);
  assert.ok(p.warnings[0].includes('more than your salary'));
  assert.ok(at(p,'happy',1).netWorth<0);
  assert.ok(at(p,'happy',3).debt>at(p,'happy',1).debt);
  finiteDeep(p);
});

test('given essentials override needs and leave the rest to wants',()=>{
  const b=E.plan({salary:5000,essentials:2000,savePct:20}).budget;
  assert.deepEqual([b.needs,b.save,b.wants],[2000,1000,2000]);
});

test('high-interest debt is paid after the starter fund and before the full fund',()=>{
  const p=E.plan({salary:6000,debt:{balance:5000,apr:20}});
  const m=k=>ms(p,'happy',k).month;
  assert.ok(m('starter')<=m('debt')&&m('debt')<m('ef'));
});

test('car goal uses price × deposit and checks the target date',()=>{
  const p=E.plan({salary:6000,goals:[{name:'Car',kind:'car',price:40000,depositPct:25,targetMonth:6}]});
  assert.equal(p.input.goals[0].target,10000);
  const g=p.scenarios.happy.goals[0];
  assert.ok(g.month>6&&g.late==g.month-6);
});

test('horizons drive the summary and are validated',()=>{
  const p=E.plan({salary:6000,horizons:[30,2,2,0,31,'x']});
  assert.deepEqual(p.input.horizons,[2,30]);
  assert.equal(at(p,'happy',30).month,360);
  assert.ok(E.validate({salary:6000,horizons:[]}).errors.horizons);
});

test('invalid inputs are rejected',()=>{
  for(const salary of [0,-5,'abc',null])assert.equal(E.plan({salary}).ok,false);
  const v=E.validate({salary:5000,essentials:-1,goals:[{name:'X',target:0}]});
  assert.ok(v.errors.essentials&&v.errors.goal0);
  assert.ok(E.validate({salary:5000,needsPct:80,savePct:30}).errors.savePct);
  assert.equal(E.validate({salary:5000,essentials:1000,needsPct:80,savePct:30}).errors.savePct,undefined);
});

test('moonshot ladder climbs in powers of 10 to the target and moonshot is fastest',()=>{
  const p=E.plan({salary:30000});
  assert.deepEqual(p.moon.ladder.map(l=>l.amount),[1e6,1e7,1e8,1e9]);
  for(const l of p.moon.ladder)if(l.happy!=null)assert.ok(l.moon<=l.happy);
  const m=p.moon.ladder.map(l=>l.moon);
  assert.ok(m.every(x=>x!=null)&&m.every((x,i)=>i==0||x>=m[i-1]));
  assert.equal(E.plan({salary:30000,moonTarget:2.5e8}).moon.ladder.at(-1).amount,2.5e8);
  assert.ok(E.validate({salary:30000,moonTarget:-1}).errors.moonTarget);
  finiteDeep(p.moon.needed);
});

test('monthly amount needed matches the future value formula',()=>{
  assert.equal(E.needed(1200,1,0,0),100);
  // 10% a year for 30 years: investing the result each month must grow to the target.
  const pmt=E.needed(1e9,30,10,0),i=0.1/12;let bal=0;
  for(let k=0;k<360;k++)bal=bal*(1+i)+pmt;
  assert.ok(Math.abs(bal-1e9)<1);
  assert.equal(E.needed(1e6,10,8,5e6),0);
});
