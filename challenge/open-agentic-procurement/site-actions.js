// The official runtime imports registerActions and validates each input schema.
import {CASES,readCases,compareCase,acknowledgeReview} from "./domain.mjs";
const caseId={type:"string",enum:CASES.map(c=>c.id)};
const schema=(properties,required)=>({type:"object",additionalProperties:false,properties,required});
export function registerActions(actions) {
  actions.register({
    name:"read_cases",description:"Read the fictional procurement scenario IDs, quantities, deadlines and limits. Changes nothing.",effect:"read",inputSchema:schema({},[]),execute:()=>readCases()
  });
  actions.register({
    name:"compare_case",description:"Calculate integer-minor-unit landed costs, rank only comparable synthetic quotes, identify ties and exclusions and return a reproducible SHA-256 receipt. Changes nothing.",effect:"read",inputSchema:schema({caseId},["caseId"]),execute:args=>compareCase(args.caseId)
  });
  actions.register({
    name:"acknowledge_review",description:"Only at the visitor's explicit request, permanently acknowledge a fictional receipt within this tab. The browser asks for confirmation. No orders, payments, vendor contact or storage beyond this tab. First call compare_case for the current hash.",effect:"irreversible",inputSchema:schema({caseId,receiptSha256:{type:"string",pattern:"^[0-9a-f]{64}$"}},["caseId","receiptSha256"]),execute:async args=>{
      const result=await acknowledgeReview(args.caseId,args.receiptSha256);
      if(result.ok && typeof document!=="undefined")document.dispatchEvent(new CustomEvent("legion-review",{detail:result.record}));
      return result;
    }
  });
}
