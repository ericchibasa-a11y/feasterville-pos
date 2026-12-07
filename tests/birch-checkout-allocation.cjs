const assert=require('node:assert/strict');const {allocate}=require('../birch-checkout-allocation.js');
let count=0;
for(let f=0;f<=20;f++)for(let n=0;n<=20;n++)for(let d=0;d<=f+n;d++)for(let cash=0;cash<=f+n-d;cash++){
const card=f+n-d-cash;
const r=allocate({lines:[{company:'feasterville',amount:f},{company:'noshville',amount:n}],discount:d,cash,card});
assert.equal(r.total,f+n-d);assert.equal(r.feasterville.cash+r.noshville.cash,cash);assert.equal(r.feasterville.card+r.noshville.card,card);
assert.equal(r.feasterville.discount+r.noshville.discount,d);
for(const k of ['feasterville','noshville']){const a=r[k];assert.ok(a.cash>=0&&a.card>=0&&a.total>=0);assert.equal(a.cash+a.card,a.total);assert.equal(a.subtotal-a.discount,a.total);}count++;
}
assert.throws(()=>allocate({lines:[],cash:0,card:0}));
assert.throws(()=>allocate({lines:[{company:'other',amount:100}],cash:100,card:0}));
assert.throws(()=>allocate({lines:[{company:'feasterville',amount:100}],cash:99,card:0}));
console.log(count+' allocation cases passed');