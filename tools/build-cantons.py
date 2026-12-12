#!/usr/bin/env python3
"""Rebuilds the canton outlines in src/data/cantons.json, for canton mode: which canton a click falls in.

From the same swiss-maps topojson as build-data.py. Per canton, in CODES order: polygons of rings of [lat, lon].

Usage: python3 tools/build-cantons.py [year]   (default 2026)
"""
import importlib.util
import json
from pathlib import Path

spec = importlib.util.spec_from_file_location("build_data", Path(__file__).with_name("build-data.py"))
bd = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bd)

OUT = Path(__file__).resolve().parent.parent / "src" / "data" / "cantons.json"
TOLERANCE = 0.001  # degrees, about 100 m: far below where anyone clicks for a canton


def simplify(pts, tol):
    """Douglas-Peucker, keeps first and last point."""
    if len(pts) < 3:
        return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1
    norm = (dx * dx + dy * dy) ** 0.5
    far, idx = 0, 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i][0] - x1, pts[i][1] - y1
        # a closed arc (first == last): distance to that point
        d = abs(dy * px - dx * py) / norm if norm else (px * px + py * py) ** 0.5
        if d > far:
            far, idx = d, i
    if far <= tol:
        return [pts[0], pts[-1]]
    return simplify(pts[:idx + 1], tol)[:-1] + simplify(pts[idx:], tol)


def main():
    topo = bd.fetch_json(bd.SWISS_MAPS)
    # per arc, not per ring: neighbours share their border's arcs, so they stay flush, without gaps to click into
    arcs = [simplify(a, TOLERANCE) for a in bd.decode_arcs(topo)]
    out = [None] * len(bd.CODES)
    for g in topo["objects"]["cantons"]["geometries"]:
        polys = bd.polygons(g, arcs)
        out[int(g["id"]) - 1] = [
            [[[round(lat, 4), round(lon, 4)] for lon, lat in r] for r in poly] for poly in polys
        ]
    assert all(out), "a canton is missing"
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(f"{OUT}: {OUT.stat().st_size // 1024} KB, {sum(len(r) for c in out for p in c for r in p)} points")


if __name__ == "__main__":
    main()
