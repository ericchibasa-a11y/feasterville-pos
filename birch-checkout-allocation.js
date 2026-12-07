/* Pure checkout allocation; no database writes. Integer cents only.
 * A backend must validate prices and use durable idempotency keys before posting.
 */
(function(root){
'use strict';
function allocate({lines,discount=0,cash,card}){
 const cents=(v)=>{if(!Number.isSafeInteger(v)||v<0)throw Error('Invalid amount');return v;};
 if(!Array.isArray(lines)||!lines.length)throw Error('Empty basket');
 const totals={feasterville:0,noshville:0};
 for(const l of lines){if(!Object.prototype.hasOwnProperty.call(totals,l.company))throw Error('Invalid company');totals[l.company]+=cents(l.amount);}
 const subtotal=totals.feasterville+totals.noshville;
 cents(discount);cents(cash);cents(card);
 if(discount>subtotal||cash+card!==subtotal-discount)throw Error('Tender or discount mismatch');
 const fDiscount=subtotal?Math.round(discount*totals.feasterville/subtotal):0;
 const fNet=totals.feasterville-fDiscount,nNet=totals.noshville-(discount-fDiscount);
 const fCash=fNet+nNet?Math.round(cash*fNet/(fNet+nNet)):0;
 return {total:fNet+nNet,feasterville:{subtotal:totals.feasterville,discount:fDiscount,total:fNet,cash:fCash,card:fNet-fCash},noshville:{subtotal:totals.noshville,discount:discount-fDiscount,total:nNet,cash:cash-fCash,card:nNet-(cash-fCash)}};
}
if(typeof module!=='undefined'&&module.exports)module.exports={allocate};else root.BirchCheckoutAllocation={allocate};
})(typeof globalThis!=='undefined'?globalThis:this);
