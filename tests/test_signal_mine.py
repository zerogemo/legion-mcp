from __future__ import annotations

import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

from signal_mine.github_miner import choose_daily_cohort, github_repo_slug
from signal_mine.osv_miner import OSVMiner, collect_npm_packages
from signal_mine.npm_miner import NpmPulseMiner
from signal_mine.registry_miner import RegistryMiner
from signal_mine.http import FetchError
from signal_mine.signals import build_market_snapshot


def registry_record(name: str, version: str, status: str = "active", latest: bool = True) -> dict:
    return {
        "server": {
            "name": name,
            "version": version,
            "title": name,
            "repository": {"url": "https://github.com/acme/project"},
            "packages": [{"registryType": "npm", "identifier": "@acme/project", "version": "1.2.3"}],
        },
        "_meta": {
            "io.modelcontextprotocol.registry/official": {
                "status": status,
                "publishedAt": "2026-12-01T00:00:00Z",
                "updatedAt": "2026-12-01T00:00:00Z",
                "isLatest": latest,
            }
        },
    }


class SignalMineTests(unittest.TestCase):
    def test_github_repo_parser_rejects_non_github_sources(self):
        self.assertEqual(github_repo_slug("https://github.com/acme/project.git"), "acme/project")
        self.assertEqual(github_repo_slug("https://www.github.com/acme/project/tree/main"), "acme/project")
        self.assertIsNone(github_repo_slug("https://gitlab.com/acme/project"))
        self.assertIsNone(github_repo_slug("https://github.com/acme"))

    def test_daily_cohort_is_deterministic_and_bounded(self):
        urls = [f"https://github.com/org/repo-{index:04d}" for index in range(1200)]
        first = choose_daily_cohort(urls, day="2026-12-21", budget=100)
        second = choose_daily_cohort(urls, day="2026-12-21", budget=100)
        other = choose_daily_cohort(urls, day="2026-12-22", budget=100)
        self.assertEqual(first, second)
        self.assertEqual(len(first), 100)
        self.assertEqual(len(set(first)), 100)
        self.assertNotEqual(first, other)

    def test_registry_full_sync_paginates_and_only_then_advances_checkpoint(self):
        with tempfile.TemporaryDirectory() as tmp:
            ledger = Path(tmp)
            pages = [
                {
                    "servers": [registry_record("io.acme/one", "1.0.0")],
                    "metadata": {"count": 1, "nextCursor": "opaque-cursor"},
                },
                {
                    "servers": [registry_record("io.acme/two", "2.0.0")],
                    "metadata": {"count": 1, "nextCursor": None},
                },
            ]
            with patch("signal_mine.registry_miner.request_json", side_effect=pages):
                result = RegistryMiner(ledger, datetime(2026, 12, 21, tzinfo=timezone.utc)).run()
            self.assertEqual(result["mode"], "full")
            self.assertEqual(result["pages"], 2)
            self.assertEqual(result["records_total"], 2)
            checkpoint = json.loads((ledger / "state/registry_checkpoint.json").read_text())
            self.assertEqual(checkpoint["mode"], "full")
            entities = json.loads((ledger / "state/registry_entities.json").read_text())
            self.assertEqual(len(entities), 2)
            self.assertTrue((ledger / "snapshots/registry_latest.json").exists())

    def test_registry_failure_does_not_advance_checkpoint(self):
        with tempfile.TemporaryDirectory() as tmp:
            ledger = Path(tmp)
            state = ledger / "state"
            state.mkdir()
            existing = {"updated_since": "2026-12-20T00:00:00Z", "mode": "incremental"}
            (state / "registry_checkpoint.json").write_text(json.dumps(existing))
            with patch("signal_mine.registry_miner.request_json", side_effect=FetchError("upstream unavailable", 503)):
                with self.assertRaises(FetchError):
                    RegistryMiner(ledger, datetime(2026, 12, 21, tzinfo=timezone.utc)).run()
            actual = json.loads((state / "registry_checkpoint.json").read_text())
            self.assertEqual(actual, existing)

    def test_registry_status_change_emits_event(self):
        with tempfile.TemporaryDirectory() as tmp:
            ledger = Path(tmp)
            state = ledger / "state"
            state.mkdir()
            previous = registry_record("io.acme/one", "1.0.0", "active")
            key = "io.acme/one::1.0.0"
            (state / "registry_entities.json").write_text(json.dumps({key: previous}))
            (state / "registry_checkpoint.json").write_text(json.dumps({"updated_since": "2026-12-20T00:00:00Z"}))
            changed = registry_record("io.acme/one", "1.0.0", "deprecated")
            page = {"servers": [changed], "metadata": {"count": 1, "nextCursor": None}}
            with patch("signal_mine.registry_miner.request_json", return_value=page):
                result = RegistryMiner(ledger, datetime(2026, 12, 21, tzinfo=timezone.utc)).run()
            self.assertEqual(result["events"], 1)
            event_file = ledger / "events/registry/2026/12/2026-12-21.jsonl"
            event = json.loads(event_file.read_text().splitlines()[0])
            self.assertEqual(event["kind"], "status_changed")
            self.assertEqual(event["status_after"], "deprecated")

    def test_osv_package_extraction_uses_only_versioned_npm_packages(self):
        entities = {
            "one": {
                "server": {
                    "name": "io.acme/one",
                    "packages": [
                        {"registryType": "npm", "identifier": "safe-lib", "version": "1.2.3"},
                        {"registryType": "npm", "identifier": "safe-lib", "version": "1.2.3"},
                        {"registryType": "npm", "identifier": "unknown-lib", "version": "latest"},
                        {"registryType": "pypi", "identifier": "safe-lib", "version": "1.2.3"},
                    ],
                }
            }
        }
        packages = collect_npm_packages(entities)
        self.assertEqual(len(packages), 1)
        self.assertEqual(packages[0]["package_key"], "npm::safe-lib::1.2.3")

    def test_market_snapshot_keeps_missing_values_unknown(self):
        with tempfile.TemporaryDirectory() as tmp:
            ledger = Path(tmp)
            (ledger / "state").mkdir()
            (ledger / "state/registry_entities.json").write_text(json.dumps({
                "io.acme/one::1.0.0": registry_record("io.acme/one", "1.0.0")
            }))
            (ledger / "state/github_latest.json").write_text("{}")
            (ledger / "state/osv_latest.json").write_text("{}")
            result = build_market_snapshot(ledger, datetime(2026, 12, 21, tzinfo=timezone.utc))
            snapshot = json.loads((ledger / "snapshots/market_latest.json").read_text())
            row = snapshot["servers"][0]
            self.assertEqual(result["servers"], 1)
            self.assertIsNone(row["stargazers"])
            self.assertIsNone(row["license_spdx_id"])
            self.assertIn("repository_metrics_unknown", row["risk_flags"])
            self.assertIn("unknowns", snapshot["methodology"])

    def test_npm_miner_records_daily_downloads_and_package_metadata(self):
        with tempfile.TemporaryDirectory() as tmp:
            ledger = Path(tmp)
            entities = {
                "one": {
                    "server": {
                        "name": "io.acme/one",
                        "packages": [{"registryType": "npm", "identifier": "@acme/pkg", "version": "1.2.3"}],
                    }
                }
            }
            downloads = {
                "start": "2026-12-20",
                "end": "2026-12-21",
                "downloads": [
                    {"day": "2026-12-20", "downloads": 20},
                    {"day": "2026-12-21", "downloads": 30},
                ],
            }
            metadata = {
                "version": "1.3.0",
                "license": "MIT",
                "repository": {"type": "git", "url": "git+https://github.com/acme/pkg.git"},
            }
            with patch("signal_mine.npm_miner.request_json", side_effect=[downloads, metadata]):
                result = NpmPulseMiner(
                    ledger, datetime(2026, 12, 21, tzinfo=timezone.utc), budget=10
                ).run(entities)
            self.assertEqual(result["observations"], 1)
            latest = json.loads((ledger / "state/npm_latest.json").read_text())
            record = latest["@acme/pkg"]
            self.assertEqual(record["downloads_last_7_days"], 50)
            self.assertEqual(record["downloads_last_30_days"], 50)
            self.assertEqual(record["latest_version"], "1.3.0")
            self.assertEqual(record["license"], "MIT")
            self.assertEqual(record["repository_url"], "https://github.com/acme/pkg")
            events = (ledger / "events/npm/2026/12/2026-12-21.jsonl").read_text()
            self.assertIn("npm_package_first_observed", events)

    def test_npm_miner_percent_encodes_scoped_package_slash(self):
        from signal_mine.npm_miner import _npm_record

        downloads = {"start": "2026-12-20", "end": "2026-12-21", "downloads": []}
        metadata = {
            "version": "1.0.0",
            "license": "MIT",
            "repository": {"url": "git+https://github.com/acme/scoped.git"},
        }
        seen_urls = []

        def fake_request(url, **kwargs):
            seen_urls.append(url)
            return downloads if "api.npmjs.org/downloads" in url else metadata

        with patch("signal_mine.npm_miner.request_json", side_effect=fake_request):
            _npm_record("@acme/scoped", "2026-12-21T00:00:00+00:00")

        self.assertIn("/@acme%2Fscoped", seen_urls[0])
        self.assertIn("/@acme%2Fscoped/latest", seen_urls[1])
        self.assertNotIn("/@acme/scoped", seen_urls[0])

    def test_osv_response_compaction_keeps_vulnerability_provenance(self):
        from signal_mine.osv_miner import _compact_vulnerability
        item = _compact_vulnerability({
            "id": "GHSA-1234",
            "aliases": ["CVE-2026-1234"],
            "modified": "2026-12-01T00:00:00Z",
            "summary": "Example advisory",
            "references": [{"url": "https://example.com/advisory"}],
        })
        self.assertEqual(item["id"], "GHSA-1234")
        self.assertEqual(item["source_url"], "https://osv.dev/vulnerability/GHSA-1234")
        self.assertEqual(item["aliases"], ["CVE-2026-1234"])



    def test_graph_history_and_impact(self):
        import gzip
        from signal_mine.graph import publish

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = {"v1": registry_record("org/a", "1")}
            first = publish(root, data, "20261225T000000Z")
            self.assertTrue(first["baseline"])
            data["v1"] = registry_record("org/a", "1", latest=False)
            data["v2"] = registry_record("org/a", "2")
            data["v2"]["server"]["packages"][0]["environmentVariables"] = [
                {"isRequired": True, "name": "TOKEN", "value": "never-export-this"}
            ]
            data["extra"] = registry_record("org/b", "1")
            second = publish(root, data, "20261226T000000Z")
            self.assertEqual((second["added"], second["changed"]), (1, 1))
            self.assertEqual(second["stats"]["shared"], 2)
            payload = gzip.decompress((root / "graph/latest.json.gz").read_bytes())
            self.assertNotIn(b"never-export-this", payload)
            self.assertEqual(json.loads(payload)["graph"]["org/a"][1]["1"][0], 8)
            self.assertNotIn("@@INDEX@@", (root / "graph/LEGION-Impact.html").read_text())
            self.assertEqual(len(list(root.glob("graph/history/*/*/*.json"))), 2)
            with self.assertRaises(FileExistsError):
                publish(root, data, "20261226T000000Z")

    def test_graph_no_ambiguous_target(self):
        from signal_mine.graph import compile_graph
        graph, stats = compile_graph({v: registry_record("org/a", v) for v in ("1", "2")})
        self.assertIsNone(graph["org/a"][0])
        self.assertEqual(stats["pairs"], 0)


if __name__ == "__main__":
    unittest.main()
