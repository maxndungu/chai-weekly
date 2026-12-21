"""Works out the figures for the year-in-review issue from the auction data in _data/, as markdown for the draft.

    python3 tools/year_review.py 2026 > /tmp/review-figures.md

Every figure comes from the same files as the Auctions page, chosen the same way: EATTA's figures where EATTA has
the sale, else Maxwell's lot records totalled per sale (mombasa_history_sales.csv, which count late sales), else the
per-sale figures in mombasa_combrok_sales.csv.
Origins and Kenyan groups (KTDA east and west of the Rift, estates, independents) come from
mombasa_origin_sales.csv. Averages for a run of sales are weighted by kg sold. Stdlib only.

The output is working notes for the drafter, not copy: never name Combrok or the lot records in the issue
(the Sources line credits EATTA and links the Auctions page).
"""
import csv, sys
from collections import defaultdict
from pathlib import Path

D = Path(__file__).resolve().parent.parent / "_data"
MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
GROUPS = [("KE-E", "KTDA factories east of the Rift"), ("KE-W", "KTDA factories west of the Rift"),
          ("KE-ES", "Estates (plantations)"), ("KE-IN", "Independent factories")]
ORIGINS = [("KE", "Kenya"), ("UG", "Uganda"), ("RW", "Rwanda"), ("BI", "Burundi"), ("TZ", "Tanzania")]


def rows(name):
    p = D / name
    return list(csv.DictReader(p.open(newline=""))) if p.exists() else []


def f(v):
    try:
        return float(v) if v not in ("", None) else None
    except ValueError:
        return None


def sales():
    """{(year, sale): {date, p, kg, off, src, op, okg}} with the Auctions page's order of sources."""
    out = {}
    for c in rows("mombasa_combrok_sales.csv"):
        out[(int(c["year"]), int(c["sale"]))] = dict(date="", p=f(c["ctc_avg_usd_kg"]), kg=f(c["ctc_sold_kg"]),
                                                     off=f(c["ctc_offered_kg"]), op=f(c["orthodox_avg_usd_kg"]),
                                                     okg=f(c["orthodox_sold_kg"]), src="combrok")
    for h in rows("mombasa_history_sales.csv"):
        out[(int(h["year"]), int(h["sale"]))] = dict(date=h["auction_date"], p=f(h["all_avg_usd_kg"]),
                                                    kg=f(h["all_sold_kg"]), off=f(h["all_offered_kg"]),
                                                    op=f(h.get("orthodox_avg_usd_kg")), okg=f(h.get("orthodox_sold_kg")),
                                                    src="history")
    for e in rows("mombasa_eatta_sales.csv"):
        k = (int(e["year"]), int(e["sale"]))
        old = out.get(k, {})
        out[k] = dict(date=e["auction_date"], p=f(e["avg_usd_kg"]), kg=f(e["sold_kg"]),
                      off=f(e["offered_kg"]) or old.get("off"), op=f(e["orthodox_avg_usd_kg"]),
                      okg=f(e["orthodox_sold_kg"]), src="eatta")
    for o in rows("mombasa_offered.csv"):
        k = (int(o["year"]), int(o["sale"]))
        if k in out and not out[k].get("off"):
            out[k]["off"] = f(o["offered_kg"])
    return out


def wavg(items):
    kg = sum(s["kg"] for s in items if s.get("p") and s.get("kg"))
    return (sum(s["p"] * s["kg"] for s in items if s.get("p") and s.get("kg")) / kg) if kg else None, kg


def usd(v):
    return f"US${v:.2f}" if v is not None else "n/a"


def cents(d):
    c = round(d * 100)
    return "level" if c == 0 else f"{'up' if c > 0 else 'down'} {abs(c)} cent{'s' if abs(c) != 1 else ''}"


def mkg(kg):
    return f"{kg / 1e6:,.1f} million kg"


