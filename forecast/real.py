"""Turns the public "Online Retail" file into daily sales, to test the forecasts on a real shop.

Data: Chen, D. (2015). Online Retail. UCI Machine Learning Repository. https://doi.org/10.24432/C5BW33 (CC BY 4.0).
Run once: python real.py ../data/online-retail/online-retail.zip ../data/online-retail/daily.json
"""
import io, json, sys, zipfile
from collections import Counter, defaultdict
from datetime import timedelta
from openpyxl import load_workbook

def main(src, out):
    with zipfile.ZipFile(src) as z:
        sheet = load_workbook(io.BytesIO(z.read("Online Retail.xlsx")), read_only=True).active
        money, orders, units, names = Counter(), defaultdict(set), defaultdict(Counter), {}
        for i, (bill, code, name, n, when, price, *_) in enumerate(sheet.iter_rows(values_only=True)):
            # Returns and corrections are left out, as are postage and other lines that are not goods.
            if i == 0 or str(bill)[:1] in "CA" or not n or n <= 0 or not price or price <= 0 or not str(code)[:5].isdigit():
                continue
            d = when.date()
            money[d] += n * price; orders[d].add(bill); units[str(code)][d] += n; names[str(code)] = name
    first, last = min(money), max(money)
    days = [first + timedelta(i) for i in range((last - first).days + 1)]
    # The products sold on the most days: the ones an owner would ask about.
    top = sorted(units, key=lambda c: -len(units[c]))[:30]
    series = {"All sales": [round(money[d], 2) for d in days], "Orders": [len(orders[d]) if d in orders else 0 for d in days]}
    series |= {f"{names[c]} ({c})": [units[c][d] for d in days] for c in top}
    json.dump({"from": str(first), "series": series}, open(out, "w"))
    print(first, last, len(days), "days,", len(series), "series, closed days:", sum(1 for d in days if d not in money))

if __name__ == "__main__":
    main(*sys.argv[1:3])
