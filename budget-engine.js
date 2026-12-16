/* Budget and wealth engine: pure and deterministic (no DOM, no Date, no randomness).
   Loaded as window.BudgetEngine in the browser and via require() in Node tests. */
(function(root,f){typeof module=='object'&&module.exports?module.exports=f():root.BudgetEngine=f()})(this,function(){
'use strict';

// Average annual investment return (%) for each risk profile, per scenario.
const RISK={conservative:{happy:4,worst:1,moon:7},balanced:{happy:6,worst:-1,moon:10},growth:{happy:8,worst:-4,moon:12}};
// Simulate 50 years so long-range net worth milestones (up to the moonshot target) can be found.
const MAX_MONTHS=600,EPS=0.005,SCEN=['happy','worst','moon'];

const SCENARIO={
  happy:{salaryGrowth:3,inflation:2.5,overrun:0,overrunOn:'wants',investReturn:null,cashReturn:3,dropMonths:0,dropPct:0,dropStart:4,shocksPerYear:0,shockSize:1,borrowRate:18},
  worst:{salaryGrowth:3,inflation:3.5,overrun:15,overrunOn:'wants',investReturn:null,cashReturn:1.5,dropMonths:3,dropPct:25,dropStart:4,shocksPerYear:1,shockSize:1,borrowRate:18},
  // Moonshot: fast career or business growth with every raise invested and no setbacks.
  moon:{salaryGrowth:10,inflation:2.5,overrun:0,overrunOn:'wants',investReturn:null,cashReturn:4,dropMonths:0,dropPct:0,dropStart:4,shocksPerYear:0,shockSize:1,borrowRate:18}
};

function defaults(){return{
  salary:null,essentials:null,needsPct:50,savePct:20,savings:0,debt:{balance:0,apr:0},
  currency:'PHP',horizons:[1,3],risk:'balanced',efMonths:6,highInterest:7,
  goals:[{name:'Car deposit',kind:'car',price:null,depositPct:20,target:null,targetMonth:null}],moonTarget:1e9,
  assumptions:{happy:{...SCENARIO.happy},worst:{...SCENARIO.worst},moon:{...SCENARIO.moon}}
}}

const num=v=>v===''||v==null?null:Number(v);
const fin=v=>typeof v=='number'&&isFinite(v);

// Validates raw input and returns {ok, errors, value} with defaults filled in.
function validate(raw){
  const d=defaults(),e={},x={...d,...raw},v={};
  const S=num(x.salary);
  if(!fin(S)||S<=0)e.salary='Enter your net monthly salary (more than 0).';else if(S>1e9)e.salary='That salary is too large.';
  v.salary=S;
  const E=num(x.essentials);
  if(E!=null&&(!fin(E)||E<0))e.essentials='Essentials must be 0 or more.';
  v.essentials=E;
  const pct=(k,lo,hi)=>{const n=num(x[k]);if(!fin(n)||n<lo||n>hi){e[k]=`Must be between ${lo} and ${hi}.`;return d[k]}return n};
  v.needsPct=pct('needsPct',0,100);v.savePct=pct('savePct',0,100);
  if(E==null&&v.needsPct+v.savePct>100)e.savePct='Needs and savings add up to more than 100%.';
  v.efMonths=pct('efMonths',1,24);v.highInterest=pct('highInterest',0,100);
  const sv=num(x.savings);if(sv!=null&&(!fin(sv)||sv<0))e.savings='Savings must be 0 or more.';v.savings=sv||0;
  const db=x.debt||{},bal=num(db.balance),apr=num(db.apr);
  if(bal!=null&&(!fin(bal)||bal<0))e.debtBalance='Debt must be 0 or more.';
  if(apr!=null&&(!fin(apr)||apr<0||apr>100))e.debtApr='Rate must be 0 to 100%.';
  v.debt={balance:bal||0,apr:apr||0};
  v.currency=typeof x.currency=='string'&&/^[A-Z]{3}$/.test(x.currency)?x.currency:d.currency;
  v.risk=RISK[x.risk]?x.risk:d.risk;
  const hz=[...new Set((Array.isArray(x.horizons)?x.horizons:[]).map(Number))].filter(n=>Number.isInteger(n)&&n>=1&&n<=30).sort((a,b)=>a-b);
  if(!hz.length)e.horizons='Add at least one horizon from 1 to 30 years.';
  v.horizons=hz.length?hz:d.horizons;
  v.goals=[];
  (Array.isArray(x.goals)?x.goals:[]).forEach((g,i)=>{
    const name=String(g.name||'').trim()||`Goal ${i+1}`;let t;
    if(g.kind=='car'){
      const p=num(g.price),dp=num(g.depositPct);
      if(p!=null&&(!fin(p)||p<=0)){e['goal'+i]='Car price must be more than 0.';return}
      if(dp==null||!fin(dp)||dp<=0||dp>100){e['goal'+i]='Deposit must be 1 to 100%.';return}
      // Blank car price defaults to about 8 months of salary, rounded to the nearest 1,000.
      const price=p||(fin(S)&&S>0?Math.max(1000,Math.round(S*8/1000)*1000):0);
      t=price*dp/100;v.goals.push({idx:i,name,kind:'car',price,depositPct:dp,target:t,targetMonth:tm(g.targetMonth)});
    }else{
      t=num(g.target);
      if(!fin(t)||t<=0){e['goal'+i]='Target must be more than 0.';return}
      v.goals.push({idx:i,name,kind:'goal',target:t,targetMonth:tm(g.targetMonth)});
    }
  });
  const mt=num(x.moonTarget);
  if(mt==null)v.moonTarget=d.moonTarget;else if(!fin(mt)||mt<=0||mt>1e15){e.moonTarget='Target must be more than 0.';v.moonTarget=d.moonTarget}else v.moonTarget=mt;
  v.assumptions={};
  for(const s of SCEN){
    const a={...SCENARIO[s],...((x.assumptions||{})[s]||{})},o={};
    for(const k in SCENARIO[s]){
      if(k=='investReturn'&&(a[k]===''||a[k]==null)){o[k]=null;continue}
      if(k=='overrunOn'){o[k]=a[k]=='all'?'all':'wants';continue}
      const n=Number(a[k]),lo={dropPct:0,overrun:0,dropMonths:0,shocksPerYear:0,shockSize:0,borrowRate:0,dropStart:1}[k]??-50,
        hi={dropPct:100,dropMonths:120,shocksPerYear:12,shockSize:12,dropStart:360}[k]??100;
      if(!fin(n)||n<lo||n>hi){e[s+'.'+k]=`Must be between ${lo} and ${hi}.`;o[k]=SCENARIO[s][k]}else o[k]=n;
    }
    v.assumptions[s]=o;
  }
  return{ok:!Object.keys(e).length,errors:e,value:v};
  function tm(m){const n=num(m);return fin(n)&&n>=1?Math.round(n):null}
}

// Splits salary into needs, wants and savings. Given essentials override the needs percentage.
function budget(v){
  const S=v.salary;let needs,save,wants;
  if(v.essentials!=null){
    needs=v.essentials;
    save=Math.min(S*v.savePct/100,Math.max(0,S-needs));
    wants=Math.max(0,S-needs-save);
  }else{needs=S*v.needsPct/100;save=S*v.savePct/100;wants=Math.max(0,S-needs-save)}
  return{salary:S,needs,wants,save,deficit:Math.max(0,needs-S),essentials:needs,
    pct:{needs:needs/S*100,wants:wants/S*100,save:save/S*100}};
}

/* Month-by-month simulation for one scenario.
   Each month m (1-based), with year index y = floor((m-1)/12):
     income   = salary × (1 + salaryGrowth)^y × (1 − dropPct, during the income drop)
     spending = (needs + wants) × (1 + inflation)^y, plus overrun% on wants (or on all spending), plus any shock
     surplus  = income − spending  (raises go to savings; spending only rises with inflation)
   Balances compound monthly before the month's cash flow:
     B_m = B_(m−1) × (1 + r/12)   (r = annual rate for cash, investments or debt)
   A positive surplus flows down the priority waterfall:
     1 starter emergency fund (1 month of essentials) → 2 high-interest debt (highest rate first)
     → 3 full emergency fund (efMonths of essentials) → low-interest debt → 4 goals in order → 5 investing.
   A negative surplus is drawn from the emergency fund, then goals (last first), then investments,
   then borrowed on a shortfall credit line at borrowRate. Goal money stays saved (affordable, not spent). */
function simulate(v,b,s,months){
  months=months||MAX_MONTHS;
  const a=v.assumptions[s],r=(a.investReturn!=null?a.investReturn:RISK[v.risk][s])/100;
  const cash=a.cashReturn/100,hi=v.highInterest;
  const debts=[{key:'debt',name:'Debt',bal:v.debt.balance,apr:v.debt.apr,had:v.debt.balance>EPS},
    {key:'credit',name:'Shortfall credit',bal:0,apr:a.borrowRate,had:false}];
  const goals=v.goals.map((g,i)=>({key:'goal'+(g.idx??i),idx:g.idx??i,name:g.name,target:g.target,targetMonth:g.targetMonth,bal:0,done:null}));
  let ef=0,inv=0,invIn=0,saved=0,starter=b.essentials,full=b.essentials*v.efMonths;
  const hit={},rows=[],shockAt=new Set();
  for(let k=0;k<a.shocksPerYear;k++)shockAt.add(Math.round(12*(k+1)/a.shocksPerYear));
  const mark=(key,m,info)=>{if(!(key in hit))hit[key]={month:m,...info}};
  const take=(st,need)=>{const t=Math.min(st.x,Math.max(0,need));st.x-=t;return t};

  function allocate(x,out){
    const st={x},high=debts.filter(d=>d.apr>=hi).sort((p,q)=>q.apr-p.apr),low=debts.filter(d=>d.apr<hi).sort((p,q)=>q.apr-p.apr);
    let t=take(st,starter-ef);ef+=t;out.ef+=t;
    for(const d of high){t=take(st,d.bal);d.bal-=t;out.debt+=t}
    t=take(st,full-ef);ef+=t;out.ef+=t;
    for(const d of low){t=take(st,d.bal);d.bal-=t;out.debt+=t}
    for(const g of goals){t=take(st,g.target-g.bal);g.bal+=t;out.goals+=t}
    inv+=st.x;invIn+=st.x;out.invest+=st.x;
  }
  function withdraw(x,out){
    let t=Math.min(x,ef);ef-=t;x-=t;out.ef-=t;
    for(let i=goals.length-1;i>=0&&x>EPS;i--){t=Math.min(x,goals[i].bal);goals[i].bal-=t;x-=t;out.goals-=t}
    t=Math.min(x,Math.max(0,inv));inv-=t;invIn-=t;x-=t;out.invest-=t;
    if(x>EPS){debts[1].bal+=x;debts[1].had=true;out.debt-=x}
  }
  function check(m){
    if(ef>=starter-EPS)mark('starter',m,{label:'Starter emergency fund ready'});
    if(ef>=full-EPS)mark('ef',m,{label:'Emergency fund complete'});
    for(const d of debts)if(d.had&&d.bal<=EPS&&!(d.key in hit))mark(d.key,m,{label:d.name+' paid off'});
    for(const g of goals)if(g.done==null&&g.bal>=g.target-EPS){g.done=m;mark(g.key,m,{label:g.name+' affordable with emergency fund intact',goal:g.name})}
    const nw=ef+goals.reduce((s,g)=>s+g.bal,0)+inv-debts.reduce((s,d)=>s+d.bal,0);
    if(nw>=b.salary*12)mark('nw1',m,{label:'Net worth reaches 1 year of salary'});
    return nw;
  }
  const start={ef:0,debt:0,goals:0,invest:0};
  if(v.savings>0)allocate(v.savings,start);
  check(0);
  rows.push(row(0,0,0,0,start));
  for(let m=1;m<=months;m++){
    const y=Math.floor((m-1)/12),moy=(m-1)%12+1;
    ef*=1+cash/12;for(const g of goals)g.bal*=1+cash/12;
    inv*=1+r/12;for(const d of debts)d.bal*=1+d.apr/100/12;
    const drop=m>=a.dropStart&&m<a.dropStart+a.dropMonths?a.dropPct/100:0;
    const income=b.salary*Math.pow(1+a.salaryGrowth/100,y)*(1-drop);
    const infl=Math.pow(1+a.inflation/100,y);
    const ov=a.overrun/100,needsM=b.needs*infl*(a.overrunOn=='all'?1+ov:1),wantsM=b.wants*infl*(1+ov);
    starter=needsM;full=starter*v.efMonths;
    const shock=shockAt.has(moy)?b.essentials*infl*a.shockSize:0;
    const spend=needsM+wantsM+shock;
    const surplus=income-spend,out={ef:0,debt:0,goals:0,invest:0};
    saved+=surplus;
    surplus>=0?allocate(surplus,out):withdraw(-surplus,out);
    check(m);
    if(out.invest>EPS)mark('invest',m,{label:goals.length?'All goals funded: surplus redirects to investing':'Surplus redirects to investing'});
    rows.push(row(m,income,spend,surplus,out,shock,drop>0));
  }
  return{rows,milestones:Object.entries(hit).map(([key,o])=>({key,...o})).sort((p,q)=>p.month-q.month),
    goals:goals.map(g=>({idx:g.idx,key:g.key,name:g.name,target:g.target,targetMonth:g.targetMonth,month:g.done,
      late:g.done!=null&&g.targetMonth!=null&&g.done>g.targetMonth?g.done-g.targetMonth:0})),investReturn:r*100};

  function row(m,income,spend,surplus,out,shock,drop){
    const gs=goals.reduce((s,g)=>s+g.bal,0),dt=debts.reduce((s,d)=>s+d.bal,0);
    return{month:m,income,spend,surplus,shock:shock||0,drop:!!drop,out,ef,efTarget:full,goals:gs,
      goalsDone:goals.filter(g=>g.done!=null&&g.done<=m).map(g=>g.name),
      invest:inv,investIn:invIn,debt:dt,saved:ef+gs+inv,netWorth:ef+gs+inv-dt,kept:saved};
  }
}

// Summary for each horizon (years): total saved, investments, net worth, emergency fund, goals.
function summarise(sim,horizons){
  return horizons.map(h=>{const r=sim.rows[Math.min(h*12,sim.rows.length-1)];
    return{years:h,month:r.month,totalSaved:r.saved,cash:r.ef+r.goals,investValue:r.invest,investIn:r.investIn,debt:r.debt,netWorth:r.netWorth,
      efPct:r.efTarget>0?Math.min(100,r.ef/r.efTarget*100):100,efFunded:r.ef>=r.efTarget-EPS,goalsAchieved:r.goalsDone}});
}

// Average monthly split of the first 12 months (happy path) for the donut chart.
function firstYearSplit(sim){
  const t={ef:0,debt:0,goals:0,invest:0};
  for(const r of sim.rows.slice(1,13))for(const k in t)t[k]+=Math.max(0,r.out[k]);
  for(const k in t)t[k]/=12;return t;
}

// Runs everything from raw input. Returns {ok:false, errors} if the input is invalid.
function plan(raw){
  const val=validate(raw);
  if(val.errors.salary)return{ok:false,errors:val.errors};
  const v=val.value,b=budget(v),months=Math.max(MAX_MONTHS,v.horizons[v.horizons.length-1]*12),out={};
  for(const s of SCEN){
    const sim=simulate(v,b,s,months);
    out[s]={...sim,summary:summarise(sim,v.horizons)};
  }
  const moon={target:v.moonTarget,
    ladder:ladder(b.salary,v.moonTarget).map(amount=>({amount,...Object.fromEntries(SCEN.map(s=>[s,reach(out[s].rows,amount)]))})),
    needed:[10,20,30,40].map(years=>({years,monthly:needed(v.moonTarget,years,out.moon.investReturn,v.savings)}))};
  const warnings=[];
  if(b.deficit>0)warnings.push('Essentials are more than your salary, so there is nothing left to save. Every month adds to a shortfall.');
  else if(b.save<=EPS)warnings.push('Your savings portion is 0. Move the savings slider up to start building wealth.');
  for(const g of out.happy.goals)if(g.month==null)warnings.push(`${g.name} is not reachable within ${months/12} years on this budget.`);
  return{ok:true,errors:val.errors,input:v,budget:b,split:firstYearSplit(out.happy),scenarios:out,moon,warnings};
}

// Net worth rungs: powers of 10 from just above a year's salary up to the target (target always last).
function ladder(salary,target){
  const out=[];for(let a=Math.pow(10,Math.max(0,Math.ceil(Math.log10(salary*12+1))));a<target&&out.length<12;a*=10)out.push(a);
  out.push(target);return out;
}
// First month net worth reaches an amount, or null if never within the simulation.
function reach(rows,amount){const r=rows.find(x=>x.netWorth>=amount);return r?r.month:null}
/* Monthly investment needed to grow starting savings PV into FV in n months at i = r/12 a month:
   FV = PV(1+i)^n + PMT × ((1+i)^n − 1) / i   →   PMT = (FV − PV(1+i)^n) × i / ((1+i)^n − 1) */
function needed(fv,years,ratePct,pv){
  const n=years*12,i=ratePct/100/12,g=Math.pow(1+i,n);
  const p=i===0?(fv-pv)/n:(fv-pv*g)*i/(g-1);return Math.max(0,p);
}

return{RISK,SCENARIO,SCEN,MAX_MONTHS,defaults,validate,budget,simulate,summarise,firstYearSplit,ladder,reach,needed,plan};
});
