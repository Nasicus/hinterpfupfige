#!/usr/bin/env python3
"""Rebuilds the town list in src/data/towns.json.

Which municipalities exist: swiss-maps topojson (BFS numbers, one file per year).
Names (German label), population, canton: Wikidata.
Coordinates: swisstopo settlement ("Ort") of the same name inside the municipality, else Wikidata
(merged ones like Val-de-Ruz). Wikidata points are often arcminute-rounded (~1 km off) or just
somewhere in the municipality (Cevio, 8 km).

Usage: python3 tools/build-data.py [year]   (default 2026)
"""
import csv
import io
import json
import math
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

YEAR = sys.argv[1] if len(sys.argv) > 1 else "2026"
SWISS_MAPS = f"https://cdn.jsdelivr.net/npm/swiss-maps@4.7.0/{YEAR}/ch-combined.json"
# QLever's Wikidata mirror: query.wikidata.org takes the same query but rate-limits down to 1 req/min
WIKIDATA = "https://qlever.dev/api/wikidata"
GEOADMIN_SEARCH = "https://api3.geo.admin.ch/rest/services/api/SearchServer"
SWISSNAMES = ("https://data.geo.admin.ch/ch.swisstopo.swissnames3d/swissnames3d_2025/"
              "swissnames3d_2025_2056.csv.zip")
UA = "hinterpfupfige-data-build/1.0"
OUT = Path(__file__).resolve().parent.parent / "src" / "data" / "towns.json"

# order matters: towns refer to cantons by position (= BFS canton number - 1)
CODES = ["ZH", "BE", "LU", "UR", "SZ", "OW", "NW", "GL", "ZG", "FR", "SO", "BS", "BL",
         "SH", "AR", "AI", "SG", "GR", "AG", "TG", "TI", "VD", "VS", "NE", "GE", "JU"]

# German canton names, same order
CNAMES = ["Zürich", "Bern", "Luzern", "Uri", "Schwyz", "Obwalden", "Nidwalden", "Glarus", "Zug", "Freiburg",
          "Solothurn", "Basel-Stadt", "Basel-Landschaft", "Schaffhausen", "Appenzell Ausserrhoden",
          "Appenzell Innerrhoden", "St. Gallen", "Graubünden", "Aargau", "Thurgau", "Tessin", "Waadt", "Wallis",
          "Neuenburg", "Genf", "Jura"]

# swissNAMES3D EINWOHNERKATEGORIE, smallest first
SIZES = ["< 20", "20 bis 49", "50 bis 99", "100 bis 999", "1'000 bis 1'999", "2'000 bis 9'999",
         "10'000 bis 49'999", "50'000 bis 100'000", "> 100'000"]

# German names Wikidata doesn't use as label, keyed by BFS number
NAME_FIX = {2196: "Freiburg"}  # label is "Freiburg im Üechtland"
# (lon, lat) by BFS number where both sources miss: Lausanne's Wikidata point is rounded, the swisstopo
# polygon centre sits in Prélaz; this is Place de la Palud
COORD_FIX = {5586: (6.6323, 46.5222)}

# "mul" label is the fallback for the few items without a German one
SPARQL = """
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX ps: <http://www.wikidata.org/prop/statement/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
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
            # query services rate-limit hard at times (query.wikidata.org down to 1 req/min)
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


def name_keys(name):
    """Spellings that should match: 'Reinach (BL)' = 'Reinach BL' ~ 'Reinach', 'b.' = 'bei',
    'Saint-Imier' = 'St-Imier', 'd’Oex' = 'd'Oex'."""
    n = re.sub(r"\bb\.\s*", "bei ", name.casefold().replace("’", "'").replace("œ", "oe"))
    n = re.sub(r"\bsainte?-", lambda m: "ste-" if m[0] == "sainte-" else "st-", n)
    n = " ".join(n.replace("(", " ").replace(")", " ").split())
    keys = {n}
    m = re.fullmatch(r"(.+) ([a-z]{2})", n)
    if m and m[2].upper() in CODES:
        keys.add(m[1])
    return keys


