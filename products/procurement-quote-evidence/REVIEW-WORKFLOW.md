# Route quote comparisons into an approval workflow

Use this example when a worker prepares procurement comparisons and a person reviews exceptions. Keep the original request in the team's controlled storage. Generate the batch receipt with the Procurement Quote Evidence Kit v1.1 and run the review step against that original request.

## Run locally or in CI

Use Python 3.10+ and an installed, trusted copy of the kit with its dependencies. Use the same CLI version that produced the receipt.

```bash
python /path/to/kit/procurement.py compare request.json > receipt.json
python review_receipt.py --kit /path/to/kit/procurement.py \
  --request request.json --receipt receipt.json \
  --currency EUR --max-line-minor 10000 > review.json
```

The optional EUR limit here is €100 **per line** on the tax basis supplied in that line. It is an example of a routing rule. It does not impose a basket ceiling or perform tax or currency conversion.

| Exit | Decision | Meaning |
| --- | --- | --- |
| 0 | `READY_FOR_HUMAN_REVIEW` | Recalculation matched, and every line has one lowest comparable quote and passes the supplied limit. |
| 10 | `HOLD_FOR_REVIEW` | Recalculation matched, with at least one exception. The JSON names the affected lines and reasons. |
| 20 | `INVALID_EVIDENCE` | Input or CLI verification failed. Treat the comparison as unusable. |

Malformed CLI arguments are usage errors. A matching receipt can still have invalid rows, expired offers, missing charges, ties, currency mismatches or a limit violation. Keep the trusted request, the receipt and the routing report under the same retention policy. The report carries the SHA-256 of the exact request file, the comparison receipt digest and the policy used. It contains quote IDs, so keep real reports private.

## Which evidence this produces

The kit reads `legion-procurement-batch/1` envelopes with a batch digest and evidence digests on comparable lines. The digest convention is Python JSON serialization with sorted keys, compact delimiters and ASCII escaping, followed by SHA-256. The review step calls the released CLI to recalculate against the supplied original. It produces a separate `legion-procurement-review/1` JSON report for routing and audit.

A hash or a matching recalculation says nothing about who issued a quote. Review status grants no purchasing authority. The example never sends supplier inputs to a server, creates an order, authenticates suppliers or submits a payment.

## Try it with fictional data

Download the [three-line request](https://legion-api.com/agent-commerce/batch-example.json) and its [receipt](https://legion-api.com/agent-commerce/batch-receipt.json). Expect exit 10. The receipt includes one comparison, one invalid line and one line without comparable offers.

[Product guide](README.md) · [Free example](https://legion-api.com/agent-commerce/?utm_source=github&utm_medium=review_workflow&utm_campaign=procurement_quote_kit)
