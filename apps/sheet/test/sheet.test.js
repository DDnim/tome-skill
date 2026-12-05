// The tome-sheet skill: reading csv and xlsx as Excel shows them, the
// problems check finds, what diff says changed, where a comment is after the
// file changed, and the server's rules (only opened files, only its own page,
// comments; the page never writes the file).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

// Its notes go to a folder of the test's own.
process.env.TOME_SHEET_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-sheet-home-")));
const here = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(here, "../../../skills/tome-sheet/scripts");
const fixture = (name) => fs.readFileSync(path.join(here, "fixture", name));
const { Comments, Files, handle, isSheet, readBlock, threadState } = await import(path.join(scripts, "sheet.mjs"));
const { cellAt, parseAddress, parseCsv, readBook, shiftFormula, sniffDelimiter } = await import(path.join(scripts, "book.mjs"));
const { formatValue } = await import(path.join(scripts, "format.mjs"));
const { check, diff, locate, profile, snapshot, tableOf } = await import(path.join(scripts, "review.mjs"));

// ---- helpers ----

/** A zip of these files ({name: text or bytes}); deflated where that is smaller, as Excel writes them. */
function zip(files) {
  const parts = [];
  const central = [];
  let off = 0;
  const names = Object.keys(files);
  for (const name of names) {
    const body = Buffer.isBuffer(files[name]) ? files[name] : Buffer.from(files[name]);
    const packed = zlib.deflateRawSync(body);
    const deflate = packed.length < body.length;
    const data = deflate ? packed : body;
    const nm = Buffer.from(name);
    const crc = zlib.crc32(body);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(body.length, 22);
    local.writeUInt16LE(nm.length, 26);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(deflate ? 8 : 0, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(body.length, 24);
    cd.writeUInt16LE(nm.length, 28);
    cd.writeUInt32LE(off, 42);
    parts.push(local, nm, data);
    central.push(cd, nm);
    off += 30 + nm.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, dir, end]);
}

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const rels = (list) => `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join("")}</Relationships>`;

/** An .xlsx of these sheets ({name, data: the sheetData's rows, more: what follows it, hidden?}), with `extra` parts. */
function xlsx(sheets, { strings = [], styles = "", date1904 = false, extra = {}, sheetRels = {} } = {}) {
  const files = {
    "_rels/.rels": rels([["rId1", "officeDocument", "xl/workbook.xml"]]),
    "xl/workbook.xml": `<workbook ${NS}>${date1904 ? '<workbookPr date1904="1"/>' : ""}<sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"${s.hidden ? ' state="hidden"' : ""}/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": rels([...sheets.map((s, i) => [`rId${i + 1}`, s.chart ? "chartsheet" : "worksheet", s.chart ? `chartsheets/sheet${i + 1}.xml` : `worksheets/sheet${i + 1}.xml`]), ["rIdS", "sharedStrings", "sharedStrings.xml"], ["rIdT", "styles", "styles.xml"]]),
    "xl/sharedStrings.xml": `<sst ${NS}>${strings.map((s) => (s.startsWith("<") ? `<si>${s}</si>` : `<si><t>${s}</t></si>`)).join("")}</sst>`,
    "xl/styles.xml": `<styleSheet ${NS}>${styles || '<fonts><font/></fonts><cellXfs><xf numFmtId="0"/></cellXfs>'}</styleSheet>`,
    ...extra,
  };
  sheets.forEach((s, i) => {
    if (s.chart) files[`xl/chartsheets/sheet${i + 1}.xml`] = `<chartsheet ${NS}/>`;
    else files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet ${NS}>${s.head ?? ""}<sheetData>${s.data ?? ""}</sheetData>${s.more ?? ""}</worksheet>`;
  });
  for (const [n, list] of Object.entries(sheetRels)) files[`xl/worksheets/_rels/sheet${n}.xml.rels`] = rels(list);
  return zip(files);
}

/** A sheet's rows from a list of rows of values: numbers as numbers, "=…" as a formula (its value after "|"), the rest as text. */
function rows(list) {
  const col = (c) => String.fromCharCode(65 + c);
  return list
    .map((row, r) => `<row r="${r + 1}">${row
      .map((v, c) => {
        const at = `${col(c)}${r + 1}`;
        if (v === null) return "";
        if (typeof v === "number") return `<c r="${at}"><v>${v}</v></c>`;
        if (v.startsWith("=")) {
          const [f, value] = v.slice(1).split("|");
          return `<c r="${at}"><f>${f}</f>${value === undefined ? "" : `<v>${value}</v>`}</c>`;
        }
        return `<c r="${at}" t="inlineStr"><is><t>${v}</t></is></c>`;
      })
      .join("")}</row>`)
    .join("");
}

const csv = (text, name = "x.csv") => readBook(Buffer.from(text), name);
const grid = (sheet) => [...Array(sheet.rows).keys()].map((r) => [...Array(sheet.cols).keys()].map((c) => cellAt(sheet, r, c)?.w ?? ""));