def heads(key):
    """'lenk im simmental' -> {'lenk', 'lenk im'}; 'brig-glis' -> {'brig'}."""
    return {h for m in re.finditer(r"[ \-/–]", key) if len(h := key[:m.start()].strip()) >= 3}


def load_places():
    """swissNAMES3D settlements, as (by name key, by head of a longer name) -> [(e_km, n_km, size, name)].
    German exonyms (Genf, Sitten) included. E/N can be 2 km off the village (Tuggen), so it serves
    to find the name: search_ort has the real point."""
    req = urllib.request.Request(SWISSNAMES, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=300) as r:
        z = zipfile.ZipFile(io.BytesIO(r.read()))
    exact, longer = {}, {}
    with z.open("swissNAMES3D_PLY.csv") as f:
        for row in csv.DictReader(io.TextIOWrapper(f, "utf-8-sig"), delimiter=";"):
            if row["OBJEKTART"] != "Ort":
                continue
            size = SIZES.index(row["EINWOHNERKATEGORIE"]) if row["EINWOHNERKATEGORIE"] in SIZES else 0
            p = (float(row["E"]) / 1000, float(row["N"]) / 1000, size, row["NAME"])
            for k in name_keys(row["NAME"]):
                exact.setdefault(k, []).append(p)
                for h in heads(k):
                    longer.setdefault(h, []).append(p)
    return exact, longer


def search_ort(name):
    """geo.admin.ch label points of settlements called name or a name pair starting with it
    ('Murten Morat'), as [(LV95 km, exact)]. Cities (Zürich, Thun) have none."""
    q = urllib.parse.urlencode({"searchText": name, "type": "locations", "origins": "gazetteer",
                                "sr": "4326", "limit": 50})
    res = fetch_json(f"{GEOADMIN_SEARCH}?{q}")["results"]
    found = []
    for a in (r["attrs"] for r in res):
        m = re.match(r"<i>Ort</i> <b>(.+?)</b> ", a["label"])
        if m and (m[1] == name or m[1].startswith(name + " ")):
            found.append((lv95_km(a["lon"], a["lat"]), m[1] == name))
    return found


def coarse(c):
    return all(abs(v * 60 - round(v * 60)) < 1e-3 for v in c)


def lv95_km(lon, lat):
    """WGS84 -> Swiss LV95 in km (swisstopo approximation, ~1 m accurate)."""
    p = (lat * 3600 - 169028.66) / 10000
    l = (lon * 3600 - 26782.5) / 10000
    e = 2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3
    n = (1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p
         - 194.56 * l * l * p + 119.79 * p ** 3)
    return e / 1000, n / 1000


