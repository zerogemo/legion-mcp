import { isCurrency } from "../shared/money.mjs";
import { unitInfo } from "../kitchen-margin-watch/engine.mjs";
import { canonicalJson, sha256Hex } from "../purchase-desk/engine.mjs";

const CONTRACT = "legion-kitchen-demand/1";
const PURCHASE_INPUT_CONTRACT = "legion-purchase-desk-input/1";
const REPORT_CONTRACT = "legion-kitchen-demand-report/1";
const TAX_BASES = ["ex_vat","inc_vat","no_tax"];

function assert(condition,message){if(!condition)throw new Error(message);}
function object(value){return value!==null&&typeof value==="object"&&!Array.isArray(value);}
function safeInt(value,min=0){return Number.isSafeInteger(value)&&value>=min;}
function positive(value){return typeof value==="number"&&Number.isFinite(value)&&value>0;}
function date(value){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const parsed=new Date(value+"T00:00:00Z");
  return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
}
function roundQuantity(value){
  const rounded=Math.round((value+Number.EPSILON)*1e6)/1e6;
  return Object.is(rounded,-0)?0:rounded;
}

export function validateDemandInput(input){
  assert(object(input),"Demand plan must be an object");
  assert(input.contract===CONTRACT,"Unsupported kitchen demand contract");
  assert(date(input.as_of),"as_of must be a real YYYY-MM-DD date");
  assert(isCurrency(input.currency),"currency must be a supported ISO 4217 code");
  assert(TAX_BASES.includes(input.tax_basis),"invalid tax_basis");
  assert(typeof input.request_id==="string"&&input.request_id.trim(),"request_id is required");
  assert(typeof input.safety_buffer_pct==="number"&&Number.isFinite(input.safety_buffer_pct)&&input.safety_buffer_pct>=0&&input.safety_buffer_pct<=100,"safety_buffer_pct must be between 0 and 100");
  assert(input.budget_minor===null||safeInt(input.budget_minor),"budget_minor must be null or a non-negative integer");
  assert(input.approval_threshold_minor===null||safeInt(input.approval_threshold_minor),"approval_threshold_minor must be null or a non-negative integer");
  assert(safeInt(input.min_comparable_quotes,1)&&input.min_comparable_quotes<=15,"min_comparable_quotes must be 1 to 15");
  assert(input.max_delivery_days===null||safeInt(input.max_delivery_days),"max_delivery_days must be null or a non-negative integer");
  assert(Array.isArray(input.allowed_suppliers),"allowed_suppliers must be an array");
  assert(Array.isArray(input.recipes)&&input.recipes.length>0&&input.recipes.length<=500,"recipes must contain 1 to 500 records");
  assert(Array.isArray(input.sales_plan)&&input.sales_plan.length===input.recipes.length,"sales_plan must include exactly one row for every recipe");
  assert(Array.isArray(input.stock),"stock must be an array");

  const recipeIds=new Set();
  const ingredientDimensions=new Map();
  for(const [recipeIndex,recipe] of input.recipes.entries()){
    assert(object(recipe),"recipe "+recipeIndex+" must be an object");
    assert(typeof recipe.recipe_id==="string"&&recipe.recipe_id.trim(),"recipe "+recipeIndex+" needs recipe_id");
    assert(!recipeIds.has(recipe.recipe_id),"duplicate recipe_id: "+recipe.recipe_id);
    recipeIds.add(recipe.recipe_id);
    assert(typeof recipe.recipe_name==="string"&&recipe.recipe_name.trim(),"recipe "+recipe.recipe_id+" needs recipe_name");
    assert(Array.isArray(recipe.ingredients)&&recipe.ingredients.length>0&&recipe.ingredients.length<=100,"recipe "+recipe.recipe_id+" must have 1 to 100 ingredients");
    const componentIds=new Set();
    for(const [ingredientIndex,ingredient] of recipe.ingredients.entries()){
      assert(object(ingredient),"recipe "+recipe.recipe_id+" ingredient "+ingredientIndex+" must be an object");
      assert(typeof ingredient.ingredient_id==="string"&&ingredient.ingredient_id.trim(),"recipe "+recipe.recipe_id+" ingredient needs ingredient_id");
      assert(!componentIds.has(ingredient.ingredient_id),"duplicate ingredient "+ingredient.ingredient_id+" in recipe "+recipe.recipe_id);
      componentIds.add(ingredient.ingredient_id);
      assert(typeof ingredient.ingredient_name==="string"&&ingredient.ingredient_name.trim(),"ingredient "+ingredient.ingredient_id+" needs a name");
      const info=unitInfo(ingredient.unit);
      assert(info,"unsupported recipe unit "+ingredient.unit+" for "+ingredient.ingredient_id);
      assert(positive(ingredient.quantity_per_portion),"invalid portion quantity for "+ingredient.ingredient_id);
      assert(typeof ingredient.edible_yield_pct==="number"&&Number.isFinite(ingredient.edible_yield_pct)&&ingredient.edible_yield_pct>0&&ingredient.edible_yield_pct<=100,"invalid edible yield for "+ingredient.ingredient_id);
      const prior=ingredientDimensions.get(ingredient.ingredient_id);
      assert(!prior||prior===info.dimension,"ingredient "+ingredient.ingredient_id+" mixes incompatible measurement dimensions");
      ingredientDimensions.set(ingredient.ingredient_id,info.dimension);
    }
  }
  const forecast=new Map();
  for(const [index,line] of input.sales_plan.entries()){
    assert(object(line),"sales plan row "+index+" must be an object");
    assert(typeof line.recipe_id==="string"&&recipeIds.has(line.recipe_id),"sales plan row "+index+" references unknown recipe");
    assert(!forecast.has(line.recipe_id),"duplicate sales plan row for "+line.recipe_id);
    assert(safeInt(line.portions),"planned portions for "+line.recipe_id+" must be a non-negative whole number");
    forecast.set(line.recipe_id,line.portions);
  }
  for(const id of recipeIds)assert(forecast.has(id),"missing planned portions for "+id);

  const stockIds=new Set();
  for(const [index,line] of input.stock.entries()){
    assert(object(line),"stock row "+index+" must be an object");
    assert(typeof line.ingredient_id==="string"&&line.ingredient_id.trim(),"stock row "+index+" needs ingredient_id");
    assert(ingredientDimensions.has(line.ingredient_id),"stock row references an ingredient that is not used in recipes: "+line.ingredient_id);
    assert(!stockIds.has(line.ingredient_id),"duplicate stock row for "+line.ingredient_id);
    stockIds.add(line.ingredient_id);
    assert(typeof line.ingredient_name==="string"&&line.ingredient_name.trim(),"stock row "+index+" needs ingredient_name");
    const unit=unitInfo(line.unit);
    assert(unit,"unsupported stock unit "+line.unit+" for "+line.ingredient_id);
    assert(typeof line.on_hand==="number"&&Number.isFinite(line.on_hand)&&line.on_hand>=0,"on_hand must be non-negative for "+line.ingredient_id);
    assert(typeof line.safety_stock==="number"&&Number.isFinite(line.safety_stock)&&line.safety_stock>=0,"safety_stock must be non-negative for "+line.ingredient_id);
  }
  return true;
}

