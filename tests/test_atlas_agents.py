from __future__ import annotations

import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from atlas.agents.google_cloud import parse as parse_google
from atlas.agents.nebius import parse as parse_nebius
from atlas.agents.runpod import parse as parse_runpod
from atlas.agents.azure import parse_items as parse_azure
from atlas.integrate import integrate
from atlas.schema import make_observation
from atlas.verify_ledger import verify


COLLECTED = "2026-12-21T03:00:00Z"


def body_hash(body: bytes) -> str:
    return hashlib.sha256(body).hexdigest()


class AgentParserTests(unittest.TestCase):
    def test_runpod_parses_gpu_hour_prices_and_source_date(self):
        body = b"""
        <html><body>
        <p>GPU Cloud Pricing</p>
        <p>Updated December 15, 2026</p>
        <div>B300 288 GB HBM3e 251 GB RAM 32 vCPUs $9.29/hr</div>
        <div>H100 PCIe 80 GB VRAM 188 GB RAM 16 vCPUs $2.89/hr</div>
        </body></html>
        """
        rows = parse_runpod(body, collected_at=COLLECTED, body_sha256=body_hash(body))
        self.assertEqual(len(rows), 2)
        b300 = next(row for row in rows if row["gpu_model"] == "B300")
        self.assertEqual(b300["price"]["value"], "9.29")
        self.assertEqual(b300["price"]["unit"], "GPU-hour")
        self.assertEqual(b300["gpu_memory_gb"], 288)
        self.assertEqual(b300["source"]["effective_at"], "2026-12-15")
        self.assertEqual(b300["capacity_status"], "not_observed")

    def test_nebius_preserves_preemptible_and_ondemand_models(self):
        body = b"""
        <html><body><table>
        <tr><td>Item</td><td>vCPUs</td><td>RAM, GB</td><td>Preemptible, GPU-hour</td><td>On-demand, GPU-hour</td></tr>
        <tr><td>NVIDIA HGX H200</td><td>16</td><td>200</td><td>from $0.79</td><td>$5.40</td></tr>
        </table></body></html>
        """
        rows = parse_nebius(body, collected_at=COLLECTED, body_sha256=body_hash(body))
        self.assertEqual(len(rows), 2)
        spot = next(row for row in rows if row["billing_model"] == "preemptible")
        on_demand = next(row for row in rows if row["billing_model"] == "on_demand")
        self.assertEqual(spot["price"]["value"], "0.79")
        self.assertEqual(spot["price"]["comparator"], "from")
        self.assertEqual(on_demand["price"]["value"], "5.4")
        self.assertEqual(on_demand["price"]["unit"], "GPU-hour")

    def test_google_cloud_keeps_gpu_and_commitment_prices_separate(self):
        body = b"""
        <html><body><table>
        <tr><th>Model</th><th>GPUs</th><th>GPU memory</th><th>GPU price</th><th>1 year</th><th>3 year</th></tr>
        <tr><td>NVIDIA T4</td><td>1 GPU</td><td>16 GB GDDR6</td><td>$0.35 / 1 hour</td><td>$0.22 / 1 hour</td><td>$0.16 / 1 hour</td></tr>
        </table></body></html>
        """
        rows = parse_google(body, collected_at=COLLECTED, body_sha256=body_hash(body))
        self.assertEqual({row["billing_model"] for row in rows}, {"on_demand", "committed_1y", "committed_3y"})
        self.assertEqual({row["price"]["unit"] for row in rows}, {"GPU-hour"})
        self.assertEqual({row["price"]["value"] for row in rows}, {"0.35", "0.22", "0.16"})

    def test_azure_prices_are_instance_hour_not_gpu_hour(self):
        items = [{
            "serviceName": "Virtual Machines",
            "priceType": "Consumption",
            "armSkuName": "Standard_ND96isr_H100_v5",
            "armRegionName": "westeurope",
            "location": "West Europe",
            "retailPrice": 98.765,
            "currencyCode": "USD",
            "unitOfMeasure": "1 Hour",
            "meterName": "ND96isr H100 v5",
            "effectiveStartDate": "2026-11-01T00:00:00Z",
            "meterId": "meter-h100",
            "skuId": "sku-h100",
            "productName": "Virtual Machines ND Series",
        }]
        rows = parse_azure(
            items,
            sku="Standard_ND96isr_H100_v5",
            gpu_model="H100",
            region="westeurope",
            collected_at=COLLECTED,
            body_sha256="a" * 64,
            source_url="https://prices.azure.com/api/retail/prices",
        )
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["price"]["unit"], "instance-hour")
        self.assertIsNone(rows[0]["gpu_count"])
        self.assertEqual(rows[0]["region_code"], "westeurope")
        self.assertEqual(rows[0]["price"]["value"], "98.765")
        self.assertIn("whole VM", rows[0]["source"]["metadata"]["price_scope"])


class LedgerTests(unittest.TestCase):
    def _observation(self, price: str, collected_at: str):
        return make_observation(
            provider_id="test-provider",
            provider_name="Test Provider",
            agent_id="test-agent",
            entity_id="test:h100",
            resource_name="H100 test",
            gpu_model="H100 SXM",
            gpu_memory_gb=80,
            gpu_count=1,
            region="Test Region",
            region_code="test-1",
            billing_model="on_demand",
            price_value=price,
            currency="USD",
            unit="GPU-hour",
            collected_at=collected_at,
            source_url="https://example.invalid/pricing",
            source_body_sha256="b" * 64,
            source_excerpt="H100 SXM $" + price + "/hour",
        )

    def _run_dir(self, parent: Path, price: str, date: str, stamp: str):
        run_dir = parent / f"run-{stamp}"
        run_dir.mkdir(parents=True)
        observation = self._observation(price, date)
        (run_dir / "observations.jsonl").write_text(json.dumps(observation) + "\n", encoding="utf-8")
        (run_dir / "agent_runs.jsonl").write_text('{"agent_id":"test-agent","status":"ok"}\n', encoding="utf-8")
        summary = {
            "collected_at": date,
            "agents_total": 1,
            "agents_succeeded": 1,
            "agents_skipped": 0,
            "agents_failed": 0,
            "observations": 1,
            "providers": ["test-provider"],
        }
        (run_dir / "summary.json").write_text(json.dumps(summary) + "\n", encoding="utf-8")
        return run_dir

    def test_hash_chained_ledger_verifies_and_detects_tampering(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            run1 = self._run_dir(root, "2.00", "2026-12-20T03:00:00Z", "one")
            integrate(run1, root / "data", "run-one")
            run2 = self._run_dir(root, "2.20", "2026-12-21T03:00:00Z", "two")
            integrate(run2, root / "data", "run-two")
            result = verify(root / "data")
            self.assertTrue(result["valid"])
            self.assertEqual(result["runs"], 2)

            payload = next((root / "data" / "runs").glob("**/observations.jsonl"))
            payload.write_text(payload.read_text(encoding="utf-8") + "{}\n", encoding="utf-8")
            with self.assertRaises(ValueError):
                verify(root / "data")


if __name__ == "__main__":
    unittest.main()
