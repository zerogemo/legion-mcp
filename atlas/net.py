from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


USER_AGENT = "LEGION-ATLAS/0.1 (+https://github.com/zerogemo/legion-mcp; public pricing research; one daily collection)"


@dataclass(frozen=True)
class Response:
    url: str
    body: bytes
    status: int
    content_type: str
    last_modified: str | None
    body_sha256: str

    def json(self):
        return json.loads(self.body.decode("utf-8"))


def fetch(url: str, *, max_bytes: int = 12_000_000, timeout: int = 25, headers: dict[str, str] | None = None) -> Response:
    request_headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/json;q=0.9,*/*;q=0.5",
        "Accept-Encoding": "identity",
    }
    if headers:
        request_headers.update(headers)
    request = Request(
        url,
        headers=request_headers,
        method="GET",
    )
    try:
        with urlopen(request, timeout=timeout) as response:
            body = response.read(max_bytes + 1)
            if len(body) > max_bytes:
                raise ValueError(f"Response exceeded {max_bytes} byte limit: {url}")
            return Response(
                url=response.geturl(),
                body=body,
                status=int(response.status),
                content_type=response.headers.get("Content-Type", ""),
                last_modified=response.headers.get("Last-Modified"),
                body_sha256=hashlib.sha256(body).hexdigest(),
            )
    except HTTPError as exc:
        raise RuntimeError(f"HTTP {exc.code} from {url}") from exc
    except URLError as exc:
        raise RuntimeError(f"Network error for {url}: {exc.reason}") from exc
