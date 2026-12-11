# International money and file contracts

The offline table comes from numeric minor-unit values in [SIX ISO 4217 List One](https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html). Download the official XML linked there and run `python3 scripts/update-currencies.py path/to/list-one.xml`. Compare changed codes with the previous snapshot, review any schema changes and run `node --test tests/international.test.mjs`. The table records the source publication date and XML digest. Codes without a defined minor unit are out of scope. Preserve a historical table before removing an accepted code or changing its exponent.

| Currency | Decimals | CSV amount | JSON minor amount |
| --- | --- | --- | --- |
| JPY / KRW | 0 | 750 | 750 |
| EUR / GBP / USD | 2 | 7.50 | 750 |
| KWD / BHD / OMR | 3 | 0.750 | 750 |
| CLF | 4 | 0.0750 | 750 |

CSV uses dot decimals, comma-delimited fields and no group separator. Regional results use Intl.NumberFormat and retain exact minor digits near the safe integer limit. Margin v2 uses exact rational intermediates, retaining landed total, ordered pack count and original pack size. It rounds ingredient lines half up and target prices up to the configured increment. Legacy v1 uses its original algorithms. Existing purchase receipts retain their contract.

Different currencies or tax bases do not enter the same comparison. A future FX feature requires an explicit sourced rate, effective date, rounding policy and separate contract. An unknown required amount fails validation or triggers an exclusion. Explicit zero remains valid when permitted.

Standalone interfaces are in English. The integrated Kitchen Operations interface, the Procurement Intelligence workspace and the public introductory guides support English, French and Spanish. The shared locale module handles locale and direction. JSON keys, identifiers, codes and diagnostics remain stable.
