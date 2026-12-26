# LEGION Demand-First Matcher — offline candidate

This is a local matching and alert engine, not a marketplace, payment, scraping or messaging service. Everything in the fixtures is **fictional**; the real-world region codes describe the demonstration brief only. No listing, seller, property, offer, private user data or verified price is represented.

## Why this differs from listing-first search

A buyer specifies a precise demand once. Offers then pass independent, explicable hard gates. The engine can consume a newly exported snapshot each day and return only meaningful changes. It never converts unknown cost, area, stock or age to zero/false, never estimates an exchange rate, never claims an unknown match is eligible, and never contacts sellers automatically.

## Run (Node.js 22+, no install or network)

```sh
cd prototypes/demand-first-matching
node --test tests.mjs
node cli.mjs fixtures/property.json > /tmp/house-first.json
node cli.mjs fixtures/property-next.json /tmp/house-first.json > /tmp/house-next.json
node cli.mjs fixtures/procurement.json > /tmp/b2b.json
```

All amounts are integer minor units (EUR cents). The property brief requires a house of at least 100 m², within the explicitly allowed Seine-et-Marne code FR-77, and a total all-in cost no higher than €200,000. The separate procurement brief requires 100+ fictional filter units, Cyprus, maximum €1,200 total. Price is an explicitly normalized all-in cost, not advertised price; a source missing fees must set it to null. The engine does not look up fees or verify provenance; a source reference is traceability, not proof.

## Data contract

- Demand: id, kind (property/procurement), currency, positive budget/minAmount, explicit unit, allowed region codes, requested item/type, maxAgeSeconds, expiresAt. All required; unknown demands and additional fields are rejected, including personal filtering.
- Offer: id required; other fields may be null or omitted. kind, currency, allInPrice, amount, unit, region, item, source reference, observedAt, expiresAt, available. A known zero amount or explicit false availability fails its gate; zero price is accepted only if explicitly observed as all-in. Invalid data types and duplicates reject the entire snapshot.
- Snapshot: now, demand, complete boolean, offers array. All timestamps must be UTC ISO 8601 with milliseconds, e.g. 2026-12-26T14:00:00.000Z.
- Result: eligible / unknown / infeasible; all individual gates have pass / unknown / fail and explanations. Any known hard failure makes the result infeasible even with other unknowns. Only fully eligible offers receive a score (0–100, 60% budget headroom, 40% size/quantity surplus capped at 100%; not probability or property valuation). Exact geographic/type/currency/unit matches; no implicit substitutions.
- Alert delta: new eligible, became eligible, eligible terms changed, eligibility lost, absent from explicitly complete snapshot. Absence means unverified removal, not confirmed withdrawal. Partial snapshot retains prior state for absent records solely for alert comparison, but generates eligibility-lost on elapsed freshness/expiry even if an offer is not reobserved; **no current results or positive alert are produced for records not reobserved**. State includes demand hash/version; new snapshots must advance time. Reprocessing the same input against the same prior state produces same event IDs. A changed demand requires new state, never reuses prior state. Consumers should save output atomically only after successful processing, deduplicate alerts by event ID, and independently select approved delivery mechanisms. No scheduler is installed.

## Commercial validation (not done)

Use authorized first-party exports or licensed feeds only. Define whether a feed is genuinely complete; normalize total cost/region/measure, keep evidence timestamp and explicit expiry, monitor unknown rate and precision on manually reviewed records. Start with one willing buyer, validate alerts that save them effort, and measure conversion, time-to-match, and paid retention before claiming value. No real-data pipeline, notification delivery, revenue, or listing API is implemented. No discriminatory personal filtering, geospatial inference, or seller ranking by personal attributes.
