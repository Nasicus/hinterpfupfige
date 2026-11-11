#!/usr/bin/env python3
"""Rebuilds the town list embedded in index.html (in place).

Which municipalities exist: swiss-maps topojson (BFS numbers, one file per year).
Names (German label), coordinates, population, canton: Wikidata.

Usage: python3 tools/build-data.py [year]   (default 2026)
"""
import json
import math
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

YEAR = sys.argv[1] if len(sys.argv) > 1 else "2026"
SWISS_MAPS = f"https://cdn.jsdelivr.net/npm/swiss-maps@4.7.0/{YEAR}/ch-combined.json"
WIKIDATA = "https://query.wikidata.org/sparql"
UA = "gemeinde-guesser-data-build/1.0"
INDEX = Path(__file__).resolve().parent.parent / "index.html"

# order matters: index.html refers to cantons by position (= BFS canton number - 1)
CODES = ["ZH", "BE", "LU", "UR", "SZ", "OW", "NW", "GL", "ZG", "FR", "SO", "BS", "BL",
         "SH", "AR", "AI", "SG", "GR", "AG", "TG", "TI", "VD", "VS", "NE", "GE", "JU"]

# German names Wikidata doesn't use as label, keyed by BFS number
NAME_FIX = {2196: "Freiburg"}  # label is "Freiburg im Üechtland"

# "mul" label is the fallback for the few items without a German one
SPARQL = """
SELECT ?bfs ?labelDe ?labelMul ?coord ?pop ?popdate ?cantonCode WHERE {
  ?item wdt:P771 ?bfs ; wdt:P31 wd:Q70208 .
  OPTIONAL { ?item rdfs:label ?labelDe FILTER(LANG(?labelDe) = "de") }
  OPTIONAL { ?item rdfs:label ?labelMul FILTER(LANG(?labelMul) = "mul") }
  OPTIONAL { ?item wdt:P625 ?coord }
  OPTIONAL { ?item p:P1082 ?ps . ?ps ps:P1082 ?pop . OPTIONAL { ?ps pq:P585 ?popdate } }
  OPTIONAL { ?item wdt:P131+ ?canton . ?canton wdt:P31 wd:Q23058 ; wdt:P300 ?cantonCode }
}
"""


def fetch_json(url, accept=None, tries=4):
    headers = {"User-Agent": UA}
    if accept:
        headers["Accept"] = accept
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=300) as r:
                return json.load(r)
        except urllib.error.HTTPError as err:
            # the Wikidata query service rate-limits hard at times (down to 1 req/min)
            if err.code != 429 or attempt == tries - 1:
                raise
            wait = int(err.headers.get("Retry-After") or 60)
            print(f"rate-limited, retrying in {wait}s", file=sys.stderr)
            time.sleep(wait)


def decode_arcs(topo):
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    return arcs


def polygons(geom, arcs):
    def ring(ids):
        pts = []
        for i in ids:
            a = arcs[i] if i >= 0 else arcs[~i][::-1]
            pts.extend(a if not pts else a[1:])
        return pts

    if geom["type"] == "Polygon":
        return [[ring(r) for r in geom["arcs"]]]
    if geom["type"] == "MultiPolygon":
        return [[ring(r) for r in p] for p in geom["arcs"]]
    return []


def lv95_km(lon, lat):
    """WGS84 -> Swiss LV95 in km (swisstopo approximation, ~1 m accurate)."""
    p = (lat * 3600 - 169028.66) / 10000
    l = (lon * 3600 - 26782.5) / 10000
    e = 2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3
    n = (1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p
         - 194.56 * l * l * p + 119.79 * p ** 3)
    return e / 1000, n / 1000


def inside(pt, rings):
    x, y = pt
    hit = False
    for r in rings:
        for (x1, y1), (x2, y2) in zip(r, r[1:]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                hit = not hit
    return hit


def edge_dist(pt, rings):
    x, y = pt
    best = math.inf
    for r in rings:
        for (x1, y1), (x2, y2) in zip(r, r[1:]):
            dx, dy = x2 - x1, y2 - y1
            t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy or 1e-12)))
            best = min(best, math.hypot(x - x1 - t * dx, y - y1 - t * dy))
    return best


def area(r):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:])) / 2


