#!/usr/bin/env python3
"""Rebuilds the town list in src/data/towns.json.

Which municipalities exist: swiss-maps topojson (BFS numbers, one file per year).
Names (German label, NAME_FIX for local ones), population, canton: Wikidata.
Coordinates: OpenStreetMap admin_centre, else a place node of the same name inside the municipality,
so the pin sits on the OSM basemap's label (Emmen), and on the seat where no place has its name (Näfels for
Glarus Nord). A seat named otherwise or not at all loses to a place of the Gemeinde's name: players click where the map says it
(Risch on the lake, not Rotkreuz). Else swisstopo settlement, else Wikidata: its points are often arcminute-rounded
(~1 km off) or just somewhere in the municipality (Cevio, 8 km). swisstopo label points alone put
Emmen 2 km off, in a forest.

Usage: python3 tools/build-data.py [year]   (default 2026)
"""
import csv
import io
import json
import math
import re
import subprocess
import sys
import time
import unicodedata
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
OVERPASS = ("https://overpass.osm.ch/api/interpreter",
            "https://overpass-api.de/api/interpreter")
GEOADMIN_SEARCH = "https://api3.geo.admin.ch/rest/services/api/SearchServer"
SWISSNAMES = ("https://data.geo.admin.ch/ch.swisstopo.swissnames3d/swissnames3d_2025/"
              "swissnames3d_2025_2056.csv.zip")
UA = "hinterpfupfige-data-build/1.0"
OUT = Path(__file__).resolve().parent.parent / "src" / "data" / "towns.json"
NAME_TAGS = ("name", "name:de", "alt_name", "short_name")  # of OSM places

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

FULL_POINTS_KM = 0.5  # src/geo.ts
PLACE_RANK = {"city": 4, "town": 3, "village": 2, "hamlet": 1}
STOP_WORDS = {"val", "mont", "haut", "bas", "près"}

# Names other than Wikidata's German label, keyed by BFS number: the local name instead of the German exonym
# (Genf, Delsberg)
NAME_FIX = {6621: "Genève", 6458: "Neuchâtel", 2196: "Fribourg", 6266: "Sion", 6248: "Sierre", 6711: "Delémont",
            6800: "Porrentruy", 2135: "Gruyères", 372: "Evilard", 2271: "Meyriez", 2250: "Courgevaux"}

# Halves of double names that get_halves can't find by their OSM name or tag: [lat, lon]
HALVES_FIX = {"Wünnewil-Flamatt": [46.88946, 7.31102], "Blonay – Saint-Légier": [46.47228, 6.87597],
              "Péry-La Heutte": [47.19066, 7.22557], "Uesslingen-Buch": [47.59777, 8.83753]}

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

OVERPASS_RELS = """
[out:json][timeout:120];
rel["boundary"="administrative"]["admin_level"="8"]["swisstopo:BFS_NUMMER"](45.8,5.9,47.9,10.6)->.m;
(.m; node(r.m:"admin_centre"););
out body;
"""

OVERPASS_PLACES = """
[out:json][timeout:120];
node["place"~"^(city|town|village|hamlet)$"]["name"](45.8,5.9,47.9,10.6);
out body;
"""


def fetch_json(url, accept=None, data=None, tries=4):
    headers = {"User-Agent": UA}
    if accept:
        headers["Accept"] = accept
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=headers)
            with urllib.request.urlopen(req, timeout=300) as r:
                return json.load(r)
        except urllib.error.HTTPError as err:
            if err.code not in (429, 502, 503, 504) or attempt == tries - 1:
                raise
            wait = int(err.headers.get("Retry-After") or (15 * (attempt + 1)))
            print(f"HTTP {err.code}, retrying in {wait}s", file=sys.stderr)
            time.sleep(wait)


