// tome-sheet's writing: changes written into an .xlsx (only the parts they
// touch; references moved when rows, columns and sheets change; what it
// cannot do refused before anything is written), the formulas a change
// reaches worked out again, a csv kept in its encoding and byte for byte
// where it did not change, and the commands set, new and export.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

process.env.TOME_SHEET_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-sheet-home-")));
const here = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(here, "../../../skills/tome-sheet/scripts");
const fixture = (name) => fs.readFileSync(path.join(here, "fixture", name));
const { cellAt, readBook } = await import(path.join(scripts, "book.mjs"));
const { openZip, writeZip } = await import(path.join(scripts, "zip.mjs"));
const { applyCsv, applyXlsx, dateSerial, mapRefs, moveSpan, newXlsx, opsOf, refText, WriteError } = await import(path.join(scripts, "write.mjs"));
const { recalc } = await import(path.join(scripts, "recalc.mjs"));
const { exportFile, Files, newFile, writeChanges } = await import(path.join(scripts, "sheet.mjs"));
const { parseFormula } = await import(path.join(scripts, "calc.mjs"));

// ---- helpers ----

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const rels = (list) => `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join("")}</Relationships>`;

/** An .xlsx of these sheets ({name, data (rows), head, more}), with `extra` parts and each sheet's relationships. */
function xlsx(sheets, { names = "", extra = {}, sheetRels = {}, styles = null, types = "" } = {}) {
  const files = {
    "[Content_Types].xml": `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${types}</Types>`,
    "_rels/.rels": rels([["rId1", "officeDocument", "xl/workbook.xml"]]),
    "xl/workbook.xml": `<workbook ${NS}><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${names ? `<definedNames>${names}</definedNames>` : ""}<calcPr calcId="191029"/></workbook>`,
    "xl/_rels/workbook.xml.rels": rels([...sheets.map((s, i) => [`rId${i + 1}`, "worksheet", `worksheets/sheet${i + 1}.xml`]), ["rIdS", "sharedStrings", "sharedStrings.xml"], ["rIdT", "styles", "styles.xml"], ...(extra["xl/calcChain.xml"] ? [["rIdC", "calcChain", "calcChain.xml"]] : [])]),
    "xl/sharedStrings.xml": `<sst ${NS} count="1" uniqueCount="1"><si><t>old</t></si></sst>`,
    "xl/styles.xml": styles ?? `<styleSheet ${NS}><fonts count="1"><font><sz val="11"/></font></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0"/><xf numFmtId="14" fontId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    ...extra,
  };
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet ${NS}>${s.head ?? '<dimension ref="A1"/>'}<sheetData>${s.data ?? ""}</sheetData>${s.more ?? ""}</worksheet>`));
  for (const [n, list] of Object.entries(sheetRels)) files[`xl/worksheets/_rels/sheet${n}.xml.rels`] = rels(list);
  return writeZip(Object.entries(files).map(([name, data]) => ({ name, data })));
}

/** Rows: numbers, "=F|value" formulas, text; null skips a cell. */
function rows(list, from = 1) {
  const col = (c) => String.fromCharCode(65 + c);
  return list
    .map((row, i) => {
      const r = from + i;
      return `<row r="${r}">${row
        .map((v, c) => {
          const at = `${col(c)}${r}`;
          if (v === null) return "";
          if (typeof v === "number") return `<c r="${at}"><v>${v}</v></c>`;
          if (v.startsWith("=")) {
            const [f, value] = v.slice(1).split("|");
            return `<c r="${at}"><f>${f.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</f>${value === undefined ? "" : `<v>${value}</v>`}</c>`;
          }
          return `<c r="${at}" t="inlineStr"><is><t>${v}</t></is></c>`;
        })
        .join("")}</row>`;
    })
    .join("");
}

const write = (buf, ops) => applyXlsx(buf, opsOf(ops), { checkFormula: parseFormula });
const bookOf = (bytes) => readBook(bytes, "x.xlsx");
const sheetOf = (book, name) => book.sheets.find((s) => s.name === name);
/** What a cell holds: "=formula" or what it shows. */
const at = (book, name, ref) => {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  const c = [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const cell = cellAt(sheetOf(book, name), Number(m[2]) - 1, c);
  return cell ? (cell.f !== undefined ? "=" + cell.f : cell.w) : "";
};
const part = (bytes, name) => openZip(bytes).text(name);
const folder = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "tome-sheet-")));
const run = (...args) => spawnSync(process.execPath, [path.join(scripts, "sheet.mjs"), ...args], { encoding: "utf8", env: process.env });

