import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

test("static artifact has resolvable local links, localized guides and a canonical sitemap", async () => {
  const built = await mkdtemp(join(tmpdir(), "legion-suite-"));
  const base = "https://example.com/operations/";
  try {
    execFileSync(process.execPath, ["scripts/build-suite.mjs", built], {env:{...process.env, LEGION_SITE_BASE:base}});
    const map = await readFile(join(built,"sitemap.xml"), "utf8");
    const urls = [...map.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
    assert.equal(urls.length, 16);
    assert.equal(new Set(urls).size, urls.length);
    assert.ok(urls.every((url) => url.startsWith(base)));
    const home = await readFile(join(built,"index.html"),"utf8");
    assert.equal([...home.matchAll(/href="\.\/use-cases\//g)].length, 7);
    for (const url of urls) {
      const route = url.slice(base.length);
      const html = await readFile(join(built, route.endsWith("/") || !route ? route + "index.html" : route), "utf8");
      assert.ok(html.includes('rel="canonical" href="' + url + '"'), url);
      for (const [, target] of html.matchAll(/(?:href|src)="(\.\.?\/[^"#?]*)"/g)) {
        const path = new URL(target, url).href.slice(base.length);
        assert.ok(await stat(join(built, path)), target);
      }
    }
    const guide = await readFile(join(built,"guides/fr/index.html"),"utf8");
    assert.match(guide, /<html lang="fr">/);
    assert.match(guide, /hreflang="es"/);
    assert.ok((await readFile(join(built,"robots.txt"),"utf8")).includes(base + "sitemap.xml"));
    await stat(join(built,"shared/money.mjs"));
  } finally {
    await rm(built, {recursive:true, force:true});
  }
});
