"""Build the offline Impact index from public Signal Mine registry records."""
import base64
import collections
import gzip
import json
from pathlib import Path

from .io import canonical_json, fingerprint, write_json
from .registry_miner import official_meta
from .partitions import LIMIT


def signature(s):
    packages=set(); urls=set(); protocols=set(); required=set()
    for p in s.get('packages') or []:
        kind=p.get('registryType','?')
        key=kind+':'+str(p.get('identifier'))
        packages.add(key)
        protocols.add(kind+':'+str((p.get('transport') or {}).get('type')))
        for x in p.get('environmentVariables') or []:
            if x.get('isRequired') is True: required.add(('env',x.get('name')))
    for r in s.get('remotes') or []:
        url=str(r.get('url',''))
        urls.add(url)
        protocols.add('remote:'+str(r.get('type')))
        for x in r.get('headers') or []:
            if x.get('isRequired') is True: required.add(('header',str(x.get('name')).lower()))
    return packages,urls,protocols,required

def delta(a,b):
    return sum(1<<i for i,(x,y) in enumerate(zip(a,b)) if x!=y)


def links(server, sig):
    """Stable identifiers, without emitting endpoints or credential values."""
    packages, urls, _, _ = sig
    repo = server.get("repository") or {}
    url = (repo.get("url") or repo.get("uri")) if isinstance(repo, dict) else repo
    keys = [("P", p) for p in packages if not p.endswith(":None")]
    keys.extend(("U", u) for u in urls if u and u != "None")
    if isinstance(url, str) and url.strip():
        keys.append(("R", url.strip().rstrip("/").removesuffix(".git")))
    return sorted(kind + fingerprint(key)[:24] for kind, key in keys)


def compile_graph(entities):
    groups = collections.defaultdict(list)
    for record in entities.values():
        groups[record["server"]["name"]].append(record)
    if not groups:
        raise ValueError("Empty registry")
    stats = collections.Counter(names=len(groups), versions=len(entities), pairs=0,
                                changes=0, distinct=0, edges=0)
    degree = collections.Counter()
    graph = {}
    for name in sorted(groups):
        rows = groups[name]
        latest = [r for r in rows if official_meta(r).get("isLatest") is True]
        target = latest[0] if len(latest) == 1 and official_meta(latest[0]).get("status") == "active" else None
        ref = signature(target["server"]) if target else None
        tv = target["server"]["version"] if target else None
        versions = {}
        resources = set()
        for row in rows:
            server = row["server"]
            version = server["version"]
            if version in versions:
                raise ValueError("Duplicate name/version")
            sig = signature(server)
            mask = delta(sig, ref) if ref and any(ref) and any(sig) else -1
            if official_meta(row).get("status") != "active":
                mask = -2
            ids = links(server, sig)
            versions[version] = [mask, ids]
            resources.update(ids)
            stats["edges"] += len(ids)
            if version != tv and mask >= 0:
                stats["pairs"] += 1
                stats["changes"] += int(mask > 0)
        stats["distinct"] += int(any(v[0] > 0 for v in versions.values()))
        degree.update(resources)
        graph[name] = [tv, versions]
    stats["resources"] = len(degree)
    stats["shared"] = sum(d > 1 for d in degree.values())
    return graph, dict(stats)


def publish(ledger, entities, run_id):
    root = Path(ledger) / "graph"
    root.mkdir(exist_ok=True)
    index = root / "latest.json.gz"
    archive = root / "history" / run_id[:4] / run_id[4:6] / (run_id + ".json")
    if archive.exists():
        raise FileExistsError(archive)
    if not index.exists() and (root / "latest.json").exists():
        raise ValueError("Missing previous graph")
    graph, stats = compile_graph(entities)
    previous = {}
    if index.exists():
        with gzip.open(index, "rt", encoding="utf-8") as f:
            previous = json.load(f)
        if previous["schema"] != 1 or previous["run"] >= run_id:
            raise ValueError("Incompatible or non-increasing graph run")
    old = previous.get("graph", {})
    added = sorted(graph.keys() - old.keys()) if previous else []
    removed = sorted(old.keys() - graph.keys())
    changed = sorted(k for k in graph.keys() & old.keys() if graph[k] != old[k])
    summary = dict(schema=1, run=run_id, previous=previous.get("run"), stats=stats,
                   added=len(added), removed=len(removed), changed=len(changed),
                   baseline=not previous)
    blob = gzip.compress(canonical_json(dict(summary, graph=graph)).encode(), compresslevel=5, mtime=0)
    html = Path(__file__).with_name("impact.html").read_text(encoding="utf-8")
    page = html.replace("@@INDEX@@", base64.b64encode(blob).decode()).replace("@@RUN@@", run_id)
    if "@@INDEX@@" not in html or max(len(blob), len(page.encode())) > LIMIT:
        raise ValueError("Impact output missing or too large")
    index.write_bytes(blob)
    (root / "LEGION-Impact.html").write_text(page, encoding="utf-8")
    write_json(archive, dict(summary, added_names=added, removed_names=removed, changed_names=changed))
    write_json(root / "latest.json", summary)
    return summary