function folder() {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-sheet-")));
}
function req(method, target, body, headers = {}) {
  const url = new URL(target, "http://x");
  const h = { host: "127.0.0.1:4820", ...headers };
  if (method !== "GET" && !("x-tome-sheet" in headers)) h["x-tome-sheet"] = "1";
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  return { method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: h, body: Buffer.from(body === undefined ? "" : JSON.stringify(body)) };
}
const json = (r) => JSON.parse(r.body.toString("utf8"));

// ---- reading ----

test("csv: the encoding and the delimiter are found; quoted fields and their lines", () => {
  const ja = readBook(fixture("orders.sjis.csv"), "orders.sjis.csv");
  assert.equal(ja.encoding, "shift_jis");
  assert.deepEqual(ja.sheets[0].data[1], ["SO-1", "2026-11-04", "青葉商事", "12"]);
  const zh = readBook(fixture("orders.gbk.csv"), "orders.gbk.csv");
  assert.equal(zh.encoding, "gbk");
  assert.deepEqual(zh.sheets[0].data[0], ["订单号", "日期", "客户", "数量"]);
  const bom = readBook(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("名前,値\nあ,1\n")]), "b.csv");
  assert.deepEqual([bom.encoding, bom.sheets[0].data[0][0]], ["utf-8-bom", "名前"]);
  assert.equal(csv("a,b\nü,1\n").encoding, "utf-8");

  assert.equal(sniffDelimiter("a\tb\tc\n1\t2\t3\n", ".csv"), "\t");
  assert.equal(sniffDelimiter("a;b;c\n1,5;2;3\n", ".csv"), ";");
  assert.equal(sniffDelimiter('a,"x;y",c\n1,2,3\n', ".csv"), ",");
  assert.equal(readBook(Buffer.from("a\tb\n1\t2\n"), "t.tsv").delimiter, "\t");

  // A field may hold the delimiter, a quote and a line break; the line each row starts on is kept for an agent.
  const p = parseCsv('id,note\r\n1,"a, ""b""\nc"\r\n2,plain\n\n3,last', ",");
  assert.deepEqual(p.rows, [["id", "note"], ["1", 'a, "b"\nc'], ["2", "plain"], [""], ["3", "last"]]);
  assert.deepEqual(p.lines, [1, 2, 4, 5, 6]);
  const book = csv("id,note\n1,\"two\nlines\"\n2,x\n");
  assert.deepEqual(book.sheets[0].lines.slice(0, 3), [1, 2, 4]);
  assert.equal(book.kind, "csv");
});

test("xlsx: values as Excel shows them, formulas with their stored results, the sheet's layout", () => {
  const book = readBook(fixture("orders.xlsx"), "orders.xlsx");
  assert.deepEqual(book.sheets.map((s) => s.name), ["Orders", "Customers", "Summary"]);
  const [orders, , summary] = book.sheets;
  assert.deepEqual(grid(orders)[1], ["SO-1101", "2026-11-04", "Aoba Trading", "Kanto", "12", "4,800", "57,600", "shipped"]);
  assert.deepEqual(cellAt(orders, 1, 6), { v: 57600, t: "n", w: "57,600", f: "E2*F2", s: 3 });
  assert.deepEqual([cellAt(orders, 7, 6).w, cellAt(orders, 7, 6).t, cellAt(orders, 7, 6).f], ["#REF!", "e", "E8*#REF!"]);
  assert.equal(cellAt(orders, 1, 1).t, "d");
  assert.equal(cellAt(orders, 6, 1).t, "s"); // 2026/11/07 typed as text
  assert.deepEqual(orders.freeze, { rows: 1, cols: 0 });
  assert.deepEqual([orders.colWidths[0], orders.colWidths[2], orders.colWidths[6]], [89, 131, 96]);
  assert.equal(orders.defaultRowHeight, 20);
  assert.equal(book.styles[cellAt(orders, 0, 0).s].bold, true);
  assert.deepEqual(grid(summary)[3], ["Kanto", "7", "516,600", "49.0%"]);
  assert.equal(cellAt(summary, 3, 3).f, "C4/SUM($C$4:$C$7)");
  assert.deepEqual(summary.merges, [[0, 0, 0, 3]]);
  assert.equal(summary.rowHeights[0], 37);
  assert.equal(book.styles[cellAt(summary, 0, 0).s].align, "center");
  // The picture where it is placed; the chart only as a box.
  assert.deepEqual(summary.images.map((x) => [x.name, x.type, x.part, x.from]), [["Picture 1", "image/png", "xl/media/image1.png", { c: 5, dx: 4, r: 2, dy: 2 }]]);
  assert.deepEqual(summary.charts.map((x) => [x.name, x.from.r, x.to.r]), [["Chart 2", 9, 20]]);
  assert.deepEqual(book.has, { charts: 1, pivots: 0, macros: false, inCellImages: false, shapes: 0 });
  assert.ok(book.zip.read("xl/media/image1.png").subarray(1, 4).equals(Buffer.from("PNG")));
});

