# LEGION Kitchen Demand Planner — alpha

**A recipe-driven replenishment planner that hands controlled quantities into Purchase Desk.**

Demand Planner connects three things a small kitchen usually keeps in separate spreadsheets:

1. What dishes are planned and how many portions are expected.
2. What ingredients each portion consumes, including edible yield / trim loss.
3. What is physically on hand and what safety stock must remain.

It aggregates ingredient demand, converts between mass / volume / count units, applies a transparent safety buffer, subtracts the stock count and creates a Purchase Desk request. It does not place an order.

## Run locally

Serve the repository root so this app can load the shared recipe parser and Purchase Desk input contract:

    python3 -m http.server 8787

Open http://127.0.0.1:8787/apps/kitchen-demand-planner/.

No packages, account, database, network API or paid service is required. The demo uses fictional recipes, portions and a stock-count snapshot.

## Input files

### 1. Recipe CSV

Use the [recipe-template.csv](../kitchen-margin-watch/recipe-template.csv) or [sample-recipes.csv](../kitchen-margin-watch/sample-recipes.csv). Each row is one ingredient inside one recipe. Required columns include recipe ID, ingredient ID, portion quantity, unit and edible yield percentage.

### 2. Planned portions CSV

Use [sales-plan-template.csv](sales-plan-template.csv) or inspect [sample-sales-plan.csv](sample-sales-plan.csv). One row is required for every recipe, including a zero if no portions are planned.

    recipe_id,portions
    SALAD-01,40
    RICE-01,25
    CHICKEN-01,12

Portions must be non-negative whole numbers. No automatic POS connection or AI sales forecast is assumed.

### 3. Physical stock CSV

Use [stock-template.csv](stock-template.csv) or inspect [sample-stock.csv](sample-stock.csv).

    ingredient_id,ingredient_name,on_hand,safety_stock,unit
    TOM-10,Tomatoes,3.0,1.0,kg

All stock and safety-stock quantities must use the same compatible unit for that ingredient. Missing stock is not converted into zero. A missing or incompatible stock row blocks creation of the whole Purchase Desk request.

## Calculation

For each ingredient:

1. Portion requirement = recipe quantity × planned portions.
2. Gross requirement = portion requirement ÷ edible yield fraction.
3. Convert the result into the stock-count unit (kg/g, L/ml or count).
4. Add the configured percentage safety buffer and the explicit safety-stock quantity.
5. Subtract the physical stock count. Reorder quantity is the positive remainder, otherwise zero.

    reorder = max(0, forecast + forecast_buffer + safety_stock - on_hand)

The buffer and the minimum safety-stock target are separate values and both are applied. The engine does not model lead-time uncertainty, shelf life, supplier pack increments or delivery schedules; Purchase Desk handles pack MOQ / increments and quote-level stock once supplier offers are imported.

Supported units match Kitchen Margin Watch: mass (g / kg), volume (ml / L), and count (each / unit / piece). It never converts mass to volume because ingredient-specific density would be required.

## Purchase Desk hand-off

When every used ingredient has a compatible stock count and at least one line needs replenishment, the planner can export a `legion-purchase-desk-input/1` request JSON. It contains:

- the ingredient IDs and names,
- calculated purchase quantities and the stock-count unit,
- currency and tax basis,
- hard budget and human-approval threshold,
- allowed suppliers, quote minimum and delivery ceiling.

Import this JSON into [Purchase Desk](../purchase-desk/). Add supplier offers using its [quote CSV template](../purchase-desk/quote-template.csv), then compare delivered costs and apply the purchase policy. The generated JSON contains an empty quote list and is not an order or supplier instruction.

## Trust boundaries

- A CSV stock count is a user-entered snapshot, not an inventory integration or proof of actual stock.
- Portion volumes, recipe yields and forecasts must be measured and reviewed by the kitchen.
- An incomplete or dimensionally incompatible stock count blocks purchase-request generation.
- A SHA-256 digest detects modification of the exported demand report relative to its digest and recalculates the result. It does not authenticate source CSVs or identify the person who entered them.
- No POS, ERP, invoice OCR, supplier email access, live catalogue, payment, PO, inventory sync, multi-user access or cloud database exists in this alpha.
- Browser input files are read locally; the app does not upload recipe, sales-plan or stock data to LEGION.

## Verification

Run the offline suite with Node.js 22+:

    node --test tests/kitchen-demand-planner.test.mjs

The app reuses Kitchen Margin Watch unit definitions and Purchase Desk request contract. It is an alpha utility, not a hosted multi-tenant SaaS.

## Commercial validation hypothesis

This is a daily operating workflow rather than another calculator: forecast menu demand → count stock → calculate ingredient reorder → compare supplier quotes → connect unit costs to menu margins. The hypothesis to validate is whether small kitchens save enough time and prevent enough over-ordering / stock-outs to pay for a recurring tool. This has not yet been validated with external customers.