// ---- references ----

test("references in a formula are found, and strings, table columns and other books are left", () => {
  const seen = [];
  mapRefs(`SUM(A1:B2)+'My Data'!$C$3&"A1"&Table1[Col1]+[1]Ext!A1+LOG10(5)+1E5+Sheet2!D:D+3:4+Sheet2!#REF!`, (ref) => void seen.push(refText(ref)));
  assert.deepEqual(seen, ["A1:B2", "'My Data'!$C$3", "Sheet2!D:D", "3:4", "Sheet2!#REF!"]);
  assert.equal(mapRefs("A1+B2", (r) => (r.c0 === 1 ? "Z9" : undefined)), "A1+Z9");
  // Rows put in at 3 (two of them), and taken out.
  assert.deepEqual(moveSpan(1, 15, 2, 2, 1e6), [1, 17]);
  assert.deepEqual(moveSpan(2, 15, 2, 2, 1e6), [4, 17]);
  assert.deepEqual(moveSpan(1, 15, 16, 2, 1e6), [1, 15]);
  assert.deepEqual(moveSpan(1, 15, 9, -1, 1e6), [1, 14]);
  assert.equal(moveSpan(9, 9, 9, -1, 1e6), null);
  assert.deepEqual(moveSpan(5, 12, 3, -4, 1e6), [3, 8]);
  assert.equal(dateSerial("2026-11-07"), 46333);
  assert.equal(dateSerial("1900-02-28"), 59);
  assert.equal(dateSerial("1900-03-01"), 61);
  assert.equal(dateSerial("2026-02-30"), null);
  assert.equal(dateSerial("2026-11-07 12:00"), 46333.5);
});

// ---- cells ----

test("set: values, text, formulas, dates and looks; the parts it does not touch are copied as they were", () => {
  const src = fixture("orders.xlsx");
  const out = write(src, [
    { set: "Orders!E5", value: 12 },
    { set: "Summary!A8:D8", values: [["Average", "=AVERAGE(B4:B7)", "=AVERAGE(C4:C7)", "=AVERAGE(D4:D7)"]] },
    { set: "Orders!B7", date: "2026-11-07" },
    { set: "Orders!H11", text: "=not a formula" },
    { set: "Orders!G2:G16", format: "#,##0.0" },
    { set: "Summary!A8", bold: true, align: "right" },
    { set: "Orders!J2:J4", value: "=E2*2" },
    { set: "Orders!K2", value: true },
  ]);
  const b = bookOf(out.bytes);
  assert.equal(at(b, "Orders", "E5"), "12");
  assert.equal(sheetOf(b, "Orders").cells[4][4].t, "n");
  assert.deepEqual(["A8", "B8", "D8"].map((x) => at(b, "Summary", x)), ["Average", "=AVERAGE(B4:B7)", "=AVERAGE(D4:D7)"]);
  assert.equal(at(b, "Orders", "B7"), "2026-11-07");
  assert.equal(sheetOf(b, "Orders").cells[6][1].t, "d");
  assert.equal(at(b, "Orders", "H11"), "=not a formula");
  assert.equal(at(b, "Orders", "G3"), "=E3*F3");
  assert.equal(at(b, "Orders", "J4"), "=E4*2");
  assert.equal(at(b, "Orders", "K2"), "TRUE");
  const st = b.styles[sheetOf(b, "Summary").cells[7][0].s];
  assert.deepEqual([st.bold, st.align], [true, "right"]);
  assert.match(part(out.bytes, "xl/styles.xml"), /formatCode="#,##0\.0"/);
  // The chart, the picture, the drawing and the theme are the same bytes.
  const z0 = openZip(src);
  const z1 = openZip(out.bytes);
  for (const name of z0.names.filter((n) => /chart|drawing|media|theme/.test(n))) assert.ok(z0.raw(name).data.equals(z1.raw(name).data), name);
  assert.deepEqual(out.touched.length, 1 + 4 + 1 + 1 + 3 + 1);
  assert.equal(out.formulas, true);
});