def wgs84(e, n):
    """Swiss LV95 in km -> (lon, lat), inverse of lv95_km."""
    y, x = (e - 2600) / 1000, (n - 1200) / 1000
    lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y ** 3
    lat = (16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x
           - 0.0447 * y * y * x - 0.0140 * x ** 3)
    return lon * 100 / 36, lat * 100 / 36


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

    country = [r for g in topo["objects"]["country"]["geometries"] for poly in polygons(g, arcs)
               for r in poly]
    country = [[lv95_km(*p) for p in r] for r in country]
    exact, longer = load_places()

    rows = fetch_json(f"{WIKIDATA}?{urllib.parse.urlencode({'query': SPARQL})}",
                      "application/sparql-results+json")["results"]["bindings"]
    wd = {}
    for r in rows:
        bfs = int(r["bfs"]["value"])
        if bfs not in geoms:
            continue  # merged away before YEAR
        e = wd.setdefault(bfs, {"name": None, "labels": set(), "coords": [], "pops": {}, "canton": None})
        e["name"] = (r.get("labelDe") or r.get("labelMul") or {}).get("value") or e["name"]
        e["labels"] |= {r[k]["value"] for k in ("labelDe", "labelMul") if k in r}
        if "coord" in r:
            m = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", r["coord"]["value"], re.I)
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

    picked, moved, unmatched = [], [], []
    for bfs, e in wd.items():
        if not (e["name"] and e["coords"] and e["pops"] and e["canton"] in CODES):
            print(f"incomplete on Wikidata, skipped: BFS {bfs} {e}", file=sys.stderr)
            continue
        polys = polygons(geoms[bfs], arcs)
        rings_km = [[lv95_km(*p) for p in r] for poly in polys for r in poly]
        name = NAME_FIX.get(bfs, e["name"])
        # Wikidata point must lie in the municipality; lakeside towns often sit just outside
        good = ([c for c in e["coords"] if inside(lv95_km(*c), rings_km)]
                or [c for c in e["coords"] if edge_dist(lv95_km(*c), rings_km) < 1.5
                    and inside(lv95_km(*c), country)])
        # border tolerance only because the topojson is simplified
        near = lambda p: inside(p[:2], rings_km) or edge_dist(p[:2], rings_km) < 0.3
        keys = {k for n in e["labels"] | {name} for k in name_keys(n)}
        # same name, else qualified ('Egg b. Zürich', 'Davos Platz'), else first part ('Brig-Glis')
        for cands in ([p for k in keys for p in exact.get(k, [])],
                      [p for k in keys for p in longer.get(k, [])],
                      [p for k in keys for h in heads(k) for p in exact.get(h, [])]):
            if hits := {p for p in cands if near(p)}:
                break
        ort = None
        if hits:
            ref = lv95_km(*good[0]) if good else None
            ort = max(hits, key=lambda p: (p[2], -math.dist(p[:2], ref) if ref else 0))
        elif good:
            unmatched.append(name)
        else:
            print(f"{e['name']}: Wikidata coordinate outside municipality, using centroid",
                  file=sys.stderr)
        picked.append((bfs, e, name, good, ort, polys))

    with ThreadPoolExecutor(4) as ex:
        ort_names = sorted({o[3] for *_, o, _ in picked if o})
        labels = dict(zip(ort_names, ex.map(search_ort, ort_names)))

    towns = []
    for bfs, e, name, good, ort, polys in picked:
        if bfs in COORD_FIX:
            lon, lat = COORD_FIX[bfs]
        elif ort:
            pts = [(not exact, math.dist(p, ort[:2]), p) for p, exact in labels[ort[3]]
                   if math.dist(p, ort[:2]) < 3]
            if pts:
                lon, lat = wgs84(*min(pts)[2])
            elif good and not coarse(good[0]):
                lon, lat = good[0]
            else:
                lon, lat = wgs84(*ort[:2])
        elif good:
            lon, lat = good[0]
        else:
            lon, lat = centroid(max((p[0] for p in polys), key=lambda r: abs(area(r))))
        if good and (d := math.dist(lv95_km(lon, lat), lv95_km(*good[0]))) > 2:
            moved.append((d, name))
        pop = int(e["pops"][max(e["pops"])])  # latest dated value
        towns.append([name, CODES.index(e["canton"]),
                      round(lat, 5), round(lon, 5), pop])

    print(f"no swisstopo settlement, Wikidata coordinate kept ({len(unmatched)}): "
          + ", ".join(sorted(unmatched)), file=sys.stderr)
    print(f"moved >2 km from Wikidata ({len(moved)}): "
          + ", ".join(f"{n} {d:.1f}" for d, n in sorted(moved, reverse=True)), file=sys.stderr)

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
    data = {"year": int(YEAR), "towns": towns, "codes": CODES, "cnames": CNAMES}
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(towns)} towns written to {OUT.name}", file=sys.stderr)


if __name__ == "__main__":
    main()
