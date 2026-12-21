"""Lots sold at Mombasa, from the auction system's "Today Auction Result" exports (Maxwell's ITTS folder,
2021 sale 1 to 2023 sale 43: ITTS/<year>/<year>.<sale>/today_sale_*.xls, one file per catalogue).

The yearly workbooks ("Auction Data YYYY.xlsx") hold the lots sold at the auction and on the day after, but not lots
sold in the days after that ("Sold By OutLot"). This writes every lot the exports show as sold, so
tools/lots_to_grades.py (LATE_SALES=<this file>) can count the late ones the workbooks show unsold.
The output holds lot-level data: keep it with Maxwell's private files, not in the repo.

Columns: year, sale, broker (code, e.g. COMK), lot (no leading zeros, no a/b split letter), share (part of the lot
sold on this row, by packages), usd (price per kg), buyer (code, e.g. SSO), late (1 = sold after the auction).
A lot listed twice because a buyer withdrew counts once (the later listing). Needs xlrd (pip install xlrd).

    python tools/itts_sales.py ITTS/ > itts-sold.csv
"""
import csv, re, sys
from collections import defaultdict
from pathlib import Path

# Files kept in the wrong sale folder: the dust catalogue of 2021 sale 32 sits in 2021.31.
FILE_SALE = {"today_sale_1684828679212.xls": (2021, 32)}


def lot_of(v):
    s = re.sub(r"\.0$", "", str(v).strip()).lstrip("0")
    return re.sub(r"[A-Za-z]+$", "", s)


def num(v):
    try:
        return float(str(v).replace(",", ""))
    except (TypeError, ValueError):
        return 0.0


def rows_of(path):
    import xlrd
    sh = xlrd.open_workbook(str(path)).sheet_by_index(0)
    hdr = None
    for i in range(sh.nrows):
        r = [str(c).strip() for c in sh.row_values(i)]
        if hdr is None:
            if "LOT No" in r:
                hdr = {k: j for j, k in enumerate(r)}
            continue
        if r[hdr["Sl No"]]:
            yield {k: r[j] for k, j in hdr.items()}


def main(folder):
    lots = defaultdict(list)  # (year, sale, broker, lot) -> listings
    for f in sorted(Path(folder).glob("*/*.*/*.xls")):
        y, s = FILE_SALE.get(f.name) or tuple(int(x) for x in f.parent.name.split("."))
        for r in rows_of(f):
            lots[(y, s, r["Broker"].upper(), lot_of(r["LOT No"]))].append(r)
    w = csv.writer(sys.stdout)
    w.writerow(["year", "sale", "broker", "lot", "share", "usd", "buyer", "late"])
    for k, rs in sorted(lots.items()):
        rs = [r for r in rs if r["Status"] != "Buyer Widthdraw"] or rs
        pkgs = sum(num(r["Packages"]) for r in rs)
        for r in rs:
            if r["Status"] != "Sold" or not pkgs:
                continue
            share = (num(r["Sold Packages"]) or num(r["Packages"])) / pkgs
            w.writerow([*k, round(share, 4), num(r["Sale Price($)"]), r["Buyer"].strip(),
                        1 if r["Sold By OutLot"] == "Yes" else 0])


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else sys.exit(__doc__))
