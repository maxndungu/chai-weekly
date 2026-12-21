"""Average CTC price by grade and origin at every Mombasa sale, from Maxwell's lot-by-lot files, into
_data/mombasa_grade_prices.csv. Feeds the detailed statistics (test copy, /preview2/).

Two kinds of file are read, in one run:
  "Auction Data YYYY.xlsx"   yearly workbooks (2009-2023): one row per lot with country and sector
  "GeneralReport*.xlsx"      one sale per file (2023 on): one row per lot, sale in the "Sale Code" column
Kenyan selling marks are grouped from Maxwell's producer directory (MARK_GROUPS: a CSV of mark,group with group
KE-E or KE-W for KTDA small-scale factories east or west of the Rift, KE-ES for estates, KE-IN for independent
factories and Nyayo Tea Zones). Marks missing from it fall back to the yearly workbooks' sector for KTDA factories;
anything else counts in "Kenya, all" only and is listed in MARKS_OUT for Maxwell to place.

Origins: Kenya all, small-scale (KTDA) east of the Rift, small-scale west of the Rift, estates, independent
factories, Uganda, Rwanda, Tanzania, Burundi, other origins. Grades: the CTC grades in GRADES.
The 2024 "M4" catalogue (a separate secondary catalogue, about $1.30/kg) is left out, as in the official totals.
Sales of under 200 tonnes offered (one-off special sales) are left out.
Sold = lots sold at the auction or straight after it (GeneralReport "Sold" and "Outsold"; "Private Sold" carries no
price and is left out). Average = sale value / kg sold. Raw files stay with Maxwell; only these averages are kept.
Private Sold lots are left out of offered too.
Grade rows also carry the lowest and highest price paid for a lot of that grade (min_usc, max_usc).
Also writes _data/mombasa_price_bands.csv: primary CTC kilos offered and sold per sale, origin and price band. A selling
mark's band is its average primary CTC price at that sale (BANDS, US$ per kg); a mark that sold nothing at a sale keeps
the band of the last sale where it sold (in the same year or earlier), and is left out if it has none yet.
Also writes _data/mombasa_origin_sales.csv: every lot (all grades) per sale, origin and tea class, where class is
P (primary CTC: the main catalogues, grades BP1 PF1 PD DUST1), S (secondary CTC: catalogue S1, other CTC grades) or
O (orthodox: catalogue M5, workbook TeaType Orthodox; before 2020 these count as S, as Maxwell asked).
With BUYERS_DIR set, also writes <BUYERS_DIR>/<year>.json: kilos and value bought by each buyer at each sale, by origin
(and Kenyan group) and grade ("X" other CTC grades, "O" orthodox), for the detailed report's buyers section. Buyer
names are matched across spellings by buyer_key().
Yearly workbooks: a row repeated exactly is counted once, and a lot shared between buyers (one row per buyer, each
with the full lot weight) counts its weight once in offered. Where GeneralReport files hold a sale that a workbook also
holds (2023 sales 44-51), the GeneralReport is used, since it has every lot sold after the auction.
LATE_SALES (optional): the CSV from tools/itts_sales.py. A workbook lot shown unsold that the auction system shows sold
(mostly sold in the days after the auction, which the 2021-2023 workbooks leave out) is counted sold at that price.
Also writes per-sale totals from 2020 (HISTORY_FROM) into _data/mombasa_history_sales.csv (lots and kg offered and
sold, average price; all teas, CTC and orthodox), which the Auctions page uses ahead of Combrok's figures, since these
files include the lots sold after the auction (Maxwell 2026-12-21). Earlier years there come from tools/lots_to_sales.py.
Needs openpyxl (pip install openpyxl).

    MARKS_OUT=marks.csv MARK_GROUPS=groups.csv python tools/lots_to_grades.py <files...>
Years in the files replace those years' rows; other years are kept. When a year has a yearly workbook, its
GeneralReport files are ignored.
"""
import csv, os, re, sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "_data" / "mombasa_grade_prices.csv"
OUT_TOT = OUT.with_name("mombasa_origin_sales.csv")
PRIMARY = {"BP1", "PF1", "PD", "DUST1"}
CLASS_OF_CAT = {"M1": "P", "M2": "P", "M3": "P", "S1": "S", "M5": "O"}
GRADES = ["BP1", "PF1", "PD", "DUST1", "BP", "PF", "DUST", "FNGS1", "FNGS", "BMF"]
SECTORS = {"KTDA EOR": "KE-E", "KTDA WOR": "KE-W"}
GROUPS = ("KE-E", "KE-W", "KE-ES", "KE-IN")
COUNTRIES = {"UGANDA": "UG", "RWANDA": "RW", "TANZANIA": "TZ", "BURUNDI": "BI"}
ORDER = ["KE", "KE-E", "KE-W", "KE-ES", "KE-IN", "UG", "RW", "TZ", "BI", "OTHER"]
COLS = ["year", "sale", "date", "origin", "grade", "offered_kg", "sold_kg", "avg_usc", "min_usc", "max_usc"]
OUT_BANDS = OUT.with_name("mombasa_price_bands.csv")
COLS_BANDS = ["year", "sale", "date", "origin", "band", "offered_kg", "sold_kg", "avg_usc"]
BANDS = [("A", 3.0), ("B", 2.5), ("C", 2.0), ("D", 1.5), ("E", 0.0)]  # A: $3.00 and over ... E: under $1.50
COLS_TOT = ["year", "sale", "date", "origin", "tea", "offered_kg", "sold_kg", "avg_usc"]
TEAS = ["P", "S", "O"]
BROKERS = {"AFRICA TEA BROKERS LTD": "ATBL", "ANJELI LIMITED": "ANJL", "ATLAS TEA BROKERS LTD": "ATLS",
           "BETSY TEA BROKERS LTD": "BTBL", "BICORN EXIM LTD": "BICL", "CENTRELINE TEA BROKERS LTD": "CENT",
           "CHOICE TEA BROKERS LTD.": "CTBL", "COMBROK LTD": "COMK", "PRIME TEA BROKERS LIMITED": "PRME",
           "PRUDENTIAL TEA BROKER (E.A) LTD": "PTBL", "TAI TEA BROKERS LTD": "TTBL", "TEA BROKERS (E.A.)LTD": "TBEA",
           "UNION TEA BROKERS LTD": "UNTB", "VENUS TEA BROKERS LTD": "VENS"}  # workbook name -> auction-system code
