from __future__ import annotations

import json
import random
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any


USER_AGENT = "LEGION-Signal-Mine/0.1 (+https://github.com/zerogemo/legion-mcp)"


class FetchError(RuntimeError):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


def request_json(
    url: str,
    *,
    token: str | None = None,
    method: str = "GET",
    body: dict[str, Any] | None = None,
    timeout: int = 20,
    retries: int = 4,
) -> dict[str, Any]:
    payload = None if body is None else json.dumps(body).encode("utf-8")
    headers = {
        "Accept": "application/json",
        "User-Agent": USER_AGENT,
        "Accept-Encoding": "gzip",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if payload is not None:
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(url, data=payload, headers=headers, method=method)

    for attempt in range(retries + 1):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                raw = response.read()
                if response.headers.get("Content-Encoding", "").lower() == "gzip":
                    import gzip
                    raw = gzip.decompress(raw)
                decoded = json.loads(raw.decode("utf-8"))
                if not isinstance(decoded, dict):
                    raise FetchError(f"Expected JSON object from {url}")
                return decoded
        except urllib.error.HTTPError as exc:
            status = exc.code
            retryable = status in (408, 425, 429, 500, 502, 503, 504)
            if status == 403 and exc.headers.get("X-RateLimit-Remaining") == "0":
                retryable = True
            if retryable and attempt < retries:
                retry_after = exc.headers.get("Retry-After")
                delay = min(60.0, float(retry_after)) if retry_after and retry_after.isdigit() else min(30.0, 2 ** attempt + random.random())
                time.sleep(delay)
                continue
            # Do not echo response bodies: API errors may contain sensitive context.
            raise FetchError(f"HTTP {status} fetching {urllib.parse.urlsplit(url).netloc}", status) from None
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            if attempt < retries:
                time.sleep(min(20.0, 2 ** attempt + random.random()))
                continue
            raise FetchError(f"Network/JSON failure fetching {urllib.parse.urlsplit(url).netloc}: {type(exc).__name__}") from None
    raise FetchError(f"Retries exhausted for {urllib.parse.urlsplit(url).netloc}")


def with_query(url: str, params: dict[str, str]) -> str:
    separator = "&" if "?" in url else "?"
    return url + separator + urllib.parse.urlencode(params)
