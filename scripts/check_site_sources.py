#!/usr/bin/env python3
"""Offline validation for LEGION GitHub Pages product and discovery sources."""
from __future__ import annotations

import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
BASE = "https://zerogemo.github.io/legion-mcp/"
EN_PATH = SITE / "procurement-quote-evidence" / "index.html"
FR_PATH = SITE / "procurement-quote-evidence" / "fr" / "index.html"


def fail(message: str) -> "NoReturn":
    print("FAIL:", message, file=sys.stderr)
    raise SystemExit(1)


def read(path: Path) -> str:
    if not path.is_file():
        fail(f"Missing file: {path.relative_to(ROOT)}")
    return path.read_text(encoding="utf-8")


def json_ld(html: str, label: str) -> dict:
    match = re.search(
        r'<script\s+type="application/ld\\+json">\s*(.*?)\s*</script>',
        html,
        re.DOTALL | re.IGNORECASE,
    )
    if not match:
        fail(f"Product JSON-LD is missing from {label}")
    try:
        data = json.loads(match.group(1))
    except json.JSONDecodeError as exc:
        fail(f"Invalid JSON-LD in {label}: {exc}")
    if data.get("@type") != "Product":
        fail(f"JSON-LD type is not Product in {label}")
    offer = data.get("offers", {})
    if offer.get("price") != "7.00" or offer.get("priceCurrency") != "EUR":
        fail(f"Wrong product price/currency in {label}")
    if offer.get("url") != "https://payhip.com/b/SGMY7":
        fail(f"Wrong canonical checkout URL in {label}")
    return data


def main() -> None:
    en = read(EN_PATH)
    fr = read(FR_PATH)
    home = read(SITE / "index.html")
    llms = read(SITE / "llms.txt")
    robots = read(SITE / "robots.txt")
    readme = read(ROOT / "products" / "procurement-quote-evidence" / "README.md")

    checks = {
        "English canonical": 'href="' + BASE + "procurement-quote-evidence/" + '"' in en,
        "French canonical": 'href="' + BASE + "procurement-quote-evidence/fr/" + '"' in fr,
        "English hreflang EN/FR": 'hreflang="en"' in en and 'hreflang="fr"' in en,
        "French hreflang EN/FR": 'hreflang="en"' in fr and 'hreflang="fr"' in fr,
        "English Payhip CTA": "https://payhip.com/b/SGMY7?utm_source=github_pages" in en,
        "French Payhip CTA": "https://payhip.com/b/SGMY7?utm_source=github_pages" in fr,
        "English free demo CTA": "Try the free one-item demo" in en,
        "French free demo CTA": "Tester la démo gratuite" in fr,
        "MCP directory link": "mcpservers.org/servers/github-com-zerogemo-legion-mcp-tree-main-products-procurement-quote-evidence" in en,
        "Batch limits visible": "100 line items" in en and "15 supplier offers" in en,
        "No-authenticity boundary visible": "does not authenticate a supplier" in en,
        "Home page link": "./procurement-quote-evidence/" in home,
        "AI discovery English link": "procurement-quote-evidence/" in llms,
        "AI discovery French link": "procurement-quote-evidence/fr/" in llms,
        "AI discovery price": "€7 EUR before applicable taxes" in llms,
        "Robots declares sitemap": "Sitemap:" in robots and "sitemap.xml" in robots,
        "README points to English page": "zerogemo.github.io/legion-mcp/procurement-quote-evidence/" in readme,
        "README points to French page": "zerogemo.github.io/legion-mcp/procurement-quote-evidence/fr/" in readme,
    }
    for label, passed in checks.items():
        if not passed:
            fail(label)

    en_json = json_ld(en, "English product page")
    fr_json = json_ld(fr, "French product page")
    if en_json.get("name") != fr_json.get("name"):
        fail("English and French Product JSON-LD names differ")

    sitemap_path = SITE / "sitemap.xml"
    try:
        sitemap = ET.fromstring(read(sitemap_path))
    except ET.ParseError as exc:
        fail(f"Invalid sitemap.xml: {exc}")
    locations = {
        node.text.strip()
        for node in sitemap.iter()
        if node.tag.endswith("loc") and node.text
    }
    required = {
        BASE + "procurement-quote-evidence/",
        BASE + "procurement-quote-evidence/fr/",
    }
    missing = required - locations
    if missing:
        fail("Sitemap is missing: " + ", ".join(sorted(missing)))

    print(json.dumps({
        "result": "PASS",
        "source_pages": ["procurement-quote-evidence/", "procurement-quote-evidence/fr/"],
        "schema_org": {"type": "Product", "price": "7.00", "currency": "EUR"},
        "sitemap_urls": len(locations),
        "checks_passed": len(checks) + 2,
        "checks": list(checks) + ["valid Product JSON-LD (EN/FR)", "sitemap contains both localized URLs"],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
