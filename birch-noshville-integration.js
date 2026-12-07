/* Birch Acres one POS integration. It only activates for BIRCH_ACRES. */
(function(){
'use strict';
const GATEWAY='https://gknaqtvkqjwqwkovmajg.supabase.co/functions/v1/birch-noshville-gateway';
const NKEY='sb_publishable_P9Tl9D6E9pEZKZVqDWoKFw_NS1C0qR1';
const $=id=>document.getElementById(id);
const token=()=>sessionStorage.getItem('feastervilleCloudAccessToken')||localStorage.getItem('feastervilleCloudAccessToken')||'';
const user=()=>window.salesSessionUser||window.currentUser||{};
const birch=()=>String(user().role||'')==='manager'?String(localStorage.getItem('feastervilleStoreCode')||'').toUpperCase()==='BIRCH_ACRES':String(user().store_code||'').toUpperCase()==='BIRCH_ACRES';
const money=n=>'R'+Number(n||0).toFixed(2);
function prepaidFeeCents(face) {
  if (face >= 5000 && face < 10000) return 500;
  if (face >= 10000 && face < 20000) return 1000;
  return Math.round(face / 10);
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function gateway(body){const t=token();if(!t)throw Error('Please sign in again.');const r=await fetch(GATEWAY,{method:'POST',headers:{'Content-Type':'application/json','apikey':NKEY,'Authorization':'Bearer '+t},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Birch Acres integration is unavailable.');return d}
window.fvBirchNoshvilleCashupReport = (from, to) => gateway({action:'cashup_report', from, to});
let noshvilleProducts=[],showNoshville=false,noshvilleSearch='';
async function loadNoshville(){if(!birch()||noshvilleProducts.length)return;const d=await gateway({action:'catalog',manual_vouchers:true});noshvilleProducts=d.products||[];renderNoshville();}
function syncNoshvilleSearch(){const s=$('salesProductSearch');if(!s)return;if(showNoshville){if(s.dataset.fvNoshvillePlaceholder===undefined)s.dataset.fvNoshvillePlaceholder=s.placeholder||'';s.placeholder='Search Noshville products...';if(s.value!==noshvilleSearch)s.value=noshvilleSearch;}else if(s.dataset.fvNoshvillePlaceholder!==undefined){s.placeholder=s.dataset.fvNoshvillePlaceholder;delete s.dataset.fvNoshvillePlaceholder;}}
function renderNoshville(){let panel=$('fvNoshvilleProducts'),products=$('products'),categories=$('categories'),menu=$('fvNoshvilleMenu');if(!panel)return;panel.style.display=birch()&&showNoshville?'block':'none';if(products)products.style.display=showNoshville?'none':'';if(categories)categories.style.display=showNoshville?'none':'';if(menu)menu.classList.toggle('active',showNoshville);syncNoshvilleSearch();if(!showNoshville)return;const q=noshvilleSearch.trim().toLowerCase(),list=noshvilleProducts.filter(p=>!q||[p.name,p.brand,p.category,p.pack_size,p.sku,p.barcode,p.manual_voucher?'voucher prepaid':''].some(v=>String(v||'').toLowerCase().includes(q)));panel.innerHTML='<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"><b>Noshville products — shared Birch Acres till</b><button type="button" id="fvHideNoshville">BACK TO STORE MENU</button></div><div id="fvNoshvilleGrid" class="products" style="margin-top:10px"></div>';$('fvHideNoshville').onclick=()=>{showNoshville=false;document.querySelector('[data-main-sales-menu="STORE"]')?.click();renderNoshville();};const grid=$('fvNoshvilleGrid');grid.innerHTML=list.length?list.map(p=>'<button type="button" class="product" data-nv="'+esc(p.id)+'"><span class="name">'+esc(p.name)+(p.brand?' — '+esc(p.brand):'')+(p.data_bundle&&p.pack_size?' ('+esc(p.pack_size)+')':'')+'</span><span class="price">'+(p.prepaid_face_cents!=null?money((p.prepaid_face_cents+prepaidFeeCents(p.prepaid_face_cents))/100):p.manual_voucher?'Enter voucher amount':money(p.selling_price))+'</span></button>').join(''):(noshvilleProducts.length?'No Noshville products match your search.':'Loading Noshville products…');grid.querySelectorAll('[data-nv]').forEach(b=>b.onclick=()=>{const p=noshvilleProducts.find(x=>x.id===b.dataset.nv);if(!p)return;if(p.manual_voucher||p.prepaid_face_cents!=null){addNoshvilleVoucher(p);return;}const code='NV:'+p.id;const x=cart.find(i=>i.code===code);if(x)x.qty++;else cart.push({code,name:p.name,category:'NOSHVILLE',price:Number(p.selling_price),qty:1,company:'noshville',noshville_product_id:p.id});if(typeof render==='function')render();});}
function addNoshvilleVoucher(product){
 let face=product.prepaid_face_cents;
 if(face==null){
  const entered=prompt(product.name+' — enter the iKhokha voucher amount (R):','');
  if(entered===null)return;
  const value=entered.trim().replace(',','.');
  if(!/^\d+(?:\.\d{1,2})?$/.test(value))return alert('Enter an amount in rand with up to two decimal places.');
  face=Math.round(Number(value)*100);
 }
 if(!Number.isSafeInteger(face)||face<1||face>99999999999)return alert('Enter a valid voucher amount greater than zero.');
 const fee=prepaidFeeCents(face);
 const voucherLabel=product.data_bundle&&product.pack_size?product.name+' ('+product.pack_size+')':product.name;
 let machineReference='';
 while(true){
  const entered=prompt('Enter the iKhokha receipt number for this voucher (required). Use the receipt number printed on the slip.',machineReference);
  if(entered===null)return;
  machineReference=entered.trim();
  if(/^[a-zA-Z0-9 _./:-]{1,64}$/.test(machineReference)&&/[a-zA-Z0-9]/.test(machineReference))break;
  alert('Enter a valid iKhokha receipt number before continuing.');
 }
 if(!confirm(voucherLabel+' '+money(face/100)+' + service fee '+money(fee/100)+' = '+money((face+fee)/100)+'.\niKhokha receipt number: '+machineReference+'\nAdd to order?'))return;
 cart.push({code:'NV:'+product.id+':'+crypto.randomUUID(),name:esc(voucherLabel)+' — '+money(face/100)+' + '+money(fee/100)+' service fee',
  category:'NOSHVILLE',price:(face+fee)/100,qty:1,company:'noshville',noshville_product_id:product.id,
  voucher_cents:face,machine_reference:machineReference,voucher_label:voucherLabel});
 if(typeof render==='function')render();
}
async function closeBirchDay(){
 const date=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Johannesburg'});
 const opening=prompt('Birch Acres opening float for '+date+' (R):','0');
 if(opening===null)return;
 const actual=prompt('Count the single till now. Actual cash on hand (R):','');
 if(actual===null)return;
 if(!actual.trim())return alert('Enter the actual cash counted.');
 const notes=prompt('Cash-up notes (optional):','');
 try{
  const result=await gateway({action:'cashup',cashup_date:date,opening_float:Number(opening),actual_cash:Number(actual),notes:notes||null});
  if(String(user().role).toLowerCase()!=='manager'||!result.cashup){
   alert('Cash-up submitted successfully for management review.');
   return;
  }
  const c=result.cashup;
  alert('Birch Acres combined cash-up closed.\nExpected cash: '+money(c.expected_cash)+'\nActual cash: '+money(c.actual_cash)+'\nVariance: '+money(c.variance)+'\n\nSales were allocated automatically: Feasterville cash '+money(c.feasterville_cash)+', Noshville cash '+money(c.noshville_cash)+'.');
 }catch(e){alert('Cash-up was not closed: '+e.message)}
}
async function combinedProfit(){const to=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Johannesburg'}),from=to.slice(0,8)+'01';try{const r=await gateway({action:'profitability',from,to}),f=r.feasterville,n=r.noshville,c=r.combined;alert('Birch Acres Combined Profitability\n'+from+' to '+to+'\n\nFeasterville: sales '+money(f.sales)+' | actual COGS '+money(f.cogs)+' | shared costs '+money(f.shared_expenses)+' | net '+money(f.net_profit)+(f.missing_cost_lines?'\nNeeds cost review: '+f.missing_cost_lines+' Feasterville line(s).':'')+'\n\nNoshville: sales '+money(n.sales)+' | actual COGS '+money(n.cogs)+' | shared costs '+money(n.shared_expenses)+' | net '+money(n.net_profit)+'\n\nCombined: sales '+money(c.sales)+' | COGS '+money(c.cogs)+' | shared costs counted once '+money(c.shared_expenses)+' | net '+money(c.net_profit));}catch(e){alert(e.message)}}
async function addSharedExpense(){if(user().role!=='manager')return alert('Manager access is required.');const amount=prompt('Shared rent, salary or utility amount (R):','');if(amount===null)return;const category=(prompt('Category: RENT, SALARIES, UTILITIES or OTHER','RENT')||'').toUpperCase(),description=prompt('Description:','');if(description===null)return;const date=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Johannesburg'});try{await gateway({action:'shared_expense',expense_date:date,category,description,amount:Number(amount),allocation_method:'SALES_RATIO'});alert('Shared expense saved once for Birch Acres. It will be allocated by sales ratio in the consolidated profitability report.');}catch(e){alert(e.message)}}
function mount(){if(!birch())return;const products=$('products'),host=products?.parentElement;if(products&&host&&!$('fvNoshvilleProducts')){const p=document.createElement('section');p.id='fvNoshvilleProducts';p.style.cssText='display:none;margin:10px 0;padding:12px;border:2px solid #8cc63f;border-radius:10px;background:#fbfff5';host.insertBefore(p,products);}const bar=$('liveTopBar')||document.querySelector('header .actions')||document.querySelector('header');if(!bar)return;let c=$('fvBirchCombinedCashup');if(!c){c=document.createElement('button');c.type='button';c.id='fvBirchCombinedCashup';c.textContent='BIRCH CASH-UP';c.style.cssText='background:#111;color:#fff;font-weight:800;border:0;border-radius:7px;padding:10px;cursor:pointer';c.onclick=closeBirchDay;bar.appendChild(c);}if(user().role==='manager'){let p=$('fvBirchProfit');if(!p){p=document.createElement('button');p.type='button';p.id='fvBirchProfit';p.textContent='BIRCH PROFIT';p.onclick=combinedProfit;bar.appendChild(p);}let e=$('fvBirchSharedExpense');if(!e){e=document.createElement('button');e.type='button';e.id='fvBirchSharedExpense';e.textContent='SHARED COST';e.onclick=addSharedExpense;bar.appendChild(e);}}}
function bindCheckout(){if(window.__birchCheckoutBound||typeof window.completeSale!=='function')return;window.__birchCheckoutBound=true;const prior=window.completeSale;window.completeSale=async function(){
 if(!birch())return prior.apply(this,arguments);
 if(window.__birchSubmitting)return; if(!Array.isArray(cart)||!cart.length){alert('Please add items to the order.');return;}
 const subtotalCents=cart.reduce((sum,item)=>sum+Math.round(Number(item.qty||0)*Number(item.price||0)*100),0);
 const discountCents=Math.round(Number($('discount')?.value||0)*100),discount=discountCents/100;
 const total=Math.max(0,subtotalCents-discountCents)/100,payment=$('payment')?.value||'Cash';
 let cash=0,card=0;if(payment==='Cash + Card'){cash=Number($('fvSplitCash')?.value||0);card=Number($('fvSplitCard')?.value||0);if(Math.round((cash+card)*100)!==Math.round(total*100)){alert('Cash and card portions must add up to '+money(total));return;}}else if(String(payment).toLowerCase()==='cash'){cash=total;const received=Number($('received')?.value||0);if(!Number.isFinite(received)||received<total){alert('Amount received is less than the total.');return;}}else card=total;
 const f=cart.filter(i=>i.company!=='noshville'),n=cart.filter(i=>i.company==='noshville');
 window.__birchSubmitting=true;const buttons=Array.from(document.querySelectorAll('button')).filter(b=>String(b.textContent||'').includes('COMPLETE SALE'));buttons.forEach(b=>{b.disabled=true;b.dataset.t=b.textContent;b.textContent='PROCESSING SALE…'});
 try{let id=window.__birchCheckoutId;if(!id)id=window.__birchCheckoutId=(crypto.randomUUID?crypto.randomUUID():Date.now().toString(16)+'-0000-4000-8000-000000000000');const result=await gateway({action:'checkout',checkout_id:id,order_type:$('orderType')?.value||'Take Away',discount,cash,card,feasterville_items:f.map(i=>({code:i.code,qty:Number(i.qty)})),noshville_items:n.map(i=>({product_id:i.noshville_product_id,qty:Number(i.qty),voucher_cents:i.voucher_cents,machine_reference:i.machine_reference}))});const sale={orderNo:(result.feasterville_sale?.[0]?.order_no||result.noshville_sale?.[0]?.order_no||''),date:new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Johannesburg'}),cashier:user().name||user().display_name||'',orderType:$('orderType')?.value||'Take Away',payment,total,received:cash+card,items:cart.flatMap(i=>{
  if(i.voucher_cents==null)return [{code:i.code,name:i.name,category:i.category,qty:i.qty,price:i.price}];
  const fee=prepaidFeeCents(i.voucher_cents);
  return [{code:i.code,name:esc(i.voucher_label||i.name.split(' — ')[0])+(i.machine_reference?' — iKhokha receipt '+i.machine_reference:''),category:i.category,qty:1,price:i.voucher_cents/100},
   {code:'IK-VOUCHER-FEE',name:'iKhokha voucher service fee',category:i.category,qty:1,price:fee/100}];
 })};localStorage.setItem('feastervilleLastReceipt',JSON.stringify(sale));try{if(typeof showReceipt==='function')showReceipt(sale)}catch(_){}cart=[];window.__birchCheckoutId=null;if($('discount'))$('discount').value=0;if($('received'))$('received').value=0;if(typeof render==='function')render();try{if(typeof pullSales==='function')await pullSales()}catch(_){}alert('Birch Acres shared-till sale completed. Feasterville and Noshville sales were allocated automatically.');}
 catch(e){console.error(e);alert('Sale was not completed: '+e.message+'\nYou may safely retry; the checkout reference prevents duplicates.');}
 finally{window.__birchSubmitting=false;buttons.forEach(b=>{b.disabled=false;b.textContent=b.dataset.t||'COMPLETE SALE'});}
 };}
async function openNoshville(){try{noshvilleSearch=$('salesProductSearch')?.value||'';showNoshville=true;mount();await loadNoshville();renderNoshville()}catch(e){alert(e.message)}}
document.addEventListener('click',e=>{const nosh=e.target.closest('#fvNoshvilleMenu,[data-noshville-menu]');if(nosh){e.preventDefault();e.stopImmediatePropagation();openNoshville();return;}if(e.target.closest('[data-main-sales-menu]')&&showNoshville){showNoshville=false;renderNoshville();}},true);
document.addEventListener('input',e=>{if(showNoshville&&e.target?.id==='salesProductSearch'){noshvilleSearch=e.target.value;e.stopImmediatePropagation();renderNoshville();}},true);
function start(){mount();bindCheckout();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
document.addEventListener('change',e=>{if(/store/i.test(e.target?.id||''))setTimeout(start,0);},true);
})();