ORTHODOX_FROM = 2020
OUT_HIST = OUT.with_name("mombasa_history_sales.csv")
HISTORY_FROM = 2020
HIST_TEAS = ("all", "ctc", "orthodox")
COLS_HIST = ["year", "sale", "auction_date"] + [f"{t}_{f}" for t in HIST_TEAS for f in
             ("offered_lots", "sold_lots", "offered_kg", "sold_kg", "avg_usd_kg")]  # Maxwell 2026-12-03: orthodox lots before 2020 count as secondary CTC (S, buyer grade "X")


def num(v):
    try:
        return float(str(v).replace(",", ""))
    except (TypeError, ValueError):
        return 0.0


def mark_key(m):
    return re.sub(r"[^A-Z0-9]", "", str(m or "").upper())


def load_groups():
    groups = {}
    if os.environ.get("MARK_GROUPS") and Path(os.environ["MARK_GROUPS"]).exists():
        for r in csv.DictReader(open(os.environ["MARK_GROUPS"])):
            if r.get("group") in GROUPS:
                groups[mark_key(r["mark"])] = r["group"]
    return groups


GROUP_OF = load_groups()


def group_of(mark, sector=""):
    """Kenyan mark -> group, from the directory (exact, then the longer name starting with the shorter one),
    then the workbook sector for KTDA factories. None when unknown."""
    k = mark_key(mark)
    if k in GROUP_OF:
        return GROUP_OF[k]
    for d, g in GROUP_OF.items():
        if len(min(k, d, key=len)) >= 5 and (k.startswith(d) or d.startswith(k)):
            return g
    return SECTORS.get(str(sector or "").strip().upper())