export function calculateDemand(input){
  validateDemandInput(input);
  const aggregated=new Map();
  const forecastMap=new Map(input.sales_plan.map((item)=>[item.recipe_id,item.portions]));
  for(const recipe of input.recipes){
    const portions=forecastMap.get(recipe.recipe_id);
    for(const ingredient of recipe.ingredients){
      const unit=unitInfo(ingredient.unit);
      assert(unit,"unsupported recipe unit "+ingredient.unit+" for "+ingredient.ingredient_id);
      const yieldPct=ingredient.edible_yield_pct;
      assert(positive(ingredient.quantity_per_portion),"invalid portion quantity for "+ingredient.ingredient_id);
      assert(typeof yieldPct==="number"&&Number.isFinite(yieldPct)&&yieldPct>0&&yieldPct<=100,"invalid edible yield for "+ingredient.ingredient_id);
      const baseQuantity=portions===0?0:(ingredient.quantity_per_portion*unit.factor*portions)/(yieldPct/100);
      assert(Number.isFinite(baseQuantity),"forecast demand overflow for "+ingredient.ingredient_id);
      const current=aggregated.get(ingredient.ingredient_id)||{
        ingredient_id:ingredient.ingredient_id,
        ingredient_name:ingredient.ingredient_name,
        dimension:unit.dimension,
        base_unit:unit.base_unit,
        required_base_quantity:0,
        recipe_breakdown:[]
      };
      assert(current.dimension===unit.dimension,"ingredient "+ingredient.ingredient_id+" mixes incompatible measurement dimensions");
      current.required_base_quantity+=baseQuantity;
      assert(Number.isFinite(current.required_base_quantity),"aggregated demand overflow for "+ingredient.ingredient_id);
      current.recipe_breakdown.push({
        recipe_id:recipe.recipe_id,
        recipe_name:recipe.recipe_name,
        planned_portions:portions,
        quantity_per_portion:ingredient.quantity_per_portion,
        recipe_unit:ingredient.unit,
        edible_yield_pct:yieldPct,
        required_base_quantity:roundQuantity(baseQuantity)
      });
      aggregated.set(ingredient.ingredient_id,current);
    }
  }

  const stockMap=new Map(input.stock.map((item)=>[item.ingredient_id,item]));
  const lines=[];
  const purchaseItems=[];
  const missingStock=[];
  let totalReorderLines=0;

  for(const demand of aggregated.values()){
    const stock=stockMap.get(demand.ingredient_id);
    if(!stock){
      missingStock.push({ingredient_id:demand.ingredient_id,ingredient_name:demand.ingredient_name,reason:"STOCK_COUNT_REQUIRED"});
      lines.push({
        ...demand,
        status:"STOCK_COUNT_REQUIRED",
        purchase_unit:null,
        forecast_quantity:null,
        safety_buffer_quantity:null,
        on_hand:null,
        safety_stock:null,
        reorder_quantity:null,
        recipe_breakdown:demand.recipe_breakdown
      });
      continue;
    }
    const purchase=unitInfo(stock.unit);
    if(purchase.dimension!==demand.dimension){
      missingStock.push({ingredient_id:demand.ingredient_id,ingredient_name:demand.ingredient_name,reason:"STOCK_UNIT_DIMENSION_MISMATCH"});
      lines.push({
        ...demand,
        status:"STOCK_UNIT_DIMENSION_MISMATCH",
        purchase_unit:stock.unit,
        forecast_quantity:null,
        safety_buffer_quantity:null,
        on_hand:stock.on_hand,
        safety_stock:stock.safety_stock,
        reorder_quantity:null
      });
      continue;
    }
    const forecastQuantity=demand.required_base_quantity/purchase.factor;
    const safetyBufferQuantity=forecastQuantity*input.safety_buffer_pct/100;
    const targetQuantity=forecastQuantity+safetyBufferQuantity+stock.safety_stock;
    const reorderQuantity=roundQuantity(Math.max(0,targetQuantity-stock.on_hand));
    const status=reorderQuantity>0?"REORDER":"STOCK_SUFFICIENT";
    const line={
      ingredient_id:demand.ingredient_id,
      ingredient_name:demand.ingredient_name,
      dimension:demand.dimension,
      base_unit:demand.base_unit,
      purchase_unit:stock.unit,
      required_base_quantity:roundQuantity(demand.required_base_quantity),
      forecast_quantity:roundQuantity(forecastQuantity),
      safety_buffer_quantity:roundQuantity(safetyBufferQuantity),
      on_hand:stock.on_hand,
      safety_stock:stock.safety_stock,
      target_quantity:roundQuantity(targetQuantity),
      reorder_quantity:reorderQuantity,
      status,
      recipe_breakdown:demand.recipe_breakdown
    };
    lines.push(line);
    if(reorderQuantity>0){
      totalReorderLines++;
      purchaseItems.push({
        id:demand.ingredient_id,
        description:demand.ingredient_name,
        quantity:reorderQuantity,
        unit:stock.unit
      });
    }
  }
  const complete=missingStock.length===0;
  const status=!complete?"INCOMPLETE_STOCK":purchaseItems.length?"REORDER_REQUIRED":"STOCK_SUFFICIENT";
  const request=complete&&purchaseItems.length?{
    contract:PURCHASE_INPUT_CONTRACT,
    as_of:input.as_of,
    request:{
      id:input.request_id,
      currency:input.currency,
      tax_basis:input.tax_basis,
      budget_minor:input.budget_minor,
      approval_threshold_minor:input.approval_threshold_minor,
      min_comparable_quotes:input.min_comparable_quotes,
      max_delivery_days:input.max_delivery_days,
      allowed_suppliers:input.allowed_suppliers
    },
    items:purchaseItems,
    quotes:[]
  }:null;

  return {
    contract:"legion-kitchen-demand-report/1",
    as_of:input.as_of,
    currency:input.currency,
    status,
    ingredient_count:lines.length,
    reorder_line_count:totalReorderLines,
    incomplete_stock_count:missingStock.length,
    safety_buffer_pct:input.safety_buffer_pct,
    lines,
    missing_stock:missingStock,
    purchase_request:request
  };
}