test("xlsx: shared formulas, rich text, 1904 dates, hidden parts, what is not shown", () => {
  const styles = '<numFmts><numFmt numFmtId="164" formatCode="0.00%"/></numFmts><fonts><font/><font><b/></font></fonts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="0" fontId="1"><alignment horizontal="center" wrapText="1"/></xf></cellXfs>';
  const data = [
    '<row r="1"><c r="A1" t="s" s="3"><v>0</v></c><c r="B1" t="inlineStr"><is><t>twice</t></is></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>',
    '<row r="2" ht="30" customHeight="1"><c r="A2"><v>1</v></c><c r="B2"><f t="shared" ref="B2:B4" si="0">A2*2+$A$2</f><v>3</v></c><c r="C2" t="b"><v>1</v></c><c r="D2" s="1"><v>0</v></c><c r="E2" s="2"><v>0.1234</v></c></row>',
    '<row r="3" hidden="1"><c r="A3"><v>2</v></c><c r="B3"><f t="shared" si="0"/><v>5</v></c><c r="C3" t="e"><v>#DIV/0!</v></c></row>',
    '<row r="4"><c r="A4"><v>3</v></c><c r="B4"><f t="shared" si="0"/><v>7</v></c><c r="C4" t="e" vm="1"><v>#VALUE!</v></c><c r="D4"><f>SUM(A2:A4)</f></c></row>',
  ].join("");
  const drawing = `<xdr:wsDr xmlns:xdr="d" xmlns:a="a" xmlns:r="${REL}">
    <xdr:oneCellAnchor><xdr:from><xdr:col>6</xdr:col><xdr:colOff>9525</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="952500" cy="476250"/>
      <xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo" descr="the logo"/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"><a:extLst><a:ext uri="x"><asvg:svgBlip xmlns:asvg="s" r:embed="rId2"/></a:ext></a:extLst></a:blip></xdr:blipFill></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>
    <xdr:twoCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>5</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>2</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>8</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
      <xdr:pic><xdr:nvPicPr><xdr:cNvPr id="3" name="Old"/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId3"/></xdr:blipFill></xdr:pic></xdr:twoCellAnchor>
    <xdr:absoluteAnchor><xdr:pos x="0" y="0"/><xdr:ext cx="9525" cy="9525"/><xdr:sp/></xdr:absoluteAnchor>
    <xdr:twoCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>5</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>6</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>9</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
      <xdr:graphicFrame><xdr:nvGraphicFramePr><xdr:cNvPr id="5" name="Chart 5"/></xdr:nvGraphicFramePr><a:graphic><a:graphicData><c:chart xmlns:c="c" r:id="rId4"/></a:graphicData></a:graphic></xdr:graphicFrame></xdr:twoCellAnchor>
  </xdr:wsDr>`;
  const buf = xlsx(
    [
      { name: "Data", head: '<sheetViews><sheetView><pane xSplit="1" ySplit="1" topLeftCell="B2" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="3" max="3" width="20" hidden="1"/></cols>', data, more: '<mergeCells count="1"><mergeCell ref="E3:F4"/></mergeCells><drawing r:id="rId1"/>' },
      { name: "Hidden", hidden: true, data: rows([["x"]]) },
      { name: "Chart1", chart: true },
    ],
    {
      strings: ["name", '<r><rPr><b/></rPr><t>漢</t></r><r><t xml:space="preserve">字 </t></r><rPh sb="0" eb="1"><t>カン</t></rPh>', "a_x000D_b &amp; c"],
      styles,
      date1904: true,
      sheetRels: { 1: [["rId1", "drawing", "../drawings/drawing1.xml"]] },
      extra: {
        "xl/drawings/drawing1.xml": drawing,
        "xl/drawings/_rels/drawing1.xml.rels": rels([["rId1", "image", "../media/image1.png"], ["rId2", "image", "../media/image2.svg"], ["rId3", "image", "../media/image3.emf"], ["rId4", "chart", "../charts/chart1.xml"]]),
        "xl/media/image1.png": "png",
        "xl/media/image2.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>',
        "xl/media/image3.emf": "emf",
        "xl/charts/chart1.xml": "<c/>",
        "xl/pivotTables/pivotTable1.xml": "<p/>",
        "xl/vbaProject.bin": "vba",
        "xl/richData/rdrichvalue.xml": "<r/>",
      },
    },
  );
  const book = readBook(buf, "odd.xlsm");
  const [s, hidden] = book.sheets;
  assert.deepEqual(book.sheets.map((x) => [x.name, x.hidden]), [["Data", false], ["Hidden", true]]);
  assert.deepEqual(grid(s), [
    ["name", "twice", "漢字 ", "a\rb & c", "", ""],
    ["1", "3", "TRUE", "1904/1/1", "12.34%", ""],
    ["2", "5", "#DIV/0!", "", "", ""],
    ["3", "7", "", "", "", ""],
  ]);
  assert.deepEqual([cellAt(s, 1, 1).f, cellAt(s, 2, 1).f, cellAt(s, 3, 1).f], ["A2*2+$A$2", "A3*2+$A$2", "A4*2+$A$2"]);
  assert.deepEqual(cellAt(s, 3, 3), { v: null, t: "n", w: "", f: "SUM(A2:A4)" });
  assert.equal(cellAt(s, 3, 2), null); // a picture in the cell
  assert.deepEqual(book.styles[3], { bold: true, align: "center", wrap: true });
  assert.deepEqual([s.freeze, s.hiddenRows, s.hiddenCols, s.rowHeights, s.colWidths[2], s.merges], [{ rows: 1, cols: 1 }, [2], [2], { 1: 40 }, 140, [[2, 4, 3, 5]]]);
  assert.deepEqual(s.images.map((x) => [x.name, x.descr, x.type, x.format, x.part]), [
    ["Logo", "the logo", "image/svg+xml", "svg", "xl/media/image2.svg"],
    ["Old", "", null, "emf", "xl/media/image3.emf"],
  ]);
  assert.deepEqual([s.images[0].from, s.images[0].ext, s.images[1].to], [{ c: 6, dx: 1, r: 1, dy: 0 }, { w: 100, h: 50 }, { c: 2, dx: 0, r: 8, dy: 0 }]);
  assert.deepEqual(s.charts.map((x) => x.name), ["Chart 5"]);
  assert.deepEqual(book.has, { charts: 1, pivots: 1, macros: true, inCellImages: true, shapes: 1 });
  assert.equal(hidden.rows, 1);
  assert.equal(book.date1904, true);
  assert.throws(() => readBook(Buffer.from("x"), "old.xls"), /old \.xls/);
  assert.throws(() => readBook(Buffer.from("not a zip"), "bad.xlsx"), /not an \.xlsx file/);
});