def rows_of(path):
    import openpyxl
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    return ws.iter_rows(values_only=True)


def lot_key(year, sale, broker, lot):
    b = str(broker or "").strip().upper()
    lot = re.sub(r"\.0$", "", str(lot or "").strip()).lstrip("0")
    return (int(year), int(sale), BROKERS.get(b, b), lot)


def load_late(years):
    """LATE_SALES CSV -> {lot key: [(share, usd, buyer code), ...]} for the given years."""
    late = defaultdict(list)
    path = os.environ.get("LATE_SALES")
    if path and Path(path).exists():
        for r in csv.DictReader(open(path)):
            if int(r["year"]) in years:
                late[(int(r["year"]), int(r["sale"]), r["broker"], r["lot"])].append(
                    (float(r["share"]), float(r["usd"]), r["buyer"]))
    return late


def add_hist(hist, year, sale, teas, new_lot, sold_lot, offered, sold, value):
    """Per-sale totals for the Auctions page: [lots offered, lots sold, kg offered, kg sold, value]."""
    if hist is None:
        return
    for t in teas:
        h = hist.setdefault((year, sale, t), [0, 0, 0.0, 0.0, 0.0])
        h[0] += new_lot; h[1] += sold_lot; h[2] += offered; h[3] += sold; h[4] += value


def read_workbook(path, agg, dates, marks, tot, mk=None, bu=None, codes=None, late_bu=None, hist=None):
    hdr = None
    sold_lots = set()
    seen_rows, seen_lots, used_late = set(), set(), set()
    year_of = re.search(r"(20\d\d)", Path(path).name)
    late = load_late({int(year_of.group(1))} if year_of else set())
    for row in rows_of(path):
        if hdr is None:
            if row and row[0] == "Auction Year":
                hdr = {k: i for i, k in enumerate(row) if k}
            continue
        if not row or row[hdr["Auction No"]] is None:
            continue
        if row in seen_rows:
            continue  # the same row twice (2023 sales 37, 38, 49...)
        seen_rows.add(row)
        get = lambda k: row[hdr[k]] if k in hdr else None
        year, sale = int(get("Auction Year")), int(str(get("Auction No")).split("/")[-1])
        lk = lot_key(year, sale, get("Broker"), get("Lot No"))
        whole = lk + (str(get("Mark")).strip().upper(), str(get("Grade")).strip().upper(), num(get("Weight Kgs")))
        offered = 0.0 if whole in seen_lots else num(get("Weight Kgs"))  # a shared lot's weight counts once
        seen_lots.add(whole)
        country, sector = str(get("Country") or "").strip().upper(), str(get("Sector") or "").strip().upper()
        ctc = str(get("TeaType") or "CTC").strip().upper() == "CTC"
        grade = str(get("Grade") or "").strip().upper()
        dates.setdefault((year, sale), str(get("Sale date"))[:10])
        if country == "KENYA":
            g = group_of(get("Mark"), sector)
            origin = [g, "KE"] if g else ["KE"]
            if not g and ctc and grade in GRADES:
                k = (str(get("Mark")).strip().upper(), sector)
                marks[k] = marks.get(k, 0) + num(get("Weight Kgs"))
        else:
            origin = [COUNTRIES.get(country, "OTHER")]
        sold = num(get("Weight Sold"))
        value = num(get("Sale Value")) if sold > 0 else 0
        orth = not ctc and int(year) >= ORTHODOX_FROM
        tea = "O" if orth else "P" if ctc and grade in PRIMARY else "S"
        bgrade = "O" if orth else grade if ctc and grade in GRADES else "X"
        buys = [(get("Buyer"), sold, value)] if sold > 0 else []
        if sold > 0 and codes is not None and len(late.get(lk, [])) == 1:
            codes[late[lk][0][2]][str(get("Buyer") or "").strip()] += 1  # buyer code -> workbook name
        if sold <= 0 and lk in late and lk not in used_late and offered:
            used_late.add(lk)  # sold after the auction: not in the workbook
            kg = num(get("Weight Kgs"))
            buys = [(None, kg * sh, kg * sh * usd, code) for sh, usd, code in late[lk]]
            sold, value = sum(b[1] for b in buys), sum(b[2] for b in buys)
        add(tot, year, sale, origin, tea, offered, sold, value)
        sold_lot = 1 if sold > 0 and lk not in sold_lots else 0
        if sold > 0:
            sold_lots.add(lk)
        add_hist(hist, year, sale, ["all", "ctc" if ctc else "orthodox" if orth else "other"],
                 1 if offered else 0, sold_lot, offered, sold, value)
        if ctc and grade in GRADES:
            add(agg, year, sale, origin, grade, offered, sold, value)
        if tea == "P" and mk is not None:
            add_mark(mk, year, sale, country, get("Mark"), origin, offered, sold, value)
        for b in buys:
            if len(b) == 4 and late_bu is not None:
                for o in origin:
                    a = late_bu[(year, sale, o, bgrade, b[3])]
                    a[0] += b[1]; a[1] += b[2]
            elif bu is not None:
                add_buyer(bu, year, sale, origin, bgrade, b[0], b[1], b[2])


