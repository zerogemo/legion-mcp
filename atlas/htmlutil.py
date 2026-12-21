from __future__ import annotations

from html.parser import HTMLParser
import re


class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() in {"br", "p", "div", "tr", "td", "th", "li", "h1", "h2", "h3", "section"}:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag.lower() in {"tr", "td", "th", "li", "p", "h1", "h2", "h3"}:
            self.parts.append("\n")

    def handle_data(self, data):
        if data:
            self.parts.append(data)


def html_text(body: bytes) -> str:
    parser = TextExtractor()
    parser.feed(body.decode("utf-8", errors="replace"))
    text = "".join(parser.parts)
    return re.sub(r"[ \t\r\f\v]+", " ", text).replace("\u00a0", " ").strip()


class TableExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows: list[list[str]] = []
        self._row: list[str] | None = None
        self._cell: list[str] | None = None

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if tag == "tr":
            self._row = []
        elif tag in {"td", "th"} and self._row is not None:
            self._cell = []

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in {"td", "th"} and self._cell is not None and self._row is not None:
            self._row.append(" ".join("".join(self._cell).split()))
            self._cell = None
        elif tag == "tr" and self._row is not None:
            if self._row:
                self.rows.append(self._row)
            self._row = None

    def handle_data(self, data):
        if self._cell is not None:
            self._cell.append(data)


def html_tables(body: bytes) -> list[list[str]]:
    parser = TableExtractor()
    parser.feed(body.decode("utf-8", errors="replace"))
    return parser.rows
