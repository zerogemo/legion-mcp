import { unitInfo } from "./engine.mjs";

const REQUIRED = [
  "recipe_id", "recipe_name", "menu_price", "ingredient_id",
  "ingredient_name", "ingredient_unit", "quantity_per_portion", "edible_yield_pct"
];

function parseRows(source) {
  if (typeof source !== "string") throw new Error("Recipe CSV must be text");
  const text = source.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += char;
    } else if (char === '"') {
      if (field.length) throw new Error("Unexpected quote in recipe CSV at character " + (i + 1));
      inQuotes = true;
    } else if (char === ",") {
      row.push(field); field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
    } else field += char;
  }
  if (inQuotes) throw new Error("Recipe CSV contains an unterminated quoted field");
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

function moneyMinor(value, rowNumber) {
  const clean = String(value ?? "").trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(clean)) throw new Error("Row " + rowNumber + ": menu_price must be non-negative with up to 2 decimals");
  const [whole, fraction = ""] = clean.split(".");
  const result = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  if (!Number.isSafeInteger(result) || result <= 0) throw new Error("Row " + rowNumber + ": menu_price must be greater than zero and within safe range");
  return result;
}
function positive(value, rowNumber, column, max = Number.POSITIVE_INFINITY) {
  const clean = String(value ?? "").trim();
  const number = Number(clean);
  if (!clean || !Number.isFinite(number) || number <= 0 || number > max) throw new Error("Row " + rowNumber + ": " + column + " must be greater than zero" + (Number.isFinite(max) ? " and no more than " + max : ""));
  return number;
}
function cell(record, indices, column) {
  return String(record[indices.get(column)] ?? "").trim();
}

export function parseRecipeCsv(source) {
  const rows = parseRows(source);
  if (rows.length < 2) throw new Error("Recipe CSV needs a header row and at least one ingredient row");
  const header = rows[0].map((value) => value.trim().toLowerCase());
  if (new Set(header).size !== header.length) throw new Error("Recipe CSV has duplicate column names");
  const missing = REQUIRED.filter((column) => !header.includes(column));
  if (missing.length) throw new Error("Recipe CSV is missing columns: " + missing.join(", "));
  const indices = new Map(header.map((value, index) => [value, index]));
  const recipes = new Map();
  const errors = [];

  rows.slice(1).forEach((record, offset) => {
    const rowNumber = offset + 2;
    if (record.length > header.length) {
      errors.push("Row " + rowNumber + ": more fields than header");
      return;
    }
    try {
      const recipeId = cell(record, indices, "recipe_id");
      const recipeName = cell(record, indices, "recipe_name");
      const ingredientId = cell(record, indices, "ingredient_id");
      const ingredientName = cell(record, indices, "ingredient_name");
      const ingredientUnit = cell(record, indices, "ingredient_unit");
      if (!recipeId || !recipeName || !ingredientId || !ingredientName) throw new Error("recipe and ingredient IDs / names are required");
      const unit = unitInfo(ingredientUnit);
      if (!unit) throw new Error("unsupported ingredient unit " + ingredientUnit);
      const menuPrice = moneyMinor(cell(record, indices, "menu_price"), rowNumber);
      const quantity = positive(cell(record, indices, "quantity_per_portion"), rowNumber, "quantity_per_portion");
      const yieldPct = positive(cell(record, indices, "edible_yield_pct"), rowNumber, "edible_yield_pct", 100);
      const recipe = recipes.get(recipeId) || {
        recipe_id:recipeId,
        recipe_name:recipeName,
        menu_price_minor:menuPrice,
        ingredients:[]
      };
      if (recipe.recipe_name !== recipeName || recipe.menu_price_minor !== menuPrice) {
        throw new Error("recipe_name and menu_price must remain identical on every row for this recipe");
      }
      if (recipe.ingredients.some((item) => item.ingredient_id === ingredientId)) {
        throw new Error("duplicate ingredient " + ingredientId + " in recipe " + recipeId);
      }
      recipe.ingredients.push({
        ingredient_id:ingredientId,
        ingredient_name:ingredientName,
        unit:ingredientUnit,
        quantity_per_portion:quantity,
        edible_yield_pct:yieldPct
      });
      recipes.set(recipeId, recipe);
    } catch (error) {
      errors.push("Row " + rowNumber + ": " + error.message);
    }
  });

  if (errors.length) {
    const top = errors.slice(0, 10);
    throw new Error("Recipe CSV import rejected:\n" + top.join("\n") + (errors.length > 10 ? "\n… and " + (errors.length - 10) + " more row errors" : ""));
  }
  return [...recipes.values()];
}

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}
export function exportRecipeCsv(recipes) {
  const columns = REQUIRED;
  const lines = [columns.join(",")];
  for (const recipe of recipes) {
    for (const ingredient of recipe.ingredients) {
      const values = {
        recipe_id:recipe.recipe_id,
        recipe_name:recipe.recipe_name,
        menu_price:(recipe.menu_price_minor / 100).toFixed(2),
        ingredient_id:ingredient.ingredient_id,
        ingredient_name:ingredient.ingredient_name,
        ingredient_unit:ingredient.unit,
        quantity_per_portion:ingredient.quantity_per_portion,
        edible_yield_pct:ingredient.edible_yield_pct
      };
      lines.push(columns.map((column) => csvCell(values[column])).join(","));
    }
  }
  return lines.join("\r\n") + "\r\n";
}
export const RECIPE_CSV_COLUMNS = REQUIRED;