def fetch_overpass(query):
    payload = urllib.parse.urlencode({"data": query}).encode()
    for endpoint in OVERPASS:
        try:
            res = fetch_json(endpoint, data=payload, tries=3)
            if "remark" in res:  # a timeout still answers 200, with partial elements
                raise RuntimeError(res["remark"])
            return res
        except Exception as err:
            print(f"Overpass {endpoint} failed: {err}", file=sys.stderr)
    raise RuntimeError("every Overpass endpoint failed")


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
    'Saint-Imier' = 'St-Imier', 'S. Antonino' = 'Sant'Antonino', 'd’Oex' = 'd'Oex'."""
    n = re.sub(r"\bb\.\s*", "bei ", name.casefold().replace("’", "'").replace("œ", "oe"))
    n = re.sub(r"\bsainte?-", lambda m: "ste-" if m[0] == "sainte-" else "st-", n)
    n = re.sub(r"\bs\.\s*", "sant'", n)
    n = " ".join(n.replace("(", " ").replace(")", " ").split())
    keys = {n}
    m = re.fullmatch(r"(.+) ([a-z]{2})", n)
    if m and m[2].upper() in CODES:
        keys.add(m[1])
    return keys


def heads(key):
    """'lenk im simmental' -> {'lenk', 'lenk im'}; 'brig-glis' -> {'brig'}."""
    return {h for m in re.finditer(r"[ \-/–]", key) if len(h := key[:m.start()].strip()) >= 3}


def strip_qualifier(key):
    """'wohlen bei bern' -> 'wohlen', 'langnau am albis' -> 'langnau'."""
    m = re.match(r"^(.+?)\s+(?:bei|am|im|an der|in der)\s+", key)
    return m[1] if m and len(m[1]) >= 3 else None


def split_compound(key):
    """Double names like 'brig-glis' or 'ilanz/glion' -> [(0, 'brig'), (1, 'glis')].
    Skips valley/French phrases like 'val-de-travers'."""
    if re.search(r"\b(?:de|du|des|en|sur|sous|les|la|le|lès|au|aux|d'|di)\b", key):
        return []
    segs = [s.strip() for s in re.split(r"\s*[-/–]\s*", key) if len(s.strip()) >= 3]
    if len(segs) < 2:
        return []
    return [(idx, s) for idx, s in enumerate(segs) if s not in STOP_WORDS]


def load_osm():
    """OSM municipalities by BFS number -> (admin_centre node, name), and place nodes on a 5 km grid."""
    rels_data = fetch_overpass(OVERPASS_RELS)["elements"]
    rel_nodes = {el["id"]: el for el in rels_data if el["type"] == "node"}
    osm_rels = {}
    for el in rels_data:
        if el["type"] != "relation":
            continue
        tags = el.get("tags", {})
        b = tags.get("swisstopo:BFS_NUMMER")
        if not b or not b.isdigit():
            continue
        ac = next((rel_nodes[m["ref"]] for m in el.get("members", [])
                   if m["type"] == "node" and m["role"] == "admin_centre" and m["ref"] in rel_nodes), None)
        osm_rels[int(b)] = (ac, tags.get("name"))

    return osm_rels, load_place_grid()


def load_place_grid():
    """OSM place nodes on a 5 km grid."""
    pgrid = {}
    for nd in fetch_overpass(OVERPASS_PLACES)["elements"]:
        tags = nd.get("tags", {})
        pl = tags.get("place")
        if pl not in PLACE_RANK:
            continue
        e_km, n_km = lv95_km(nd["lon"], nd["lat"])
        pop_s = tags.get("population", "").replace("'", "").replace(" ", "")
        pop = int(pop_s) if pop_s.isdigit() else 0
        inames = {tags.get(k, "") for k in NAME_TAGS} - {""}
        ikeys = {k for n in inames for k in name_keys(n)}
        label = tags["name"]  # as on the light map (lightstyle.ts)
        item = (e_km, n_km, PLACE_RANK[pl], pop, nd["lon"], nd["lat"], ikeys, label)
        pgrid.setdefault((int(e_km // 5), int(n_km // 5)), []).append(item)
    return pgrid


def squash(key):
    """'sankt silvester' = 'st. silvester' -> 'stsilvester': letters only, without accents."""
    k = unicodedata.normalize("NFKD", re.sub(r"\b(?:sankt|saint)\b", "st", key))
    return re.sub(r"[^a-z]", "", "".join(c for c in k if not unicodedata.combining(c)))


def get_variants(keys):
    """Squashed spellings a place is known by: 'wangen bei dübendorf' -> wangenbeidubendorf, wangen."""
    return {squash(k) for k in keys | {strip_qualifier(k) for k in keys} - {None} | {s for k in keys for _, s in split_compound(k)}}


def get_seat(lon, lat, name, pgrid):
    """The village the pin sits on (a hamlet only right at it) where it isn't named after the Gemeinde (Näfels for Glarus
    Nord), without qualifiers ('Schwanden GL', 'Montet (Broye)'). None where its name says it
    (Unterstammheim in Stammheim)."""
    e, n = lv95_km(lon, lat)
    near = [p for gx in range(int((e - 1) // 5), int((e + 1) // 5) + 1) for gy in range(int((n - 1) // 5), int((n + 1) // 5) + 1)
            for p in pgrid.get((gx, gy), ()) if math.dist(p[:2], (e, n)) < (0.35 if p[2] >= PLACE_RANK["village"] else 0.05)]
    if not near:
        return None
    place = min(near, key=lambda p: math.dist(p[:2], (e, n)))
    seat = re.sub(r" \(.+\)$", "", re.sub(rf" (?:{'|'.join(CODES)})$", "", place[7]))
    for a in get_variants(name_keys(name)):
        for b in get_variants(place[6] | name_keys(seat)):  # any of its names: Genf is Genève
            short, long = sorted((a, b), key=len)
            if short == long or (len(short) >= 4 and short in long):
                return None
    return seat


def get_halves(lon, lat, name, rings_km, pgrid):
    """The places a double name joins, away from the pin (Rapperswil for Rapperswil-Jona, whose pin is in Jona): [lat, lon].
    Only inside the municipality: Chavannes-près-Renens isn't Renens."""
    if name in HALVES_FIX:
        return [HALVES_FIX[name]]
    pin = lv95_km(lon, lat)
    # over the border only for a village: the topojson is simplified, but a hamlet there is a namesake (Belmont near Belmont-Broye)
    in_muni = [p for p in query_grid(pgrid, rings_km, lambda pt: inside(pt, rings_km) or edge_dist(pt, rings_km) < 0.3)
               if p[2] >= PLACE_RANK["village"] or inside(p[:2], rings_km)]
    halves = []
    for seg in dict.fromkeys(s for k in sorted(name_keys(name)) for _, s in split_compound(k)):
        found = [p for p in in_muni if seg in p[6]]
        if not found:
            continue
        p = max(found, key=lambda p: (p[2], -math.dist(p[:2], pin)))
        if math.dist(p[:2], pin) > FULL_POINTS_KM:
            halves.append([round(p[5], 5), round(p[4], 5)])
    return halves


