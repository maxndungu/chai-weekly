"""What the year-end clip shows, from the same data as tools/year_review.py:
    python3 tools/year_clip/data.py 2026 > data.json"""
import csv, importlib.util, json, sys
from collections import defaultdict
from pathlib import Path

here = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("year_review", here.parent / "year_review.py")
yr = importlib.util.module_from_spec(spec); spec.loader.exec_module(yr)

year = int(sys.argv[1]) if len(sys.argv) > 1 else 2026
S = yr.sales()
cur = [dict(n=n, **v) for (y, n), v in sorted(S.items()) if y == year and v.get("p")]
prev = [dict(n=n, **v) for (y, n), v in sorted(S.items()) if y == year - 1 and v.get("p")]
a, kg = yr.wavg(cur)
pa, pkg = yr.wavg(prev)
both = lambda L: (sum(s["kg"] for s in L if s.get("off") and s.get("kg")), sum(s["off"] for s in L if s.get("off") and s.get("kg")))
so, of = both(cur); pso, pof = both(prev)
M = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
day = lambda d: f"{int(d[8:10])} {M[int(d[5:7]) - 1]}" if d else ""
hi, lo = max(cur, key=lambda s: s["p"]), min(cur, key=lambda s: s["p"])

og = defaultdict(lambda: [0.0, 0.0])
for r in yr.rows("mombasa_origin_sales.csv"):
    y, sold, p = int(r["year"]), yr.f(r["sold_kg"]) or 0, yr.f(r["avg_usc"])
    if y in (year, year - 1) and p and sold:
        og[(y, r["origin"])][0] += p / 100 * sold
        og[(y, r["origin"])][1] += sold
avg = lambda y, c: og[(y, c)][0] / og[(y, c)][1] if og[(y, c)][1] else None
def bars(codes):
    out = []
    for c, name in codes:
        v, w = avg(year, c), avg(year - 1, c)
        if v:
            out.append({"name": name, "v": round(v, 2), "d": round(v - w, 2) if w else None})
    return out

json.dump({
    "year": year,
    "avg": round(a, 2), "prevAvg": round(pa, 2), "kg": kg, "prevKg": pkg,
    "abs": round(so / of * 100, 1) if of else None, "prevAbs": round(pso / pof * 100, 1) if pof else None,
    "hi": {"n": hi["n"], "p": hi["p"], "d": day(hi.get("date", ""))}, "lo": {"n": lo["n"], "p": lo["p"], "d": day(lo.get("date", ""))},
    "sales": [[s["n"], s["p"]] for s in cur], "prevSales": [[s["n"], s["p"]] for s in prev],
    "groups": bars([("KE-E", "KTDA, east of the Rift"), ("KE-W", "KTDA, west of the Rift"), ("KE-ES", "Estates"), ("KE-IN", "Independent factories")]),
    "origins": sorted(bars([("RW", "Rwanda"), ("KE", "Kenya"), ("BI", "Burundi"), ("TZ", "Tanzania"), ("UG", "Uganda")]), key=lambda b: -b["v"]),
}, sys.stdout)
