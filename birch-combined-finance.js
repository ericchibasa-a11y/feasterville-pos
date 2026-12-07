/* Combined location reporting. All monetary inputs are integer cents.
 * Use external sales and external-origin COGS, excluding intercompany markup.
 * Shared expenses must be excluded from company direct expenses.
 * Missing cost data must be supplied before a report can be finalized.
 */
(function(root){
'use strict';
function calculate({feasterville,noshville,sharedExpenses,allocationBasis='sales'}){
 const money=(v,k)=>{if(!Number.isSafeInteger(v)||v<0)throw new Error('Missing or invalid cents: '+k);return v;};
 const company=(c,k)=>({sales:money(c.externalSales,k+' sales'),cogs:money(c.externalOriginCogs,k+' COGS'),direct:money(c.directExpenses,k+' expenses')});
 const a=company(feasterville,'Feasterville'),b=company(noshville,'Noshville');
 if(!Array.isArray(sharedExpenses))throw new Error('Shared expense records required');
 const ids=new Set();let shared=0;
 for(const e of sharedExpenses){if(typeof e.id!=='string'||!e.id.trim()||ids.has(e.id))throw new Error('Missing or duplicate shared expense ID');ids.add(e.id);shared+=money(e.cents,e.id);}
 const sales=a.sales+b.sales;
 if(!['sales','equal'].includes(allocationBasis))throw new Error('Unsupported allocation basis');
 const ratio=allocationBasis==='equal'||sales===0?0.5:a.sales/sales;
 const allocated=Math.round(shared*ratio);
 const report=(c,s)=>({externalSales:c.sales,costOfSales:c.cogs,grossProfit:c.sales-c.cogs,directExpenses:c.direct,sharedExpenses:s,netProfit:c.sales-c.cogs-c.direct-s});
 return {feasterville:report(a,allocated),noshville:report(b,shared-allocated),combined:report({sales,cogs:a.cogs+b.cogs,direct:a.direct+b.direct},shared),allocationBasis:sales===0?'equal':allocationBasis};
}
if(typeof module!=='undefined'&&module.exports)module.exports={calculate};else root.BirchCombinedFinance={calculate};
})(typeof globalThis!=='undefined'?globalThis:this);
