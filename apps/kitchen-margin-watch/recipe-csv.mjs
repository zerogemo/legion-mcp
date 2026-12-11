import { parseRows, csvCell } from "../shared/csv.mjs";
import { minorDecimal, parseMinor } from "../shared/money.mjs";
import { unitInfo } from "./engine.mjs";

const REQUIRED = [
  "recipe_id", "recipe_name", "menu_price", "ingredient_id",
  "ingredient_name", "ingredient_unit", "quantity_per_portion", "edible_yield_pct"
];


function positive(value, rowNumber, column, max = Number.POSITIVE_INFINITY) {
  const clean = String(value ?? "").trim();
  const number = Number(clean);
  if (!clean || !Number.isFinite(number) || number <= 0 || number > max) throw new Error("Row " + rowNumber + ": " + column + " must be greater than zero" + (Number.isFinite(max) ? " and no more than " + max : ""));
  return number;
}
function cell(record, indices, column) {
  return String(record[indices.get(column)] ?? "").trim();
}

export function parseRecipeCsv(source, currency = "EUR") {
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
      if (indices.has("currency") && cell(record, indices, "currency") !== currency) {
        throw new Error("Recipe CSV currency must match " + currency);
      }
      const menuPrice = parseMinor(cell(record, indices, "menu_price"), currency, "menu_price", { positive: true });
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

export function exportRecipeCsv(recipes, currency = "EUR") {
  const columns = [...REQUIRED, "currency"];
  const lines = [columns.join(",")];
  for (const recipe of recipes) {
    for (const ingredient of recipe.ingredients) {
      const values = {
        recipe_id:recipe.recipe_id,
        recipe_name:recipe.recipe_name,
        menu_price:minorDecimal(recipe.menu_price_minor, currency),
        currency,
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
