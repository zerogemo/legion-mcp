from __future__ import annotations

from urllib.parse import urlencode

from atlas.net import fetch
from atlas.schema import make_observation, utc_now


AGENT_ID = "gpu-price-azure-retail"
API_ROOT = "https://prices.azure.com/api/retail/prices"
# Fixed SKU/region targets keep the unauthenticated daily API collection bounded.
TARGETS = (
    ("Standard_NC24ads_A100_v4", "A100", "eastus"),
    ("Standard_NC24ads_A100_v4", "A100", "westeurope"),
    ("Standard_ND96amsr_A100_v4", "A100", "eastus"),
    ("Standard_ND96amsr_A100_v4", "A100", "westeurope"),
    ("Standard_ND96isr_H100_v5", "H100", "eastus"),
    ("Standard_ND96isr_H100_v5", "H100", "westeurope"),
)


def _query_url(sku: str, region: str) -> str:
    filters = (
        "serviceName eq 'Virtual Machines' "
        f"and armSkuName eq '{sku}' "
        f"and armRegionName eq '{region}' "
        "and priceType eq 'Consumption'"
    )
    return API_ROOT + "?" + urlencode({"$filter": filters})


def parse_items(
    items: list[dict],
    *,
    sku: str,
    gpu_model: str,
    region: str,
    collected_at: str,
    body_sha256: str,
    source_url: str,
    last_modified: str | None = None,
):
    observations = []
    for item in items:
        if item.get("serviceName") != "Virtual Machines":
            continue
        if item.get("armSkuName") != sku or item.get("priceType") not in {"Consumption", "consumption"}:
            continue
        currency = str(item.get("currencyCode", "USD")).upper()
        unit_text = str(item.get("unitOfMeasure", ""))
        if "hour" not in unit_text.lower():
            continue
        amount = item.get("retailPrice")
        if amount is None:
            continue
        effective = item.get("effectiveStartDate")
        excerpt_fields = {
            "armSkuName": sku,
            "armRegionName": region,
            "meterName": item.get("meterName"),
            "retailPrice": amount,
            "currencyCode": currency,
            "unitOfMeasure": unit_text,
            "effectiveStartDate": effective,
            "productName": item.get("productName"),
            "skuName": item.get("skuName"),
        }
        observations.append(make_observation(
            provider_id="azure",
            provider_name="Microsoft Azure",
            agent_id=AGENT_ID,
            entity_id=f"azure:{sku}:{region}:{item.get('meterId', item.get('skuId', 'unknown'))}",
            resource_name=str(item.get("productName") or sku),
            gpu_model=f"NVIDIA {gpu_model}",
            gpu_memory_gb=None,
            gpu_count=None,
            region=str(item.get("location") or region),
            region_code=region,
            billing_model="on_demand",
            price_value=amount,
            currency=currency,
            unit="instance-hour",
            collected_at=collected_at,
            source_url=source_url,
            source_body_sha256=body_sha256,
            source_excerpt=str(excerpt_fields),
            source_last_modified=last_modified,
            source_effective_at=effective,
            source_metadata={
                "arm_sku_name": sku,
                "meter_name": item.get("meterName"),
                "sku_name": item.get("skuName"),
                "service_name": item.get("serviceName"),
                "unit_of_measure": unit_text,
                "price_type": item.get("priceType"),
                "is_primary_meter_region": item.get("isPrimaryMeterRegion"),
                "price_scope": "whole VM instance; not GPU-only",
            },
        ))
    return observations


def run(collected_at: str | None = None):
    collected_at = collected_at or utc_now()
    observations = []
    failures = []
    for sku, model, region in TARGETS:
        url = _query_url(sku, region)
        try:
            response = fetch(url, max_bytes=2_000_000, timeout=25)
            payload = response.json()
            items = payload.get("Items", payload.get("items", []))
            observations.extend(parse_items(
                items,
                sku=sku,
                gpu_model=model,
                region=region,
                collected_at=collected_at,
                body_sha256=response.body_sha256,
                source_url=response.url,
                last_modified=response.last_modified,
            ))
        except Exception as exc:
            failures.append({"target": f"{sku}:{region}", "error_type": type(exc).__name__, "message": str(exc)[:240]})
    if not observations and failures:
        raise RuntimeError(f"Azure miner failed for all targets ({len(failures)} errors)")
    return observations, failures