test("number formats as Excel shows them", () => {
  const cases = [
    [1234567.891, "#,##0", "1,234,568"],
    [1234567.891, "#,##0.00", "1,234,567.89"],
    [-1234.5, "#,##0;[Red]-#,##0", "-1,235"],
    [0, '#,##0;-#,##0;"-"', "-"],
    [0.4567, "0.0%", "45.7%"],
    [12345.678, "0.00E+00", "1.23E+04"],
    [1234567, '#,##0,"K"', "1,235K"],
    [5, "000", "005"],
    [-5, "0;(0)", "(5)"],
    [46330, "yyyy-mm-dd", "2026-11-04"],
    [46330, "yyyy/m/d", "2026/11/4"],
    [46330.75, "yyyy/m/d h:mm", "2026/11/4 18:00"],
    [46330.75, "h:mm AM/PM", "6:00 PM"],
    [46330, "mmm d, yyyy", "Nov 4, 2026"],
    [46330, "dddd", "Wednesday"],
    [46330, "[$-ja-JP]ggge年m月d日", "令和8年11月4日"],
    [46330, "[$-411]ge.m.d", "R8.11.4"],
    [46330, "aaa", "水"],
    [1.5, "[h]:mm", "36:00"],
    [0.000694, "mm:ss.0", "01:00.0"],
    [60, "yyyy-mm-dd", "1900-02-29"],
    [61, "yyyy-mm-dd", "1900-03-01"],
    ["abc", '"x"@', "xabc"],
    [0.1 + 0.2, "General", "0.3"],
    [123456789012, "General", "1.23457E+11"],
    [1e-10, "General", "1E-10"],
  ];
  for (const [v, code, want] of cases) assert.equal(formatValue(v, code), want, `${v} as ${code}`);
  assert.equal(formatValue(0, "yyyy-mm-dd", true), "1904-01-01");
  assert.equal(shiftFormula("A1+$B$2+B$3+$C4+Sheet2!D5+'My Sheet'!E6+SUM(F1:F9)", 2, 1), "B3+$B$2+C$3+$C6+Sheet2!E7+'My Sheet'!F8+SUM(G3:G11)");
  assert.equal(shiftFormula('"A1"&A1', 1, 0), '"A1"&A2');
});

// ---- the table, check ----

test("the table: its header, its rows, a total row, a key column; each column's profile", () => {
  const book = readBook(fixture("orders.xlsx"), "orders.xlsx");
  const t = tableOf(book.sheets[0]);
  assert.deepEqual([t.header, t.first, t.last, t.total, t.key], [0, 1, 15, 16, null]); // SO-1108 twice: no key
  assert.equal(tableOf(book.sheets[1]).key, 0);
  const p = profile(book.sheets[0]);
  assert.deepEqual(p.map((x) => x.type), ["text", "date", "text", "text", "number", "number", "formula", "text"]);
  assert.deepEqual([p[4].textNumbers, p[1].dateKinds, p[6].errors, p[7].blank], [1, 2, 1, 1]);
  const s = csv("note\n\nid,qty\n1,5\n2,6\n").sheets[0];
  assert.deepEqual([tableOf(s).header, tableOf(s).first, tableOf(s).key], [2, 3, 0]);
  // A row of averages under the rows is theirs too, as a total is.
  const avg = readBook(xlsx([{ name: "S", data: rows([["k", "v", "share"], ["a", 1, "=B2/4|0.25"], ["b", 3, "=B3/4|0.75"], ["Average", "=AVERAGE(B2:B3)|2", "=AVERAGE(C2:C3)|0.5"]]) }]), "a.xlsx");
  assert.equal(tableOf(avg.sheets[0]).total, 3);
  assert.deepEqual(check(avg).filter((x) => x.kind === "formula-differs"), []);
});

