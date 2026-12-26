// Independent deterministic synthetic-data calculator. All prices are integer minor units.
export const CASES = Object.freeze([
  {id:"bulk-sleeves",title:"100 protective sleeves",request:{sku:"SLEEVE-A",units:100,currency:"EUR",maxDeliveryDays:10},offers:[
    {id:"A",supplier:"Fictional Alpha",sku:"SLEEVE-A",currency:"EUR",unitsPerPack:10,minimumPacks:1,packIncrement:1,pricePerPackMinor:800,shippingMinor:1000,feesMinor:200,availableUnits:400,deliveryDays:5},
    {id:"B",supplier:"Fictional Beta",sku:"SLEEVE-A",currency:"EUR",unitsPerPack:12,minimumPacks:3,packIncrement:3,pricePerPackMinor:925,shippingMinor:1000,feesMinor:200,availableUnits:432,deliveryDays:6},
    {id:"C",supplier:"Fictional Gamma",sku:"SLEEVE-A",currency:"EUR",unitsPerPack:10,minimumPacks:1,packIncrement:1,pricePerPackMinor:600,shippingMinor:null,feesMinor:0,availableUnits:200,deliveryDays:4}
  ]},
  {id:"ties-and-currency",title:"20 cable clips",request:{sku:"CLIP-7",units:20,currency:"EUR",maxDeliveryDays:5},offers:[
    {id:"D",supplier:"Fictional Delta",sku:"CLIP-7",currency:"EUR",unitsPerPack:5,minimumPacks:1,packIncrement:1,pricePerPackMinor:300,shippingMinor:300,feesMinor:0,availableUnits:50,deliveryDays:3},
    {id:"E",supplier:"Fictional Echo",sku:"CLIP-7",currency:"EUR",unitsPerPack:10,minimumPacks:1,packIncrement:1,pricePerPackMinor:600,shippingMinor:300,feesMinor:0,availableUnits:50,deliveryDays:2},
    {id:"F",supplier:"Fictional Foxtrot",sku:"CLIP-7",currency:"EUR",unitsPerPack:10,minimumPacks:1,packIncrement:1,pricePerPackMinor:300,shippingMinor:100,feesMinor:0,availableUnits:50,deliveryDays:14},
    {id:"G",supplier:"Fictional Golf",sku:"CLIP-7",currency:"USD",unitsPerPack:5,minimumPacks:1,packIncrement:1,pricePerPackMinor:100,shippingMinor:100,feesMinor:0,availableUnits:50,deliveryDays:2}
  ]},
  {id:"no-comparable-offer",title:"50 test labels",request:{sku:"LABEL-X",units:50,currency:"EUR",maxDeliveryDays:3},offers:[
    {id:"H",supplier:"Fictional Hotel",sku:"LABEL-X",currency:"EUR",unitsPerPack:25,minimumPacks:1,packIncrement:1,pricePerPackMinor:500,shippingMinor:0,feesMinor:0,availableUnits:25,deliveryDays:1},
    {id:"I",supplier:"Fictional India",sku:"LABEL-W",currency:"EUR",unitsPerPack:25,minimumPacks:1,packIncrement:1,pricePerPackMinor:100,shippingMinor:0,feesMinor:0,availableUnits:100,deliveryDays:1},
    {id:"J",supplier:"Fictional Juliet",sku:"LABEL-X",currency:"EUR",unitsPerPack:25,minimumPacks:1,packIncrement:1,pricePerPackMinor:100,shippingMinor:0,feesMinor:null,availableUnits:100,deliveryDays:1}
  ]}
]);
for (const item of CASES) {
  Object.freeze(item.request); for (const offer of item.offers) Object.freeze(offer);
  Object.freeze(item.offers); Object.freeze(item);
}
const isInt=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
function resultFor(request, offer) {
  const reasons=[];
  if(offer.sku!==request.sku) reasons.push("different SKU");
  if(offer.currency!==request.currency) reasons.push("currency mismatch; no FX conversion");
  for (const f of ["unitsPerPack","minimumPacks","packIncrement"]) if(!isInt(offer[f],1)) reasons.push("invalid "+f);
  for (const f of ["pricePerPackMinor","shippingMinor","feesMinor","availableUnits","deliveryDays"]) if(!isInt(offer[f])) reasons.push("unknown or invalid "+f);
  if(reasons.length) return {offerId:offer.id,supplier:offer.supplier,status:"excluded",reasons};
  const minimum=Math.max(offer.minimumPacks,Math.ceil(request.units/offer.unitsPerPack));
  const packs=Math.ceil(minimum/offer.packIncrement)*offer.packIncrement;
  const unitsDelivered=packs*offer.unitsPerPack;
  const goodsMinor=packs*offer.pricePerPackMinor;
  const deliveredMinor=goodsMinor+offer.shippingMinor+offer.feesMinor;
  if(![packs,unitsDelivered,goodsMinor,deliveredMinor].every(v=>isInt(v))) reasons.push("arithmetic overflow");
  if(unitsDelivered>offer.availableUnits) reasons.push("insufficient stock");
  if(offer.deliveryDays>request.maxDeliveryDays) reasons.push("delivery deadline missed");
  if(reasons.length) return {offerId:offer.id,supplier:offer.supplier,status:"excluded",reasons};
  return {offerId:offer.id,supplier:offer.supplier,status:"comparable",packs,unitsDelivered,goodsMinor,shippingMinor:offer.shippingMinor,feesMinor:offer.feesMinor,deliveredMinor,deliveryDays:offer.deliveryDays};
}
function requireCase(id) {const c=CASES.find(x=>x.id===id);if(!c)throw new Error("Unknown synthetic case");return c;}
export function readCases() {
  return {synthetic:true,cases:CASES.map(({id,title,request})=>({id,title,request:{...request}})),limitations:["No real supplier or product data","No order or payment","No FX or tax conversion","No supplier authentication"]};
}
export function canonical(value) {
  if(Array.isArray(value)) return "["+value.map(canonical).join(",")+"]";
  if(value!==null&&typeof value==="object") return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}";
  return JSON.stringify(value);
}
export async function sha256(value) {
  const bytes=new TextEncoder().encode(canonical(value));
  const digest=await globalThis.crypto.subtle.digest("SHA-256",bytes);
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
export async function compareCase(id) {
  const c=requireCase(id),rows=c.offers.map(o=>resultFor(c.request,o));
  const valid=rows.filter(r=>r.status==="comparable").sort((a,b)=>a.deliveredMinor-b.deliveredMinor||a.offerId.localeCompare(b.offerId));
  const winners=valid.length?valid.filter(r=>r.deliveredMinor===valid[0].deliveredMinor).map(r=>r.offerId):[];
  const receipt={schemaVersion:1,synthetic:true,caseId:id,currency:c.request.currency,request:{...c.request},offers:c.offers.map(o=>({...o})),rows,winners,status:winners.length===0?"no-comparable-offer":winners.length>1?"tie":"lowest-comparable",notice:"Offline fictional calculation only. Checksum is not a signature, purchase authorization or proof of a real quote."};
  return {...receipt,receiptSha256:await sha256(receipt)};
}
export async function verifyReceipt(receipt) {
  if(!receipt||typeof receipt!=="object")return false;
  try {const expected=await compareCase(receipt.caseId);return canonical(receipt)===canonical(expected);}catch{return false;}
}
const reviews=new Map();
export async function acknowledgeReview(caseId,receiptSha256) {
  try {
    const expected=await compareCase(caseId);
    if(receiptSha256!==expected.receiptSha256)return {ok:false,reason:"Receipt hash does not match the freshly calculated synthetic case."};
    const record={synthetic:true,caseId,receiptSha256,status:"local-review-acknowledged",businessEffect:"none",orderPlaced:false,paymentTaken:false};
    const repeated=reviews.has(caseId);
    reviews.set(caseId,record);
    return {ok:true,repeated,record};
  }catch{return {ok:false,reason:"Unknown synthetic case. Nothing changed."};}
}
