#!/usr/bin/env python3
"""Read-only public-site and discovery monitor for LEGION.

No credentials or third-party account access are used. Fails if key public
pages, discovery metadata, IndexNow verification, or MCP registry data drift.
"""
from __future__ import annotations

import json
import re
import sys
import xml.etree.ElementTree as ET
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

BASE = "https://legion-api.com"
REGISTRY_NAME = "io.github.zerogemo/legion-agent-commerce"
REGISTRY_URL = (
    "https://registry.modelcontextprotocol.io/v0.1/servers"
    "?search=io.github.zerogemo%2Flegion-agent-commerce&version=latest"
)
INDEXNOW_KEY = "2af40579d5dce4a8f94977b8470b0352"
UA = (
    "Mozilla/5.0 (X11; Linux x86_64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158 Safari/537.36"
)
PAGES = [
    "/",
    "/products/",
    "/tlog/contract-matrix/",
    "/agent-commerce/",
    "/agent-commerce/fr/",
    "/agent-commerce/quote-comparison-guide/",
    "/agent-commerce/fr/guide-comparaison-devis/",
    "/llms.txt",
    "/robots.txt",
    "/sitemap.xml",
]
REQUIRED_SITEMAP_URLS = [
    BASE + "/products/",
    BASE + "/agent-commerce/",
    BASE + "/agent-commerce/fr/",
    BASE + "/agent-commerce/quote-comparison-guide/",
    BASE + "/agent-commerce/fr/guide-comparaison-devis/",
]


def fail(message: str) -> "NoReturn":
    print("FAIL:", message, file=sys.stderr)
    raise SystemExit(1)


def get(url: str) -> tuple[int, bytes, str]:
    req = Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    try:
        with urlopen(req, timeout=20) as response:
            data = response.read(2_000_000)
            return response.status, data, response.headers.get("Content-Type", "")
    except HTTPError as exc:
        fail(f"HTTP {exc.code} for {url}")
    except (URLError, TimeoutError) as exc:
        fail(f"Request failed for {url}: {exc}")


def main() -> None:
    pages: dict[str, str] = {}
    statuses: dict[str, int] = {}
    for path in PAGES:
        status, data, content_type = get(BASE + path)
        if status != 200:
            fail(f"{path} returned HTTP {status}")
        pages[path] = data.decode("utf-8", "replace")
        statuses[path] = status

    # Product purchase CTA and tracking.
    if "Acheter le kit · 7 € sur Payhip ↗" not in pages["/products/"]:
        fail("The Procurement €7 CTA is missing from /products/")
    for path in ("/agent-commerce/", "/agent-commerce/fr/"):
        if "utm_content=hero" not in pages[path]:
            fail(f"Hero purchase CTA tracking is missing from {path}")
        if 'hreflang="en"' not in pages[path] or 'hreflang="fr"' not in pages[path]:
            fail(f"Reciprocal language alternates are missing from {path}")

    # Procurement review and inbound integration paths.
    for path in ("/agent-commerce/", "/agent-commerce/fr/"):
        for marker in (
            "products/procurement-quote-evidence/REVIEW-WORKFLOW.md",
            "issues/new?template=procurement-integration.yml",
        ):
            if marker not in pages[path]:
                fail(f"Procurement integration link missing from {path}: {marker}")
    if "utm_source=contract_matrix" not in pages["/tlog/contract-matrix/"]:
        fail("The contract matrix no longer links to the procurement example")

    # New practical guides.
    for path in (
        "/agent-commerce/quote-comparison-guide/",
        "/agent-commerce/fr/guide-comparaison-devis/",
    ):
        html = pages[path]
        if '<link rel="canonical"' not in html:
            fail(f"Canonical link is missing from {path}")
        if '<link rel="describedby" href="/llms.txt">' not in html:
            fail(f"llms.txt describedby link is missing from {path}")
        if "utm_content=article_cta" not in html:
            fail(f"Article purchase CTA tracking is missing from {path}")
        if '"@type":"Article"' not in html:
            fail(f"Article JSON-LD is missing from {path}")

    # Agent-readable index.
    llms = pages["/llms.txt"]
    for token in (
        REGISTRY_NAME,
        "Procurement Quote Evidence Kit v1.1",
        "compare_supplier_quotes",
        "get_purchase_link",
        "hosted Payhip checkout",
        "quote-comparison-guide/",
        "guide-comparaison-devis/",
    ):
        if token not in llms:
            fail(f"llms.txt is missing required content: {token}")

    # robots.txt and sitemap.
    robots = pages["/robots.txt"]
    if "Sitemap:" not in robots or "sitemap.xml" not in robots:
        fail("robots.txt does not declare the sitemap")
    try:
        sitemap = ET.fromstring(pages["/sitemap.xml"])
    except ET.ParseError as exc:
        fail(f"sitemap.xml is invalid XML: {exc}")
    locs = {
        node.text.strip()
        for node in sitemap.iter()
        if node.tag.endswith("loc") and node.text
    }
    missing = [url for url in REQUIRED_SITEMAP_URLS if url not in locs]
    if missing:
        fail("sitemap.xml is missing: " + ", ".join(missing))

    # Public IndexNow domain-verification file.
    key_url = f"{BASE}/{INDEXNOW_KEY}.txt"
    key_status, key_data, _ = get(key_url)
    if key_status != 200 or key_data.decode("utf-8", "replace").strip() != INDEXNOW_KEY:
        fail("The public IndexNow key file failed verification")

    # Official MCP Registry active/latest record.
    registry_status, registry_data, _ = get(REGISTRY_URL)
    payload = json.loads(registry_data)
    records = payload.get("servers")
    if registry_status != 200 or not isinstance(records, list):
        fail("Official MCP Registry did not return a servers list")
    matches = [
        item for item in records
        if isinstance(item, dict)
        and item.get("server", {}).get("name") == REGISTRY_NAME
        and item.get("server", {}).get("version") == "1.0.1"
    ]
    if len(matches) != 1:
        fail(f"Expected one latest registry record for {REGISTRY_NAME}@1.0.1; found {len(matches)}")
    record = matches[0]
    official = record.get("_meta", {}).get(
        "io.modelcontextprotocol.registry/official", {}
    )
    if official.get("status") != "active" or official.get("isLatest") is not True:
        fail("Official MCP Registry listing is not active/latest")
    remotes = record["server"].get("remotes", [])
    if not any(
        item.get("type") == "streamable-http"
        and item.get("url") == BASE + "/agent-commerce/mcp"
        for item in remotes
    ):
        fail("The official MCP Registry endpoint no longer matches the live LEGION endpoint")

    print(json.dumps({
        "result": "PASS",
        "checked_pages": statuses,
        "sitemap_urls": len(locs),
        "indexnow_key": "verified",
        "registry": {
            "name": REGISTRY_NAME,
            "version": "1.0.1",
            "status": official.get("status"),
            "isLatest": official.get("isLatest"),
            "endpoint": BASE + "/agent-commerce/mcp",
        },
        "checks": [
            "live HTTP status",
            "Procurement €7 CTA",
            "hero and article UTM tracking",
            "EN/FR hreflang",
            "procurement review links, integration form and matrix attribution",
            "article canonical, describedby and JSON-LD",
            "llms.txt product and tool index",
            "robots.txt and sitemap coverage",
            "public IndexNow key",
            "official MCP Registry active/latest record",
        ],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
