const test=require("node:test");
const assert=require("node:assert/strict");
const {createBrief,render}=require("../site/request-mcp/brief.js");
const valid={systems:"Fictional contacts spreadsheet",outcome:"Search and append individual contacts",ops:["read","append"],budget:"150",deadline:"2027-01-03",environment:"customer-cloud",auth:"oauth",acceptance:"Three valid tests, no unauthorized records",limits:""};
test("local brief: budget and boundaries",()=>{const b=createBrief(valid);assert.equal(b.maximum_pilot_budget.amount_eur,150);assert.equal(b.contact,"not_collected");assert.equal(b.state,"buyer_draft_not_submitted");assert.deepEqual(b.permissions.human_approval_required_for,["append"]);assert.ok(b.permissions.explicitly_out_of_scope.includes("payment"));assert.match(render(b),/no order, payment or automatic submission/);});
test("unknown values remain unknown",()=>{assert.equal(createBrief({...valid,deadline:""}).desired_completion_date,null);assert.equal(createBrief({...valid,limits:""}).other_requirements,null);});
test("invalid inputs and unsupported effects fail closed",()=>{for(const invalid of [{budget:0},{budget:"1.2"},{deadline:"2027-02-31"},{ops:["delete"]},{ops:[]},{systems:" "},{environment:"unknown"},{auth:"password"}])assert.throws(()=>createBrief({...valid,...invalid}));});