def load_places():
    """swissNAMES3D settlements, as (by name key, by head of a longer name, 5 km grid) -> [(e_km, n_km,
    size, name)]. German exonyms (Genf, Sitten) included. E/N can be 2 km off the village (Tuggen), so it
    serves to find the name: search_ort has the real point."""
    req = urllib.request.Request(SWISSNAMES, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=300) as r:
        z = zipfile.ZipFile(io.BytesIO(r.read()))
    exact, longer, ogrid = {}, {}, {}
    with z.open("swissNAMES3D_PLY.csv") as f:
        for row in csv.DictReader(io.TextIOWrapper(f, "utf-8-sig"), delimiter=";"):
            if row["OBJEKTART"] != "Ort":
                continue
            size = SIZES.index(row["EINWOHNERKATEGORIE"]) if row["EINWOHNERKATEGORIE"] in SIZES else 0
            p = (float(row["E"]) / 1000, float(row["N"]) / 1000, size, row["NAME"])
            ogrid.setdefault((int(p[0] // 5), int(p[1] // 5)), []).append(p)
            for k in name_keys(row["NAME"]):
                exact.setdefault(k, []).append(p)
                for h in heads(k):
                    longer.setdefault(h, []).append(p)
    return exact, longer, ogrid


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


def query_grid(grid, rings_km, near):
    xs = [p[0] for r in rings_km for p in r]
    ys = [p[1] for r in rings_km for p in r]
    minx, maxx, miny, maxy = min(xs) - 0.5, max(xs) + 0.5, min(ys) - 0.5, max(ys) + 0.5
    return [
        p
        for gx in range(int(minx // 5), int(maxx // 5) + 1)
        for gy in range(int(miny // 5), int(maxy // 5) + 1)
        for p in grid.get((gx, gy), ())
        if minx <= p[0] <= maxx and miny <= p[1] <= maxy and near(p[:2])
    ]


def match_osm_place(in_muni, keys, ref):
    """Match an OSM place node inside the municipality: exact name, qualifier-stripped, or compound part."""
    stripped = {q for k in keys if (q := strip_qualifier(k))}
    parts = {}
    for k in keys:
        for idx, seg in split_compound(k):
            parts[seg] = min(parts.get(seg, idx), idx)

    exact_hits, strip_hits, part_hits = [], [], []
    for item in in_muni:
        ikeys = item[6]
        if ikeys & keys:
            exact_hits.append(item)
        elif ikeys & stripped:
            strip_hits.append(item)
        else:
            idxs = [idx for seg, idx in parts.items()
                    if any(ik == seg or ik.startswith(seg + "-") or ik.startswith(seg + " ") for ik in ikeys)]
            if idxs:
                part_hits.append((min(idxs), item))

    def get_rank(it, idx=0):
        return (it[2], it[3], -idx, -math.dist(it[:2], ref) if ref else 0)

    if exact_hits:
        best = max(exact_hits, key=get_rank)
        return (best[4], best[5]), "osm_exact"
    if strip_hits:
        best = max(strip_hits, key=get_rank)
        return (best[4], best[5]), "osm_strip"
    if part_hits:
        best = max(part_hits, key=lambda x: get_rank(x[1], x[0]))[1]
        return (best[4], best[5]), "osm_part"
    return None, None


def pick_coord(ac, keys, good, polys, rings_km, pgrid, places):
    """((lon, lat), None) or (None, swissNAMES3D Ort to look up with search_ort), and the source."""
    ref = lv95_km(*good[0]) if good else None
    # border tolerance only because the topojson is simplified
    near = lambda pt: inside(pt, rings_km) or edge_dist(pt, rings_km) < 0.3
    by_size = lambda p: (p[2], -math.dist(p[:2], ref) if ref else 0)
    coord, src = match_osm_place(query_grid(pgrid, rings_km, near), keys, ref)
    if ac and near(lv95_km(ac["lon"], ac["lat"])):
        ac_keys = {k for n in (ac.get("tags", {}).get(t) for t in NAME_TAGS) if n for k in name_keys(n)}
        if src == "osm_exact" and not ac_keys & keys:
            return coord, None, "osm_namesake"
        return (ac["lon"], ac["lat"]), None, "osm_ac"
    if coord:
        return coord, None, src
    exact, longer, ogrid = places
    # same name, else qualified ('Egg b. Zürich', 'Davos Platz'), else first part ('Brig-Glis')
    for cands in ([p for k in keys for p in exact.get(k, [])],
                  [p for k in keys for p in longer.get(k, [])],
                  [p for k in keys for h in heads(k) for p in exact.get(h, [])]):
        if hits := {p for p in cands if near(p[:2])}:
            return None, max(hits, key=by_size), "sn_match"
    if good and not coarse(good[0]):
        return good[0], None, "wd_fine"
    if in_muni := query_grid(ogrid, rings_km, near):
        return None, max(in_muni, key=by_size), "sn_biggest"
    if good:
        return good[0], None, "wd_coarse"
    return centroid(max((p[0] for p in polys), key=lambda r: abs(area(r)))), None, "centroid"


def main():
    topo = fetch_json(SWISS_MAPS)
    arcs = decode_arcs(topo)
    geoms = {int(g["id"]): g for g in topo["objects"]["municipalities"]["geometries"]
             if g.get("id") is not None}

    country = [r for g in topo["objects"]["country"]["geometries"] for poly in polygons(g, arcs)
               for r in poly]
    country = [[lv95_km(*p) for p in r] for r in country]
    osm_rels, pgrid = load_osm()
    places = load_places()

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

    picked, sources, moved = [], Counter(), []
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
        ac, rel_name = osm_rels.get(bfs, (None, None))
        keys = {k for n in e["labels"] | {name, rel_name or ""} if n for k in name_keys(n)}
        coord, ort, src = pick_coord(ac, keys, good, polys, rings_km, pgrid, places)
        if src == "centroid":
            print(f"{name}: no coordinate inside municipality, using centroid", file=sys.stderr)
        sources[src] += 1
        picked.append((e, name, good, coord, ort, rings_km))

    with ThreadPoolExecutor(4) as ex:
        ort_names = sorted({o[3] for *_, o, _ in picked if o})
        labels = dict(zip(ort_names, ex.map(search_ort, ort_names)))

    towns, rings = [], []
    for e, name, good, coord, ort, rings_km in picked:
        if coord:
            lon, lat = coord
        else:
            pts = [(not is_exact, math.dist(p, ort[:2]), p) for p, is_exact in labels[ort[3]]
                   if math.dist(p, ort[:2]) < 3]
            if pts:
                lon, lat = wgs84(*min(pts)[2])
            elif good and not coarse(good[0]):
                lon, lat = good[0]
            else:
                lon, lat = wgs84(*ort[:2])
        if good and (d := math.dist(lv95_km(lon, lat), lv95_km(*good[0]))) > 2:
            moved.append((d, name))
        pop = int(e["pops"][max(e["pops"])])  # latest dated value
        towns.append([name, CODES.index(e["canton"]),
                      round(lat, 5), round(lon, 5), pop])
        rings.append(rings_km)

    print(f"coordinate sources: {dict(sources.most_common())}", file=sys.stderr)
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

    for t, rings_km in zip(towns, rings):
        halves = get_halves(t[3], t[2], t[0], rings_km, pgrid)
        if seat := get_seat(t[3], t[2], t[0], pgrid):
            t.append(seat)
        if halves:
            t += [None] * (6 - len(t)) + [halves]

    towns.sort(key=lambda t: -t[4])
    data = {"year": int(YEAR), "towns": towns, "codes": CODES, "cnames": CNAMES}
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(towns)} towns written to {OUT.name}", file=sys.stderr)
    subprocess.run(["node", Path(__file__).with_name("label-gemeinden.mjs")], check=True)


if __name__ == "__main__":
    main()
