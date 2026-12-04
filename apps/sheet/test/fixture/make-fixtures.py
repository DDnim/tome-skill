# Makes the files the tome-sheet tests read: orders.xlsx (written by
# XlsxWriter, which stores each formula's result as Excel does), orders.csv,
# and the same csv in Shift_JIS and GBK. Run: uv run --with xlsxwriter python make-fixtures.py
import struct, zlib, xlsxwriter

def png(w, h, rgb):
    raw = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")

with open("logo.png", "wb") as f:
    f.write(png(120, 60, (47, 125, 91)))

orders = [
    ("SO-1101", "2026-11-04", "Aoba Trading", "Kanto", 12, 4800, "shipped"),
    ("SO-1102", "2026-11-04", "Minato Foods", "Kansai", 3, 48000, "shipped"),
    ("SO-1103", "2026-11-05", "Kita Printing", "Tohoku", 40, 1200, "paid"),
    ("SO-1104", "2026-11-05", "Aoba Trading", "Kanto", " 12", 4800, "paid"),
    ("SO-1105", "2026-11-06", "Hoshi Clinic", "Kanto", 8, 9500, "shipped"),
    ("SO-1106", "2026/11/07", "Sora Design", "Kyushu", 5, 22000, "paid"),
    ("SO-1107", "2026-11-07", "Minato Foods", "Kansai", 6, 48000, "open"),
    ("SO-1108", "2026-11-10", "Tsubame Works", "Kanto", 20, 3600, "shipped"),
    ("SO-1108", "2026-11-10", "Tsubame Works", "Kanto", 20, 3600, "shipped"),
    ("SO-1109", "2026-11-11", "Kita Printing", "Tohoku", 15, 1200, ""),
    ("SO-1110", "2026-11-12", "Umi Logistics", "Kyushu", 2, 36000, "open"),
    ("SO-1111", "2026-11-13", "Hoshi Clinic", "Kanto", 10, 9500, "paid"),
    ("SO-1112", "2026-11-14", "Sora Design", "Kyushu", 4, 22000, "open"),
    ("SO-1113", "2026-11-17", "Aoba Trading", "Kanto", 30, 4800, "paid"),
    ("SO-1114", "2026-11-18", "Yama Bakery", "Kansai", 9, 6400, "open"),
]
head = ["order_id", "date", "customer", "region", "qty", "unit_price", "amount", "status"]

wb = xlsxwriter.Workbook("orders.xlsx")
bold = wb.add_format({"bold": True})
date = wb.add_format({"num_format": "yyyy-mm-dd"})
yen = wb.add_format({"num_format": "#,##0"})
pct = wb.add_format({"num_format": "0.0%"})
title = wb.add_format({"bold": True, "align": "center", "font_size": 14})

ws = wb.add_worksheet("Orders")
ws.write_row(0, 0, head, bold)
ws.freeze_panes(1, 0)
ws.set_column("A:A", 12)
ws.set_column("B:B", 12)
ws.set_column("C:C", 18)
ws.set_column("G:G", 13)
import datetime
total = 0
for i, (oid, d, cust, reg, qty, price, status) in enumerate(orders):
    r = i + 1
    ws.write_string(r, 0, oid)
    if "/" in d:
        ws.write_string(r, 1, d)
    else:
        ws.write_datetime(r, 1, datetime.datetime.strptime(d, "%Y-%m-%d"), date)
    ws.write_string(r, 2, cust)
    ws.write_string(r, 3, reg)
    if isinstance(qty, str):
        ws.write_string(r, 4, qty)
    else:
        ws.write_number(r, 4, qty)
    ws.write_number(r, 5, price, yen)
    n = r + 1
    if oid == "SO-1107":
        ws.write_formula(r, 6, "=E%d*#REF!" % n, yen, "#REF!")
    elif oid == "SO-1109":
        ws.write_number(r, 6, 18000, yen)
    else:
        q = 0 if isinstance(qty, str) else qty
        ws.write_formula(r, 6, "=E%d*F%d" % (n, n), yen, q * price)
        total += q * price
    if status:
        ws.write_string(r, 7, status)
last = len(orders) + 1
ws.write_string(last, 0, "Total", bold)
ws.write_formula(last, 4, "=SUM(E2:E%d)" % last, None, 184)
ws.write_formula(last, 6, "=SUM(G2:G%d)" % last, yen, "#REF!")

cs = wb.add_worksheet("Customers")
cs.write_row(0, 0, ["customer", "region", "since"], bold)
for i, (c, reg, y) in enumerate([("Aoba Trading", "Kanto", 2019), ("Minato Foods", "Kansai", 2021), ("Kita Printing", "Tohoku", 2018), ("Hoshi Clinic", "Kanto", 2022), ("Sora Design", "Kyushu", 2023), ("Tsubame Works", "Kanto", 2020), ("Umi Logistics", "Kyushu", 2024), ("Yama Bakery", "Kansai", 2025)]):
    cs.write_row(i + 1, 0, [c, reg, y])

ss = wb.add_worksheet("Summary")
ss.merge_range("A1:D1", "November summary", title)
ss.set_row(0, 28)
ss.write_row(2, 0, ["region", "orders", "amount", "share"], bold)
regions = ["Kanto", "Kansai", "Tohoku", "Kyushu"]
amounts = {}
for (oid, d, cust, reg, qty, price, status) in orders:
    if oid == "SO-1107":
        continue
    q = 0 if isinstance(qty, str) else qty
    amounts[reg] = amounts.get(reg, 0) + q * price
for i, reg in enumerate(regions):
    r = i + 3
    n = r + 1
    ss.write_string(r, 0, reg)
    ss.write_formula(r, 1, '=COUNTIF(Orders!D2:D16,A%d)' % n, None, sum(1 for o in orders if o[3] == reg))
    ss.write_formula(r, 2, '=SUMIF(Orders!D2:D16,A%d,Orders!G2:G16)' % n, yen, amounts.get(reg, 0))
    ss.write_formula(r, 3, '=C%d/SUM($C$4:$C$7)' % n, pct, amounts.get(reg, 0) / sum(amounts.values()))
ss.insert_image("F3", "logo.png", {"x_offset": 4, "y_offset": 2, "description": "logo"})
chart = wb.add_chart({"type": "column"})
chart.add_series({"categories": "=Summary!$A$4:$A$7", "values": "=Summary!$C$4:$C$7", "name": "amount"})
ss.insert_chart("A10", chart, {"x_scale": 0.8, "y_scale": 0.8})
wb.close()

csv = "order_id,date,customer,region,qty,unit_price,amount,status\r\n" + "".join(
    f"{o},{d},{c},{r},{q},{p},{'' if o == 'SO-1107' else (0 if isinstance(q, str) else q) * p},{s}\r\n" for (o, d, c, r, q, p, s) in orders)
open("orders.csv", "w", encoding="utf-8", newline="").write(csv)
ja = "注文番号,日付,顧客,数量\r\nSO-1,2026-11-04,青葉商事,12\r\nSO-2,2026-11-05,みなと食品,3\r\n"
open("orders.sjis.csv", "wb").write(ja.encode("shift_jis"))
zh = "订单号,日期,客户,数量\r\nSO-1,2026-11-04,青叶贸易,12\r\nSO-2,2026-11-05,港口食品,3\r\n"
open("orders.gbk.csv", "wb").write(zh.encode("gbk"))