test("check: each problem it finds, on the cells that have it", () => {
  const kinds = (issues) => issues.map((x) => [x.kind, x.sheet, x.cells.join(" ")]);
  assert.deepEqual(kinds(check(readBook(fixture("orders.xlsx"), "orders.xlsx"))), [
    ["formula-error", "Orders", "G8 G17"],
    ["duplicate-row", "Orders", "9:9 10:10"],
    ["mixed-dates", "Orders", "B7"],
    ["text-number", "Orders", "E5"],
    ["formula-differs", "Orders", "G11"],
    ["blank", "Orders", "H11"],
  ]);
  const odd = csv("id,name,,qty,qty\n1,a,x,10,1\n2,b,x,20,2\n3,c,x,30,3\n4,d,x,40,4,extra\n5,e,x,1.234,5\n");
  const found = check(odd);
  assert.deepEqual(kinds(found), [
    ["empty-header", "x", "C1 F1"],
    ["duplicate-header", "x", "D1 E1"],
    ["ragged", "x", "5:5"],
  ]);
  assert.equal(found[2].detail.includes("6"), true);
  // A formula with no stored result (the file was written by a program that does not calculate).
  const noResult = readBook(xlsx([{ name: "S", data: rows([["a", "b"], [1, "=A2*2|2"], [2, "=A3*2"], [3, "=A4*2|6"]]) }]), "n.xlsx");
  assert.deepEqual(kinds(check(noResult)), [["no-result", "S", "B3"]]);
  assert.deepEqual(check(csv("id,v\n1,a\n2,b\n")), []);
  for (const x of found) assert.match(x.id, /^[a-z-]+:\d+$/);
});

// ---- diff ----

test("diff: changed cells by kind, rows and sheets added and removed", () => {
  const before = csv("id,qty,when\n1, 12,2026/11/07\n2,20,2026-11-08\n3,30,2026-11-09\n4,40,2026-11-10\n");
  const after = csv("id,qty,when\n1,12,2026-11-07\n3,31,2026-11-09\n9,90,2026-11-11\n4,40,2026-11-10\n");
  const d = diff(before, after);
  const s = d.sheets[0];
  assert.deepEqual(s.cells.map((x) => [x.kind, x.at, x.before.w, x.after.w]), [
    ["text-to-number", "B2", " 12", "12"],
    ["value", "C2", "2026/11/07", "2026-11-07"],
    ["value", "B3", "30", "31"],
  ]);
  assert.deepEqual(s.rowsRemoved.map((x) => [x.row, x.at]), [[3, 3]]);
  assert.deepEqual(s.rowsAdded, [{ row: 4, values: "9 · 90 · 2026-11-11" }]);
  assert.equal(d.count, 5);
  assert.equal(diff(before, before).count, 0);

  const book = (list, extra = []) => readBook(xlsx([{ name: "S", data: rows(list) }, ...extra]), "b.xlsx");
  const x0 = book([["x", "=A2*2|2", null], [1, "5", 10]], [{ name: "Old", data: rows([["o"]]) }]);
  const x1 = book([[null, "=A2*2|4", "=1+1|2"], [2, 5, "=5*2|10"]], [{ name: "New", data: rows([["n"]]) }]);
  const e = diff(x0, x1);
  assert.deepEqual(e.sheets[0].cells.map((x) => [x.kind, x.at]), [
    ["cleared", "A1"],
    ["recalculated", "B1"],
    ["added", "C1"],
    ["value", "A2"],
    ["text-to-number", "B2"],
    ["value-to-formula", "C2"],
  ]);
  assert.deepEqual([e.sheetsAdded, e.sheetsRemoved], [["New"], ["Old"]]);
  const f = diff(book([["=A2+1|2"]]), book([["=A2+2|3"]]));
  assert.deepEqual(f.sheets[0].cells.map((x) => [x.kind, x.before.f, x.after.f]), [["formula", "A2+1", "A2+2"]]);
});

// ---- where a comment is after the file changed ----

