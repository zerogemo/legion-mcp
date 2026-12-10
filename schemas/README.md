# LEGION Procurement Batch Receipt Schema

The JSON Schema in this directory describes the serialized batch receipt emitted by Procurement Quote Evidence Kit v1.1.

- Contract identifier: `legion-procurement-batch/1`
- Schema: [procurement-batch-receipt.schema.json](procurement-batch-receipt.schema.json)
- Three-line example: [procurement-batch.receipt.example.json](examples/procurement-batch.receipt.example.json)
- Buyer CLI and independent recalculation: [Procurement Quote Evidence Kit](../products/procurement-quote-evidence/README.md)

## Receipt envelope

A receipt contains:
- `receipt.schema`: the versioned contract identifier.
- `receipt.rows`: one result per input line, preserving input order.
- `sha256`: the digest of the complete `receipt` object.

Rows may be `compared`, `no_comparable_offers`, `invalid_request`, or `duplicate_quote_id`. Successful comparison rows carry calculation evidence and a row-level digest. Invalid rows carry validation paths and issue kinds. Duplicate-ID rows are rejected rather than ranked.

## Digest definition

For a JSON value, LEGION serializes with Python-compatible canonical JSON:

`json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True)`

It then computes SHA-256 over the resulting ASCII bytes. The JSON Schema checks structure and field types; it does **not** verify either digest. Use the included CLI's `verify` command for integrity checks. Pass `--request` with a trusted copy of the exact request to independently recalculate results.

## Independent reference verifier

The repository includes dependency-free reference verifiers for Python and Node.js integrators:

```bash
python3 scripts/verify_procurement_receipt.py path/to/receipt.json
node scripts/verify_procurement_receipt.mjs path/to/receipt.json
```

Both implementations check the envelope, supported row structures, and the row-level and batch SHA-256 digests using the same Python-compatible canonical JSON representation. Cross-language output is checked in CI, including Unicode escaping and tamper cases. These verifiers are intentionally separate from the paid buyer CLI and do not recalculate commercial totals. For recalculation, use the buyer CLI with `verify --request` and a trusted copy of the exact original request.

## Trust boundaries

- A valid schema only means the document has the declared shape.
- A matching SHA-256 digest detects changes relative to the supplied digest; it does not prove who supplied a quote or created the receipt.
- Independent recalculation requires a trusted copy of the exact original request.
- The receipt is evidence of a calculation, not supplier authentication, approval, a purchase order, tax advice, or payment confirmation.
- The example is fictional test data, not a customer transaction or supplier quotation.
