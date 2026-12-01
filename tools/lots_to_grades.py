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
Also writes _data/mombasa_origin_sales.csv: every lot (all grades) per sale, origin and tea class, where class is
P (primary CTC: the main catalogues, grades BP1 PF1 PD DUST1), S (secondary CTC: catalogue S1, other CTC grades) or
O (orthodox: catalogue M5, workbook TeaType Orthodox).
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
COLS = ["year", "sale", "date", "origin", "grade", "offered_kg", "sold_kg", "avg_usc"]
COLS_TOT = ["year", "sale", "date", "origin", "tea", "offered_kg", "sold_kg", "avg_usc"]
TEAS = ["P", "S", "O"]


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


def read_workbook(path, agg, dates, marks, tot):
    hdr = None
    for row in rows_of(path):
        if hdr is None:
            if row and row[0] == "Auction Year":
                hdr = {k: i for i, k in enumerate(row) if k}
            continue
        if not row or row[hdr["Auction No"]] is None:
            continue
        get = lambda k: row[hdr[k]] if k in hdr else None
        year, sale = int(get("Auction Year")), int(str(get("Auction No")).split("/")[-1])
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
        add(tot, year, sale, origin, "O" if not ctc else "P" if grade in PRIMARY else "S", num(get("Weight Kgs")), sold, value)
        if ctc and grade in GRADES:
            add(agg, year, sale, origin, grade, num(get("Weight Kgs")), sold, value)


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
            "producer": str(get("Producer") or "").strip(), "category": str(get("Category") or "").strip().upper()}
    return lots


def read_book(path):
    agg, tot, dates, marks = defaultdict(lambda: [0.0, 0.0, 0.0]), defaultdict(lambda: [0.0, 0.0, 0.0]), {}, {}
    read_workbook(path, agg, dates, marks, tot)
    return dict(agg), dates, marks, dict(tot)


def add(agg, year, sale, origins, grade, offered, sold, value):
    for o in origins:
        a = agg[(year, sale, o, grade)]
        a[0] += offered; a[1] += sold; a[2] += value


def write(out, cols, key, order, new):
    """Years in new replace those years' rows in out; other years are kept."""
    years = {str(r["year"]) for r in new}
    rows = [r for r in (csv.DictReader(out.open()) if out.exists() else []) if r["year"] not in years] + new
    rows.sort(key=lambda r: (int(r["year"]), int(r["sale"]), ORDER.index(r["origin"]), order.index(r[key])))
    with out.open("w", newline="") as f:
        w = csv.DictWriter(f, cols); w.writeheader(); w.writerows(rows)


def main(paths):
    agg, dates, marks = defaultdict(lambda: [0.0, 0.0, 0.0]), {}, {}
    tot = defaultdict(lambda: [0.0, 0.0, 0.0])
    books = sorted((p for p in paths if "Auction Data" in Path(p).name), key=lambda p: Path(p).name)
    reports = defaultdict(list)  # folder year -> files
    for p in paths:
        if p not in books:
            y = re.search(r"(20\d\d)", str(Path(p).parent))
            reports[int(y.group(1)) if y else 0].append(p)
    from multiprocessing import Pool
    pool = Pool(int(os.environ.get("JOBS", os.cpu_count() or 2)))
    for p, (a, d, m, t) in zip(books, pool.map(read_book, books)):  # in year order, so later years' groups win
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
        if year in book_years:
            print(f"{year}: yearly workbook used, {len(files)} sale files skipped")
            continue
        lots = {}
        for part in pool.map(read_report, sorted(files)):
            lots.update(part)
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
            if graded:
                add(agg, year, sale, origins, l["grade"], l["kg"], sold, value)
        print(f"{year}: {len(days)} sales from {len(files)} sale files")
    size = defaultdict(float)
    for (y, s, o, g), a in agg.items():
        if o != "KE":
            size[(y, s)] += a[0]
    agg = {k: a for k, a in agg.items() if size[(k[0], k[1])] >= 200000}
    tot = {k: a for k, a in tot.items() if size[(k[0], k[1])] >= 200000}
    write(OUT_TOT, COLS_TOT, "tea", TEAS, [
        {"year": y, "sale": s, "date": dates[(y, s)], "origin": o, "tea": t, "offered_kg": round(a[0]),
         "sold_kg": round(a[1]), "avg_usc": round(a[2] / a[1] * 100, 1) if a[1] else ""}
        for (y, s, o, t), a in tot.items()])
    new = [{"year": y, "sale": s, "date": dates[(y, s)], "origin": o, "grade": g, "offered_kg": round(a[0]),
            "sold_kg": round(a[1]), "avg_usc": round(a[2] / a[1] * 100, 1) if a[1] else ""}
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