test("a comment finds its cells again: by the row's key, by the rest of its row, or not at all", () => {
  const was = csv("id,name,qty\n1,a,10\n2,b,20\n3,c,30\n");
  const a = snapshot(was, { sheet: "x", range: "C3", kind: "cell" });
  assert.deepEqual([a.head, a.key, a.values, a.row], [["qty"], { name: "id", value: "2" }, [["20"]], ["2", "b", "20"]]);
  const at = (text) => {
    const p = locate(csv(text), a);
    return [p.range, p.status];
  };
  assert.deepEqual(at("id,name,qty\n1,a,10\n2,b,20\n3,c,30\n"), ["C3", "same"]);
  assert.deepEqual(at("id,name,qty\n1,a,10\n2,b,25\n3,c,30\n"), ["C3", "changed"]);
  assert.deepEqual(at("id,name,qty\n9,z,90\n1,a,10\n2,b,20\n3,c,30\n"), ["C4", "moved"]);
  assert.deepEqual(at("id,qty,name\n1,10,a\n2,20,b\n3,30,c\n"), ["B3", "moved"]);
  assert.deepEqual(at("id,name,qty\n1,a,10\n3,c,30\n"), ["C3", "lost"]);
  assert.deepEqual(at("id,name,amount\n1,a,10\n2,b,20\n"), ["C3", "lost"]);

  // No column is a key: the row whose other cells are as they were.
  const plain = "k,v,w\n1,a,x\n1,a,y\n2,b,y\n2,c,x\n3,c,z\n";
  assert.equal(tableOf(csv(plain).sheets[0]).key, null);
  const b = snapshot(csv(plain), { sheet: "x", range: "B4", kind: "cell" });
  assert.deepEqual(locate(csv("k,v,w\n0,q,q\n" + plain.slice(6)), b), { sheet: "x", range: "B5", status: "moved" });
  assert.deepEqual(locate(csv("k,v,w\n1,a,x\n2,c,x\n"), b).status, "lost");

  // A column by its header; several cells; a picture by its name; a sheet that is gone.
  const col = snapshot(was, { sheet: "x", range: "C:C", kind: "col" });
  assert.deepEqual(locate(csv("qty,id\n1,2\n"), col), { sheet: "x", range: "A:A", status: "moved" });
  const many = snapshot(was, { sheet: "x", range: "B2,C4", kind: "cells" });
  assert.deepEqual(locate(was, many).status, "same");

  // A whole row, and cells past the end of the sheet, are as they were until something is written there.
  const row = snapshot(was, { sheet: "x", range: "3:3", kind: "row" });
  assert.deepEqual(row.values, [["2", "b", "20"]]);
  assert.deepEqual(locate(was, row), { sheet: "x", range: "3:3", status: "same" });
  assert.equal(locate(csv("id,name,qty\n1,a,10\n2,b,25\n3,c,30\n"), row).status, "changed");
  const past = snapshot(was, { sheet: "x", range: "B6:D6", kind: "range" });
  assert.deepEqual(locate(was, past), { sheet: "x", range: "B6:D6", status: "same" });
  assert.deepEqual(locate(csv("id,name,qty,note\n1,a,10\n2,b,20\n3,c,30\n"), past).status, "same");
  assert.equal(locate(csv("id,name,qty\n1,a,10\n2,b,20\n3,c,30\n\nsum,b,60\n"), past).status, "changed");
  const book = readBook(fixture("orders.xlsx"), "orders.xlsx");
  const pic = snapshot(book, { sheet: "Summary", range: null, kind: "image", image: 0 });
  assert.equal(pic.imageName, "Picture 1");
  assert.deepEqual(locate(book, pic), { sheet: "Summary", range: null, image: 0, status: "same" });
  assert.equal(locate(was, { ...a, sheet: "Gone" }).status, "lost");
  assert.equal(locate(was, null), null);
});

// ---- what an agent reads ----

test("read: a block with formulas and raw values, the table and its profile", () => {
  const book = readBook(fixture("orders.xlsx"), "orders.xlsx");
  const r = readBlock(book, "Orders!E7:G8");
  assert.deepEqual([r.sheet, r.range, r.columns, r.rows], ["Orders", "E7:G8", ["row", "E", "F", "G"], [[7, "5", "22,000", "110,000"], [8, "6", "48,000", "#REF!"]]]);
  assert.deepEqual(r.formulas, { G7: "=E7*F7", G8: "=E8*#REF!" });
  assert.deepEqual(r.values, { F7: 22000, F8: 48000 });
  const whole = readBlock(book, "Summary", { withProfile: true });
  assert.deepEqual(whole.table, { header: 3, rows: [4, 7], total: null, key: "region" });
  assert.deepEqual(whole.profile.map((p) => p.type), ["text", "formula", "formula", "formula"]);
  const big = readBlock(csv("n\n" + [...Array(80).keys()].join("\n") + "\n"), null);
  assert.equal(big.rows.length, 50);
  assert.match(big.more, /^31 more rows: read "x!A51:A81"$/);
  const lines = readBlock(csv('id,note\n1,"two\nlines"\n2,x\n'), null);
  assert.deepEqual(lines.lines, { 3: 4 });
  assert.throws(() => readBlock(book, "Nope!A1"), /no sheet Nope/);
  assert.equal(parseAddress("'My Sheet'!A1:B2,C3").sheet, "My Sheet");
});

// ---- the server ----