def main():
    year = int(sys.argv[1]) if len(sys.argv) > 1 else 2026
    S = sales()
    cur = [dict(n=n, **v) for (y, n), v in sorted(S.items()) if y == year and v.get("p")]
    prev = [dict(n=n, **v) for (y, n), v in sorted(S.items()) if y == year - 1 and v.get("p")]
    if not cur:
        sys.exit(f"No sales for {year}")
    # Last year's per-sale figures may carry no auction date: borrow the date of the same sale number this year
    # (sales fall in the same week of the year, give or take a few days), so months can be compared.
    cdate = {s["n"]: s.get("date", "") for s in cur}
    guessed = False
    for s in prev:
        if not s.get("date") and cdate.get(s["n"]):
            s["date"] = str(year - 1) + cdate[s["n"]][4:]
            guessed = True
    last = cur[-1]
    a, kg = wavg(cur)
    pa, pkg = wavg(prev)
    print(f"# Year-in-review figures, {year} (sales 1 to {last['n']}, last sale {last.get('date', '')})\n")
    eatta_last = S.get((year, last["n"]), {}).get("src") == "eatta"
    print(f"Source of the {year} prices and kg: {'EATTA for every sale' if all(s['src'] == 'eatta' for s in cur) else 'mixed (check)'}"
          f"{'' if eatta_last else ' (last sale not from EATTA, check)'}.\n")
    print("## The year in one line\n")
    print(f"- {year} average: **{usd(a)}/kg** over {len(cur)} sales, {mkg(kg)} sold "
          f"({cents(a - pa)} on {year - 1}'s {usd(pa)} over {len(prev)} sales, {mkg(pkg)}; kg sold "
          f"{(kg - pkg) / pkg * 100:+.1f}%).")
    off = sum(s["off"] for s in cur if s.get("off") and s.get("kg"))
    sold_w_off = sum(s["kg"] for s in cur if s.get("off") and s.get("kg"))
    poff = sum(s["off"] for s in prev if s.get("off") and s.get("kg"))
    psold = sum(s["kg"] for s in prev if s.get("off") and s.get("kg"))
    if off:
        n_off = sum(1 for s in cur if s.get("off"))
        print(f"- Absorption (kg sold / kg offered): {sold_w_off / off * 100:.1f}% over the {n_off} sales with an offered figure"
              + (f" ({psold / poff * 100:.1f}% in {year - 1})" if poff else "") + f"; {mkg(off)} offered.")
    print()

    print("## Best and worst sales\n")
    hi, lo = max(cur, key=lambda s: s["p"]), min(cur, key=lambda s: s["p"])
    big, small = max(cur, key=lambda s: s["kg"] or 0), min(cur, key=lambda s: s["kg"] or 9e9)
    for lbl, s in [("Highest average", hi), ("Lowest average", lo)]:
        print(f"- {lbl}: sale {s['n']} ({s.get('date', '')}), {usd(s['p'])}/kg, {mkg(s['kg'])}")
    for lbl, s in [("Most tea sold", big), ("Least tea sold", small)]:
        print(f"- {lbl}: sale {s['n']} ({s.get('date', '')}), {mkg(s['kg'])} at {usd(s['p'])}/kg")
    moves = [(cur[i]["p"] - cur[i - 1]["p"], cur[i]) for i in range(1, len(cur))]
    up, down = max(moves, key=lambda m: m[0]), min(moves, key=lambda m: m[0])
    print(f"- Biggest rise in a week: sale {up[1]['n']}, {cents(up[0])}; biggest fall: sale {down[1]['n']}, {cents(down[0])}")
    first, final = cur[0], cur[-1]
    print(f"- First sale {usd(first['p'])}, last sale {usd(final['p'])} ({cents(final['p'] - first['p'])} over the year)\n")

    print("## Month by month (kg-weighted)\n")
    print(f"| Month | {year} | {year - 1} | Change |\n|---|---|---|---|")
    bym = lambda L: {m: wavg([s for s in L if s.get("date", "")[5:7] == f"{m:02d}"])[0] for m in range(1, 13)}
    mc, mp = bym(cur), bym(prev)
    for m in range(1, 13):
        if mc[m] is None:
            continue
        print(f"| {MON[m - 1]} | {usd(mc[m])} | {usd(mp[m]) if mp[m] else 'n/a'} | {cents(mc[m] - mp[m]) if mp[m] else ''} |")
    h1, _ = wavg([s for s in cur if s.get("date", "") < f"{year}-07-01"])
    h2, _ = wavg([s for s in cur if s.get("date", "") >= f"{year}-07-01"])
    if h1 and h2:
        print(f"\nFirst half {usd(h1)}, second half {usd(h2)} ({cents(h2 - h1)}).")
    if guessed:
        print(f"\n({year - 1}'s months are matched by sale number: its data has no auction dates.)")
    print()

    print("## Orthodox\n")
    o = [s for s in cur if s.get("op") and s.get("okg")]
    if o:
        oa = sum(s["op"] * s["okg"] for s in o) / sum(s["okg"] for s in o)
        ohi = max(o, key=lambda s: s["op"])
        print(f"- {len(o)} sales with orthodox, {sum(s['okg'] for s in o) / 1e3:,.0f} thousand kg at {usd(oa)}/kg; "
              f"best sale {ohi['n']} at {usd(ohi['op'])}. (The Mombasa orthodox catalogue started at sale 38 of {year - 1}: no full-year comparison.)\n")

    print("## Long view (yearly average, all teas)\n")
    yrs = defaultdict(list)
    for (y, n), v in S.items():
        if v.get("p") and v.get("kg"):
            yrs[y].append(v)
    ya = {y: wavg(v)[0] for y, v in yrs.items()}
    rank = sorted(ya, key=lambda y: -ya[y]).index(year) + 1
    print(f"- {year} ranks {rank} of {len(ya)} years since {min(ya)} by yearly average. "
          f"Highest {max(ya, key=ya.get)} ({usd(max(ya.values()))}), lowest {min(ya, key=ya.get)} ({usd(min(ya.values()))}).")
    print("- " + ", ".join(f"{y} {usd(ya[y])}" for y in sorted(ya)[-6:]))
    print()

    print("## Origins and Kenyan groups (primary + secondary grades, kg-weighted)\n")
    og = defaultdict(lambda: [0.0, 0.0, 0.0])  # (year, origin) -> value, sold kg, offered kg
    lastsale = defaultdict(int)
    for r in rows("mombasa_origin_sales.csv"):
        y = int(r["year"])
        if y not in (year, year - 1):
            continue
        k = (y, r["origin"])
        lastsale[y] = max(lastsale[y], int(r["sale"]))
        sold, p = f(r["sold_kg"]) or 0, f(r["avg_usc"])
        og[k][2] += f(r["offered_kg"]) or 0
        if p and sold:
            og[k][0] += p / 100 * sold
            og[k][1] += sold
    if og:
        print(f"(Lot data for {year} runs to sale {lastsale[year]}.)\n")
        print(f"| | {year} avg | {year - 1} avg | Change | {year} kg sold | Unsold share {year} |\n|---|---|---|---|---|---|")
        for code, name in ORIGINS[:1] + GROUPS + ORIGINS[1:]:
            c, p = og.get((year, code)), og.get((year - 1, code))
            if not c or not c[1]:
                continue
            ca, pa_ = c[0] / c[1], (p[0] / p[1] if p and p[1] else None)
            print(f"| {('— ' if code.startswith('KE-') else '') + name} | {usd(ca)} | {usd(pa_) if pa_ else 'n/a'} | "
                  f"{cents(ca - pa_) if pa_ else ''} | {mkg(c[1])} | {(1 - c[1] / c[2]) * 100:.0f}% |")
        print()


if __name__ == "__main__":
    main()
