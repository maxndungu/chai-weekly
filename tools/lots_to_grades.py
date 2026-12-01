"""Average CTC price by grade and origin at every Mombasa sale, from Maxwell's lot-by-lot files, into
_data/mombasa_grade_prices.csv. Feeds the detailed statistics (test copy, /preview2/).

Two kinds of file are read, in one run:
  "Auction Data YYYY.xlsx"   yearly workbooks (2009-2023): one row per lot with country and sector
  "GeneralReport*.xlsx"      one sale per file (2023 on): one row per lot, sale in the "Sale Code" column
The yearly workbooks give each Kenyan selling mark its group (small-scale east or west of the Rift, plantations),
and GeneralReport files, which don't say, take the group from there. Marks not found are placed with plantations when the
producer is not KTDA-managed; KTDA marks not found go to "Kenya, all" only. Both are listed in the marks file for Maxwell to place; a CSV of his answers (mark,group with group KE-E, KE-W
or KE-P) is read from MARK_GROUPS if set.

Origins: Kenya all, small-scale east of the Rift, small-scale west of the Rift, plantations (all other Kenyan
factories), Uganda, Rwanda, Tanzania, Burundi, other origins. Grades: the CTC grades in GRADES.
The 2024 "M4" catalogue (a separate secondary catalogue, about $1.30/kg) is left out, as in the official totals.
Sales of under 200 tonnes offered (one-off special sales) are left out.
Sold = lots sold at the auction or straight after it (GeneralReport "Sold" and "Outsold"; "Private Sold" carries no
price and is left out). Average = sale value / kg sold. Raw files stay with Maxwell; only these averages are kept.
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
GRADES = ["BP1", "PF1", "PD", "DUST1", "BP", "PF", "DUST", "FNGS1", "FNGS", "BMF"]
SECTORS = {"KTDA EOR": "KE-E", "KTDA WOR": "KE-W", "PLANTATIONS": "KE-P"}
COUNTRIES = {"UGANDA": "UG", "RWANDA": "RW", "TANZANIA": "TZ", "BURUNDI": "BI"}
ORDER = ["KE", "KE-E", "KE-W", "KE-P", "UG", "RW", "TZ", "BI", "OTHER"]
COLS = ["year", "sale", "date", "origin", "grade", "offered_kg", "sold_kg", "avg_usc"]


def num(v):
    try:
        return float(str(v).replace(",", ""))
    except (TypeError, ValueError):
        return 0.0


def mark_key(m):
    return re.sub(r"[^A-Z0-9]", "", str(m or "").upper())


def rows_of(path):
    import openpyxl
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    return ws.iter_rows(values_only=True)


def read_workbook(path, agg, dates, marks):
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
        if country == "KENYA" and sector in SECTORS:
            marks[mark_key(get("Mark"))] = (year, SECTORS[sector])
        if str(get("TeaType") or "CTC").strip().upper() != "CTC":
            continue
        grade = str(get("Grade") or "").strip().upper()
        if grade not in GRADES:
            continue
        dates.setdefault((year, sale), str(get("Sale date"))[:10])
        origin = ([SECTORS.get(sector, "KE-P"), "KE"] if country == "KENYA" else [COUNTRIES.get(country, "OTHER")])
        sold = num(get("Weight Sold"))
        add(agg, year, sale, origin, grade, num(get("Weight Kgs")), sold, num(get("Sale Value")) if sold > 0 else 0)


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
    agg, dates, marks = defaultdict(lambda: [0.0, 0.0, 0.0]), {}, {}
    read_workbook(path, agg, dates, marks)
    return dict(agg), dates, marks


def add(agg, year, sale, origins, grade, offered, sold, value):
    for o in origins:
        a = agg[(year, sale, o, grade)]
        a[0] += offered; a[1] += sold; a[2] += value


def main(paths):
    agg, dates, marks = defaultdict(lambda: [0.0, 0.0, 0.0]), {}, {}
    books = sorted((p for p in paths if "Auction Data" in Path(p).name), key=lambda p: Path(p).name)
    reports = defaultdict(list)  # folder year -> files
    for p in paths:
        if p not in books:
            y = re.search(r"(20\d\d)", str(Path(p).parent))
            reports[int(y.group(1)) if y else 0].append(p)
    from multiprocessing import Pool
    pool = Pool(int(os.environ.get("JOBS", os.cpu_count() or 2)))
    for p, (a, d, m) in zip(books, pool.map(read_book, books)):  # in year order, so later years' groups win
        for k, v in a.items():
            agg[k] = v
        dates.update(d); marks.update(m)
        print(f"{Path(p).name}: read")
    book_years = {y for (y, s) in dates}
    groups = {mark_key(m): g for m, (y, g) in marks.items()}
    if os.environ.get("MARK_GROUPS") and Path(os.environ["MARK_GROUPS"]).exists():
        for r in csv.DictReader(open(os.environ["MARK_GROUPS"])):
            if r.get("group") in ("KE-E", "KE-W", "KE-P"):
                groups[mark_key(r["mark"])] = r["group"]
    unmatched = Counter()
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
            if l["grade"] not in GRADES or l["category"] == "M4":
                continue
            sold = l["kg"] if l["status"] in ("sold", "outsold") else 0
            value = (l["value"] or l["price"] * l["kg"]) if sold else 0
            if l["country"] == "KENYA":
                g = groups.get(mark_key(l["mark"]))
                if not g and "KTDA" not in l["producer"].upper():
                    g = "KE-P"  # not KTDA-managed: plantations and independent factories, as in the yearly workbooks
                    unmatched[(str(l["mark"]).strip().upper(), l["producer"] + " (placed with plantations)")] += l["kg"]
                elif not g:
                    unmatched[(str(l["mark"]).strip().upper(), l["producer"])] += l["kg"]
                origins = [g, "KE"] if g else ["KE"]
            else:
                origins = [COUNTRIES.get(l["country"], "OTHER")]
            add(agg, year, sale, origins, l["grade"], l["kg"], sold, value)
        print(f"{year}: {len(days)} sales from {len(files)} sale files")
    size = defaultdict(float)
    for (y, s, o, g), a in agg.items():
        if o != "KE":
            size[(y, s)] += a[0]
    agg = {k: a for k, a in agg.items() if size[(k[0], k[1])] >= 200000}
    new = [{"year": y, "sale": s, "date": dates[(y, s)], "origin": o, "grade": g, "offered_kg": round(a[0]),
            "sold_kg": round(a[1]), "avg_usc": round(a[2] / a[1] * 100, 1) if a[1] else ""}
           for (y, s, o, g), a in agg.items()]
    years = {str(r["year"]) for r in new}
    rows = [r for r in (csv.DictReader(OUT.open()) if OUT.exists() else []) if r["year"] not in years] + new
    rows.sort(key=lambda r: (int(r["year"]), int(r["sale"]), ORDER.index(r["origin"]), GRADES.index(r["grade"])))
    with OUT.open("w", newline="") as f:
        w = csv.DictWriter(f, COLS); w.writeheader(); w.writerows(rows)
    if os.environ.get("MARKS_OUT"):
        with open(os.environ["MARKS_OUT"], "w", newline="") as f:
            w = csv.writer(f); w.writerow(["mark", "producer", "kg_offered", "group"])
            for (m, prod), kg in unmatched.most_common():
                w.writerow([m, prod, round(kg), ""])
    total_ke = sum(a[0] for (y, s, o, g), a in agg.items() if o == "KE" and y not in book_years)
    print(f"Kenyan kg in sale files without a group: {sum(unmatched.values()) / max(total_ke, 1):.1%}")


if __name__ == "__main__":
    main(sys.argv[1:] or sys.exit(__doc__))
