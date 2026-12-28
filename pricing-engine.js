/* Feasterville planning calculations. No API calls or POS writes. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FeastervillePricing=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const finite=(x)=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x));
const num=x=>finite(x)?Number(x):null;
const nonneg=x=>finite(x)&&Number(x)>=0;
const positive=x=>finite(x)&&Number(x)>0;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const channel=p=>/^UBER EATS/i.test(p.category||'')||/^UBE-/i.test(p.code||'')?'Uber Eats':/^MR D/i.test(p.category||'')||/^MRD-/i.test(p.code||'')?'Mr D':'Walk-in';
const kotaCats=new Set(['REGULAR KOTA','RIB PATTY KOTA','CHICKEN KOTA','RIB WRAP KOTA']);
const isRetail=p=>['ICE CREAM','SOFT DRINKS','SNACKS'].includes(p.category);
const typeOf=(p,code)=>/^(BOX-|CTN-|PKG-)/.test(code)?'Packaging':isRetail(p)?'Retail':'Food';
const rates=['margin','transport','waste','walkFee','uberFee','mrdFee'];
const fixed=['rent','staff','owner','electricity','cylinders','exchanges','exchangePrice','refillPrice','refills','oilDrums','oilPrice','maintenance','other','fixedBank'];
const portion=['potato','polony','atchar','lettuce','margarine','sauce'];
const isoDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
function observedDays(plan){if(!isoDate(plan.historyStart)||!isoDate(plan.historyEnd))return null;return (Date.parse(plan.historyEnd)-Date.parse(plan.historyStart))/86400000+1;}
function validate(plan){
 const errors=[];
 if(!plan||typeof plan!=='object')return ['Planning settings missing'];
 for(const key of [...fixed,...portion,'extraPackaging','margarineFallback','lettuceHeadFallback','sauceFallback'])if(!nonneg(plan[key]))errors.push(key+' must be non-negative');
 for(const key of ['cylinders','exchanges','refills','oilDrums'])if(!Number.isInteger(num(plan[key])))errors.push(key+' must be a whole number');
 if(num(plan.refills)>num(plan.cylinders)*num(plan.exchanges))errors.push('Refills cannot exceed total gas cycles');
 for(const key of rates)if(!nonneg(plan[key])||num(plan[key])>=100)errors.push(key+' must be from 0 to below 100');
 if(!positive(plan.days)||num(plan.days)>31||!Number.isInteger(num(plan.days)))errors.push('Trading days must be 1–31');
 if(!finite(plan.growth)||num(plan.growth)<-100)errors.push('Volume growth must be at least -100%');
 if(!positive(plan.roundTo))errors.push('Price rounding must be positive');
 if(!positive(plan.lettuceWeight))errors.push('Lettuce head weight must be positive');
 if(!['retained','gross'].includes(plan.marginBasis))errors.push('Choose margin basis');
 if(!(observedDays(plan)>=1&&observedDays(plan)<=366))errors.push('Choose a valid historical sales period of at most 366 days');
 if(nonneg(plan.margin)&&nonneg(plan.walkFee)&&num(plan.margin)+num(plan.walkFee)>=100)errors.push('Walk-in fee plus margin must be below 100%');
 if(plan.marginBasis==='gross'&&rates.slice(4).some(k=>num(plan[k])+num(plan.margin)>=100))errors.push('Online fee plus gross margin must be below 100%');
 return errors;
}
function budget(plan){
 if(validate(plan).length)return null;
 const n=k=>Number(plan[k]);
 const cycles=n('cylinders')*n('exchanges'),gas=(cycles-n('refills'))*n('exchangePrice')+n('refills')*n('refillPrice');
 const oil=n('oilDrums')*n('oilPrice'),transport=(oil+n('maintenance'))*n('transport')/100;
 const total=n('rent')+n('staff')+n('owner')+n('electricity')+gas+oil+n('maintenance')+transport+n('other')+n('fixedBank');
 return {gas,oil,transport,total};
}
function ingredientCosts(inputs,plan){
 const map=new Map();
 for(const row of inputs||[]){
  const o=plan.ingredientOverrides?.[row.code]||{};
  let source,cost;
  if(positive(row.receipt_cost)){cost=num(row.receipt_cost);source='Stock receipt '+(row.receipt_date||'');}
  else if(nonneg(o.packCost)&&positive(o.packQty)){cost=num(o.packCost)/num(o.packQty);source='Manager fallback estimate';}
  else if(positive(row.preferred)){cost=num(row.preferred);source='POS preferred cost — verify';}
  else if(row.code==='MARG-001'&&nonneg(plan.margarineFallback)){cost=num(plan.margarineFallback);source='Provisional margarine estimate';}
  else {cost=null;source='Missing cost';}
  const y=own(o,'yield')?num(o.yield):100;
  if(!positive(y)||y>100){cost=null;source='Invalid usable yield';}
  else if(cost!==null)cost=cost/(y/100);
  let warning='';
  if(row.last_receipt_id&&String(row.last_receipt_id)!==String(row.receipt_id||''))warning='Latest receipt has missing cost or different unit; using latest valid same-unit cost/fallback.';
  if(row.code==='BRD-02')warning+=(warning?' ':'')+'Workbook assumes cost per roll; POS unit must be verified.';
  if(row.active===false)warning+=(warning?' ':'')+'POS input is inactive.';
  map.set(row.code,{...row,unit:row.code==='BRD-02'?'EA':row.unit,cost,source,warning,yield:y,rawUnit:row.unit});
 }
 const le=map.get('RAW-017'),lt=positive(plan.lettuceWeight)?num(plan.lettuceWeight):null;
 const sauce=map.get('SAU-TOM5');
 const synthetic=(code,name,unit,cost,source,warning)=>{const o=plan.ingredientOverrides?.[code]||{};let y=own(o,'yield')?num(o.yield):100;if(!positive(y)||y>100)cost=null;else if(cost!==null)cost=cost/(y/100);map.set(code,{code,name,unit,cost,source,warning,yield:y,active:true});};
 synthetic('STD-LETTUCE','Lettuce (weight basis)','KG',lt&&nonneg(le?.cost??plan.lettuceHeadFallback)?Number(le?.cost??plan.lettuceHeadFallback)/lt:null,le?.cost!==null&&le?.cost!==undefined?le.source+' / head weight':'Provisional head cost','Assumed head weight; weigh actual. '+(le?.warning||''));
 synthetic('STD-SAUCE','Sauces (combined)','L',sauce?.cost??num(plan.sauceFallback),sauce?.cost!==null&&sauce?.cost!==undefined?sauce.source:'Provisional sauce rate','Tomato sauce is a proxy for sauce mix. '+(sauce?.warning||''));
 return map;
}
function standardRecipe(p,plan){
 const recipe=Array.isArray(p.recipe)?p.recipe:[];
 const standard=channel(p)==='Walk-in'&&kotaCats.has(p.category);
 const rows=recipe.map(r=>{const code=r.inputCode??r.code;let qty=num(r.qty),note='Live POS recipe';if(standard&&code==='RAW-001'){qty=num(plan.potato);note='Standard Kota potato portion';}if(standard&&['RAW-002','RAW-003','RAW-015'].includes(code)){qty=num(plan.polony);note='Standard polony/special portion';}return {code,qty,type:typeOf(p,code),note};});
 if(standard){
  for(const [code,key] of [['RAW-019','atchar'],['STD-LETTUCE','lettuce'],['MARG-001','margarine'],['STD-SAUCE','sauce']]){
   if(!rows.some(r=>r.code===code||(code==='STD-LETTUCE'&&r.code==='RAW-017')))rows.push({code,qty:num(plan[key]),type:'Food',note:'Standard allowance'});
  }
  if(!rows.some(r=>r.code==='PKG-KOTA-01'||/^(BOX-|CTN-)/.test(r.code)))rows.push({code:'PKG-KOTA-01',qty:1,type:'Packaging',note:'Kota plastic allowance'});
 }
 return rows;
}
function recipeFor(p,plan){return own(plan.recipeOverrides,p.code)?(Array.isArray(plan.recipeOverrides[p.code])?plan.recipeOverrides[p.code].map(x=>({...x,note:'Management planning override'})):[]):standardRecipe(p,plan);}
function recipeCost(p,plan,ingredients){
 const rows=recipeFor(p,plan),issues=[],warnings=[],detail=[];
 let cost=0,food=0;
 if(!rows.length){
  if(positive(p.direct_cost)&&!own(plan.recipeOverrides,p.code)){
   return {cost:num(p.direct_cost),food:isRetail(p)?0:num(p.direct_cost),rows:[],issues:[],warnings:['Direct product cost; verify date and basis.']};
  }
  return {cost:null,food:null,rows:[],issues:['No recipe / direct cost'],warnings:[]};
 }
 const seen=new Set();
 for(const r of rows){
  const i=ingredients.get(r.code),qty=num(r.qty),unitCost=i?.cost??null;
  if(seen.has(r.code))issues.push('Duplicate input '+r.code);seen.add(r.code);
  let line=null;
  if(!r.code||!nonneg(qty)||!['Food','Packaging','Retail'].includes(r.type))issues.push('Check input or portion: '+(r.code||'blank'));
  else if(qty===0)line=0;
  else if(!i||unitCost===null||!nonneg(unitCost))issues.push('Missing cost: '+r.code);
  else {line=qty*unitCost;cost+=line;if(r.type==='Food')food+=line;if(i.warning||!String(i.source).startsWith('Stock receipt'))warnings.push(i.name+': '+[i.source,i.warning].filter(Boolean).join(' — '));}
  detail.push({...r,unit:i?.unit||'?',name:i?.name||r.code,unitCost,line,source:i?.source||'Missing input'});
 }
 return {cost:issues.length?null:cost,food:issues.length?null:food,rows:detail,issues,warnings};
}
function fee(plan,ch){return num(ch==='Walk-in'?plan.walkFee:ch==='Uber Eats'?plan.uberFee:plan.mrdFee)/100;}
function calculation({recipeCost:rc,food,extra,overhead,plan,ch}){
 if([rc,food,extra,overhead].some(n=>!nonneg(n))||validate(plan).length)return {recommended:null};
 const waste=food*Number(plan.waste)/100,transport=(rc+waste)*Number(plan.transport)/100,direct=rc+waste+transport+extra,full=direct+overhead,f=fee(plan,ch),m=Number(plan.margin)/100,den=ch!=='Walk-in'&&plan.marginBasis==='retained'?(1-f)*(1-m):1-f-m;
 if(!(den>0)||!positive(plan.roundTo)||!positive(full))return {recommended:null,waste,transport,direct,full,overhead,fee:f};
 const inc=Number(plan.roundTo),recommended=Math.ceil(full/den/inc-1e-10)*inc;
 const profit=recommended*(1-f)-full;
 return {recommended,waste,transport,direct,full,overhead,fee:f,profit,margin:profit/recommended,retainedMargin:profit/(recommended*(1-f))};
}
function calculate(snapshot,plan){
 const errors=validate(plan),bud=budget(plan),ingredients=ingredientCosts(snapshot.inputs,plan);
 const products=(snapshot.products||[]).map(p=>{
  const ch=channel(p),actual=num(snapshot.sales?.[p.code]??0),current=num(p.price);
  const q=own(plan.forecastOverrides,p.code)?num(plan.forecastOverrides[p.code]):actual*Number(plan.days)/observedDays(plan)*(1+Number(plan.growth)/100);
  const forecast=nonneg(q)?q:null;
  return {...p,ch,current,actual,forecast,turnover:forecast!==null&&nonneg(current)?forecast*current:null};
 });
 const turnover=products.reduce((n,p)=>n+(p.turnover??0),0);
 const rate=bud&&turnover>0&&!products.some(p=>p.turnover===null)?bud.total/turnover:null;
 const rows=products.map(p=>{
  const rc=recipeCost(p,plan,ingredients),extra=own(plan.packagingOverrides,p.code)?num(plan.packagingOverrides[p.code]):p.ch==='Walk-in'||/ADD ON/i.test(p.category||'')?0:num(plan.extraPackaging);
  const overhead=rate!==null&&nonneg(p.current)?p.current*rate:null;
  const price=calculation({recipeCost:rc.cost,food:rc.food,extra,overhead,plan,ch:p.ch});
  const currentMargin=positive(p.current)&&nonneg(price.full)?(p.current*(1-price.fee)-price.full)/p.current:null;
  const currentRetained= currentMargin!==null?currentMargin/(1-price.fee):null;
  const review=rc.issues.length?'Check inputs':price.recommended===null?'Check budget / inputs':p.ch!=='Walk-in'?'Review online recipe':'Estimate — verify';
  return {...p,...price,rc,extra,overhead,currentMargin,currentRetained,review,prior:plan.priorPrices?.[p.code]??null,allocated:overhead!==null&&p.forecast!==null?overhead*p.forecast:null};
 });
 const allocated=rows.reduce((n,p)=>n+(p.allocated??0),0);
 return {rows,budget:bud,turnover,rate,allocated,ingredients,errors};
}
function quote(rows,plan,rate,ch,benchmark,pack){
 if(!Array.isArray(rows)||!rows.length||!nonneg(rate)||!positive(benchmark))return {recommended:null};
 let rc=0,food=0;
 for(const r of rows){
  if(!nonneg(r.packCost)||!positive(r.packQty)||!nonneg(r.qty)||!positive(r.yield)||num(r.yield)>100||!['Food','Packaging','Retail'].includes(r.type))return {recommended:null};
  const line=num(r.packCost)/(num(r.packQty)*num(r.yield)/100)*num(r.qty);rc+=line;if(r.type==='Food')food+=line;
 }
 return calculation({recipeCost:rc,food,extra:pack,overhead:Number(benchmark)*rate,plan,ch});
}
return {validate,budget,observedDays,ingredientCosts,standardRecipe,recipeFor,recipeCost,calculation,calculate,quote,channel,num,nonneg,positive};
});
