#!/usr/bin/env python3
"""Verify every published LEGION Operations Local registry version and release."""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

OWNER = "zerogemo"
REPOSITORY = "legion-mcp"
SERVER_NAME = "io.github.zerogemo/legion-operations-local"
VERSIONS = ("0.2.0", "0.3.0", "0.4.0", "0.5.0")
REGISTRY_BASE = "https://registry.modelcontextprotocol.io/v0.1/servers"


def get_bytes(url: str) -> bytes:
    headers = {
        "User-Agent": "LEGION-Registry-Health-Check/2.0",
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


def verify_version(version: str, expected_latest: bool | None, allow_not_published: bool) -> bool:
    tag = f"legion-operations-v{version}"
    bundle_name = f"legion-operations-local-v{version}.mcpb"
    expected_download = (
        f"https://github.com/{OWNER}/{REPOSITORY}/releases/download/{tag}/{bundle_name}"
    )
    query = urllib.parse.urlencode({"search": SERVER_NAME, "version": version})
    registry_payload = get_json(f"{REGISTRY_BASE}?{query}")
    entries = registry_payload.get("servers", [])
    matches = [
        item for item in entries
        if item.get("server", {}).get("name") == SERVER_NAME
        and item.get("server", {}).get("version") == version
    ]

    if not matches and allow_not_published:
        print(f"Registry version {version}: not published yet; skipped.")
        return False

    require(len(matches) == 1, f"Expected exactly one official registry record for {version}")
    record = matches[0]
    server = record["server"]
    snapshot_path = (
        Path(__file__).resolve().parents[1]
        / "registry"
        / f"legion-operations-local-{version}.server.json"
    )
    require(snapshot_path.is_file(), f"Tracked registry snapshot is missing for {version}")
    source_snapshot = json.loads(snapshot_path.read_text(encoding="utf-8"))
    require(server == source_snapshot, f"Tracked registry snapshot differs from official record for {version}")

    official_meta = record.get("_meta", {}).get(
        "io.modelcontextprotocol.registry/official", {}
    )
    require(
        official_meta.get("status") == "active",
        f"Registry status for {version} is not active: {official_meta.get('status')!r}",
    )
    if expected_latest is not None:
        require(
            official_meta.get("isLatest") is expected_latest,
            f"Registry isLatest status is incorrect for {version}",
        )

    packages = server.get("packages", [])
    package_matches = [
        package for package in packages
        if package.get("registryType") == "mcpb"
    ]
    require(len(package_matches) == 1, f"Expected one MCPB package for {version}")
    package = package_matches[0]
    require(
        package.get("identifier") == expected_download,
        f"Registry MCPB URL does not match the published release URL for {version}",
    )

    registry_sha = package.get("fileSha256", "")
    require(
        re.fullmatch(r"[a-f0-9]{64}", registry_sha) is not None,
        f"Registry MCPB SHA-256 is missing or malformed for {version}",
    )

    release_url = (
        f"https://api.github.com/repos/{OWNER}/{REPOSITORY}/releases/tags/{tag}"
    )
    release = get_json(release_url)
    require(release.get("draft") is False, f"GitHub release {version} is still a draft")
    require(release.get("prerelease") is False, f"GitHub release {version} is prerelease")
    assets = {asset["name"]: asset for asset in release.get("assets", [])}

    require(bundle_name in assets, f"MCPB bundle is absent from GitHub Release {version}")
    bundle_asset = assets[bundle_name]
    require(
        bundle_asset.get("browser_download_url") == expected_download,
        f"GitHub Release bundle URL differs from registry URL for {version}",
    )
    require(bundle_asset.get("state") == "uploaded", f"MCPB asset is not uploaded for {version}")
    require(
        bundle_asset.get("digest") == f"sha256:{registry_sha}",
        f"Registry SHA-256 differs from GitHub Release asset digest for {version}",
    )

    checksum_name = f"{bundle_name}.sha256"
    require(checksum_name in assets, f"Release checksum asset is missing for {version}")
    checksum_text = get_bytes(assets[checksum_name]["browser_download_url"]).decode("utf-8")
    checksum_match = re.search(r"\b([a-f0-9]{64})\b", checksum_text)
    require(checksum_match is not None, f"Release checksum file is malformed for {version}")
    require(
        checksum_match.group(1) == registry_sha,
        f"Release .sha256 asset differs from official registry digest for {version}",
    )

    server_manifest_asset = assets.get("server.json")
    require(server_manifest_asset is not None, f"Release server.json is missing for {version}")
    release_manifest = json.loads(
        get_bytes(server_manifest_asset["browser_download_url"]).decode("utf-8")
    )
    require(release_manifest.get("name") == SERVER_NAME, f"Release server.json name mismatch for {version}")
    require(release_manifest.get("version") == version, f"Release server.json version mismatch for {version}")
    release_packages = release_manifest.get("packages", [])
    require(
        any(
            item.get("registryType") == "mcpb"
            and item.get("identifier") == expected_download
            and item.get("fileSha256") == registry_sha
            for item in release_packages
        ),
        f"Release server.json package URL or SHA-256 mismatch for {version}",
    )

    print(f"Registry version {version}: PASS")
    print(f"  Status: {official_meta.get('status')} / latest={official_meta.get('isLatest')}")
    print(f"  GitHub Release: {release.get('html_url')}")
    print(f"  MCPB bytes: {bundle_asset.get('size')}")
    print(f"  SHA-256: {registry_sha}")
    return True


def version_key(version: str) -> tuple[int, ...]:
    return tuple(int(part) for part in version.split("."))


def main() -> int:
    found = []
    for version in VERSIONS:
        present = verify_version(
            version,
            expected_latest=None,  # Check version ordering after discovery.
            allow_not_published=(version != VERSIONS[0]),
        )
        if present:
            found.append(version)

    require(bool(found), "No published LEGION Operations Local version was found")
    latest = max(found, key=version_key)

    # Re-check isLatest metadata against the actual newest published version.
    for version in found:
        if version == latest:
            verify_latest_state(version, True)
        else:
            verify_latest_state(version, False)

    print("LEGION Operations Local registry health: PASS")
    print(f"Published versions: {', '.join(found)}")
    print(f"Latest version: {latest}")
    print("Registry, source snapshots, GitHub release assets, checksums and release server.json files agree.")
    return 0


def verify_latest_state(version: str, expected_latest: bool) -> None:
    query = urllib.parse.urlencode({"search": SERVER_NAME, "version": version})
    payload = get_json(f"{REGISTRY_BASE}?{query}")
    matches = [
        item for item in payload.get("servers", [])
        if item.get("server", {}).get("name") == SERVER_NAME
        and item.get("server", {}).get("version") == version
    ]
    require(len(matches) == 1, f"Registry version {version} disappeared during verification")
    meta = matches[0].get("_meta", {}).get("io.modelcontextprotocol.registry/official", {})
    require(
        meta.get("isLatest") is expected_latest,
        f"Registry isLatest state does not match version ordering for {version}",
    )


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:  # noqa: BLE001
        print(f"LEGION Operations Local registry health: FAIL — {error}", file=sys.stderr)
        raise SystemExit(1)