test("set refuses what it cannot write, and then writes nothing", () => {
  const buf = xlsx([{ name: "S", data: rows([["a", "b"], [1, 2]]) + '<row r="3"><c r="A3"><f t="array" ref="A3:A4">B1:B2*2</f><v>2</v></c></row>', more: '<mergeCells count="1"><mergeCell ref="A5:B6"/></mergeCells>' }]);
  const no = (ops, re) => assert.throws(() => write(buf, ops), (e) => e instanceof WriteError && re.test(e.message));
  no([{ set: "S!B6", value: 1 }], /merged cells A5:B6; write to A5/);
  no([{ set: "S!A4", value: 1 }], /array formula over A3:A4/);
  no([{ set: "S!A1", value: "=SUM(A1" }], /cannot be read/);
  no([{ set: "Nope!A1", value: 1 }], /no sheet named/);
  no([{ set: "S!A:A", value: 1 }], /whole column/);
  no([{ set: "S!A1:B1", values: [[1, 2, 3]] }], /values are 1 rows of 3/);
  no([{ insert: "S!4:4" }], /array formula/);
  no([{ set: "S!A1", value: 1, bold: "yes" }], /bold is true or false/);
  assert.throws(() => opsOf([{ set: "A1" }]), /set what/);
  assert.throws(() => opsOf([{ paint: "A1" }]), /one of set/);
  // A book of more than one sheet needs the sheet's name.
  assert.throws(() => write(xlsx([{ name: "A" }, { name: "B" }]), [{ set: "A1", value: 1 }]), /say which sheet/);
});

test("a shared formula is written out per cell before one of its cells changes", () => {
  const buf = xlsx([{ name: "S", data: '<row r="1"><c r="A1"><v>1</v></c><c r="B1"><f t="shared" ref="B1:B3" si="0">A1*2</f><v>2</v></c></row><row r="2"><c r="A2"><v>2</v></c><c r="B2"><f t="shared" si="0"/><v>4</v></c></row><row r="3"><c r="A3"><v>3</v></c><c r="B3"><f t="shared" si="0"/><v>6</v></c></row>' }]);
  const b = bookOf(write(buf, [{ set: "S!B2", value: 0 }]).bytes);
  assert.deepEqual(["B1", "B2", "B3"].map((x) => at(b, "S", x)), ["=A1*2", "0", "=A3*2"]);
});

// ---- rows, columns, sheets ----

