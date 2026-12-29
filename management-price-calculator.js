/* Management-only planning screen. Uses the existing POS session and RLS-protected pricing APIs. */
(()=>{'use strict';
const ROOT='https://sflyjcgbxbcwspfuzone.supabase.co',KEY='sb_publishable_iASq-tni6KYrFK0R2S35zA_mpwt4MqM';
const E=window.FeastervillePricing,$=id=>document.getElementById(id),ss=window.sessionStorage;
const tokenKey='feastervilleCloudAccessToken',refreshKey='feastervilleCloudRefreshToken';
const STORES={BIRCH_ACRES:'Birch Acres',NDAYENI:'Ndayeni',SIVANA:'Sivana'};
const planKeys=['recipeOverrides','ingredientOverrides','forecastOverrides','packagingOverrides','priorPrices','partnerPrices','plannedProducts','plannedInputs'];
const state={user:null,store:null,period:null,plan:null,version:null,dirty:false,snapshot:null,range:null,result:null,busy:false,ticket:0,detail:null,quote:[{name:'',packCost:null,packQty:null,qty:null,yield:100,type:'Food'}]};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=x=>E.num(x)===null?'—':Number(x).toLocaleString('en-ZA',{style:'currency',currency:'ZAR',minimumFractionDigits:2,maximumFractionDigits:2});
const unitMoney=x=>E.num(x)===null?'—':'R'+Number(x).toFixed(4);
const pct=x=>E.num(x)===null?'—':(Number(x)*100).toFixed(1)+'%';
const qty=x=>E.num(x)===null?'—':Number(x).toLocaleString('en-ZA',{maximumFractionDigits:3});
const fmtDate=x=>x?new Date(x).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg',dateStyle:'short',timeStyle:'short'}):'—';
const today=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=t=>parts.find(p=>p.type===t)?.value;return get('year')+'-'+get('month')+'-'+get('day');};
const clone=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
function status(msg,error=false){$('status').textContent=msg;$('status').classList.toggle('error',error);}
function saveSession(data){ss.setItem(tokenKey,data.access_token);if(data.refresh_token)ss.setItem(refreshKey,data.refresh_token);}
let renewal=null;
async function renew(){
 if(renewal)return renewal;
 renewal=(async()=>{const rt=ss.getItem(refreshKey);if(!rt)throw new Error('Your POS session has expired. Sign in again.');const r=await fetch(ROOT+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:rt})});const d=await r.json();if(!r.ok||!d.access_token)throw new Error('Your POS session has expired. Sign in again.');saveSession(d);})().finally(()=>{renewal=null;});
 return renewal;
}
async function request(path,options={},retry=true){
 const token=ss.getItem(tokenKey);if(!token){let e=new Error('Manager sign-in required.');e.status=401;throw e;}
 const r=await fetch(ROOT+path,{...options,cache:'no-store',headers:{apikey:KEY,Authorization:'Bearer '+token,'Content-Type':'application/json',...(options.headers||{})}});
 if(r.status===401&&retry){try{await renew();return request(path,options,false);}catch(e){e.status=401;throw e;}}
 const body=await r.text();let data=null;try{data=body?JSON.parse(body):null;}catch(_){}
 if(!r.ok){const e=new Error(data?.message||('Request failed ('+r.status+').'));e.status=r.status;throw e;}return data;
}
const rpc=(name,payload={})=>request('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(payload)});
const getPlans=(params)=>request('/rest/v1/pos_pricing_plans?'+new URLSearchParams(params));
function locked(message){state.ticket++;state.user=null;state.plan=null;state.snapshot=null;state.result=null;state.detail=null;state.dirty=false;state.busy=false;$('main').hidden=true;$('login').hidden=false;$('sessionLabel').textContent='';$('menuRows').replaceChildren();$('inputsRows').replaceChildren();$('metrics').replaceChildren();$('budgetFields').replaceChildren();$('budgetSummary').replaceChildren();$('detailCosts').replaceChildren();$('detailPrices').replaceChildren();$('detailRows').replaceChildren();$('detailWarnings').textContent='';$('quoteResult').replaceChildren();if($('detail').open)$('detail').close();status(message,true);}
async function verify(){
 try{const u=await request('/auth/v1/user');if(!u?.id||await rpc('pos_can_manage_pricing')!==true){locked('Management pricing access is not enabled for this account.');return;}
 state.user=u;$('sessionLabel').textContent='Authorized manager';$('login').hidden=true;$('main').hidden=false;
 const stored=ss.getItem('feastervilleStoreCode')||localStorage.getItem('feastervilleStoreCode');if(own(STORES,stored))$('store').value=stored;
 await loadPlan();
 }catch(e){locked(e.message||'Sign in as a manager.');}
}
$('loginForm').addEventListener('submit',async ev=>{
 ev.preventDefault();try{status('Signing in…');const r=await fetch(ROOT+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email:$('email').value.trim(),password:$('password').value})});const d=await r.json();$('password').value='';if(!r.ok||!d.access_token)throw Error('Sign-in failed. Check your manager credentials.');saveSession(d);await verify();}catch(e){status(e.message,true);}
});
function changeDirty(v=true){state.dirty=v;$('dirty').textContent=v?'Unsaved planning edits':'Saved plan';$('save').disabled=!state.plan||!v||state.busy;}
function busy(v){state.busy=v;for(const id of ['loadPlan','refresh','reset','store','period'])$(id).disabled=v;$('save').disabled=v||!state.dirty||!state.plan;}
function clearScreen(){state.result=null;$('metrics').replaceChildren();$('menuRows').innerHTML='<tr><td colspan="10" class="empty">Loading live pricing data…</td></tr>';$('inputsRows').replaceChildren();$('menuCount').textContent='';}
function normalize(p){if(!p||typeof p!=='object'||p.version!==1)throw Error('The saved plan is not in the supported format.');const c=clone(p);for(const k of planKeys){if(!c[k]||typeof c[k]!=='object'||Array.isArray(c[k]))c[k]={};}return c;}
function newPeriodPlan(template,month){
 const p=normalize(template),[y,m]=month.split('-').map(Number);p.days=new Date(Date.UTC(y,m,0)).getUTCDate();
 const prior=new Date(Date.UTC(y,m-2,1)),last=new Date(Date.UTC(y,m-1,0)),now=today();
 const start=prior.toISOString().slice(0,10),end=last.toISOString().slice(0,10);
 if(start<=now){p.historyStart=start;p.historyEnd=end<now?end:now;}
 // Preserve cost assumptions and recipe/yield settings, but forecast is a new month's decision.
 p.forecastOverrides={};p.partnerPrices={};return p;
}
async function loadPlan({force=false}={}){
 if(!state.user||state.busy)return;
 const store=$('store').value,month=$('period').value;
 if(!own(STORES,store)||!/^\d{4}-\d{2}$/.test(month)){status('Select a store and budget month.',true);return;}
 if(state.dirty&&!force&&!confirm('Discard unsaved planning edits and load the selected plan?')){$('store').value=state.store;$('period').value=state.period.slice(0,7);return;}
 state.ticket++;const ticket=state.ticket;busy(true);clearScreen();status('Loading secured plan and live POS costs…');
 try{
  const period=month+'-01';
  const items=await getPlans({select:'store_code,period,plan,updated_at',store_code:'eq.'+store,period:'eq.'+period,limit:1});
  if(ticket!==state.ticket)return;
  let row=items?.[0];
  if(row){state.plan=normalize(row.plan);state.version=row.updated_at;}
  else{
   const templates=await getPlans({select:'period,plan',store_code:'eq.'+store,order:'period.desc',limit:1});
   if(!templates?.length)throw Error('No preloaded plan for this store. Ask management to initialize it.');
   state.plan=newPeriodPlan(templates[0].plan,month);state.version=null;
  }
  state.store=store;state.period=period;state.snapshot=null;state.range=null;changeDirty(!row);
  renderBudgetFields();renderQuoteRows();await fetchSnapshot(ticket);
  if(!row)status('New '+month+' draft copied from the latest saved plan. Review assumptions and save.');
 }catch(e){if(e.status===401||e.status===403)locked(e.message);else{status(e.message,true);state.plan=null;state.snapshot=null;state.result=null;state.range=null;state.store=null;state.period=null;changeDirty(false);clearScreen();$('budgetFields').replaceChildren();$('budgetSummary').replaceChildren();}}
 finally{if(ticket===state.ticket)busy(false);}
}
// Uses existing authenticated manager-only receipt permissions; never writes stock.
async function weightedReceiptCosts(data){
 const end=today(),startDate=new Date(end+'T00:00:00Z');startDate.setUTCDate(startDate.getUTCDate()-59);
 const start=startDate.toISOString().slice(0,10),totals={};
 for(let offset=0;;offset+=250){
  const params=new URLSearchParams({select:'id,input_code,receipt_date,qty,unit,unit_cost,reference,supplier',input_code:'in.(RAW-001,RAW-007)',store_code:'in.(BIRCH_ACRES,NDAYENI,SIVANA)',and:'(receipt_date.gte.'+start+',receipt_date.lte.'+end+')',order:'id.asc',limit:'250',offset:String(offset)});
  const batch=await request('/rest/v1/pos_stock_receipts?'+params);
  if(!Array.isArray(batch))throw Error('Weighted receipt response invalid');
  for(const r of batch){
   const unit=r.input_code==='RAW-001'?'KG':'EA',ref=String(r.reference||'');
   if((String(r.unit||'').trim().toUpperCase()==='EACH'?'EA':String(r.unit||'').trim().toUpperCase())!==unit||!E.positive(r.qty)||!E.positive(r.unit_cost)||(!ref&&!r.supplier)||/last.?cost|cost pending|not verified|reference cost|internal transfer/i.test(ref))continue;
   const t=totals[r.input_code]||(totals[r.input_code]={qty:0,value:0});t.qty+=Number(r.qty);t.value+=Number(r.qty)*Number(r.unit_cost);
  }
  if(batch.length<250)break;
  if(offset>=24750)throw Error('Weighted receipt volume exceeds safe fetch limit');
 }
 for(const i of data.inputs){const t=totals[i.code];if(t&&t.qty>0){i.weighted_cost=Math.round(t.value/t.qty*100)/100;i.weighted_qty=t.qty;}}
}
async function fetchSnapshot(ticket=state.ticket){
 const p=state.plan;if(!p)return;
 if(!(E.observedDays(p)>=1&&E.observedDays(p)<=366)||p.historyEnd>today()){state.snapshot=null;state.range=null;renderModel();throw Error('Historical sales dates must be valid and end no later than today.');}
 const start=p.historyStart,end=p.historyEnd,store=state.store;
 const data=await rpc('pos_pricing_live_snapshot',{p_store:store,p_start:start,p_end:end});
 if(ticket!==state.ticket||store!==state.store||start!==state.plan.historyStart||end!==state.plan.historyEnd)return;
 if(!data||!Array.isArray(data.products)||!Array.isArray(data.inputs))throw Error('Invalid snapshot response.');
 let weightedWarning='';
 try{await weightedReceiptCosts(data);}catch(e){if(e.status===401||e.status===403)throw e;weightedWarning=' Weighted costs unavailable; displayed fallback is provisional.';}
 if(ticket!==state.ticket||store!==state.store||start!==state.plan.historyStart||end!==state.plan.historyEnd)return;
 state.snapshot=data;state.range=start+'|'+end;renderModel();status('Live costs refreshed '+fmtDate(data.as_of)+' SAST · '+STORES[store]+'.'+weightedWarning+' '+(state.dirty?'Unsaved planning edits are preserved.':''));
}
async function refreshLive(quiet=false){
 if(!state.user||!state.plan||state.busy||document.hidden||$('detail').open)return;
 const ticket=state.ticket;busy(true);if(!quiet)status('Refreshing purchase costs and sales volumes…');
 try{
  if(await rpc('pos_can_manage_pricing')!==true){locked('Management access was revoked.');return;}
  await fetchSnapshot(ticket);
 }catch(e){
  if(e.status===401||e.status===403)locked(e.message);
  else{state.snapshot=null;state.range=null;renderModel();status('Live refresh failed; recommendations withheld until data is refreshed. '+e.message,true);}
 }finally{if(ticket===state.ticket)busy(false);}
}
async function persist(){
 if(!state.user||!state.plan||state.busy||!state.dirty)return;
 const errors=E.validate(state.plan);if(errors.length){status('Correct before saving: '+errors.join('; '),true);return;}
 if(state.plan.historyEnd>today()){status('Historical volume dates cannot end after today.',true);return;}
 busy(true);try{
  const payload={store_code:state.store,period:state.period,plan:state.plan,updated_at:new Date().toISOString(),updated_by:state.user.id};
  let data;
  if(state.version){const q=new URLSearchParams({store_code:'eq.'+state.store,period:'eq.'+state.period,updated_at:'eq.'+state.version});data=await request('/rest/v1/pos_pricing_plans?'+q,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(payload)});}
  else data=await request('/rest/v1/pos_pricing_plans',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(payload)});
  if(!Array.isArray(data)||data.length!==1)throw Error('This plan was modified elsewhere. Reload and review before saving.');
  state.version=data[0].updated_at;changeDirty(false);status('Planning inputs saved securely. Live POS selling prices are unchanged.');
 }catch(e){if(e.status===401||e.status===403)locked(e.message);else status('Save failed: '+e.message,true);}finally{busy(false);}
}
const groups=[
 ['Fixed and operating expenses',[['rent','Rent allocated (R)'],['staff','Staff salaries (R)'],['owner','Owner remuneration (R)'],['electricity','Electricity (R)'],['maintenance','Cleaning & maintenance (R)'],['other','Other fixed costs (R)'],['fixedBank','Fixed bank charges (R)']]],
 ['Gas and cooking oil',[['cylinders','Cylinders used',1],['exchanges','Cycles per cylinder / month',1],['exchangePrice','Gas exchange (R)'],['refillPrice','Gas refill (R)'],['refills','Refills among total cycles',1],['oilDrums','20 L oil drums',1],['oilPrice','Price per drum (R)']]],
 ['Sales history, volume and profit',[['historyStart','Historical sales from','date'],['historyEnd','Historical sales to','date'],['days','Forecast trading days',1],['growth','Projected volume change (%)'],['margin','Target operating margin (%)'],['transport','Procurement transport (%)'],['waste','Food waste (%)']]],
 ['Channel costs and rounding',[['walkFee','Walk-in payment/bank (%)'],['uberFee','Uber Eats all-in deduction (%)'],['mrdFee','Mr D all-in deduction (%)'],['extraPackaging','Extra online packaging (R)'],['roundTo','Round upward to (R)'],['marginBasis','Online margin basis','select']]],
 ['Standard Kota portions — provisional (kg / L)',[['potato','Raw potatoes (kg)',.001],['polony','Polony / special / chicken polony (kg)',.001],['atchar','Atchar (kg)',.001],['lettuce','Lettuce (kg)',.001],['margarine','Margarine (kg)',.001],['sauce','Sauce (L)',.001],['lettuceWeight','Usable lettuce head weight (kg)',.001],['lettuceHeadFallback','Fallback lettuce cost / head (R)'],['sauceFallback','Fallback sauce cost / L (R)'],['margarineFallback','Fallback margarine cost / kg (R)']]]
];
function renderBudgetFields(){
 if(!state.plan)return;
 $('budgetFields').innerHTML=groups.map(([title,fields])=>'<div class="dialog-section"><h3>'+esc(title)+'</h3><div class="fieldgrid">'+fields.map(([k,l,step])=>'<label>'+esc(l)+(step==='select'?'<select class="edit" data-plan="'+k+'"><option value="retained">Retained revenue</option><option value="gross">Full customer price</option></select>':'<input class="edit" data-plan="'+k+'" type="'+(step==='date'?'date':'number')+'" '+(step==='date'?'':'step="'+(step||.01)+'" '+(k==='growth'?'min="-100"':'min="0"'))+'>')+'</label>').join('')+'</div></div>').join('');
 for(const el of $('budgetFields').querySelectorAll('[data-plan]'))el.value=state.plan[el.dataset.plan]??'';
}
$('budgetFields').addEventListener('change',ev=>{
 const el=ev.target,k=el.dataset.plan;if(!k||!state.plan)return;
 state.plan[k]=el.type==='number'?E.num(el.value):el.value;changeDirty();
 if(k==='historyStart'||k==='historyEnd'){state.snapshot=null;state.range=null;renderModel();refreshLive();}else renderModel();
});
function metric(label,value,caption,emph=false){return '<div class="metric'+(emph?' emph':'')+'"><div class="label">'+esc(label)+'</div><div class="value">'+esc(value)+'</div><div class="muted">'+esc(caption)+'</div></div>';}
function renderModel(){
 if(!state.plan)return;
 const b=E.budget(state.plan),match=state.snapshot&&state.range===state.plan.historyStart+'|'+state.plan.historyEnd;
 state.result=match?E.calculate(state.snapshot,state.plan):null;
 const r=state.result;const valid=r?.rows.filter(x=>x.recommended!==null).length??0;
 $('metrics').innerHTML=metric('Monthly operating budget',money(b?.total),STORES[state.store],true)+metric('Projected turnover',money(r?.turnover),'At live prices / draft benchmark for any entered draft forecast')+metric('Overhead recovery rate',pct(r?.rate),'Share of forecast turnover')+metric('Calculated products',r?valid+' / '+r.rows.length:'—','Recommendations available');
 $('budgetSummary').innerHTML=b?'<span>Gas <strong>'+money(b.gas)+'</strong></span><span>Oil <strong>'+money(b.oil)+'</strong></span><span>Supply transport <strong>'+money(b.transport)+'</strong></span><span>Budget <strong>'+money(b.total)+'</strong></span>':'<span class="warning">Check plan fields: '+esc(E.validate(state.plan).join('; '))+'</span>';
 if(r&&r.rate!==null)$('budgetSummary').innerHTML+='<span>Allocated <strong>'+money(r.allocated)+'</strong></span>';
 renderMenu();renderIngredients();renderQuoteResult();
}
function targetMargin(row,proposed=false){return row.ch!=='Walk-in'&&state.plan.marginBasis==='retained'?(proposed?row.retainedMargin:row.currentRetained):(proposed?row.margin:row.currentMargin);}
function filtered(){
 const text=$('search').value.trim().toLowerCase(),ch=$('channel').value,mode=$('review').value;
 return (state.result?.rows||[]).filter(p=>(ch==='ALL'||p.ch===ch)&&(!text||[p.code,p.name,p.category].some(x=>String(x||'').toLowerCase().includes(text)))&&(mode==='ALL'||mode==='draft'&&p.planningOnly||mode==='risk'&&targetMargin(p)!==null&&targetMargin(p)<Number(state.plan.margin)/100||mode==='missing'&&p.recommended===null||mode==='increase'&&p.recommended!==null&&p.recommended>Number(p.current)||mode==='online'&&p.ch!=='Walk-in'));
}
function marginClass(value){return E.num(value)===null?'':value<0?'bad':value<Number(state.plan.margin)/100?'warning':'good';}
function renderMenu(){
 if(!$('menuRows'))return;
 const rows=filtered();
 $('menuRows').innerHTML=rows.length?rows.map(p=>{
  const m=targetMargin(p),n=targetMargin(p,true),risk=p.recommended===null?'bad':'warn';
  return '<tr><td><span class="code">'+esc(p.code)+'</span>'+esc(p.name)+'</td><td>'+esc(p.ch)+'</td><td class="num">'+(p.planningOnly?'—<div class="sub">New draft</div>':money(p.current))+'</td><td class="num">'+money(p.full)+'</td><td class="num"><strong>'+money(p.recommended)+'</strong>'+(p.partner!==null?'<div class="sub">Partner proposal: '+money(p.partner)+' · '+pct(p.ch==='Walk-in'||state.plan.marginBasis==='gross'?p.partnerMargin:p.partnerRetained)+'</div>':'')+'</td><td class="num '+marginClass(m)+'">'+pct(m)+'</td><td class="num '+marginClass(n)+'">'+pct(n)+'</td><td class="num">'+qty(p.forecast)+'</td><td><span class="pill '+risk+'">'+esc(p.review)+'</span></td><td><button type="button" class="subtle" data-product="'+esc(p.code)+'">Open</button></td></tr>';
 }).join(''):'<tr><td colspan="10" class="empty">'+(state.result?'No matching products.':'Refresh live data to calculate prices.')+'</td></tr>';
 $('menuCount').textContent=rows.length+' of '+(state.result?.rows.length??0)+' product lines (live and draft)';
}
for(const id of ['search','channel','review'])$(id).addEventListener(id==='search'?'input':'change',renderMenu);
$('menuRows').addEventListener('click',e=>{const btn=e.target.closest('[data-product]');if(btn)openDetail(btn.dataset.product);});
function renderIngredients(){
 const all=[...(state.result?.ingredients.values()||[])],term=$('inputSearch').value.trim().toLowerCase(),mode=$('inputStatus').value;
 const selected=all.filter(i=>(!term||(i.code+' '+i.name).toLowerCase().includes(term))&&(mode==='ALL'||mode==='receipt'&&String(i.source).startsWith('Stock receipt')||mode==='review'&&(!String(i.source).startsWith('Stock receipt')||i.warning)||mode==='missing'&&i.cost===null));
 $('inputsRows').innerHTML=selected.length?selected.map(i=>{
  const o=state.plan.ingredientOverrides[i.code]||{},synthetic=i.code.startsWith('STD-'),id=esc(i.code);
  return '<tr><td><span class="code">'+id+'</span>'+esc(i.name)+'</td><td>'+esc(i.unit)+'</td><td class="num"><strong>'+unitMoney(i.cost)+'</strong></td><td>'+esc(i.source)+'<div class="sub warning">'+esc(i.warning)+'</div>'+(synthetic?'':'<select aria-label="Cost basis '+id+'" data-ingredient="'+id+'" data-field="basis">'+[['latest','Latest receipt'],['planning','Planning rate'],['weighted','60-day group average'],['benchmark','Benchmark until new receipt'],['unverified','Hold - unverified']].filter(([v])=>v!=='weighted'||['RAW-001','RAW-007'].includes(i.code)).map(([v,label])=>'<option value="'+v+'" '+((o.basis||'latest')===v?'selected':'')+'>'+label+'</option>').join('')+'</select>')+'</td><td>'+(synthetic?'—':'<input aria-label="Planning / fallback pack cost '+id+'" class="edit" type="number" min="0" step=".0001" data-ingredient="'+id+'" data-field="packCost" value="'+esc(o.packCost??'')+'">')+'</td><td>'+(synthetic?'—':'<input aria-label="Planning / fallback pack quantity '+id+'" class="edit" type="number" min=".0001" step=".0001" data-ingredient="'+id+'" data-field="packQty" value="'+esc(o.packQty??'')+'">')+'</td><td><input aria-label="Usable yield '+id+'" class="edit" type="number" min=".01" max="100" step=".01" data-ingredient="'+id+'" data-field="yield" value="'+esc(o.yield??100)+'"></td></tr>';
 }).join(''):'<tr><td colspan="7" class="empty">No matching inputs.</td></tr>';
}
$('inputSearch').addEventListener('input',renderIngredients);$('inputStatus').addEventListener('change',renderIngredients);
$('inputsRows').addEventListener('change',ev=>{
 const el=ev.target,k=el.dataset.ingredient,field=el.dataset.field;if(!k||!field||!state.plan)return;
 if(el.value!==''&&!el.checkValidity()){status('Enter a valid, non-negative cost, positive quantity or yield from 0.01 to 100.',true);renderIngredients();return;}
 const o={...(state.plan.ingredientOverrides[k]||{})};
 if(el.value==='')delete o[field];else if(field==='basis'){o.basis=el.value;if(el.value==='benchmark')o.asOf=today();}else o[field]=Number(el.value);
 if(Object.keys(o).length)state.plan.ingredientOverrides[k]=o;else delete state.plan.ingredientOverrides[k];
 changeDirty();renderModel();
});
function openDetail(code){
 const p=state.result?.rows.find(x=>x.code===code);if(!p)return;
 state.detail={code,rows:E.recipeFor(p,state.plan).map(r=>({code:r.code,qty:r.qty,type:r.type})),recipeChanged:false,reset:false};
 $('detailTitle').textContent=p.code+' · '+p.name;$('detailSubtitle').textContent=STORES[state.store]+' · '+p.ch;
 $('forecastOverride').value=state.plan.forecastOverrides[code]??'';$('packOverride').value=state.plan.packagingOverrides[code]??'';
 renderDetail();$('detail').showModal();
}
function detailPlan(){
 const p=clone(state.plan),d=state.detail;
 if(d.reset)delete p.recipeOverrides[d.code];else if(d.recipeChanged)p.recipeOverrides[d.code]=clone(d.rows);
 for(const [id,k] of [['forecastOverride','forecastOverrides'],['packOverride','packagingOverrides']]){
  const val=$(id).value;if(val==='')delete p[k][d.code];else p[k][d.code]=E.num(val);
 }
 return p;
}
function dl(pairs){return pairs.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('');}
function renderDetail(){
 const d=state.detail;if(!d||!state.snapshot)return;
 const plan=detailPlan(),r=E.calculate(state.snapshot,plan),p=r.rows.find(x=>x.code===d.code);if(!p)return;
 $('detailCosts').innerHTML=dl([['Ingredients / recipe',money(p.rc.cost)],['Waste allowance',money(p.waste)],['Transport',money(p.transport)],['Extra packaging',money(p.extra)],['Direct cost',money(p.direct)],['Allocated overhead',money(p.overhead)],['Full product cost',money(p.full)]]);
 $('detailPrices').innerHTML=dl([['Current price',p.planningOnly?'Not on POS':money(p.current)],['Cost allocation benchmark',money(p.benchmark)],['Prior partner discussion price',money(p.prior)],['Final proposal (pending approval)',money(p.partner)],['Margin at proposal',pct(p.ch==='Walk-in'||state.plan.marginBasis==='gross'?p.partnerMargin:p.partnerRetained)],['Recommended price',money(p.recommended)],['Current gross margin',pct(p.currentMargin)],['Recommended gross margin',pct(p.margin)],['Recommended retained margin',pct(p.retainedMargin)],['Channel deduction',pct(p.fee)],['Profit at recommendation',money(p.profit)],['Forecast units',qty(p.forecast)]]);
 const choices=[...r.ingredients.values()].sort((a,b)=>a.name.localeCompare(b.name));
 $('detailRows').innerHTML=d.rows.length?d.rows.map((rr,i)=>{
  const item=r.ingredients.get(rr.code),line=E.nonneg(rr.qty)&&E.nonneg(item?.cost)?Number(rr.qty)*Number(item.cost):null;
  const opt='<option value="">Select input</option>'+choices.map(x=>'<option value="'+esc(x.code)+'" '+(x.code===rr.code?'selected':'')+'>'+esc(x.code+' · '+x.name)+'</option>').join('')+(rr.code&&!item?'<option selected value="'+esc(rr.code)+'">'+esc(rr.code+' — missing')+'</option>':'');
  return '<tr data-row="'+i+'"><td><select class="edit" aria-label="Recipe ingredient" data-rfield="code">'+opt+'</select></td><td><input class="edit" aria-label="Portion quantity" data-rfield="qty" type="number" min="0" step=".0001" value="'+esc(rr.qty??'')+'"></td><td>'+esc(item?.unit||'—')+'</td><td><select class="edit" aria-label="Cost type" data-rfield="type">'+['Food','Packaging','Retail'].map(t=>'<option '+(t===rr.type?'selected':'')+'>'+t+'</option>').join('')+'</select></td><td class="num">'+unitMoney(item?.cost)+'</td><td class="num">'+money(line)+'</td><td><button class="subtle danger" data-remove="'+i+'" type="button" aria-label="Remove ingredient">×</button></td></tr>';
 }).join(''):'<tr><td colspan="7" class="empty">No recipe. Direct-product cost is used only if recorded; add ingredients to plan a recipe.</td></tr>';
 $('detailWarnings').textContent=[...p.rc.issues,...p.rc.warnings.slice(0,6),p.ch!=='Walk-in'?'Verify the online recipe and actual merchant charges.':'',p.forecast===0?'Zero forecast units: not contributing to projected turnover; enter a realistic forecast if sold.':'',p.rc.warnings.length>6?'Additional input estimates exist.':''].filter(Boolean).join(' · ')||'Estimate only. Check actual portions and sales volumes.';
}
$('detailRows').addEventListener('change',e=>{
 const row=e.target.closest('[data-row]'),field=e.target.dataset.rfield;if(!row||!field||!state.detail)return;
 const rr=state.detail.rows[Number(row.dataset.row)];rr[field]=field==='qty'?E.num(e.target.value):e.target.value;state.detail.recipeChanged=true;state.detail.reset=false;renderDetail();
});
$('detailRows').addEventListener('click',e=>{const btn=e.target.closest('[data-remove]');if(btn){state.detail.rows.splice(Number(btn.dataset.remove),1);state.detail.recipeChanged=true;state.detail.reset=false;renderDetail();}});
$('addRecipe').onclick=()=>{state.detail.rows.push({code:'',qty:null,type:'Food'});state.detail.recipeChanged=true;state.detail.reset=false;renderDetail();};
$('resetRecipe').onclick=()=>{const p=state.result?.rows.find(x=>x.code===state.detail.code);if(!p)return;state.detail.rows=E.standardRecipe(p,state.plan).map(r=>({code:r.code,qty:r.qty,type:r.type}));state.detail.reset=true;state.detail.recipeChanged=false;renderDetail();};
for(const id of ['forecastOverride','packOverride'])$(id).onchange=renderDetail;
$('applyDetail').onclick=()=>{
 if(!$('forecastOverride').checkValidity()||!$('packOverride').checkValidity()){alert('Forecast and packaging must be non-negative.');return;}
 const d=state.detail;if(d.recipeChanged&&d.rows.some(r=>!r.code||!E.nonneg(r.qty)||!['Food','Packaging','Retail'].includes(r.type))){alert('Complete all recipe input rows or remove blank rows.');return;}
 if(d.recipeChanged&&new Set(d.rows.map(r=>r.code)).size!==d.rows.length){alert('Combine duplicate ingredients into one line.');return;}
 state.plan=detailPlan();changeDirty();$('detail').close();state.detail=null;renderModel();
};
for(const id of ['detailClose','cancelDetail'])$(id).onclick=()=>{$('detail').close();state.detail=null;};
$('detail').addEventListener('close',()=>{state.detail=null;});
function renderQuoteRows(){
 $('quoteRows').innerHTML=state.quote.map((r,i)=>'<tr data-qrow="'+i+'"><td><input class="edit" aria-label="Ingredient" data-qfield="name" value="'+esc(r.name)+'"></td>'+[['packCost','Pack cost'],['packQty','Pack quantity'],['qty','Portion quantity'],['yield','Yield']].map(([k,label])=>'<td><input class="edit" type="number" min="0" step=".0001" aria-label="'+label+'" data-qfield="'+k+'" value="'+esc(r[k]??'')+'"></td>').join('')+'<td><select class="edit" data-qfield="type" aria-label="Cost type">'+['Food','Packaging','Retail'].map(t=>'<option '+(t===r.type?'selected':'')+'>'+t+'</option>').join('')+'</select></td><td><button type="button" class="subtle danger" data-qremove="'+i+'" aria-label="Remove quote ingredient">×</button></td></tr>').join('');
 renderQuoteResult();
}
$('quoteRows').addEventListener('input',e=>{const row=e.target.closest('[data-qrow]'),k=e.target.dataset.qfield;if(!row||!k)return;state.quote[Number(row.dataset.qrow)][k]=e.target.type==='number'?E.num(e.target.value):e.target.value;renderQuoteResult();});
$('quoteRows').addEventListener('click',e=>{const b=e.target.closest('[data-qremove]');if(b){state.quote.splice(Number(b.dataset.qremove),1);if(!state.quote.length)state.quote.push({name:'',packCost:null,packQty:null,qty:null,yield:100,type:'Food'});renderQuoteRows();}});
$('quoteAdd').onclick=()=>{state.quote.push({name:'',packCost:null,packQty:null,qty:null,yield:100,type:'Food'});renderQuoteRows();};
$('quoteChannel').onchange=()=>{$('quotePack').value=$('quoteChannel').value==='Walk-in'?0:state.plan?.extraPackaging??0;renderQuoteResult();};
for(const id of ['quoteBenchmark','quotePack','quoteName'])$(id).addEventListener('input',renderQuoteResult);
function renderQuoteResult(){
 if(!state.plan)return;
 const q=E.quote(state.quote,state.plan,state.result?.rate,$('quoteChannel').value,E.num($('quoteBenchmark').value),E.num($('quotePack').value));
 $('quoteResult').innerHTML=q.recommended===null?'<span>Complete input costs, portions, benchmark and valid monthly assumptions.</span>':'<div><span class="muted">'+esc($('quoteName').value||'New product')+' · Recommended selling price</span><br><strong>'+money(q.recommended)+'</strong></div><div>Full cost <b>'+money(q.full)+'</b><br>Gross margin <b>'+pct(q.margin)+'</b> · Retained <b>'+pct(q.retainedMargin)+'</b></div>';
}
function csvCell(x){let v=x===null||x===undefined?'':String(x);if(typeof x==='string'&&/^[=+@-]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';}
$('export').onclick=()=>{
 if(!state.result){status('Load live results first.',true);return;}
 const rows=[['Store','Budget period','Code','Product','Channel','Current price','Cost per product','Calculated price','Current margin %','Calculated margin %','Margin basis','Forecast quantity','Prior discussion price','Final partner proposal','Margin at proposal %','Review']];
 for(const p of filtered())rows.push([STORES[state.store],state.period,p.code,p.name,p.ch,p.current,p.full,p.recommended,E.num(targetMargin(p))===null?null:targetMargin(p)*100,E.num(targetMargin(p,true))===null?null:targetMargin(p,true)*100,p.ch==='Walk-in'?'Gross':state.plan.marginBasis,p.forecast,p.prior,p.partner,(p.ch==='Walk-in'||state.plan.marginBasis==='gross'?p.partnerMargin:p.partnerRetained)===null?null:100*(p.ch==='Walk-in'||state.plan.marginBasis==='gross'?p.partnerMargin:p.partnerRetained),p.review]);
 const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='Feasterville-pricing-'+state.store+'-'+state.period.slice(0,7)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
 document.querySelectorAll('[data-tab]').forEach(c=>{const selected=c===b;c.setAttribute('aria-selected',String(selected));$(c.dataset.tab).hidden=!selected;});
});
$('loadPlan').onclick=()=>loadPlan();$('store').onchange=()=>loadPlan();$('period').onchange=()=>loadPlan();
$('refresh').onclick=()=>refreshLive();$('save').onclick=persist;$('reset').onclick=()=>{if(!state.dirty||confirm('Discard all unsaved edits for this plan?'))loadPlan({force:true});};
window.addEventListener('beforeunload',e=>{if(state.dirty){e.preventDefault();e.returnValue='';}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshLive(true);});
window.addEventListener('focus',()=>refreshLive(true));
setInterval(()=>refreshLive(true),60000);
const token=ss.getItem(tokenKey);if(token)verify();else locked('Sign in with your existing manager account.');
})();


