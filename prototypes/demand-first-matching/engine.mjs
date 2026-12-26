import {createHash} from 'node:crypto';
export const VERSION='1.0.0';
const known=v=>v!==null&&v!==undefined;
const fail=msg=>{throw new TypeError(msg)};
const object=(x,n)=>{if(!x||typeof x!=='object'||Array.isArray(x))fail(n+' must be an object');return x};
const str=(v,n)=>{if(typeof v!=='string'||!v.trim())fail(n+' must be nonempty text');return v};
const integer=(v,n,min=0)=>{if(!Number.isSafeInteger(v)||v<min)fail(n+' must be a safe integer >= '+min);return v};
const timestamp=(v,n)=>{if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(Date.parse(v)).toISOString()!==v)fail(n+' must be canonical UTC ISO 8601');return Date.parse(v)};
const oneOf=(v,allowed,n)=>{if(!allowed.includes(v))fail(n+' unsupported');return v};
const optional=(obj,key,validate)=>{if(known(obj[key]))validate(obj[key],key)};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const fingerprint=x=>createHash('sha256').update(JSON.stringify(canonical(x))).digest('hex');
const keys=['kind','currency','budget','minAmount','unit','regions','item','maxAgeSeconds','id','expiresAt'];
const allowedKeys=(obj,allowed,label)=>{for(const k of Object.keys(obj))if(!allowed.includes(k))fail(label+' contains unsupported field '+k)};
const validDemand=d=>{
 object(d,'demand'); allowedKeys(d,keys,'demand');
 str(d.id,'demand.id');oneOf(d.kind,['property','procurement'],'kind');str(d.currency,'currency');integer(d.budget,'budget',1);integer(d.minAmount,'minAmount',1);str(d.unit,'unit');str(d.item,'item');
 if(!Array.isArray(d.regions)||!d.regions.length)fail('regions required'); for(const r of d.regions)str(r,'region');
 integer(d.maxAgeSeconds,'maxAgeSeconds',1);timestamp(d.expiresAt,'demand.expiresAt');return d;
};
const validOffer=o=>{
 object(o,'offer');allowedKeys(o,['id','kind','currency','allInPrice','amount','unit','region','item','observedAt','expiresAt','source','available'],'offer');str(o.id,'offer.id');
 optional(o,'kind',(x,n)=>oneOf(x,['property','procurement'],n));for(const k of ['currency','unit','region','item','source'])optional(o,k,str);
 for(const k of ['allInPrice','amount'])optional(o,k,integer);
 for(const k of ['observedAt','expiresAt'])optional(o,k,timestamp);
 optional(o,'available',(x,n)=>{if(typeof x!=='boolean')fail(n+' must be boolean')});
 return o;
};
export function evaluate(d, o, now){
 validDemand(d); validOffer(o);const t=timestamp(now,'now');const checks=[];
 const check=(name, value, fn, pass, no, unknown='Required evidence missing')=>checks.push({name,status:known(value)?(fn(value)?'pass':'fail'):'unknown',reason:known(value)?(fn(value)?pass:no):unknown});
 check('demand_active',d.expiresAt,v=>timestamp(v,'expiresAt')>t,'Demand active','Demand expired');
 check('kind',o.kind,v=>v===d.kind,'Category matches','Different category');
 check('currency',o.currency,v=>v===d.currency,'Currency matches','Different currency; no implicit exchange');
 check('budget',known(o.currency)&&o.currency===d.currency?o.allInPrice:null,v=>v<=d.budget,'All-in total within budget','All-in total exceeds budget','All-in cost or matching currency missing');
 check('unit',o.unit,v=>v===d.unit,'Unit matches','Units differ; no implicit conversion');
 check('minimum_amount',known(o.unit)&&o.unit===d.unit?o.amount:null,v=>v>=d.minAmount,'Minimum quantity/area met','Below required amount','Amount or matching unit missing');
 check('region',o.region,v=>d.regions.includes(v),'Explicit region matches','Outside allowed regions');
 check('item',o.item,v=>v===d.item,'Requested item/type matches','Different item/type');
 check('availability',o.available,v=>v===true,'Explicitly available','Explicitly unavailable');
 check('provenance',o.source,()=>true,'Source reference supplied','No source reference');
 check('freshness',o.observedAt,v=>{const x=timestamp(v,'observedAt');return x<=t&&t-x<=d.maxAgeSeconds*1000},'Observation within freshness window','Observation stale or in future');
 check('offer_active',o.expiresAt,v=>timestamp(v,'expiresAt')>t,'Offer not expired','Offer expired');
 const failures=checks.filter(c=>c.status==='fail').length, missing=checks.filter(c=>c.status==='unknown').length;
 const status=failures?'infeasible':missing?'unknown':'eligible';
 // Ordinal preference only among eligible matches, 0..100. This is not a probability.
 // 60 points for budget headroom; 40 for size/quantity surplus (capped at 100%).
 const score=status==='eligible'?Math.round(60*(1-o.allInPrice/d.budget)+40*Math.min(1,(o.amount-d.minAmount)/d.minAmount)):null;
 return {offerId:o.id,status,score,checks,source:o.source??null,observedAt:o.observedAt??null,expiresAt:o.expiresAt??null,terms:{allInPrice:o.allInPrice??null,currency:o.currency??null,amount:o.amount??null,unit:o.unit??null,region:o.region??null,item:o.item??null}};
}
export function run(snapshot, previous=null){
 object(snapshot,'snapshot');allowedKeys(snapshot,['now','demand','offers','complete'],'snapshot');
 const now=snapshot.now,t=timestamp(now,'now');const d=validDemand(snapshot.demand);
 if(typeof snapshot.complete!=='boolean'||!Array.isArray(snapshot.offers))fail('complete boolean and offers array required');
 const demandHash=fingerprint(d);
 if(previous!==null){object(previous,'previous state');if(previous.version!==VERSION||previous.demandHash!==demandHash)fail('state belongs to a different demand/version');if(timestamp(previous.now,'previous.now')>=t)fail('snapshot must advance UTC time');object(previous.offers,'previous.offers');}
 const results=[];const stateOffers=Object.create(null);const alerts=[];const seen=new Set();
 const emit=(type,id,reason)=>alerts.push({eventId:fingerprint({demandHash,type,id,now,reason}),type,offerId:id,reason,at:now,notificationOnly:true});
 for(const o of snapshot.offers){
  const r=evaluate(d,o,now);if(seen.has(o.id))fail('duplicate offer id '+o.id);seen.add(o.id);results.push(r);
  const material=fingerprint({terms:r.terms,source:r.source,expiresAt:r.expiresAt,status:r.status});
  const old=previous&&Object.hasOwn(previous.offers,o.id)?previous.offers[o.id]:null;
  if(r.status==='eligible'&&(!old||old.status!=='eligible'))emit(old?'became_eligible':'new_eligible',o.id,'All required constraints pass');
  else if(old&&old.status==='eligible'&&r.status!=='eligible')emit('eligibility_lost',o.id,r.checks.filter(c=>c.status!=='pass').map(c=>c.name+':'+c.status).join(','));
  else if(r.status==='eligible'&&old&&old.material!==material)emit('eligible_terms_changed',o.id,'Known eligible terms or source/expiry changed');
  stateOffers[o.id]={status:r.status,material,observedAt:r.observedAt,expiresAt:r.expiresAt};
 }
 if(previous)for(const [id,old] of Object.entries(previous.offers)){
  if(seen.has(id))continue;
  if(!snapshot.complete){
   // Absence does not imply withdrawal, but elapsed freshness/expiry is known.
   if(old.status==='eligible'&&(timestamp(d.expiresAt,'demand.expiresAt')<=t||timestamp(old.expiresAt,'previous.expiresAt')<=t||t-timestamp(old.observedAt,'previous.observedAt')>d.maxAgeSeconds*1000)){
    emit('eligibility_lost',id,'Previous observation no longer meets demand/offer expiry or freshness; withdrawal unverified');
    stateOffers[id]={...old,status:'infeasible'};
   }else stateOffers[id]=old;
  }else if(old.status==='eligible')emit('not_in_complete_snapshot',id,'Previously eligible record absent; withdrawal unverified');
 }
 const rank={eligible:0,unknown:1,infeasible:2};
 results.sort((a,b)=>rank[a.status]-rank[b.status]||((b.score??-1)-(a.score??-1))||(a.offerId<b.offerId?-1:a.offerId>b.offerId?1:0));
 alerts.sort((a,b)=>a.offerId<b.offerId?-1:a.offerId>b.offerId?1:0);
 return {version:VERSION,now,demandId:d.id,complete:snapshot.complete,results,alerts,state:{version:VERSION,demandHash,now,offers:stateOffers}};
}