test("rows put in and taken out move every reference to them, as Excel does", () => {
  const data = rows([["h", "v"], ["a", 1], ["b", 2], ["c", 3], ["d", 4], ["Total", "=SUM(B2:B5)|10"]]);
  const more =
    '<mergeCells count="2"><mergeCell ref="A7:B7"/><mergeCell ref="A3:B3"/></mergeCells>' +
    '<conditionalFormatting sqref="B2:B5"><cfRule type="expression" priority="1"><formula>B2&gt;$B$6</formula></cfRule></conditionalFormatting>' +
    '<dataValidations count="1"><dataValidation type="whole" sqref="B4"><formula1>0</formula1></dataValidation></dataValidations>' +
    '<hyperlinks><hyperlink ref="A5" location="S!B5"/></hyperlinks><legacyDrawing r:id="rIdV"/>';
  const buf = xlsx([{ name: "S", data, more }, { name: "T", data: rows([["=S!B6|10", "=SUM(S!B2:B5)|10", "=S!B3|2"]]) }], {
    names: '<definedName name="Vals">S!$B$2:$B$5</definedName><definedName name="Local" localSheetId="1">S!$A$3</definedName>',
    sheetRels: { 1: [["rIdD", "drawing", "../drawings/drawing1.xml"], ["rIdC", "comments", "../comments1.xml"], ["rIdV", "vmlDrawing", "../drawings/vmlDrawing1.vml"]] },
    extra: {
      "xl/drawings/drawing1.xml": '<xdr:wsDr xmlns:xdr="x"><xdr:twoCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>4</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>6</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>9</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to></xdr:twoCellAnchor></xdr:wsDr>',
      "xl/charts/chart1.xml": '<c:chartSpace xmlns:c="c"><c:val><c:numRef><c:f>S!$B$2:$B$5</c:f></c:numRef></c:val><c:cat><c:f>T!$A$1</c:f></c:cat></c:chartSpace>',
      "xl/comments1.xml": '<comments xmlns="x"><commentList><comment ref="A3" authorId="0"><text><t>third</t></text></comment><comment ref="A5" authorId="0"><text><t>fifth</t></text></comment></commentList></comments>',
      "xl/drawings/vmlDrawing1.vml": '<xml><v:shape id="a"><x:ClientData ObjectType="Note"><x:Anchor>1, 15, 2, 2, 3, 15, 5, 16</x:Anchor><x:Row>2</x:Row><x:Column>0</x:Column></x:ClientData></v:shape><v:shape id="b"><x:ClientData ObjectType="Note"><x:Row>4</x:Row><x:Column>0</x:Column></x:ClientData></v:shape></xml>',
    },
  });
  // Row 3 ("b") out, then two rows in before row 2.
  const out = write(buf, [{ delete: "S!3:3" }, { insert: "S!2:3" }]);
  const b = bookOf(out.bytes);
  assert.deepEqual(["A2", "A4", "A5", "B7", "A7"].map((x) => at(b, "S", x)), ["", "a", "c", "=SUM(B4:B6)", "Total"]);
  assert.deepEqual(["A1", "B1", "C1"].map((x) => at(b, "T", x)), ["=S!B7", "=SUM(S!B4:B6)", "=S!#REF!"]);
  const s = part(out.bytes, "xl/worksheets/sheet1.xml");
  assert.match(s, /<mergeCells count="1"><mergeCell ref="A8:B8"\/><\/mergeCells>/);
  assert.match(s, /<conditionalFormatting sqref="B4:B6"><cfRule[^>]*><formula>B4&gt;\$B\$7<\/formula>/);
  assert.match(s, /<dataValidation type="whole" sqref="B5">/);
  assert.match(s, /<hyperlink ref="A6" location="S!B6"\/>/);
  assert.match(s, /<dimension ref="A1:B7"\/>/);
  const wb = part(out.bytes, "xl/workbook.xml");
  assert.match(wb, /<definedName name="Vals">S!\$B\$4:\$B\$6<\/definedName>/);
  assert.match(wb, /<definedName name="Local" localSheetId="1">S!#REF!<\/definedName>/);
  assert.match(part(out.bytes, "xl/charts/chart1.xml"), /<c:f>S!\$B\$4:\$B\$6<\/c:f>.*<c:f>T!\$A\$1<\/c:f>/);
  assert.match(part(out.bytes, "xl/drawings/drawing1.xml"), /<xdr:from><xdr:col>3<\/xdr:col><xdr:colOff>0<\/xdr:colOff><xdr:row>5<\/xdr:row>.*<xdr:to><xdr:col>6<\/xdr:col><xdr:colOff>0<\/xdr:colOff><xdr:row>10<\/xdr:row>/);
  const notes = part(out.bytes, "xl/comments1.xml");
  assert.doesNotMatch(notes, /third/);
  assert.match(notes, /<comment ref="A6" authorId="0"><text><t>fifth/);
  const vml = part(out.bytes, "xl/drawings/vmlDrawing1.vml");
  assert.doesNotMatch(vml, /id="a"/);
  assert.match(vml, /id="b".*<x:Row>5<\/x:Row>/);
});

test("columns put in and taken out move formulas, widths and merged cells; tables and pivot tables are refused", () => {
  const buf = xlsx([{ name: "S", head: '<dimension ref="A1"/><cols><col min="2" max="3" width="20" customWidth="1"/></cols>', data: rows([[1, 2, 3, "=A1+B1+C1|6"]]), more: '<mergeCells count="1"><mergeCell ref="B2:C2"/></mergeCells>' }]);
  const out = write(buf, [{ insert: "S!B:B" }]);
  const b = bookOf(out.bytes);
  assert.deepEqual(["A1", "B1", "C1", "E1"].map((x) => at(b, "S", x)), ["1", "", "2", "=A1+C1+D1"]);
  const s = part(out.bytes, "xl/worksheets/sheet1.xml");
  assert.match(s, /<col min="3" max="4" width="20" customWidth="1"\/>/);
  assert.match(s, /<mergeCell ref="C2:D2"\/>/);
  assert.equal(at(bookOf(write(buf, [{ delete: "S!A:A" }]).bytes), "S", "C1"), "=#REF!+A1+B1");

  const table = xlsx([{ name: "S", data: rows([["a", "b"], [1, 2], [3, 4]]), more: '<tableParts count="1"><tablePart r:id="rIdT1"/></tableParts>' }], {
    sheetRels: { 1: [["rIdT1", "table", "../tables/table1.xml"]] },
    extra: { "xl/tables/table1.xml": '<table xmlns="x" id="1" name="T1" displayName="T1" ref="A1:B3"><autoFilter ref="A1:B3"/><tableColumns count="2"/></table>' },
  });
  assert.throws(() => write(table, [{ insert: "S!B:B" }]), /table T1 over A1:B3/);
  assert.throws(() => write(table, [{ delete: "S!1:1" }]), /header of the table T1/);
  const grown = write(table, [{ insert: "S!3:3" }]);
  assert.match(part(grown.bytes, "xl/tables/table1.xml"), /ref="A1:B4"><autoFilter ref="A1:B4"\/>/);
  const pivot = xlsx([{ name: "S", data: rows([[1]]) }], { sheetRels: { 1: [["rIdP", "pivotTable", "../pivotTables/pivotTable1.xml"]] }, extra: { "xl/pivotTables/pivotTable1.xml": "<pivotTableDefinition/>" } });
  assert.throws(() => write(pivot, [{ insert: "S!1:1" }]), /pivot table/);
});

test("sheets: added, renamed (formulas, names and charts follow), deleted (their references become #REF!)", () => {
  const buf = xlsx([{ name: "Data", data: rows([[1, 2]]) }, { name: "Sum", data: rows([["=SUM(Data!A1:B1)|3", "=Data!A1|1"]]) }], {
    names: '<definedName name="X">Data!$A$1</definedName><definedName name="P" localSheetId="1">Sum!$A$1</definedName>',
    extra: { "xl/charts/chart1.xml": '<c:chartSpace xmlns:c="c"><c:f>Data!$A$1:$B$1</c:f></c:chartSpace>' },
  });
  const renamed = write(buf, [{ renameSheet: "Data", to: "My Data" }, { addSheet: "Notes", after: "My Data" }, { set: "Notes!A1", value: "hi" }]);
  const b = bookOf(renamed.bytes);
  assert.deepEqual(b.sheets.map((s) => s.name), ["My Data", "Notes", "Sum"]);
  assert.deepEqual(["A1", "B1"].map((x) => at(b, "Sum", x)), ["=SUM('My Data'!A1:B1)", "='My Data'!A1"]);
  assert.equal(at(b, "Notes", "A1"), "hi");
  const wb = part(renamed.bytes, "xl/workbook.xml");
  assert.match(wb, /<definedName name="X">'My Data'!\$A\$1<\/definedName>/);
  assert.match(wb, /localSheetId="2">Sum!\$A\$1/);
  assert.match(part(renamed.bytes, "xl/charts/chart1.xml"), /<c:f>'My Data'!\$A\$1:\$B\$1<\/c:f>/);
  assert.match(part(renamed.bytes, "[Content_Types].xml"), /PartName="\/xl\/worksheets\/sheet3\.xml"/);

  const gone = write(buf, [{ deleteSheet: "Data" }]);
  const g = bookOf(gone.bytes);
  assert.deepEqual(g.sheets.map((s) => s.name), ["Sum"]);
  assert.deepEqual(["A1", "B1"].map((x) => at(g, "Sum", x)), ["=SUM(#REF!)", "=#REF!"]);
  assert.match(part(gone.bytes, "xl/workbook.xml"), /localSheetId="0">Sum!\$A\$1/);
  assert.equal(openZip(gone.bytes).has("xl/worksheets/sheet1.xml"), false);
  assert.doesNotMatch(part(gone.bytes, "[Content_Types].xml"), /sheet1\.xml/);
  assert.throws(() => write(xlsx([{ name: "Only" }]), [{ deleteSheet: "Only" }]), /only sheet shown/);
  assert.throws(() => write(buf, [{ renameSheet: "Data", to: "Sum" }]), /already/);
  assert.throws(() => write(buf, [{ addSheet: "a/b" }]), /cannot have/);
});

test("widths and frozen panes; the calculation chain goes", () => {
  const buf = xlsx([{ name: "S", data: rows([[1, "=A1|1"]]) }], { extra: { "xl/calcChain.xml": '<calcChain xmlns="x"><c r="B1" i="1"/></calcChain>' }, types: '<Override PartName="/xl/calcChain.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml"/>' });
  const out = write(buf, [{ width: "S!B:C", chars: 18 }, { freeze: "S!B2" }]);
  const b = bookOf(out.bytes);
  assert.deepEqual(sheetOf(b, "S").freeze, { rows: 1, cols: 1 });
  assert.equal(sheetOf(b, "S").colWidths[1], sheetOf(b, "S").colWidths[2]);
  assert.match(part(out.bytes, "xl/worksheets/sheet1.xml"), /<cols><col min="2" max="3" width="18\.71" customWidth="1"\/><\/cols><sheetData>/);
  assert.equal(openZip(out.bytes).has("xl/calcChain.xml"), false);
  assert.doesNotMatch(part(out.bytes, "[Content_Types].xml"), /calcChain/);
  assert.doesNotMatch(part(out.bytes, "xl/_rels/workbook.xml.rels"), /calcChain/);
  assert.deepEqual(sheetOf(bookOf(write(out.bytes, [{ freeze: "S!A1" }]).bytes), "S").freeze, { rows: 0, cols: 0 });
});

// ---- working formulas out again ----

test("the formulas a change reaches are worked out again; the others keep what Excel stored", () => {
  const buf = xlsx([
    { name: "S", data: rows([[" 12", 4800, "=A1*B1|0"], [3, 2, "=A2*B2|99"], ["=SUM(A1:A2)|3", null, "=SUM(C1:C2)|99"], [null, null, "=FOO(C3)|5"]]) },
    { name: "T", data: rows([["=S!C3*2|198", "=TODAY()|1", '=INDIRECT("S!A1")|12']]) },
  ]);
  const changed = write(buf, [{ set: "S!A1", value: 12 }]);
  const out = recalc(changed.bytes, changed, { today: 46000 });
  const b = bookOf(out.bytes);
  assert.deepEqual(["A3", "C1", "C3"].map((x) => sheetOf(b, "S").cells[Number(x[1]) - 1][x.charCodeAt(0) - 65].v), [15, 57600, 57699]);
  assert.equal(sheetOf(b, "S").cells[1][2].v, 99); // C2 reads nothing that changed: Excel's result stays
  assert.equal(sheetOf(b, "T").cells[0][0].v, 115398);
  // TODAY() and what reads cells no reference names (INDIRECT) are worked out after any change, as Excel does.
  assert.equal(sheetOf(b, "T").cells[0][1].v, 46000);
  // A function it does not know: no result, for Excel to work out.
  assert.equal(sheetOf(b, "S").cells[3][2].v, null);
  assert.equal(sheetOf(b, "T").cells[0][2].v, null);
  assert.deepEqual(out.notComputed.map((x) => x.sheet + "!" + x.at).sort(), ["S!C4", "T!C1"]);
  assert.match(part(out.bytes, "xl/workbook.xml"), /<calcPr calcId="191029" fullCalcOnLoad="1"\/>/);
  // Nothing reaches a formula: only TODAY() and INDIRECT are worked out (and INDIRECT left for Excel).
  const plain = write(buf, [{ set: "S!E9", value: "x" }]);
  const quiet = recalc(plain.bytes, plain, { today: 46000 });
  assert.deepEqual([quiet.computed, quiet.notComputed.map((x) => x.at)], [1, ["C1"]]);
});

// ---- csv ----

test("csv: written in its own encoding, quoting and line ends; rows that did not change keep their bytes", () => {
  for (const name of ["orders.sjis.csv", "orders.gbk.csv"]) {
    const buf = fixture(name);
    const out = applyCsv(buf, name, opsOf([{ set: "D2", value: 13 }, { insert: "2:2" }, { set: "A2:C2", values: [["SO-0", "2026-11-01", "新客"]] }]));
    const b = readBook(out.bytes, name);
    assert.equal(b.encoding, readBook(buf, name).encoding);
    assert.deepEqual(b.sheets[0].data[1], ["SO-0", "2026-11-01", "新客", ""]);
    assert.equal(b.sheets[0].data[2][3], "13");
    const lines = (x) => x.toString("latin1").split("\n");
    assert.equal(lines(out.bytes)[0], lines(buf)[0]);
    assert.equal(lines(out.bytes)[3], lines(buf)[2]);
  }
  const quoted = Buffer.from('﻿"a","b"\r\n"1","2"\r\n');
  const q = applyCsv(quoted, "q.csv", opsOf([{ set: "B2", value: 3 }, { set: "A3", value: 'say "hi", ok' }]));
  assert.equal(q.bytes.toString("utf8"), '﻿"a","b"\r\n"1","3"\r\n"say ""hi"", ok",""\r\n');
  const rowsOut = applyCsv(Buffer.from("a,b\n1,2\n3,4\n"), "r.csv", opsOf([{ delete: "2:2" }, { insert: "A:A" }, { set: "A1", value: "k" }]));
  assert.equal(rowsOut.bytes.toString(), "k,a,b\n,3,4\n");
  assert.throws(() => applyCsv(fixture("orders.sjis.csv"), "orders.sjis.csv", opsOf([{ set: "A1", value: "😀" }])), /cannot be written in Shift_JIS/);
  assert.throws(() => applyCsv(quoted, "q.csv", opsOf([{ set: "A1", value: "=1+1" }])), /no formulas/);
  assert.throws(() => applyCsv(quoted, "q.csv", opsOf([{ set: "A1", value: 1, bold: true }])), /no number formats or looks/);
  assert.throws(() => applyCsv(quoted, "q.csv", opsOf([{ addSheet: "x" }])), /one sheet of text/);
});

// ---- the commands ----

test("set, new and export from the command line", () => {
  const dir = folder();
  const file = path.join(dir, "orders.xlsx");
  fs.writeFileSync(file, fixture("orders.xlsx"));
  let r = run("set", file, JSON.stringify([{ set: "Orders!E5", value: 12 }, { delete: "Orders!12:12" }]));
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.file, file);
  assert.ok(out.recalculated >= 1);
  assert.match(out.opened, /copy from before/);
  const orders = out.sheets.find((s) => s.sheet === "Orders");
  assert.ok(orders.cells.some((c) => c.at === "E5" && c.before === " 12" && c.after === "12"));
  assert.deepEqual(orders.rowsRemoved, [12]);
  assert.equal(at(bookOf(fs.readFileSync(file)), "Orders", "E16"), "=SUM(E2:E15)");
  // Excel has it open: refused.
  fs.writeFileSync(path.join(dir, "~$orders.xlsx"), "");
  r = run("set", file, '{"set":"Orders!A1","value":"x"}');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /open in Excel/);
  fs.rmSync(path.join(dir, "~$orders.xlsx"));
  r = run("set", file, "{oops");
  assert.match(r.stderr, /not JSON/);
  // restore puts back the file from before the first set.
  assert.equal(run("restore", file).status, 0);
  assert.ok(fs.readFileSync(file).equals(fixture("orders.xlsx")));

  // A new file, made by changes.
  const files = new Files();
  const made = path.join(dir, "made.xlsx");
  newFile(files, made, { sheets: ["Data", "Summary"] });
  assert.throws(() => newFile(files, made), /there already/);
  writeChanges(files, made, [
    { set: "Data!A1:C3", values: [["item", "qty", "price"], ["pen", 3, 120], ["ink", 2, 800]] },
    { set: "Data!D1", value: "amount", bold: true },
    { set: "Data!D2:D3", value: "=B2*C2", format: "#,##0" },
    { set: "Summary!A1:B1", values: [["total", "=SUM(Data!D2:D3)"]] },
  ]);
  const m = bookOf(fs.readFileSync(made));
  assert.deepEqual(["D2", "D3"].map((x) => sheetOf(m, "Data").cells[Number(x[1]) - 1][3].w), ["360", "1,600"]);
  assert.equal(sheetOf(m, "Summary").cells[0][1].v, 1960);

  // A csv as an .xlsx: typed, leading zeros kept, a header in bold and frozen.
  const src = path.join(dir, "list.csv");
  fs.writeFileSync(src, "code,name,amount,rate,day\n007,a,\"1,200\",12.5%,2026-11-07\n010,b,30,5%,2026-11-08\n");
  const x = exportFile(src, path.join(dir, "list.xlsx"));
  assert.equal(x.rows, 3);
  const e = bookOf(fs.readFileSync(path.join(dir, "list.xlsx")));
  const s = e.sheets[0];
  assert.deepEqual([1, 2, 3, 4].map((c) => s.cells[1][c].v), ["a", 1200, 0.125, 46333]);
  assert.deepEqual([s.cells[1][0].v, s.cells[1][0].t], ["007", "s"]);
  assert.deepEqual([s.cells[1][2].w, s.cells[1][3].w, s.cells[1][4].w], ["1,200", "12.5%", "2026-11-07"]);
  assert.equal(e.styles[s.cells[0][0].s].bold, true);
  assert.deepEqual(s.freeze, { rows: 1, cols: 0 });
  assert.throws(() => exportFile(src, path.join(dir, "list.xlsx")), /there already/);
  // A sheet as a Shift_JIS csv.
  exportFile(path.join(dir, "made.xlsx"), path.join(dir, "data.csv"), { sheet: "data", encoding: "shift_jis" });
  const back = readBook(fs.readFileSync(path.join(dir, "data.csv")), "data.csv");
  assert.equal(back.encoding, "utf-8");
  assert.deepEqual(back.sheets[0].data[2], ["ink", "2", "800", "1,600"]);
});
