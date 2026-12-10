#!/usr/bin/env python3
"""Verify the published LEGION MCP Registry record against server.json.

Uses only the Python standard library. Read-only: this script never publishes,
updates, or deletes registry records.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / "server.json"
REGISTRY_BASE = "https://registry.modelcontextprotocol.io"
OFFICIAL_META_KEY = "io.modelcontextprotocol.registry/official"


def fail(message: str) -> "NoReturn":
    print(f"FAIL: {message}", file=sys.stderr)
    raise SystemExit(1)


def get_json(url: str) -> dict:
    request = Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "LEGION-MCP-registry-verifier/1.0",
        },
    )
    try:
        with urlopen(request, timeout=20) as response:
            if response.status != 200:
                fail(f"Registry returned HTTP {response.status}")
            return json.load(response)
    except HTTPError as exc:
        fail(f"Registry returned HTTP {exc.code}: {exc.reason}")
    except URLError as exc:
        fail(f"Could not reach the registry: {exc.reason}")
    except TimeoutError:
        fail("Registry request timed out")


def main() -> None:
    try:
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        fail(f"Cannot read server.json: {exc}")

    name = manifest.get("name")
    version = manifest.get("version")
    if not isinstance(name, str) or not name or not isinstance(version, str) or not version:
        fail("server.json must define a non-empty name and version")

    query = urlencode({"search": name, "version": "latest"})
    payload = get_json(f"{REGISTRY_BASE}/v0.1/servers?{query}")
    records = payload.get("servers")
    if not isinstance(records, list):
        fail("Registry response has no servers array")

    matches = [
        item for item in records
        if isinstance(item, dict)
        and isinstance(item.get("server"), dict)
        and item["server"].get("name") == name
        and item["server"].get("version") == version
    ]
    if len(matches) != 1:
        fail(f"Expected exactly one latest record for {name}@{version}; found {len(matches)}")

    record = matches[0]
    published = record["server"]
    official = record.get("_meta", {}).get(OFFICIAL_META_KEY, {})

    if official.get("status") != "active":
        fail(f"Registry status is {official.get('status')!r}, not 'active'")
    if official.get("isLatest") is not True:
        fail("Published version is not marked isLatest=true")

    fields = ("name", "title", "description", "version", "websiteUrl", "repository", "remotes")
    differences = [
        field for field in fields
        if published.get(field) != manifest.get(field)
    ]
    if differences:
        fail("Registry metadata differs from server.json: " + ", ".join(differences))

    print("PASS: official MCP Registry record is present, active, and latest.")
    print(f"Server: {name}@{version}")
    print(f"Status: {official.get('status')}; isLatest: {official.get('isLatest')}")
    for remote in published.get("remotes", []):
        print(f"Remote: {remote.get('type')} {remote.get('url')}")
    print(f"Published at: {official.get('publishedAt', 'not supplied')}")


if __name__ == "__main__":
    main()