def when(v):
    if isinstance(v, datetime):
        return v
    for fmt in ("%d/%m/%Y %H:%M:%S:%f", "%d/%m/%Y %H:%M:%S", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y"):
        try:
            return datetime.strptime(str(v).strip(), fmt)
        except ValueError:
            pass
    return None


def read_report(path, lots=None):
    """GeneralReport: adds lots keyed by (sale code number, broker, lot no) so a sale split
    over several files (main catalogue + M4) is counted once."""
    lots = {} if lots is None else lots
    it = rows_of(path)
    hdr = {k: i for i, k in enumerate(next(it)) if k}
    for row in it:
        if not row or not row[0] or row[hdr["Broker"]] in ("Broker", ""):
            continue
        get = lambda k: row[hdr[k]] if k in hdr else None
        m = re.search(r"(\d+)", str(get("Sale Code") or ""))
        if not m:
            continue
        lots[(int(m.group(1)), str(get("Broker")), str(get("Lot No")))] = {
            "end": when(get("Selling End Time")), "status": str(get("Status") or "").strip().lower(),
            "grade": str(get("Grade") or "").strip().upper(), "kg": num(get("Total Weight")),
            "value": num(get("Total Price")), "price": num(get("Purchased Price")),
            "country": str(get("Producer Country") or "").strip().upper(), "mark": get("Selling Mark"),
            "producer": str(get("Producer") or "").strip(), "category": str(get("Category") or "").strip().upper(),
            "buyer": str(get("Final Buyer") or get("Buyer Name") or "").strip()}
    return lots


def read_book(path):
    agg, tot, dates, marks = defaultdict(new_cell), defaultdict(new_cell), {}, {}
    mk = defaultdict(lambda: [None, 0.0, 0.0, 0.0])
    bu = defaultdict(lambda: [0.0, 0.0]) if os.environ.get("BUYERS_DIR") else None
    codes, late_bu, hist = defaultdict(Counter), defaultdict(lambda: [0.0, 0.0]), {}
    read_workbook(path, agg, dates, marks, tot, mk, bu, codes, late_bu, hist)
    if bu is not None:  # late buyers came as auction-system codes: name them as the workbook does
        for (y, s, o, g, code), (kg, val) in late_bu.items():
            name = codes[code].most_common(1)[0][0] if codes.get(code) else code
            add_buyer(bu, y, s, [o], g, name, kg, val)
    return dict(agg), dates, marks, dict(tot), dict(mk), dict(bu or {}), hist


def new_cell():
    return [0.0, 0.0, 0.0, None, None]  # offered, sold, value, lowest and highest lot price


def add(agg, year, sale, origins, grade, offered, sold, value):
    p = value / sold if sold > 0 and value > 0 else None
    for o in origins:
        a = agg[(year, sale, o, grade)]
        a[0] += offered; a[1] += sold; a[2] += value
        if p is not None:
            a[3] = p if a[3] is None else min(a[3], p)
            a[4] = p if a[4] is None else max(a[4], p)


def add_mark(mk, year, sale, country, mark, origins, offered, sold, value):
    """Primary CTC per selling mark and sale, for the price bands."""
    m = mk[(year, sale, country + "|" + mark_key(mark))]
    m[0] = origins; m[1] += offered; m[2] += sold; m[3] += value


def buyer_key(name):
    """One key for the spellings of a buyer's name ("L.A.B. INTERNATIONAL", "LAB INTERNATIONAL (K) LTD")."""
    t = re.sub(r"[^A-Z0-9 ]", " ", str(name or "").upper().replace("&", " AND ")).split()
    swap = {"MSA": "MOMBASA", "TRDG": "TRADING", "COMPANY": "CO", "EXPORTES": "EXPORTERS", "IMPORTERS": "IMPORTS"}
    drop = {"LTD", "LIMITED", "LIMTED", "PLC", "K", "KENYA", "THE"}
    return "".join(swap.get(w, w) for w in t if w not in drop)


def add_buyer(bu, year, sale, origins, grade, name, sold, value):
    if sold <= 0 or not str(name or "").strip():
        return
    k = buyer_key(name)
    for o in origins:
        a = bu[(year, sale, o, grade, k)]
        a[0] += sold; a[1] += value
    bu.setdefault(("names", k), Counter())[str(name).strip()] += 1


def band_of(price):
    return next(b for b, lo in BANDS if price >= lo)


def write(out, cols, key, order, new):
    """Years in new replace those years' rows in out; other years are kept."""
    years = {str(r["year"]) for r in new}
    rows = [r for r in (csv.DictReader(out.open()) if out.exists() else []) if r["year"] not in years] + new
    rows.sort(key=lambda r: (int(r["year"]), int(r["sale"]), ORDER.index(r["origin"]), order.index(r[key])))
    with out.open("w", newline="") as f:
        w = csv.DictWriter(f, cols); w.writeheader(); w.writerows(rows)


def write_buyers(folder, bu, dates, size):
    """<folder>/<year>.json: {"buyers": [names], "dates": {sale: date},
    "rows": [[sale, origin, grade, buyer index, kg bought, value in US cents], ...]}."""
    import json
    names = {k[1]: c.most_common(1)[0][0] for k, c in bu.items() if k[0] == "names"}
    folder.mkdir(parents=True, exist_ok=True)
    by_year = defaultdict(list)
    for k, a in bu.items():
        if k[0] != "names" and size[(k[0], k[1])] >= 200000:
            by_year[k[0]].append((k, a))
    for y, items in by_year.items():
        keys = sorted({k[4] for k, _ in items}, key=lambda b: names.get(b, b))
        idx = {b: i for i, b in enumerate(keys)}
        rows = sorted([k[1], k[2], k[3], idx[k[4]], round(a[0]), round(a[1] * 100)] for k, a in items)
        out = {"buyers": [re.sub(r"\s+", " ", names.get(b, b)) for b in keys],
               "dates": {str(s): dates[(y, s)] for (yy, s) in dates if yy == y and size[(y, s)] >= 200000}, "rows": rows}
        (folder / f"{y}.json").write_text(json.dumps(out, separators=(",", ":")))


def write_history(hist, dates, size):
    """Per-sale totals from HISTORY_FROM into OUT_HIST; years read replace their rows, other years are kept."""
    new = {}
    for (y, s, t), (lo, ls, off, kg, val) in hist.items():
        if y < HISTORY_FROM or t not in HIST_TEAS or size[(y, s)] < 200000 or not lo:
            continue
        r = new.setdefault((y, s), {"year": str(y), "sale": str(s), "auction_date": dates[(y, s)]})
        r.update({f"{t}_offered_lots": lo, f"{t}_sold_lots": ls, f"{t}_offered_kg": round(off),
                  f"{t}_sold_kg": round(kg), f"{t}_avg_usd_kg": f"{val / kg:.2f}" if kg else ""})
    years = {r["year"] for r in new.values()}
    keep = [r for r in (csv.DictReader(OUT_HIST.open()) if OUT_HIST.exists() else []) if r["year"] not in years]
    rows = sorted(keep + list(new.values()), key=lambda r: (int(r["year"]), int(r["sale"])))
    with OUT_HIST.open("w", newline="") as f:
        w = csv.DictWriter(f, COLS_HIST, lineterminator="\n"); w.writeheader(); w.writerows(rows)


def main(paths):
    agg, dates, marks = defaultdict(new_cell), {}, {}
    tot = defaultdict(new_cell)
    mk, bu, hist = {}, defaultdict(lambda: [0.0, 0.0]), {}
    books = sorted((p for p in paths if "Auction Data" in Path(p).name), key=lambda p: Path(p).name)
    reports = defaultdict(list)  # folder year -> files
    for p in paths:
        if p not in books:
            y = re.search(r"(20\d\d)", str(Path(p).parent))
            reports[int(y.group(1)) if y else 0].append(p)
    from multiprocessing import Pool
    pool = Pool(int(os.environ.get("JOBS", os.cpu_count() or 2)))
    for p, (a, d, m, t, b, u, h) in zip(books, pool.map(read_book, books)):  # in year order, so later years' groups win
        mk.update(b)
        hist.update(h)
        for k, v in u.items():
            if k[0] == "names":
                bu.setdefault(k, Counter()).update(v)
            else:
                bu[k] = v
        for k, v in a.items():
            agg[k] = v
        for k, v in t.items():
            tot[k] = v
        dates.update(d)
        for k, v in m.items():
            marks[k] = marks.get(k, 0) + v
        print(f"{Path(p).name}: read")
    book_years = {y for (y, s) in dates}
    unmatched = Counter()
    for (m, sector), kg in marks.items():
        unmatched[(m, (sector or "").title() + " (yearly workbooks)")] += kg
    for year, files in sorted(reports.items()):
        lots = {}
        mkr = defaultdict(lambda: [None, 0.0, 0.0, 0.0])
        for part in pool.map(read_report, sorted(files)):
            lots.update(part)
        if year in book_years:  # these sales replace the workbook's
            drop = {(year, s) for (s, _, _) in lots}
            for d in (agg, tot, mk, hist):
                for k in [k for k in d if (k[0], k[1]) in drop]:
                    del d[k]
            for k in [k for k in bu if k[0] != "names" and (k[0], k[1]) in drop]:
                del bu[k]
            print(f"{year}: sales {sorted(s for _, s in drop)} from sale files, not the yearly workbook")
        days = defaultdict(Counter)
        for (sale, _, _), l in lots.items():
            if l["end"] and l["status"] == "sold":
                days[sale][l["end"].date()] += 1
        for (sale, _, _), l in lots.items():
            if not days[sale]:
                continue
            dates.setdefault((year, sale), min(days[sale]).isoformat())
            if l["category"] == "M4" or l["status"] == "private sold":
                continue
            sold = l["kg"] if l["status"] in ("sold", "outsold") else 0
            value = (l["value"] or l["price"] * l["kg"]) if sold else 0
            graded = l["grade"] in GRADES and l["category"] != "M5"
            if l["country"] == "KENYA":
                g = group_of(l["mark"])
                if not g and graded:
                    unmatched[(str(l["mark"]).strip().upper(), l["producer"])] += l["kg"]
                origins = [g, "KE"] if g else ["KE"]
            else:
                origins = [COUNTRIES.get(l["country"], "OTHER")]
            tea = CLASS_OF_CAT.get(l["category"]) or ("P" if l["grade"] in PRIMARY else "S")
            add(tot, year, sale, origins, tea, l["kg"], sold, value)
            add_hist(hist, year, sale, ["all", "orthodox" if tea == "O" else "ctc"], 1, 1 if sold else 0, l["kg"], sold, value)
            if graded:
                add(agg, year, sale, origins, l["grade"], l["kg"], sold, value)
            if tea == "P":
                add_mark(mkr, year, sale, l["country"], l["mark"], origins, l["kg"], sold, value)
            if os.environ.get("BUYERS_DIR"):
                add_buyer(bu, year, sale, origins, "O" if tea == "O" else l["grade"] if graded else "X", l["buyer"], sold, value)
        mk.update(mkr)
        print(f"{year}: {len(days)} sales from {len(files)} sale files")
    size = defaultdict(float)
    for (y, s, o, g), a in agg.items():
        if o != "KE":
            size[(y, s)] += a[0]
    agg = {k: a for k, a in agg.items() if size[(k[0], k[1])] >= 200000}
    bands, last = defaultdict(new_cell), {}
    for (y, s, key), m in sorted(mk.items(), key=lambda kv: (kv[0][0], kv[0][1])):
        if m[2] > 0 and m[3] > 0:
            last[key] = band_of(m[3] / m[2])
        if key in last and size[(y, s)] >= 200000:
            for o in m[0]:
                c = bands[(y, s, o, last[key])]
                c[0] += m[1]; c[1] += m[2]; c[2] += m[3]
    if os.environ.get("BUYERS_DIR"):
        write_buyers(Path(os.environ["BUYERS_DIR"]), bu, dates, size)
    write(OUT_BANDS, COLS_BANDS, "band", [b for b, _ in BANDS], [
        {"year": y, "sale": s, "date": dates[(y, s)], "origin": o, "band": b, "offered_kg": round(a[0]),
         "sold_kg": round(a[1]), "avg_usc": round(a[2] / a[1] * 100, 1) if a[1] else ""}
        for (y, s, o, b), a in bands.items()])
    tot = {k: a for k, a in tot.items() if size[(k[0], k[1])] >= 200000}
    write_history(hist, dates, size)
    write(OUT_TOT, COLS_TOT, "tea", TEAS, [
        {"year": y, "sale": s, "date": dates[(y, s)], "origin": o, "tea": t, "offered_kg": round(a[0]),
         "sold_kg": round(a[1]), "avg_usc": round(a[2] / a[1] * 100, 1) if a[1] else ""}
        for (y, s, o, t), a in tot.items()])
    new = [{"year": y, "sale": s, "date": dates[(y, s)], "origin": o, "grade": g, "offered_kg": round(a[0]),
            "sold_kg": round(a[1]), "avg_usc": round(a[2] / a[1] * 100, 1) if a[1] else "",
            "min_usc": round(a[3] * 100) if a[3] is not None else "", "max_usc": round(a[4] * 100) if a[4] is not None else ""}
           for (y, s, o, g), a in agg.items()]
    write(OUT, COLS, "grade", GRADES, new)
    if os.environ.get("MARKS_OUT"):
        with open(os.environ["MARKS_OUT"], "w", newline="") as f:
            w = csv.writer(f); w.writerow(["mark", "producer", "kg_offered", "group"])
            for (m, prod), kg in unmatched.most_common():
                w.writerow([m, prod, round(kg), ""])
    print(f"Kenyan marks without a group: {len(unmatched)} (counted in Kenya, all only)")


if __name__ == "__main__":
    main(sys.argv[1:] or sys.exit(__doc__))
