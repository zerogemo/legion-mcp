from __future__ import annotations

import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from verify_procurement_receipt import verify_document  # noqa: E402


class ProcurementReceiptVerifierTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture = ROOT / "schemas" / "examples" / "procurement-batch.receipt.example.json"
        cls.document = json.loads(fixture.read_text(encoding="utf-8"))

    def test_published_fixture_verifies(self):
        result = verify_document(copy.deepcopy(self.document))
        self.assertTrue(result["valid"])
        self.assertEqual(result["rows"], 3)
        self.assertEqual(
            result["statuses"],
            ["compared", "invalid_request", "no_comparable_offers"],
        )
        self.assertEqual(result["recalculation"], "not_performed")

    def test_tampered_comparison_is_rejected(self):
        changed = copy.deepcopy(self.document)
        changed["receipt"]["rows"][0]["evidence"]["comparable"][0]["landed_total_minor"] += 1
        with self.assertRaisesRegex(ValueError, "row 1 evidence SHA-256 mismatch"):
            verify_document(changed)

    def test_tampered_envelope_digest_is_rejected(self):
        changed = copy.deepcopy(self.document)
        changed["sha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "batch envelope SHA-256 mismatch"):
            verify_document(changed)

    def test_unknown_row_status_is_rejected(self):
        changed = copy.deepcopy(self.document)
        changed["receipt"]["rows"][1]["status"] = "approved"
        with self.assertRaisesRegex(ValueError, "unknown status"):
            verify_document(changed)

    def test_unexpected_fields_are_rejected(self):
        changed = copy.deepcopy(self.document)
        changed["receipt"]["rows"][0]["unexpected"] = True
        with self.assertRaisesRegex(ValueError, "unexpected keys"):
            verify_document(changed)


if __name__ == "__main__":
    unittest.main()