test("only opened files, their own pictures, and only its own page may ask", async () => {
  const dir = folder();
  fs.writeFileSync(path.join(dir, "orders.xlsx"), fixture("orders.xlsx"));
  fs.writeFileSync(path.join(dir, "notes.txt"), "no");
  fs.writeFileSync(path.join(dir, "old.xls"), "no");
  const files = new Files();
  const ctx = { build: "b1" };
  assert.ok(isSheet("a.CSV") && isSheet("b.xlsm") && !isSheet("c.xls") && !isSheet("d.txt"));
  assert.throws(() => files.add(path.join(dir, "notes.txt")), /not a spreadsheet/);
  assert.throws(() => files.add(path.join(dir, "old.xls")), /save it as \.xlsx/);
  assert.throws(() => files.add(path.join(dir, "none.csv")), /no such file/);
  const doc = files.add(path.join(dir, "orders.xlsx"));
  const got = json(await handle(ctx, req("GET", `/api/book?id=${doc.id}`)));
  assert.deepEqual([got.kind, got.sheets.map((s) => s.name), got.has.charts], ["xlsx", ["Orders", "Customers", "Summary"], 1]);
  assert.deepEqual(got.sheets[0].table, { header: 0, first: 1, last: 15, total: 16, key: null });
  const rowsGot = json(await handle(ctx, req("GET", `/api/rows?id=${doc.id}&sheet=Orders&from=7&to=8`)));
  assert.deepEqual(rowsGot.rows[0][6], { w: "#REF!", t: "e", f: "E8*#REF!", s: 3 });
  assert.deepEqual(rowsGot.rows[0][1], { w: "2026-11-07", t: "d", s: 2 });
  assert.equal((await handle(ctx, req("GET", "/api/book?id=0000000000000000"))).status, 404);
  assert.equal((await handle(ctx, req("GET", `/api/rows?id=${doc.id}&sheet=Nope`))).status, 404);
  // Pictures only from inside the file.
  const img = await handle(ctx, req("GET", `/api/image?id=${doc.id}&sheet=Summary&n=0`));
  assert.deepEqual([img.status, img.type], [200, "image/png"]);
  for (const n of ["1", "-1", "x", "../../x"]) assert.equal((await handle(ctx, req("GET", `/api/image?id=${doc.id}&sheet=Summary&n=${n}`))).status, 404, n);
  // Its own page and nothing else.
  const status = async (headers) => (await handle(ctx, req("GET", "/api/files", undefined, headers))).status;
  assert.equal(await status({}), 200);
  assert.equal(await status({ host: "evil.example:4820" }), 403);
  assert.equal(await status({ origin: "https://evil.example" }), 403);
  assert.equal(await status({ "sec-fetch-site": "cross-site" }), 403);
  assert.equal((await handle(ctx, req("POST", `/api/comments?id=${doc.id}`, { op: "new", text: "x" }, { "x-tome-sheet": null }))).status, 403);
  for (const route of ["/", `/d/${doc.id}`, "/page.js", "/page.css"]) assert.equal((await handle(ctx, req("GET", route))).status, 200, route);
  for (const missing of ["/.x", "/../sheet.mjs", "/nothing.js"]) assert.equal((await handle(ctx, req("GET", missing))).status, 404, missing);
  // Closed: no longer served, and its copy is gone.
  files.remove(doc.id);
  assert.equal((await handle(ctx, req("GET", `/api/book?id=${doc.id}`))).status, 404);
  assert.equal(fs.existsSync(path.join(process.env.TOME_SHEET_HOME, "copies", doc.id)), false);
});

test("comments: on cells, a column, a picture, the file; taken by an agent with where they are now", async () => {
  const dir = folder();
  const file = path.join(dir, "orders.csv");
  const text = fixture("orders.csv").toString("utf8");
  fs.writeFileSync(file, text);
  const pic = path.join(dir, "orders.xlsx");
  fs.writeFileSync(pic, fixture("orders.xlsx"));
  const files = new Files();
  const doc = files.add(file);
  const xdoc = files.add(pic);
  const ctx = { build: "b1" };
  const post = (d, body) => handle(ctx, req("POST", `/api/comments?id=${d.id}`, body));
  const take = async (ms) => json(await handle(ctx, req("POST", `/api/comments/take?ms=${ms}`)));
  const before = fs.readdirSync(dir).sort();

  const cell = json(await post(doc, { op: "new", anchor: { sheet: "orders", range: "g12", kind: "cell" }, text: " why 72000? ", send: true })).thread;
  assert.deepEqual([cell.anchor.range, cell.anchor.head, cell.anchor.values, cell.messages[0].text], ["G12", ["amount"], [["72000"]], "why 72000?"]);
  const got = await take(1000);
  assert.deepEqual(Object.keys(got.thread), ["id", "n", "file", "sheet", "on", "range", "place", "line", "columns", "values", "messages", "state", "sent", "batch", "resolved"]);
  assert.deepEqual([got.thread.on, got.thread.range, got.thread.place, got.thread.line, got.thread.state], ["cell", "G12", "same", 12, "taken"]);

  // The agent deletes a row above it: the comment follows its row, and says where it was.
  fs.writeFileSync(file, text.replace("SO-1108,2026-11-10,Tsubame Works,Kanto,20,3600,72000,shipped\r\n", ""));
  new Comments().say(cell.id, "agent", "2 × 36000");
  const listed = json(await handle(ctx, req("GET", `/api/comments?id=${doc.id}`))).threads;
  assert.deepEqual(listed[0].place, { sheet: "orders", range: "G11", status: "moved" });
  await post(doc, { op: "say", id: cell.id, text: "ok, and the status?", send: true });
  const again = (await take(1000)).thread;
  assert.deepEqual([again.range, again.was, again.place, again.line, again.messages.map((m) => m.from)], ["G11", "G12", "moved", 11, ["user", "agent", "user"]]);

  // Kept pending, then sent all together: a column, a picture, the whole file.
  const c1 = json(await post(doc, { op: "new", anchor: { sheet: "orders", range: "E:E", kind: "col" }, text: "all whole numbers?" })).thread;
  const c2 = json(await post(xdoc, { op: "new", anchor: { sheet: "Summary", kind: "image", image: 0 }, text: "an older logo" })).thread;
  const c3 = json(await post(doc, { op: "new", anchor: null, text: "sort by date" })).thread;
  assert.deepEqual([c1, c2, c3].map(threadState), ["pending", "pending", "pending"]);
  assert.equal((await take(1)).thread, null);
  const sentDoc = json(await post(doc, { op: "send-all" }));
  await new Promise((r) => setTimeout(r, 5)); // sent a moment later, as a person would
  const sentX = json(await post(xdoc, { op: "send-all" }));
  assert.deepEqual(sentDoc.threads.map((x) => x.id), [c1.id, c3.id]);
  const all = await take(1000);
  const list = [all.thread, ...all.also];
  assert.deepEqual(list.map((x) => [x.on, x.range, x.batch]), [["col", "E:E", sentDoc.batch], ["file", null, sentDoc.batch], ["image", null, sentX.batch]]);
  assert.equal(list[2].picture, "Picture 1");
  assert.equal(list[1].place, null);

  // A comment that Check's "ask the agent" made carries the problem.
  const fix = json(await post(doc, { op: "new", anchor: { sheet: "orders", range: "B7", kind: "cells", check: "mixed-dates:2" }, text: "make it like the others", send: true })).thread;
  assert.equal((await take(1000)).thread.check, "mixed-dates:2");
  assert.equal(fix.anchor.check, "mixed-dates:2");

  for (const bad of [
    { op: "new", text: "" },
    { op: "new", anchor: { sheet: "orders", range: "A1", kind: "nope" }, text: "x" },
    { op: "new", anchor: { sheet: "nope", range: "A1", kind: "cell" }, text: "x" },
    { op: "new", anchor: { sheet: "orders", range: "not a range", kind: "cell" }, text: "x" },
    { op: "new", anchor: { sheet: "Summary", kind: "image", image: 9 }, text: "x" },
    { op: "nothing", id: cell.id },
  ]) assert.equal((await post(bad.anchor?.sheet === "Summary" ? xdoc : doc, bad)).status, 400, JSON.stringify(bad));
  assert.equal((await post(xdoc, { op: "resolve", id: cell.id })).status, 404);

  // The page wrote nothing beside the files.
  assert.deepEqual(fs.readdirSync(dir).sort(), before);
});

