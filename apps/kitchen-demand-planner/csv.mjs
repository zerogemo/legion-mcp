import { unitInfo } from "../kitchen-margin-watch/engine.mjs";

function parseRows(source,label){
  if(typeof source!=="string")throw new Error(label+" CSV must be text");
  const text=source.replace(/^\uFEFF/,"");
  const rows=[];let row=[];let field="";let inQuotes=false;
  for(let i=0;i<text.length;i++){
    const char=text[i];
    if(inQuotes){
      if(char==='"'){
        if(text[i+1]==='"'){field+='"';i++;}
        else inQuotes=false;
      }else field+=char;
    }else if(char==='"'){
      if(field.length)throw new Error("Unexpected quote in "+label+" CSV at character "+(i+1));
      inQuotes=true;
    }else if(char===","){row.push(field);field="";}
    else if(char==="\n"||char==="\r"){
      if(char==="\r"&&text[i+1]==="\n")i++;
      row.push(field);field="";
      if(row.some((cell)=>cell.trim()!==""))rows.push(row);
      row=[];
    }else field+=char;
  }
  if(inQuotes)throw new Error(label+" CSV contains an unterminated quoted field");
  row.push(field);
  if(row.some((cell)=>cell.trim()!==""))rows.push(row);
  return rows;
}
function headerMap(rows,label,required){
  if(rows.length<2)throw new Error(label+" CSV needs a header row and at least one data row");
  const header=rows[0].map((cell)=>cell.trim().toLowerCase());
  if(new Set(header).size!==header.length)throw new Error(label+" CSV has duplicate column names");
  const missing=required.filter((key)=>!header.includes(key));
  if(missing.length)throw new Error(label+" CSV missing columns: "+missing.join(", "));
  return new Map(header.map((key,index)=>[key,index]));
}
function cell(row,map,key){return String(row[map.get(key)]??"").trim();}
function decimal(value,rowNumber,label){
  if(!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(value))throw new Error("Row "+rowNumber+": "+label+" must be a non-negative number with up to 6 decimals");
  const number=Number(value);
  if(!Number.isFinite(number)||number>1e12)throw new Error("Row "+rowNumber+": "+label+" is outside the supported range");
  return number;
}

export function parseSalesPlanCsv(source,recipes){
  const rows=parseRows(source,"sales plan");
  const map=headerMap(rows,"Sales plan",["recipe_id","portions"]);
  const known=new Map(recipes.map((recipe)=>[recipe.recipe_id,recipe]));
  const seen=new Set();const plan=[];const errors=[];
  rows.slice(1).forEach((row,index)=>{
    const rowNo=index+2;
    if(row.length>map.size){errors.push("Row "+rowNo+": more cells than headers");return;}
    const id=cell(row,map,"recipe_id");
    const portionText=cell(row,map,"portions");
    if(!known.has(id)){errors.push("Row "+rowNo+": unknown recipe_id "+id);return;}
    if(seen.has(id)){errors.push("Row "+rowNo+": duplicate recipe_id "+id);return;}
    if(!/^(?:0|[1-9]\d*)$/.test(portionText)){errors.push("Row "+rowNo+": portions must be a non-negative whole number");return;}
    const portions=Number(portionText);
    if(!Number.isSafeInteger(portions)||portions>10000000){errors.push("Row "+rowNo+": portions exceed safe limit");return;}
    seen.add(id);plan.push({recipe_id:id,portions});
  });
  const missing=recipes.filter((recipe)=>!seen.has(recipe.recipe_id)).map((recipe)=>recipe.recipe_id);
  if(missing.length)errors.push("Missing forecast rows for recipes: "+missing.join(", "));
  if(errors.length)throw new Error("Sales plan import rejected:\n"+errors.slice(0,12).join("\n"));
  return plan;
}

export function parseStockCsv(source,recipes){
  const rows=parseRows(source,"stock");
  const map=headerMap(rows,"Stock",["ingredient_id","ingredient_name","on_hand","safety_stock","unit"]);
  const known=new Map();
  for(const recipe of recipes){
    for(const ingredient of recipe.ingredients){
      const info=unitInfo(ingredient.unit);
      const old=known.get(ingredient.ingredient_id);
      if(old&&old.dimension!==info.dimension)throw new Error("Recipe data mixes dimensions for "+ingredient.ingredient_id);
      known.set(ingredient.ingredient_id,{name:ingredient.ingredient_name,dimension:info.dimension});
    }
  }
  const seen=new Set();const stock=[];const errors=[];
  rows.slice(1).forEach((row,index)=>{
    const rowNo=index+2;
    if(row.length>map.size){errors.push("Row "+rowNo+": more cells than headers");return;}
    const id=cell(row,map,"ingredient_id");
    const name=cell(row,map,"ingredient_name");
    const unit=cell(row,map,"unit");
    if(!known.has(id)){errors.push("Row "+rowNo+": unknown ingredient_id "+id);return;}
    if(seen.has(id)){errors.push("Row "+rowNo+": duplicate ingredient_id "+id);return;}
    if(!name){errors.push("Row "+rowNo+": ingredient_name is required");return;}
    const info=unitInfo(unit);
    if(!info){errors.push("Row "+rowNo+": unsupported stock unit "+unit);return;}
    if(info.dimension!==known.get(id).dimension){errors.push("Row "+rowNo+": unit "+unit+" is incompatible with recipe unit for "+id);return;}
    try{
      const onHand=decimal(cell(row,map,"on_hand"),rowNo,"on_hand");
      const safety=decimal(cell(row,map,"safety_stock"),rowNo,"safety_stock");
      stock.push({ingredient_id:id,ingredient_name:name,on_hand:onHand,safety_stock:safety,unit});
      seen.add(id);
    }catch(error){errors.push(error.message);}
  });
  if(errors.length)throw new Error("Stock import rejected:\n"+errors.slice(0,12).join("\n"));
  return stock;
}

export function stockTemplateCsv(){
  return "ingredient_id,ingredient_name,on_hand,safety_stock,unit\n";
}
