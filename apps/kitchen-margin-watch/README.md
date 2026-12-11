# LEGION Kitchen Margin Watch — alpha

**A quote-to-menu margin workflow for independent kitchens.**

Kitchen Margin Watch converts a verified LEGION Purchase Desk receipt into ingredient unit costs, applies those costs to recipe portions, and reports food-cost percentage, ingredient contribution, missing cost evidence and a target menu price.

This is not another standalone recipe-cost calculator. Its intended workflow is:

1. Compare supplier quotes and export a Purchase Desk decision receipt.
2. Import that receipt here. Its digest and deterministic calculation are verified before using selected supplier costs.
3. Import a recipe / portion CSV. Ingredient costs are matched by stable item IDs, not by fuzzy name guesses.
4. Calculate each dish's ingredient cost, food-cost percentage and target price, then export a portable menu report.
5. Import a later receipt to compare supplier unit-cost changes against the last local snapshot.

## Run locally

Serve the repository root so this app can load the Purchase Desk evidence engine and its fictional sample request:

    python3 -m http.server 8787

Open http://127.0.0.1:8787/apps/kitchen-margin-watch/.

No package installation, database, API key, external CDN, account or paid service is required. The sample receipt is generated in the browser from the fictional Purchase Desk input.

## What it calculates

- Supplier unit cost from the selected landed quote: landed amount divided by delivered quantity.
- Unit conversion across mass (kg / g), volume (L / ml) and count (each / unit / piece). It never converts mass to volume because density is ingredient-specific.
- Recipe ingredient cost using portion quantity and edible yield / trim allowance.
- Total ingredient cost per portion, food-cost percentage, and ingredient contribution before labour / overhead.
- Target menu price at the configured food-cost percentage, rounded upward to the chosen price increment.
- Explicit missing-cost states. An ingredient without a selected quote does not become a zero-cost ingredient.
- Local supplier unit-price movement versus the previous imported receipt, with snapshots stored in this browser only.
- JSON evidence report with SHA-256 integrity and deterministic recalculation checks, plus a CSV menu export.

## Headless command-line workflow

Node.js 22+ can run the same evidence checks and menu calculation without opening the browser.

    node scripts/kitchen-margin.mjs --receipt purchase-receipt.json --recipes menu.csv --out margin-report.json --csv-out menu-summary.csv --target 30

The CLI verifies the source Purchase Desk receipt before extracting selected unit costs, checks the generated margin report, and refuses to overwrite an existing report unless `--force` is supplied. Verify a report later with:

    node scripts/kitchen-margin.mjs --verify margin-report.json

No network access or third-party packages are used. The output JSON includes the unit-cost snapshot, quote IDs and source references needed to reproduce the menu calculation.

## CSV recipe format

Download [recipe-template.csv](recipe-template.csv), or inspect [sample-recipes.csv](sample-recipes.csv). Each row represents one ingredient in one recipe.

Required columns:

- `recipe_id`, `recipe_name`, `menu_price`
- `ingredient_id`, `ingredient_name`, `ingredient_unit`
- `quantity_per_portion`, `edible_yield_pct`

The recipe ingredient ID must match a Purchase Desk request item ID. Units are explicit. Values like 180 g and 0.18 kg are comparable; 180 g and 180 ml are not. Menu price is entered as a positive decimal in the receipt currency. An explicit CSV currency column must match that receipt. The CLI and application issue margin reports under version 2 with exact monetary rounding and verify legacy version 1 reports.

A yield of 92% means the recipe requires more purchased material than the edible portion quantity: the engine divides the portion requirement by 0.92. Use yield based on measured kitchen preparation, not a guessed industry average.

## Trust boundaries and limitations

- The Purchase Desk receipt must pass integrity and deterministic recalculation verification before its selected unit costs are accepted.
- The margin report includes the source receipt digest as a reference. It does not embed or cryptographically authenticate the original supplier quote documents. Keep the original Purchase Desk receipt so the source decision can be checked separately.
- A SHA-256 digest detects file modification relative to the included digest; it does not prove who supplied a quote or who approved a purchase.
- The source purchase policy status is preserved. A blocked source decision remains a blocked procurement decision even if its quote prices are used for an indicative recipe-cost model.
- Browser price-history snapshots are local to the current browser profile. They are not a multi-device database or a shared restaurant record.
- No OCR, PDF invoice extraction, POS integration, inventory counting, stock depletion, purchase order, supplier payment, tax/VAT computation, labour cost, utilities, packaging, discounts, card fees or rent is included.
- The result is a food-cost model and ingredient contribution, not net profit. Human review remains necessary before a menu price changes.

## Commercial wedge

Basic recipe costing and menu pricing are already established categories; the calculator itself is not a defensible moat. The product hypothesis to validate is the evidence chain from a supplier quote comparison to selected unit cost, recipe portion cost, menu pressure and later price movement, without requiring a POS or full inventory deployment.

Public category examples checked in December 2026 include:
- CostMyDish's comparison describes a free tier and a $9.99/month unlimited-dish plan: https://www.costmydish.com/recipe-costing-software
- ReciPal's category comparison lists lower-cost recipe tools as well as inventory / purchasing suites: https://www.recipal.com/blog/resources/best-food-cost-software
- Gastrometrics describes supplier-price-driven recipe costing and automatic recipe recalculation: https://www.gastrometrics.org/software/recipe-costing

These are competitor descriptions, not evidence that LEGION has demand or a unique market. The product should only progress to hosted billing after repeated use by real kitchens and a paid pilot demonstrating measurable time saved or margin leakage identified.

## Verification

Run the offline suite with Node.js 22+:

    node --test tests/kitchen-margin-watch.test.mjs

The app has no external runtime dependencies and works in modern browsers with Web Crypto on HTTPS or localhost.
