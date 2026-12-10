#!/usr/bin/env python3
"""Compare the public fictional LEGION quote sample. Python 3.10+ and curl."""
import json
import subprocess

BASE = "https://legion-api.com/agent-commerce/"
USER_AGENT = "LEGION-procurement-demo/1"


def fetch(path, headers=(), message=None):
    command = ["curl", "--fail", "--silent", "--show-error", "--max-time", "15",
               "--user-agent", USER_AGENT]
    for header in headers:
        command.extend(["--header", header])
    if message is not None:
        command.extend(["--data-binary", json.dumps(message)])
    response = subprocess.check_output([*command, BASE + path])
    return json.loads(response) if response.strip() else None


def rpc(method, params=None, *, ident=None, protocol=None):
    message = {"jsonrpc": "2.0", "method": method}
    if ident is not None:
        message["id"] = ident
    if params is not None:
        message["params"] = params
    headers = ["Content-Type: application/json", "Accept: application/json, text/event-stream"]
    if protocol:
        headers.append(f"MCP-Protocol-Version: {protocol}")
    response = fetch("mcp", headers, message)
    if ident is None:
        return
    if not isinstance(response, dict) or response.get("id") != ident or "result" not in response:
        raise ValueError(f"{method} returned an invalid response")
    return response["result"]


def main():
    request = fetch("quote-example.json")
    saved = fetch("quote-result-example.json")
    hello = rpc("initialize", {
        "protocolVersion": "2025-11-25",
        "capabilities": {},
        "clientInfo": {"name": "legion-procurement-demo", "version": "1"},
    }, ident=1)
    protocol = hello["protocolVersion"]
    rpc("notifications/initialized", protocol=protocol)
    tool_result = rpc("tools/list", {}, ident=2, protocol=protocol)
    available = {
        tool.get("name")
        for tool in tool_result.get("tools", [])
        if isinstance(tool, dict)
    }
    expected = {
        "list_offers",
        "get_purchase_link",
        "preview_delivery_promotion",
        "promotion_evidence",
        "compare_supplier_quotes",
    }
    missing = sorted(expected - available)
    if missing:
        raise ValueError(f"the public MCP server is missing expected tools: {missing}")
    compare_tool = next(
        (tool for tool in tool_result.get("tools", [])
         if isinstance(tool, dict) and tool.get("name") == "compare_supplier_quotes"),
        None,
    )
    input_schema = compare_tool.get("inputSchema", {}) if compare_tool else {}
    properties = input_schema.get("properties", {})
    if input_schema.get("type") != "object" or "request" not in properties:
        raise ValueError("compare_supplier_quotes inputSchema must expose an object request property")
    tool_contracts = {}
    for tool in tool_result.get("tools", []):
        if not isinstance(tool, dict) or not isinstance(tool.get("name"), str):
            continue
        schema = tool.get("inputSchema", {})
        tool_contracts[tool["name"]] = {
            "properties": sorted(schema.get("properties", {})),
            "required": sorted(schema.get("required", [])),
        }
    offers_reply = rpc("tools/call", {
        "name": "list_offers",
        "arguments": {},
    }, ident=3, protocol=protocol)
    if offers_reply.get("isError"):
        raise ValueError("the public list_offers tool returned an error")
    offers_snapshot = offers_reply.get("structuredContent", {})
    if offers_snapshot.get("currency") != "EUR":
        raise ValueError("the public offer list is not denominated in EUR")
    listed_offers = offers_snapshot.get("offers", [])
    if not isinstance(listed_offers, list) or not listed_offers:
        raise ValueError("the public offer list is empty or malformed")

    catalog_checkout_routes = []
    procurement_purchase_snapshot = None
    next_ident = 4
    for listed_offer in listed_offers:
        if not isinstance(listed_offer, dict) or not isinstance(listed_offer.get("id"), str):
            raise ValueError("the public offer catalog contains a malformed offer")
        link_reply = rpc("tools/call", {
            "name": "get_purchase_link",
            "arguments": {"offer_id": listed_offer["id"]},
        }, ident=next_ident, protocol=protocol)
        next_ident += 1
        if link_reply.get("isError"):
            raise ValueError(f"get_purchase_link failed for {listed_offer['id']}")
        link_snapshot = link_reply.get("structuredContent", {})
        link_offer = link_snapshot.get("offer", {})
        for key in ("id", "price_minor", "purchase_url"):
            if link_offer.get(key) != listed_offer.get(key):
                raise ValueError(f"list_offers/get_purchase_link mismatch for {listed_offer['id']}: {key}")
        if link_snapshot.get("currency") != offers_snapshot.get("currency"):
            raise ValueError(f"currency mismatch for {listed_offer['id']}")
        catalog_checkout_routes.append({
            "id": listed_offer["id"],
            "name": listed_offer.get("name"),
            "price_minor": listed_offer.get("price_minor"),
            "currency": link_snapshot.get("currency"),
            "status": link_snapshot.get("status"),
            "purchase_url": link_offer.get("purchase_url"),
            "tax_calculated_at_checkout": link_snapshot.get("tax_calculated_at_checkout"),
            "machine_payment_enabled": link_snapshot.get("machine_payment_enabled"),
        })
        if listed_offer["id"] == "procurement-quote-evidence":
            procurement_purchase_snapshot = link_snapshot

    if procurement_purchase_snapshot is None:
        raise ValueError("the procurement quote kit is missing from the public offer catalog")
    expected_purchase = {
        "id": "procurement-quote-evidence",
        "price_minor": 700,
        "purchase_url": "https://payhip.com/b/SGMY7",
    }
    procurement_offer = procurement_purchase_snapshot.get("offer", {})
    mismatches = [
        key for key, expected_value in expected_purchase.items()
        if procurement_offer.get(key) != expected_value
    ]
    if mismatches:
        raise ValueError(f"get_purchase_link returned unexpected procurement fields: {mismatches}")
    if procurement_purchase_snapshot.get("status") != "hosted_checkout_required":
        raise ValueError("procurement kit no longer reports the expected hosted checkout flow")
    if procurement_purchase_snapshot.get("tax_calculated_at_checkout") is not True:
        raise ValueError("procurement kit checkout tax calculation is not confirmed")
    if procurement_purchase_snapshot.get("machine_payment_enabled") is not False:
        raise ValueError("procurement kit machine-payment setting changed; review the checkout flow")
    reply = rpc("tools/call", {
        "name": "compare_supplier_quotes",
        "arguments": {"request": request},
    }, ident=next_ident, protocol=protocol)
    result = reply.get("structuredContent", {})
    if reply.get("isError") or result.get("status") != "compared":
        raise ValueError("the public sample did not return comparable offers")
    if result.get("sha256") != saved.get("sha256"):
        raise ValueError("the live sample digest differs from the published example")
    print(json.dumps({
        "protocol": protocol,
        "tools": sorted(available),
        "tool_contracts": tool_contracts,
        "compare_input_properties": sorted(properties),
        "catalog_checkout_routes": catalog_checkout_routes,
        "sample_sha256": result["sha256"],
        "currency": request["currency"],
        "comparable": [{
            key: row[key] for key in ("quote_id", "units", "landed_total_minor")
        } for row in result["evidence"]["comparable"]],
        "excluded": result["evidence"]["excluded"],
        "offline_batch_guide": BASE + "fr/",
    }, indent=2))


if __name__ == "__main__":
    main()