test("changes since the file was opened; restore and --reset on the command line", async () => {
  const dir = folder();
  const file = path.join(dir, "a.csv");
  fs.writeFileSync(file, "id,qty\n1,10\n2,20\n");
  const doc = new Files().add(file);
  const ctx = { build: "b1" };
  const changes = async () => json(await handle(ctx, req("GET", `/api/diff?id=${doc.id}`)));
  assert.equal((await changes()).count, 0);
  fs.writeFileSync(file, "id,qty\n1,11\n2,20\n3,30\n");
  const d = await changes();
  assert.deepEqual([d.count, d.sheets[0].cells.map((x) => x.at), d.sheets[0].rowsAdded.map((x) => x.row)], [2, ["B2"], [4]]);
  assert.match(d.since, /^\d{4}-\d\d-\d\dT/);

  const cli = (...args) => {
    const r = spawnSync(process.execPath, [path.join(scripts, "sheet.mjs"), ...args], { encoding: "utf8", env: process.env });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  assert.equal(cli("diff", file).count, 2);
  assert.equal(cli("check", file).issues.length, 0);
  assert.equal(cli("read", file, "A1:B2").rows[1][2], "11");
  assert.deepEqual(Object.keys(cli("read", file, "--profile")).slice(-2), ["table", "profile"]);
  cli("restore", file);
  assert.equal(fs.readFileSync(file, "utf8"), "id,qty\n1,10\n2,20\n");
  fs.writeFileSync(file, "id,qty\n1,10\n");
  assert.equal(cli("diff", file, "--reset").count, 0);
  assert.equal(cli("diff", file).count, 0);
  const r = spawnSync(process.execPath, [path.join(scripts, "sheet.mjs"), "diff", path.join(dir, "other.csv")], { encoding: "utf8", env: process.env });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /not an opened file/);
});

test("every word the page says has its 中文 and 日本語", () => {
  const src = fs.readFileSync(path.join(scripts, "page/page.js"), "utf8");
  const said = new Set([...src.matchAll(/\bt\((?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')/g)].map((m) => m[1] ?? m[2]));
  assert.ok(said.size > 10);
  for (const name of ["zh", "ja"]) {
    const table = src.slice(src.indexOf(`const ${name} = {`), src.indexOf("\n};", src.indexOf(`const ${name} = {`)));
    const keys = new Set([...table.matchAll(/^\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'):/gm)].map((m) => m[1] ?? m[2]));
    assert.deepEqual([...said].filter((s) => !keys.has(s)), [], `missing in ${name}`);
    // Used where the page names it (some go through a table of labels first).
    const rest = src.replace(table, "");
    assert.deepEqual([...keys].filter((s) => !said.has(s) && !rest.includes(JSON.stringify(s)) && !rest.includes(`'${s}'`)), [], `unused in ${name}`);
  }
});
