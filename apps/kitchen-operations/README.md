# LEGION Kitchen Operations

Run `node scripts/build-suite.mjs /tmp/legion-suite` from the repository root with an empty destination, then serve that directory with `python3 -m http.server 8765 --directory /tmp/legion-suite`. Open `http://localhost:8765/kitchen-operations/`. Web Crypto requires localhost or HTTPS.

The tool opens a fictional KWD scenario. Edit the portions and select Calculate. The result uses the same Demand Planner, Purchase Desk and Margin Watch engines as the standalone apps. The human review is a local recorded acknowledgement of the computer-generated recommendation. Review changes neither the quote selection nor purchase authority. A blocked decision produces no margin report in this workflow.

Import a copy of the demo JSON to provide your own scenarios. Each document is scoped to one stock snapshot. Only ingredients with a reorder requirement generate purchase lines. Unpriced recipe ingredients remain unavailable in the margin calculation. Shipment fees must be confirmed for the resulting pack quantity. No exchange rate, invoice or POS synchronization is supplied.

Export the report to preserve the input, forecast, purchase receipt, margin report and digest. Verify by re-importing the report or calling `verifyKitchenScenario`. Verification replays the whole pipeline including the request and price hand-off. A separate original supplier document is still required for source authentication.

The standalone import formats can also be assembled with `scenarioFromCsv` in `file-adapter.mjs`. Its settings object includes the existing demand contract and policy fields plus `target_food_cost_pct` and `price_rounding_minor`. Quote rows must reference counted ingredients and matching purchase units. A legacy recipe CSV uses the explicitly selected context currency. Exported recipe CSV files include a currency column, and imports reject mismatched values.
