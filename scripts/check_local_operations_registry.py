#!/usr/bin/env python3
"""Verify the official LEGION Operations Local MCP registry record and release."""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path
import urllib.parse
import urllib.request

OWNER = "zerogemo"
REPOSITORY = "legion-mcp"
SERVER_NAME = "io.github.zerogemo/legion-operations-local"
VERSION = "0.2.0"
TAG = f"legion-operations-v{VERSION}"
BUNDLE_NAME = f"legion-operations-local-v{VERSION}.mcpb"
EXPECTED_DOWNLOAD = (
    f"https://github.com/{OWNER}/{REPOSITORY}/releases/download/{TAG}/{BUNDLE_NAME}"
)
REGISTRY_BASE = "https://registry.modelcontextprotocol.io/v0.1/servers"


def get_bytes(url: str) -> bytes:
    headers = {
        "User-Agent": "LEGION-Registry-Health-Check/1.0",
        "Accept": "application/json, text/plain, */*",
    }
    token = os.environ.get("GITHUB_TOKEN")
    if token and url.startswith("https://api.github.com/"):
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(request, timeout=20) as response:
        if response.status != 200:
            raise RuntimeError(f"GET {url} returned HTTP {response.status}")
        return response.read()


def get_json(url: str) -> dict:
    return json.loads(get_bytes(url).decode("utf-8"))


def require(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(message)


def main() -> int:
    query = urllib.parse.urlencode(
        {"search": SERVER_NAME, "version": VERSION}
    )
    snapshot_path = (
        Path(__file__).resolve().parents[1]
        / "registry"
        / f"legion-operations-local-{VERSION}.server.json"
    )
    source_snapshot = json.loads(snapshot_path.read_text(encoding="utf-8"))

    registry_payload = get_json(f"{REGISTRY_BASE}?{query}")
    entries = registry_payload.get("servers", [])
    matches = [
        item for item in entries
        if item.get("server", {}).get("name") == SERVER_NAME
        and item.get("server", {}).get("version") == VERSION
    ]
    require(len(matches) == 1, "Expected exactly one official registry record")

    record = matches[0]
    server = record["server"]
    require(server == source_snapshot, "Tracked registry snapshot differs from the active official record")
    official_meta = record.get("_meta", {}).get(
        "io.modelcontextprotocol.registry/official", {}
    )
    require(
        official_meta.get("status") == "active",
        f"Registry status is not active: {official_meta.get('status')!r}",
    )
    require(
        official_meta.get("isLatest") is True,
        "Registry record is not marked as latest",
    )

    packages = server.get("packages", [])
    package_matches = [
        package for package in packages
        if package.get("registryType") == "mcpb"
    ]
    require(len(package_matches) == 1, "Expected one MCPB package in registry record")
    package = package_matches[0]
    require(
        package.get("identifier") == EXPECTED_DOWNLOAD,
        "Registry MCPB URL does not match the published release URL",
    )

    registry_sha = package.get("fileSha256", "")
    require(
        re.fullmatch(r"[a-f0-9]{64}", registry_sha) is not None,
        "Registry MCPB SHA-256 is missing or malformed",
    )

    release_url = (
        f"https://api.github.com/repos/{OWNER}/{REPOSITORY}/releases/tags/{TAG}"
    )
    release = get_json(release_url)
    require(release.get("draft") is False, "GitHub release is still a draft")
    require(release.get("prerelease") is False, "GitHub release is prerelease")
    assets = {asset["name"]: asset for asset in release.get("assets", [])}

    require(BUNDLE_NAME in assets, "MCPB bundle is absent from GitHub Release")
    bundle_asset = assets[BUNDLE_NAME]
    require(
        bundle_asset.get("browser_download_url") == EXPECTED_DOWNLOAD,
        "GitHub Release bundle URL differs from the registry URL",
    )
    require(bundle_asset.get("state") == "uploaded", "MCPB asset is not uploaded")

    asset_digest = bundle_asset.get("digest", "")
    require(
        asset_digest == f"sha256:{registry_sha}",
        "Registry SHA-256 differs from GitHub Release asset digest",
    )

    checksum_name = f"{BUNDLE_NAME}.sha256"
    require(checksum_name in assets, "Release checksum asset is missing")
    checksum_text = get_bytes(assets[checksum_name]["browser_download_url"]).decode(
        "utf-8"
    )
    checksum_match = re.search(r"\b([a-f0-9]{64})\b", checksum_text)
    require(checksum_match is not None, "Release checksum file is malformed")
    require(
        checksum_match.group(1) == registry_sha,
        "Release .sha256 asset differs from the official registry digest",
    )

    server_manifest_asset = assets.get("server.json")
    require(server_manifest_asset is not None, "Release server.json asset is missing")
    release_manifest = json.loads(
        get_bytes(server_manifest_asset["browser_download_url"]).decode("utf-8")
    )
    require(release_manifest.get("name") == SERVER_NAME, "Release server.json name mismatch")
    require(release_manifest.get("version") == VERSION, "Release server.json version mismatch")
    release_packages = release_manifest.get("packages", [])
    require(
        any(
            item.get("registryType") == "mcpb"
            and item.get("identifier") == EXPECTED_DOWNLOAD
            and item.get("fileSha256") == registry_sha
            for item in release_packages
        ),
        "Release server.json package URL or SHA-256 mismatch",
    )

    print("LEGION Operations Local registry health: PASS")
    print(f"Server: {SERVER_NAME}@{VERSION}")
    print(f"Registry state: {official_meta.get('status')} / latest={official_meta.get('isLatest')}")
    print(f"GitHub Release: {release.get('html_url')}")
    print(f"MCPB bytes: {bundle_asset.get('size')}")
    print(f"SHA-256: {registry_sha}")
    print("Registry, GitHub Release asset, checksum and release server.json agree.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:  # noqa: BLE001
        print(f"LEGION Operations Local registry health: FAIL — {error}", file=sys.stderr)
        raise SystemExit(1)
