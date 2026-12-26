import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluate,run} from './engine.mjs';
const read=p=>JSON.parse(readFileSync(new URL('./fixtures/'+p+'.json',import.meta.url)));
const property=read('property'),procurement=read('procurement'),next=read('property-next');
const byId=(r,id)=>r.results.find(x=>x.offerId===id);
const status=(r,id)=>byId(r,id).status;
test('property exact budget, size, department, explicit unavailable and rank',()=>{
 const r=run(property);
 assert.deepEqual(r.results.map(x=>x.offerId),['house-F','house-A','house-C','house-B','house-D','house-E']);
 assert.deepEqual(r.results.map(x=>x.status),['eligible','eligible','unknown','infeasible','infeasible','infeasible']);
 assert.equal(byId(r,'house-A').score,6);assert.equal(r.alerts.length,2);
});
test('procurement: missing quantity unknown; above budget and different currency infeasible',()=>{
 const r=run(procurement);
 assert.equal(status(r,'supplier-A'),'eligible');assert.equal(status(r,'supplier-B'),'unknown');assert.equal(status(r,'supplier-C'),'infeasible');assert.equal(status(r,'supplier-D'),'infeasible');
 assert.equal(byId(r,'supplier-D').checks.find(c=>c.name==='budget').status,'unknown');
});
test('null, zero and false distinguished',()=>{
 const d=property.demand,o=property.offers[0],n=property.now;
 assert.equal(evaluate(d,{...o,amount:null},n).status,'unknown');assert.equal(evaluate(d,{...o,amount:0},n).status,'infeasible');assert.equal(evaluate(d,{...o,available:null},n).status,'unknown');assert.equal(evaluate(d,{...o,available:false},n).status,'infeasible');
 assert.equal(evaluate(d,{...o,allInPrice:0},n).status,'eligible');
});
test('expiry boundary, old/future observations, no source',()=>{
 const d=property.demand,o=property.offers[0],n=property.now;
 assert.equal(evaluate(d,{...o,expiresAt:n},n).status,'infeasible');
 assert.equal(evaluate(d,{...o,observedAt:'2026-12-25T13:59:59.999Z'},n).status,'infeasible');
 assert.equal(evaluate(d,{...o,observedAt:'2026-12-26T14:00:00.001Z'},n).status,'infeasible');
 assert.equal(evaluate(d,{...o,source:null},n).status,'unknown');
 assert.equal(evaluate({...d,expiresAt:n},o,n).status,'infeasible');
});
test('exact boundaries pass and unsupported unit not guessed',()=>{
 const d=property.demand,o=property.offers[0],n=property.now;
 const r=evaluate(d,{...o,allInPrice:d.budget,amount:d.minAmount,observedAt:'2026-12-25T14:00:00.000Z'},n);
 assert.equal(r.status,'eligible');assert.equal(r.score,0);
 assert.equal(evaluate(d,{...o,unit:'sqft'},n).status,'infeasible');
});
test('delta alerts, stable IDs, no duplicate identical observations',()=>{
 const p=run(property),r=run(next,p.state);
 assert.deepEqual(r.alerts.map(x=>[x.offerId,x.type]),[['house-A','eligible_terms_changed'],['house-B','became_eligible'],['house-C','became_eligible'],['house-F','eligibility_lost']]);
 assert.deepEqual(run(next,p.state).alerts,r.alerts);
 assert.deepEqual(run({...next,now:'2026-12-26T15:01:00.000Z'},r.state).alerts,[]);
 assert.throws(()=>run(next,r.state),/advance/);
});
test('full versus partial absence',()=>{
 const p=run(property);
 const n={...property,now:'2026-12-26T15:00:00.000Z',offers:[]};
 assert.equal(run({...n,complete:false},p.state).alerts.length,0);
 assert.equal(run(n,p.state).alerts.filter(x=>x.type==='not_in_complete_snapshot').length,2);
});
test('reject invalid inputs, unsupported fields, cross-demand state',()=>{
 assert.throws(()=>run({...property,offers:[{...property.offers[0],amount:-1}]}),/amount/);
 assert.throws(()=>run({...property,offers:[property.offers[0],property.offers[0]]}),/duplicate/);
 assert.throws(()=>run({...property,now:'2026-02-31T14:00:00.000Z'}),/UTC/);
 assert.throws(()=>run({...property,demand:{...property.demand,protectedTrait:'x'}}),/unsupported field/);
 assert.throws(()=>run(procurement,run(property).state),/different demand/);
});
test('partial absence still invalidates elapsed freshness exactly once',()=>{
 const p=run(property);
 const n={...property,now:'2026-12-27T13:00:00.001Z',offers:[],complete:false};
 const r=run(n,p.state);
 assert.equal(r.alerts.filter(x=>x.type==='eligibility_lost').length,2);
 assert.equal(run({...n,now:'2026-12-27T13:00:00.002Z'},r.state).alerts.length,0);
});