export async function createDemandReport(input,options={}){
  const evaluation=calculateDemand(input);
  const payload={
    contract:REPORT_CONTRACT,
    created_at:options.created_at||new Date().toISOString(),
    input,
    evaluation
  };
  const digest=await sha256Hex(payload);
  return {...payload,digest};
}

export async function verifyDemandReport(report){
  const errors=[];
  if(!object(report)||report.contract!==REPORT_CONTRACT)return{valid:false,integrity_valid:false,recalculation_matches:false,errors:["UNSUPPORTED_REPORT_CONTRACT"]};
  const {digest,...payload}=report;
  let hex="";
  try{hex=await sha256Hex(payload);}catch(error){errors.push("DIGEST_CHECK_ERROR: "+error.message);}
  const integrityValid=typeof digest==="string"&&/^[a-f0-9]{64}$/.test(digest)&&hex===digest;
  if(!integrityValid)errors.push("DIGEST_MISMATCH");
  let recalculationMatches=false;
  try{
    recalculationMatches=canonicalJson(calculateDemand(report.input))===canonicalJson(report.evaluation);
  }catch(error){errors.push("RECALCULATION_ERROR: "+error.message);}
  if(!recalculationMatches)errors.push("RECALCULATION_MISMATCH");
  return{valid:integrityValid&&recalculationMatches&&errors.length===0,integrity_valid:integrityValid,recalculation_matches:recalculationMatches,errors};
}

export const KITCHEN_DEMAND_CONTRACT=CONTRACT;
