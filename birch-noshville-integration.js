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
function renderNoshville(){let panel=$('fvNoshvilleProducts'),products=$('products'),categories=$('categories'),menu=$('fvNoshvilleMenu');if(!panel)return;panel.style.display=birch()&&showNoshville?'block':'none';if(products)products.style.display=showNoshville?'none':'';if(categories)categories.style.display=showNoshville?'none':'';if(menu)menu.classList.toggle('active',showNoshville);syncNoshvilleSearch();if(!showNoshville)return;const q=noshvilleSearch.trim().toLowerCase(),list=noshvilleProducts.filter(p=>!q||[p.name,p.brand,p.category,p.pack_size,p.sku,p.barcode,p.manual_voucher?'voucher prepaid':''].some(v=>String(v||'').toLowerCase().includes(q)));panel.innerHTML='<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"><b>Noshville products — shared Birch Acres till</b><button type="button" id="fvHideNoshville">BACK TO STORE MENU</button></div><div id="fvNoshvilleGrid" class="products" style="margin-top:10px"></div>';$('fvHideNoshville').onclick=()=>{showNoshville=false;document.querySelector('[data-main-sales-menu="STORE"]')?.click();renderNoshville();};const grid=$('fvNoshvilleGrid');grid.innerHTML=list.length?list.map(p=>'<button type="button" class="product" data-nv="'+esc(p.id)+'"><span class="name">'+esc(p.name)+(p.brand?' — '+esc(p.brand):'')+(p.data_bundle&&p.pack_size?' ('+esc(p.pack_size)+')':'')+'</span><span class="price">'+(p.prepaid_face_cents!=null?money((p.prepaid_face_cents+prepaidFeeCents(p.prepaid_face_cents))/100):p.manual_voucher?'Enter voucher amount':p.manual_price?'Enter price':money(p.selling_price))+'</span></button>').join(''):(noshvilleProducts.length?'No Noshville products match your search.':'Loading Noshville products…');grid.querySelectorAll('[data-nv]').forEach(b=>b.onclick=()=>{const p=noshvilleProducts.find(x=>x.id===b.dataset.nv);if(!p)return;if(p.manual_voucher||p.prepaid_face_cents!=null){addNoshvilleVoucher(p);return;}let price=Number(p.selling_price);if(p.manual_price){const entered=prompt(p.name+' — enter selling price per selected unit/pack (R):','');if(entered===null)return;const value=entered.trim().replace(',','.');if(!/^\d+(?:\.\d{1,2})?$/.test(value)||!Number.isFinite(Number(value))||Number(value)<=0||Number(value)>99999999)return alert('Enter a valid positive price with up to two decimal places.');price=Number(value);}const code='NV:'+p.id+(p.manual_price?':price:'+Math.round(price*100):'');const x=cart.find(i=>i.code===code);if(x)x.qty++;else cart.push({code,name:p.name,category:'NOSHVILLE',price,qty:1,company:'noshville',noshville_product_id:p.id,manual_unit_price:p.manual_price?price:undefined});if(typeof render==='function')render();});}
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
window.fvBirchSharedCashup = fields => gateway(fields);
function closeBirchDay(){
 const select=$('fvManagerCashupStore');
 if(select)select.value='BIRCH_ACRES';
 window.openFvCashup?.();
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
 try{let id=window.__birchCheckoutId;if(!id)id=window.__birchCheckoutId=(crypto.randomUUID?crypto.randomUUID():Date.now().toString(16)+'-0000-4000-8000-000000000000');const result=await gateway({action:'checkout',checkout_id:id,order_type:$('orderType')?.value||'Take Away',discount,cash,card,feasterville_items:f.map(i=>({code:i.code,qty:Number(i.qty)})),noshville_items:n.map(i=>({product_id:i.noshville_product_id,qty:Number(i.qty),voucher_cents:i.voucher_cents,machine_reference:i.machine_reference,manual_unit_price:i.manual_unit_price}))});const sale={orderNo:(result.feasterville_sale?.[0]?.order_no||result.noshville_sale?.[0]?.order_no||''),date:new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Johannesburg'}),cashier:user().name||user().display_name||'',orderType:$('orderType')?.value||'Take Away',payment,total,received:cash+card,items:cart.flatMap(i=>{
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

/* FV_SALES_PDF_DESCRIPTION_ONLY_V111 */
(function(){
'use strict';
const BASE='https://sflyjcgbxbcwspfuzone.supabase.co/rest/v1',KEY='sb_publishable_iASq-tni6KYrFK0R2S35zA_mpwt4MqM';
const E=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const M=v=>'R'+Number(v||0).toFixed(2);
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Johannesburg'});
const token=()=>sessionStorage.getItem('feastervilleCloudAccessToken')||localStorage.getItem('feastervilleCloudAccessToken')||'';
function dates(){const from=document.getElementById('fvSalesFromV45')?.value||document.getElementById('fvSalesFromV44')?.value||document.getElementById('fvFrom43')?.value||document.getElementById('date')?.value||today(),to=document.getElementById('fvSalesToV45')?.value||document.getElementById('fvSalesToV44')?.value||document.getElementById('fvTo43')?.value||from;return{from,to};}
function store(){const u=window.currentUser||window.salesSessionUser||{};return String(u.role==='manager'?(localStorage.getItem('feastervilleStoreCode')||'NDAYENI'):(u.store_code||localStorage.getItem('feastervilleStoreCode')||'NDAYENI')).toUpperCase();}
function doc(title,body){return '<!doctype html><html><head><meta charset="utf-8"><title>'+E(title)+'</title><style>@page{size:A4 landscape;margin:10mm}body{font:10px Arial;color:#111;margin:0}h1{font-size:18px;margin:0 0 8px}h2{font-size:13px;margin:16px 0 6px}p{margin:4px 0 8px}table{width:100%;border-collapse:collapse;margin-bottom:12px}th,td{border:1px solid #aaa;padding:4px;text-align:left;vertical-align:top}th{background:#eee}thead{display:table-header-group}tr{page-break-inside:avoid}.items{line-height:1.35}.muted{color:#555}</style></head><body>'+body+'</body></html>';}
async function printSales(){
 const w=window.open('','_blank','width=1200,height=800');if(!w)return alert('Please allow pop-ups for this POS, then try again.');
 w.document.open();w.document.write(doc('Daily Sales Report','<h1>Daily Sales Report</h1><p>Loading sales…</p>'));w.document.close();
 const {from,to}=dates(),st=store();if(from>to){w.close();return alert('From Date cannot be after To Date.');}
 try{
  const q='pos_sales?store_code=eq.'+encodeURIComponent(st)+'&sale_date=gte.'+encodeURIComponent(from)+'&sale_date=lte.'+encodeURIComponent(to)+'&select=id,sale_date,sale_time,cashier,payment,total,pos_sale_items(code,name,qty,price)&order=sale_date.desc,sale_time.desc&limit=10000';
  const r=await fetch(BASE+'/'+q,{headers:{apikey:KEY,Authorization:'Bearer '+token()}}),raw=await r.text();if(!r.ok)throw Error(raw||'Could not load sales.');
  const rows=raw?JSON.parse(raw):[],pays={};let total=0;
  rows.forEach(s=>{total+=Number(s.total||0);const p=s.payment||'Other';pays[p]=(pays[p]||0)+Number(s.total||0);});
  const payments=Object.keys(pays).length?Object.entries(pays).map(([p,v])=>'<tr><td>'+E(p)+'</td><td>'+M(v)+'</td></tr>').join(''):'<tr><td colspan="2">No payment records.</td></tr>';
  const transactions=rows.length?rows.map(s=>{
   const descriptions=(s.pos_sale_items||[]).map(i=>'<div><b>'+E(i.code||'')+'</b> — '+E(i.name||'Product')+' × '+Number(i.qty||0)+'</div>').join('')||'<span class="muted">No items recorded</span>';
   return '<tr><td>'+E(s.sale_date)+'</td><td>'+E(String(s.sale_time||'').slice(0,8))+'</td><td>'+E(s.cashier||'—')+'</td><td>'+E(s.payment||'—')+'</td><td class="items">'+descriptions+'</td><td>'+M(s.total)+'</td></tr>';
  }).join(''):'<tr><td colspan="6">No sales for this period.</td></tr>';
  const label=from===to?from:from+' to '+to;
  const body='<h1>Daily Sales Report</h1><p><b>Sales Report — '+E(st)+'</b></p><p><b>Period:</b> '+E(label)+'<br><b>Number of Sales:</b> '+rows.length+' &nbsp; <b>Total:</b> '+M(total)+'</p><h2>Payment Summary</h2><table><thead><tr><th>Payment</th><th>Amount</th></tr></thead><tbody>'+payments+'</tbody></table><h2>Transactions</h2><table><thead><tr><th>Date</th><th>Time</th><th>Cashier</th><th>Payment</th><th>Item Description</th><th>Total</th></tr></thead><tbody>'+transactions+'</tbody></table>';
  w.document.open();w.document.write(doc('Daily Sales Report',body));w.document.close();w.focus();setTimeout(()=>w.print(),500);
 }catch(e){w.document.open();w.document.write(doc('Daily Sales Report','<h1>Daily Sales Report</h1><p class="muted">Could not load the report: '+E(e.message||e)+'</p>'));w.document.close();}
}
function install(){const prior=window.printCurrentReport;window.printSelectedSalesV45=printSales;window.printCurrentReport=function(){const text=document.getElementById('reportContent')?.textContent||'';return /sales report/i.test(text)?printSales():(typeof prior==='function'?prior.apply(this,arguments):printSales());};try{printSelectedSalesV45=printSales;printCurrentReport=window.printCurrentReport;}catch(_){}}
setTimeout(install,0);
})();

/* FV_SALES_PDF_TRANSACTION_LINES_V112 */
(function(){
'use strict';
const BASE='https://sflyjcgbxbcwspfuzone.supabase.co/rest/v1',KEY='sb_publishable_iASq-tni6KYrFK0R2S35zA_mpwt4MqM';
const E=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const M=v=>'R'+Number(v||0).toFixed(2);
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Johannesburg'});
const token=()=>sessionStorage.getItem('feastervilleCloudAccessToken')||localStorage.getItem('feastervilleCloudAccessToken')||'';
function dates(){const from=document.getElementById('fvSalesFromV45')?.value||document.getElementById('fvSalesFromV44')?.value||document.getElementById('fvFrom43')?.value||document.getElementById('date')?.value||today(),to=document.getElementById('fvSalesToV45')?.value||document.getElementById('fvSalesToV44')?.value||document.getElementById('fvTo43')?.value||from;return{from,to};}
function store(){const u=window.currentUser||window.salesSessionUser||{};return String(u.role==='manager'?(localStorage.getItem('feastervilleStoreCode')||'NDAYENI'):(u.store_code||localStorage.getItem('feastervilleStoreCode')||'NDAYENI')).toUpperCase();}
function doc(title,body){return '<!doctype html><html><head><meta charset="utf-8"><title>'+E(title)+'</title><style>@page{size:A4 landscape;margin:8mm}body{font:9px Arial;color:#111;margin:0}h1{font-size:18px;margin:0 0 8px}h2{font-size:13px;margin:16px 0 6px}p{margin:4px 0 8px}table{width:100%;border-collapse:collapse;margin-bottom:12px}th,td{border:1px solid #aaa;padding:4px;text-align:left;vertical-align:top}th{background:#eee}thead{display:table-header-group}tr{page-break-inside:avoid}.muted{color:#555}</style></head><body>'+body+'</body></html>';}
async function printLines(){
 const w=window.open('','_blank','width=1300,height=850');if(!w)return alert('Please allow pop-ups for this POS, then try again.');
 w.document.open();w.document.write(doc('Daily Sales Report','<h1>Daily Sales Report</h1><p>Loading sales line details…</p>'));w.document.close();
 const {from,to}=dates(),st=store();if(from>to){w.close();return alert('From Date cannot be after To Date.');}
 try{
  const q='pos_sales?store_code=eq.'+encodeURIComponent(st)+'&sale_date=gte.'+encodeURIComponent(from)+'&sale_date=lte.'+encodeURIComponent(to)+'&select=id,order_no,sale_date,sale_time,cashier,payment,total,pos_sale_items(code,name,qty,price)&order=sale_date.desc,sale_time.desc&limit=10000';
  const r=await fetch(BASE+'/'+q,{headers:{apikey:KEY,Authorization:'Bearer '+token()}}),raw=await r.text();if(!r.ok)throw Error(raw||'Could not load sales.');
  const sales=raw?JSON.parse(raw):[],pays={};let total=0;
  sales.forEach(s=>{total+=Number(s.total||0);const p=s.payment||'Other';pays[p]=(pays[p]||0)+Number(s.total||0);});
  const paymentRows=Object.keys(pays).length?Object.entries(pays).map(([p,v])=>'<tr><td>'+E(p)+'</td><td>'+M(v)+'</td></tr>').join(''):'<tr><td colspan="2">No payment records.</td></tr>';
  const lines=[];
  sales.forEach(s=>{
   const items=s.pos_sale_items||[];
   if(!items.length){lines.push('<tr><td>'+E(s.order_no||'—')+'</td><td>'+E(s.sale_date)+'</td><td>'+E(String(s.sale_time||'').slice(0,8))+'</td><td>'+E(s.cashier||'—')+'</td><td>'+E(s.payment||'—')+'</td><td>—</td><td>No items recorded</td><td>—</td><td>—</td><td>'+M(s.total)+'</td></tr>');return;}
   items.forEach(i=>{const qty=Number(i.qty||0),price=Number(i.price||0);lines.push('<tr><td>'+E(s.order_no||'—')+'</td><td>'+E(s.sale_date)+'</td><td><b>'+E(String(s.sale_time||'').slice(0,8))+'</b></td><td>'+E(s.cashier||'—')+'</td><td>'+E(s.payment||'—')+'</td><td>'+E(i.code||'—')+'</td><td>'+E(i.name||'Product')+'</td><td>'+qty+'</td><td>'+M(price)+'</td><td>'+M(qty*price)+'</td></tr>');});
  });
  const label=from===to?from:from+' to '+to;
  const body='<h1>Daily Sales Report</h1><p><b>Sales Report — '+E(st)+'</b></p><p><b>Period:</b> '+E(label)+'<br><b>Number of Sales:</b> '+sales.length+' &nbsp; <b>Total:</b> '+M(total)+'</p><h2>Payment Summary</h2><table><thead><tr><th>Payment</th><th>Amount</th></tr></thead><tbody>'+paymentRows+'</tbody></table><h2>Transaction Item Lines</h2><table><thead><tr><th>Order No.</th><th>Date</th><th>Time</th><th>Cashier</th><th>Payment</th><th>Item Code</th><th>Item Description</th><th>Qty</th><th>Unit Price</th><th>Line Total</th></tr></thead><tbody>'+(lines.join('')||'<tr><td colspan="10">No sales for this period.</td></tr>')+'</tbody></table>';
  w.document.open();w.document.write(doc('Daily Sales Report',body));w.document.close();w.focus();setTimeout(()=>w.print(),500);
 }catch(e){w.document.open();w.document.write(doc('Daily Sales Report','<h1>Daily Sales Report</h1><p class="muted">Could not load the report: '+E(e.message||e)+'</p>'));w.document.close();}
}
function install(){
 const old=window.printCurrentReport;
 window.fvPrintTransactionLinesV112=printLines;
 window.printSelectedSalesV45=printLines;
 window.printCurrentReport=function(){const text=document.getElementById('reportContent')?.textContent||'';return /sales report/i.test(text)?printLines():(typeof old==='function'?old.apply(this,arguments):printLines());};
 try{printSelectedSalesV45=printLines;printCurrentReport=window.printCurrentReport;}catch(_){}
}
setTimeout(install,1500);
document.addEventListener('click',function(e){
 const b=e.target?.closest?.('button');if(!b)return;
 const inReports=!!b.closest('#reportsPanel');
 const isPrint=/print|save.*pdf/i.test(String(b.textContent||''));
 const isSales=/sales report/i.test(document.getElementById('reportContent')?.textContent||'');
 if(inReports&&isPrint&&isSales){e.preventDefault();e.stopImmediatePropagation();printLines();}
},true);
})();