def centroid(r):
    a = area(r)
    cx = sum((p[0] + q[0]) * (p[0] * q[1] - q[0] * p[1]) for p, q in zip(r, r[1:]))
    cy = sum((p[1] + q[1]) * (p[0] * q[1] - q[0] * p[1]) for p, q in zip(r, r[1:]))
    return cx / (6 * a), cy / (6 * a)


def main():
    topo = fetch_json(SWISS_MAPS)
    arcs = decode_arcs(topo)
    geoms = {int(g["id"]): g for g in topo["objects"]["municipalities"]["geometries"]
             if g.get("id") is not None}

    rows = fetch_json(f"{WIKIDATA}?{urllib.parse.urlencode({'query': SPARQL})}",
                      "application/sparql-results+json")["results"]["bindings"]
    wd = {}
    for r in rows:
        bfs = int(r["bfs"]["value"])
        if bfs not in geoms:
            continue  # merged away before YEAR
        e = wd.setdefault(bfs, {"name": None, "coords": [], "pops": {}, "canton": None})
        e["name"] = (r.get("labelDe") or r.get("labelMul") or {}).get("value") or e["name"]
        if "coord" in r:
            m = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", r["coord"]["value"])
            c = (float(m[1]), float(m[2]))
            if c not in e["coords"]:
                e["coords"].append(c)
        if "pop" in r:
            # some items have two figures for the same date; max keeps reruns stable
            d = r.get("popdate", {}).get("value", "")
            e["pops"][d] = max(e["pops"].get(d, 0), float(r["pop"]["value"]))
        if "cantonCode" in r:
            e["canton"] = r["cantonCode"]["value"].removeprefix("CH-")

    # Kommunanzen (shared territory) show up here too, they're not towns
    missing = sorted(set(geoms) - set(wd))
    if missing:
        print(f"not on Wikidata as municipality, skipped: BFS {missing}", file=sys.stderr)

    towns = []
    for bfs, e in wd.items():
        if not (e["name"] and e["coords"] and e["pops"] and e["canton"] in CODES):
            print(f"incomplete on Wikidata, skipped: BFS {bfs} {e}", file=sys.stderr)
            continue
        polys = polygons(geoms[bfs], arcs)
        rings_km = [[lv95_km(*p) for p in r] for poly in polys for r in poly]
        # Wikidata point must lie in the municipality; lakeside towns often sit just outside
        good = ([c for c in e["coords"] if inside(lv95_km(*c), rings_km)]
                or [c for c in e["coords"] if edge_dist(lv95_km(*c), rings_km) < 1.5])
        if good:
            lon, lat = good[0]
        else:
            lon, lat = centroid(max((p[0] for p in polys), key=lambda r: abs(area(r))))
            print(f"{e['name']}: Wikidata coordinate outside municipality, using centroid",
                  file=sys.stderr)
        pop = int(e["pops"][max(e["pops"])])  # latest dated value
        towns.append([NAME_FIX.get(bfs, e["name"]), CODES.index(e["canton"]),
                      round(lat, 5), round(lon, 5), pop])

    # Wikidata labels often keep the official "Goldach SG" suffix even when the name is unique
    names = Counter(t[0] for t in towns)
    suffixed = Counter(m[1] for t in towns if (m := re.fullmatch(r"(.+) ([A-Z]{2})", t[0])))
    for t in towns:
        m = re.fullmatch(r"(.+) ([A-Z]{2})", t[0])
        if m and m[2] in CODES and names[m[1]] == 0 and suffixed[m[1]] == 1:
            t[0] = m[1]
    dupes = Counter(t[0] for t in towns)
    for t in towns:
        if dupes[t[0]] > 1:
            t[0] += " " + CODES[t[1]]

    towns.sort(key=lambda t: -t[4])
    data = json.dumps(towns, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html, n = re.subn(r"const TOWNS_RAW = .*?;\n", lambda _: f"const TOWNS_RAW = {data};\n",
                      INDEX.read_text(), count=1, flags=re.S)
    if n != 1:
        sys.exit("TOWNS_RAW not found in index.html")
    INDEX.write_text(html)
    print(f"{len(towns)} towns written to {INDEX.name}", file=sys.stderr)


if __name__ == "__main__":
    main()
