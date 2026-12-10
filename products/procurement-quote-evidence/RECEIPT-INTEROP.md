# Ingest a procurement batch receipt

Use [the repository receipt schema](../../schemas/procurement-batch-receipt.schema.json) with a JSON Schema Draft 2020-12 validator to ingest receipts emitted by Procurement Quote Evidence Kit v1.1. Start with the [public three-line receipt](https://legion-api.com/agent-commerce/batch-receipt.json) and its [original request](https://legion-api.com/agent-commerce/batch-example.json).

The shape describes four possible line results:

| Line result | Meaning |
| --- | --- |
| `compared` | At least one offer is comparable. The evidence includes delivered totals, exclusions and the IDs tied for lowest cost. |
| `no_comparable_offers` | All offers are excluded. The evidence identifies each exclusion. |
| `invalid_request` | The request failed validation. The issues show paths and error types. |
| `duplicate_quote_id` | A quote ID appeared more than once in the same request line and the line was withheld. |

Amounts are integer minor units in the currency specified for the line. The tax basis is part of the normalized request. Keep the receipt and the exact original request together, with access appropriate for supplier quotes and pricing data.

1. Validate the structure at ingestion. The schema checks expected types, statuses and bounds.
2. Run the kit’s verification against the trusted original request. A correctly shaped receipt can contain wrong arithmetic or rehashed altered content.
3. Apply an explicit review policy with [review_receipt.py](review_receipt.py). Consult the [workflow instructions](REVIEW-WORKFLOW.md) for the exit codes, evidence and limits.

The batch digest uses SHA-256 over `receipt` serialized as compact, sorted-key, ASCII-escaped Python JSON. Each comparable or fully excluded line uses the same convention for its `evidence` digest. Use the released verifier to avoid serialization ambiguity. These digests identify receipt content. Supplier identity, purchase authorization, payment and settlement require additional evidence.
