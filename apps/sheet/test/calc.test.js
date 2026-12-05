// tome-sheet's formula calculator (calc.mjs): what it reads, what a formula
// reads, and the values it works out as Excel does; and that it refuses
// (Unsupported) what it cannot work out exactly.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(here, "../../../skills/tome-sheet/scripts");
const { evaluate, FormulaError, FUNCTIONS, parseFormula, refsOf, Unsupported } = await import(path.join(scripts, "calc.mjs"));

// ---- helpers ----

/**
 * A formula's value over sheets given as rows of values ({Sheet1: [[1, 2],
 * ["x"]]}). The formula sits on Sheet1 at row 100, column J unless `opts`
 * says; opts: {names, today, date1904, formulas ({"Sheet1!r,c": text}),
 * hidden (rows), sheet, r, c}.
 */
function calc(formula, sheets = {}, opts = {}) {
  const book = { Sheet1: [], ...sheets };
  const find = (name) => Object.keys(book).find((k) => k.toLowerCase() === String(name).toLowerCase());
  const ctx = {
    sheet: opts.sheet ?? "Sheet1",
    r: opts.r ?? 99,
    c: opts.c ?? 9,
    date1904: opts.date1904 ?? false,
    today: opts.today,
    cell: (s, r, c) => {
      const k = find(s);
      if (k === undefined) return { error: "#REF!" };
      const v = book[k][r]?.[c];
      return v === undefined ? null : v;
    },
    bounds: (s) => {
      const k = find(s);
      if (k === undefined) return null;
      const rows = book[k];
      return { rows: rows.length, cols: Math.max(0, ...rows.map((x) => x.length)) };
    },
    name: (n) => opts.names?.[n] ?? null,
    formulaAt: opts.formulas ? (s, r, c) => opts.formulas[`${s}!${r},${c}`] ?? null : undefined,
    hiddenRow: opts.hidden ? (s, r) => opts.hidden.includes(r) : undefined,
  };
  return evaluate(parseFormula(formula.replace(/^=/, "")), ctx);
}
const E = (code) => ({ error: code });
const no = (formula, sheets, opts) => assert.throws(() => calc(formula, sheets, opts), Unsupported, formula);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} ≈ ${b}`);
/** Checks a list of [formula, value] over the same sheets. */
const each = (cases, sheets, opts) => {
  for (const [f, want] of cases) assert.deepEqual(calc(f, sheets, opts), want, f);
};

// ---- reading ----

test("parseFormula reads everything Excel writes, and throws FormulaError only for text that is no formula", () => {
  const excel = [
    'IF(A1>0,"a","b")',
    "'My Data'!A1:B2",
    "Table1[Col]",
    "Table1[[#This Row],[Col]]",
    "$A$1",
    "A:A",
    "$A:$C",
    "3:4",
    "{1,2;3,4}",
    "-A1%",
    '"a"&B1',
    "FOO(1)",
    "_xlfn.XLOOKUP(A1,B:B,C:C)",
    "[1]Sheet1!A1",
    "Sheet1:Sheet3!A1",
    "'Sheet 1:Sheet 3'!A1",
    "Sheet1!TaxRate",
    "SUM(A1 B1)",
    "SUM((A1,B1))",
    "Sheet1!#REF!",
    "IF(A1,,1)",
    "売上!A1*1.08",
    "LOG10(100)",
    ' SUM( A1 , B1 ) ',
  ];
  for (const f of excel) assert.doesNotThrow(() => parseFormula(f), f);
  for (const bad of ["SUM(", "1+", '"abc', "1;2", ")", "", "1+*2", "#FOO!", "=1", "'Sheet1!A1"]) {
    assert.throws(() => parseFormula(bad), FormulaError, bad);
  }
  assert.equal(parseFormula("_xlfn._xlws.SORT(A1:A3)").name, "SORT");
  assert.equal(parseFormula("_xlfn.IFS(TRUE,1)").name, "IFS");
});

test("refsOf: the references, names and whether it is volatile", () => {
  assert.deepEqual(refsOf(parseFormula("SUM(A1:B2,Sheet2!C3,'My Sheet'!$D$4:E5)+TaxRate")), {
    refs: [
      { sheet: null, r0: 0, c0: 0, r1: 1, c1: 1 },
      { sheet: "Sheet2", r0: 2, c0: 2, r1: 2, c1: 2 },
      { sheet: "My Sheet", r0: 3, c0: 3, r1: 4, c1: 4 },
    ],
    names: ["TaxRate"],
    volatile: false,
  });
  assert.deepEqual(refsOf(parseFormula("SUM(A:B)+SUM($3:$5)")).refs, [
    { sheet: null, r0: 0, c0: 0, r1: Infinity, c1: 1 },
    { sheet: null, r0: 2, c0: 0, r1: 4, c1: Infinity },
  ]);
  assert.deepEqual(refsOf(parseFormula("B2:A1")).refs, [{ sheet: null, r0: 0, c0: 0, r1: 1, c1: 1 }]);
  for (const f of ["TODAY()+1", "_xlfn.RANDBETWEEN(1,2)", 'INDIRECT("A1")', "NOW()", "Table1[Col]", "[1]Sheet1!A1", "Sheet1:Sheet3!A1"]) {
    assert.equal(refsOf(parseFormula(f)).volatile, true, f);
  }
  const off = refsOf(parseFormula("OFFSET(A1,1,1)"));
  assert.equal(off.volatile, true);
  assert.deepEqual(off.refs, [{ sheet: null, r0: 0, c0: 0, r1: 0, c1: 0 }]);
  // A1:INDEX(…) reads the box between its ends
  assert.deepEqual(refsOf(parseFormula("SUM(A1:INDEX(B:B,5))")).refs.at(-1), { sheet: null, r0: 0, c0: 0, r1: Infinity, c1: 1 });
  assert.equal(refsOf(parseFormula("IF(A1,1,2)")).volatile, false);
});

// ---- operators ----

test("precedence as Excel's: unary minus before ^, ^ from the left, & after +", () => {
  each([
    ["-2^2", 4],
    ["2^3^2", 64],
    ["1+2*3", 7],
    ['"a"&1+1', "a2"],
    ["2*-3^2", 18],
    ["-50%", -0.5],
    ["2^50%", Math.SQRT2],
    ["1+2=3", true],
    ["1&2+3", "15"],
    ["10-2-3", 5],
    ["(1+2)*3", 9],
    ["+A1", 0],
  ]);
});

test("arithmetic coerces text that is a number; other text is #VALUE!; errors go through, the leftmost first", () => {
  const sheets = { Sheet1: [[null], ["x"]] };
  each(
    [
      ['" 12"*4800', 57600],
      ['"1,000"+0', 1000],
      ['"50%"*1', 0.5],
      ['"1E3"+1', 1001],
      ['"abc"+1', E("#VALUE!")],
      ['""+1', E("#VALUE!")],
      ["TRUE+1", 2],
      ["A1+1", 1],
      ["A2*2", E("#VALUE!")],
      ["#N/A+1/0", E("#N/A")],
      ["1/0+#N/A", E("#DIV/0!")],
      ["1/0", E("#DIV/0!")],
      ["1E308*10", E("#NUM!")],
      ["(-8)^(1/3)", E("#NUM!")],
      ["0^0", E("#NUM!")],
      ["#REF!", E("#REF!")],
      ["Sheet1!#REF!+1", E("#REF!")],
    ],
    sheets,
  );
  no('"2024-01-01"+0');
  no('"$5"+0');
});

test("comparisons: any case, numbers < text < TRUE/FALSE, empty as 0 or \"\", numbers to 15 digits", () => {
  const sheets = { Sheet1: [[null]] };
  each(
    [
      ['"a"="A"', true],
      ['"b">"A"', true],
      ['1<"a"', true],
      ['"z"<TRUE', true],
      ["FALSE<TRUE", true],
      ["A1=0", true],
      ['A1=""', true],
      ["A1=FALSE", true],
      ["0.1+0.2=0.3", true],
      ['"abc"<>"ABC"', false],
      ["2>=2", true],
    ],
    sheets,
  );
  no('"a-b"<"ab"'); // Excel's order of punctuation is a collation's
});

test("& writes numbers with up to 15 digits, TRUE/FALSE, and empty as nothing", () => {
  each(
    [
      ['1/3&""', "0.333333333333333"],
      ['0.1+0.2&""', "0.3"],
      ['TRUE&""', "TRUE"],
      ['A1&"x"', "x"],
      ['-1.5&"!"', "-1.5!"],
      ['123456789012&""', "123456789012"],
    ],
    { Sheet1: [[null]] },
  );
  no('1E20&""');
});

test("the last + or - of a formula gives 0 where numbers cancel; elsewhere that is Unsupported", () => {
  assert.equal(calc("0.5-0.4-0.1"), 0);
  assert.equal(calc("1.333+1.225-1.333-1.225"), 0);
  no("1*(0.5-0.4-0.1)");
  no("(0.5-0.4-0.1)");
  assert.equal(calc("0.3-0.1"), 0.19999999999999998);
});

test("a result: an empty cell is 0, a range of one cell its value, a bigger range Unsupported (it would spill)", () => {
  const sheets = { Sheet1: [[null, ""], [3, 4]] };
  assert.equal(calc("A1", sheets), 0);
  assert.equal(calc("B1", sheets), "");
  assert.equal(calc("A2:A2", sheets), 3);
  no("A2:B2", sheets);
  no("SUM(A2:B2*2)", sheets); // Excel takes one cell of each range here, or spills
});

// ---- aggregates and math ----

const COL = { Sheet1: [[1], [2], ["x"], [true], [null], [4]] };

test("aggregates: from a range only numbers count, an error in it is the result; arguments written out are coerced", () => {
  each(
    [
      ["SUM(A1:A6)", 7],
      ['SUM("3",TRUE)', 4],
      ['SUM(A1:A6,"a")', E("#VALUE!")],
      ["SUM(A3)", 0],
      ["AVERAGE(A1:A6)", 7 / 3],
      ["AVERAGE(A5)", E("#DIV/0!")],
      ["COUNT(A1:A6)", 3],
      ['COUNT(1,"2","x",TRUE,#N/A)', 3],
      ["COUNTA(A1:A6)", 5],
      ["COUNTBLANK(A1:A8)", 3],
      ["COUNTBLANK(A:A)", 1048576 - 5],
      ["MAX(A1:A6)", 4],
      ["MIN(A5)", 0],
      ["MIN(A1:A6,-1)", -1],
      ["PRODUCT(A1:A6)", 8],
      ["MEDIAN(1,2,3,4)", 2.5],
      ["MEDIAN(A5)", E("#NUM!")],
      ["LARGE(A1:A6,2)", 2],
      ["SMALL(A1:A6,4)", E("#NUM!")],
      ["RANK(2,A1:A6)", 2],
      ["RANK.EQ(2,A1:A6,1)", 2],
      ["RANK(5,A1:A6)", E("#N/A")],
      ["VAR.S(2,4,4,4,5,5,7,9)", 32 / 7],
      ["STDEV.P(2,4,4,4,5,5,7,9)", 2],
      ["VAR.S(1)", E("#DIV/0!")],
      ["SUM(A:A)", 7],
      ["SUM(1:1)", 1],
    ],
    COL,
  );
  near(calc("STDEV(2,4,4,4,5,5,7,9)"), Math.sqrt(32 / 7));
  assert.deepEqual(calc("SUM(A1:A2)", { Sheet1: [[1], [{ error: "#N/A" }]] }), E("#N/A"));
  assert.equal(calc("COUNTBLANK(A1:B1)", { Sheet1: [["", 1]] }), 1);
  no("SUM(0.1,0.2,-0.3)"); // cancels to binary rounding
});

test("ROUND, ROUNDUP, ROUNDDOWN on the decimal digits; INT, TRUNC, MOD and the rest", () => {
  each([
    ["ROUND(2.675,2)", 2.68],
    ["ROUND(1.005,2)", 1.01],
    ["ROUND(-2.5,0)", -3],
    ["ROUND(1234.5,-2)", 1200],
    ["ROUND(0.1+0.2,1)", 0.3],
    ["ROUNDUP(3.2,0)", 4],
    ["ROUNDUP(-3.2,0)", -4],
    ["ROUNDUP(1.231,2)", 1.24],
    ["ROUNDDOWN(3.9,0)", 3],
    ["ROUNDDOWN(-3.9,0)", -3],
    ["ROUNDDOWN(1000*1.08,0)", 1080],
    ["TRUNC(8.9)", 8],
    ["TRUNC(-8.97,1)", -8.9],
    ["INT(-1.5)", -2],
    ["INT(8.9)", 8],
    ["ABS(-3)", 3],
    ["SIGN(-0.5)", -1],
    ["MOD(-3,2)", 1],
    ["MOD(3,-2)", -1],
    ["MOD(5,0)", E("#DIV/0!")],
    ["POWER(2,10)", 1024],
    ["POWER(0,-1)", E("#DIV/0!")],
    ["SQRT(16)", 4],
    ["SQRT(-1)", E("#NUM!")],
  ]);
  no("ROUNDDOWN(1.15*100,0)"); // 114.99999999999999: Excel's answer is not known
  no("INT((0.1+0.7)*10)");
});

// ---- logic ----

test("IF, IFERROR, IFNA, IFS and CHOOSE work out only the branch they take", () => {
  const sheets = { Sheet1: [[1], [null], ["x"]] };
  each(
    [
      ['IF(A1>0,"pos","neg")', "pos"],
      ["IF(FALSE,1)", false],
      ["IF(TRUE,,1)", 0],
      ['IF(1,"y","n")', "y"],
      ["IF(A2,1,2)", 2],
      ['IF("abc",1,2)', E("#VALUE!")],
      ["IF(1/0,1,2)", E("#DIV/0!")],
      ["IF(TRUE,1,NOSUCHFN(1))", 1],
      ["IF(FALSE,NOSUCHFN(1),2)", 2],
      ["IFERROR(1,NOSUCHFN())", 1],
      ['IFERROR(1/0,"x")', "x"],
      ['IFERROR(A3*1,"bad")', "bad"],
      ['IFNA(#N/A,"na")', "na"],
      ['IFNA(1/0,"na")', E("#DIV/0!")],
      ["IFS(FALSE,1,TRUE,2)", 2],
      ["IFS(FALSE,1)", E("#N/A")],
      ['CHOOSE(2,"a","b","c")', "b"],
      ['CHOOSE(1,"a",NOSUCHFN())', "a"],
      ['CHOOSE(4,"a")', E("#VALUE!")],
      ["SUM(IF(TRUE,A1:A3))", 1],
    ],
    sheets,
  );
  no("IF(TRUE,NOSUCHFN(1),2)", sheets);
  no("IF(A1:A3,1,2)", sheets);
});

test("AND, OR, NOT and the IS functions", () => {
  const sheets = { Sheet1: [[1], [null], ["x"], [true], [{ error: "#N/A" }]] };
  each(
    [
      ["AND(TRUE,1)", true],
      ["AND(TRUE,0)", false],
      ["AND(A1:A4)", true],
      ["OR(FALSE,A2)", false],
      ["AND(A2:A3)", E("#VALUE!")],
      ["AND(TRUE,1/0)", E("#DIV/0!")],
      ["OR(FALSE,A1:A5)", E("#N/A")],
      ["XOR(TRUE,TRUE)", false],
      ["NOT(0)", true],
      ["ISBLANK(A2)", true],
      ["ISBLANK(A3)", false],
      ["ISNUMBER(A1)", true],
      ['ISNUMBER("1")', false],
      ["ISTEXT(A3)", true],
      ["ISLOGICAL(A4)", true],
      ["ISERROR(1/0)", true],
      ["ISNA(A5)", true],
      ["ISNA(1/0)", false],
      ["ISERR(A5)", false],
      ["ISNONTEXT(A2)", true],
      ['N("x")', 0],
      ["N(TRUE)", 1],
      ["T(1)", ""],
      ['T("a")', "a"],
    ],
    sheets,
  );
});

// ---- criteria ----

const CRIT = {
  Sheet1: [[5, 10], ["5", 20], [6, 30], ["apple", 40], ["Apricot", 50], [null, 60], ["", 70], [true, 80], [{ error: "#N/A" }, 90], ["a*b", 100]],
  Nums: [[1], [5], [7], [10]],
};

test("criteria: a number matches numbers and text that is that number written plainly; text in any case with * ? ~", () => {
  each(
    [
      ["COUNTIF(A1:A10,5)", 2],
      ['COUNTIF(A1:A10,"5")', 2],
      ['COUNTIF(A1:A10,"=5")', 2],
      ['COUNTIF(A1:A10,"<>5")', 8],
      ['COUNTIF(A1:A10,"a*")', 3],
      ['COUNTIF(A1:A10,"a~*b")', 1],
      ['COUNTIF(A1:A10,"?pple")', 1],
      ['COUNTIF(A1:A10,"APPLE")', 1],
      ['COUNTIF(A1:A10,"<>apple")', 9],
      ['COUNTIF(A1:A10,"")', 2],
      ['COUNTIF(A1:A10,"=")', 1],
      ['COUNTIF(A1:A10,"<>")', 9],
      ["COUNTIF(A1:A10,TRUE)", 1],
      ["COUNTIF(A1:A10,#N/A)", 1],
      ['COUNTIF(A:A,"")', 2 + 1048576 - 10],
      ['COUNTIF(Nums!A1:A4,">5")', 2],
      ['COUNTIF(Nums!A1:A4,"<=5")', 2],
      ['COUNTIF(Nums!A:A,">=5")', 3],
      ['COUNTIFS(Nums!A1:A4,">1",Nums!A1:A4,"<10")', 2],
      ['SUMIF(A1:A10,"a*",B1:B10)', 190],
      ["SUMIF(A1:A10,5,B1:B10)", 30],
      ['SUMIF(A1:A10,"a*",B1)', 190],
      ['SUMIF(B1:B10,">=90",A1:A10)', E("#N/A")],
      ['SUMIF(Nums!A1:A4,">5")', 17],
      ['AVERAGEIF(A1:A10,"a*",B1:B10)', 190 / 3],
      ['AVERAGEIF(A1:A10,"zzz",B1:B10)', E("#DIV/0!")],
      ['SUMIFS(B1:B10,A1:A10,"a*",B1:B10,">40")', 150],
      ['SUMIFS(B1:B9,A1:A10,"a*")', E("#VALUE!")],
      ['AVERAGEIFS(B1:B10,A1:A10,"a*")', 190 / 3],
      ['MAXIFS(B1:B10,A1:A10,"a*")', 100],
      ['MINIFS(B1:B10,A1:A10,"a*")', 40],
      ['MAXIFS(B1:B10,A1:A10,"zzz")', 0],
    ],
    CRIT,
  );
  assert.equal(calc("COUNTIF(A1:A3,5)", { Sheet1: [["05"], [5], ["5.0"]] }), 3);
  no('COUNTIF(A1:A10,">5")', CRIT); // whether ">5" takes the text "5" for a number is not known
  no('COUNTIF(Nums!A1:A4,">2024/1/1")', CRIT);
  no('COUNTIF(Nums!A1:A4,"1,000")', CRIT); // a number written with a comma, read by the locale
  no("COUNTIF(A1:A10,C1)", CRIT); // an empty cell as the criterion
});

// ---- SUMPRODUCT and SUBTOTAL ----

test("SUMPRODUCT: ranges of one shape, operators on whole ranges, text as 0", () => {
  const sheets = { Sheet1: [[1, 2, "a"], [3, 4, "b"], [5, 6, "a"]] };
  each(
    [
      ["SUMPRODUCT(A1:A3,B1:B3)", 44],
      ['SUMPRODUCT((C1:C3="a")*B1:B3)', 8],
      ["SUMPRODUCT(--(A1:A3>2))", 2],
      ["SUMPRODUCT(A1:A3>2)", 0],
      ["SUMPRODUCT(A1:A3,C1:C3)", 0],
      ["SUMPRODUCT(A1:A3,B1:B2)", E("#VALUE!")],
      ["SUMPRODUCT(A:A,B:B)", 44],
      ["SUMPRODUCT(ROW(A1:A3))", 6],
    ],
    sheets,
  );
  no("SUMPRODUCT((A:A>2)*1)", sheets); // past the used rows each row adds what an empty row gives
  no("SUMPRODUCT(LEN(C1:C3))", sheets);
});

test("SUBTOTAL skips the SUBTOTALs in its range (ctx.formulaAt), and 101–111 hidden rows (ctx.hiddenRow)", () => {
  const sheets = { Sheet1: [[1], [2], [3]] };
  const formulas = { "Sheet1!2,0": "SUBTOTAL(9,A1:A2)" };
  assert.equal(calc("SUBTOTAL(9,A1:A3)", sheets, { formulas }), 3);
  assert.equal(calc("SUBTOTAL(1,A1:A2)", sheets, { formulas }), 1.5);
  assert.equal(calc("SUBTOTAL(3,A1:A3)", sheets, { formulas }), 2);
  assert.equal(calc("SUBTOTAL(109,A1:A3)", sheets, { formulas, hidden: [0] }), 2);
  assert.deepEqual(calc("SUBTOTAL(12,A1:A3)", sheets, { formulas }), E("#VALUE!"));
  no("SUBTOTAL(9,A1:A3)", sheets);
  no("SUBTOTAL(9,A1:A3)", sheets, { formulas, hidden: [0] });
  no("SUBTOTAL(9,A1:A3)", sheets, { formulas: { "Sheet1!2,0": "1+SUBTOTAL(9,A1:A2)" } });
});

// ---- lookup ----

const TABLES = {
  T: [["id", "name", "price"], [1, "apple", 100], [2, "banana", 150], [3, "cherry", 200]],
  H: [["a", "b", "c"], [1, 2, 3]],
  D: [[30], [20], [10]],
  U: [[3, "c"], [1, "a"], [2, "b"]],
  Gap: [[1, null]],
};

test("VLOOKUP and HLOOKUP: exact (any case, wildcards) and approximate over sorted keys", () => {
  each(
    [
      ["VLOOKUP(2,T!A2:C4,2,FALSE)", "banana"],
      ["VLOOKUP(9,T!A2:C4,2,FALSE)", E("#N/A")],
      ['VLOOKUP("ban*",T!B2:C4,2,FALSE)', 150],
      ['VLOOKUP("BANANA",T!B2:C4,2,0)', 150],
      ['VLOOKUP("2",T!A2:C4,2,FALSE)', E("#N/A")],
      ["VLOOKUP(2,T!A2:C4,4,FALSE)", E("#REF!")],
      ["VLOOKUP(2,T!A2:C4,0,FALSE)", E("#VALUE!")],
      ["VLOOKUP(#N/A,T!A2:C4,2,FALSE)", E("#N/A")],
      ["VLOOKUP(2.5,T!A2:C4,3)", 150],
      ["VLOOKUP(3,T!A2:C4,3,TRUE)", 200],
      ["VLOOKUP(0,T!A2:C4,3,TRUE)", E("#N/A")],
      ["VLOOKUP(3,T!A:C,3,FALSE)", 200],
      ["VLOOKUP(1,Gap!A1:B1,2,FALSE)", 0],
      ['VLOOKUP(1,Gap!A1:B1,2,FALSE)&""', ""],
      ['HLOOKUP("b",H!A1:C2,2,FALSE)', 2],
    ],
    TABLES,
  );
  no("VLOOKUP(2.5,T!A1:C4,3)", TABLES); // the header is text: Excel's binary search answers its own way
  no("VLOOKUP(2,U!A1:B3,2)", TABLES); // not sorted
});

test("XLOOKUP (exact), INDEX, MATCH, ROW, COLUMN", () => {
  each(
    [
      ['XLOOKUP("cherry",T!B2:B4,T!C2:C4)', 200],
      ['XLOOKUP("kiwi",T!B2:B4,T!C2:C4,"none")', "none"],
      ['XLOOKUP("kiwi",T!B2:B4,T!C2:C4)', E("#N/A")],
      ['XLOOKUP("c",H!A1:C1,H!A2:C2)', 3],
      ["SUM(XLOOKUP(2,T!A2:A4,T!B2:C4))", 150],
      ["XLOOKUP(2,T!A2:A4,T!C2:C3)", E("#VALUE!")],
      ["INDEX(T!A1:C4,3,2)", "banana"],
      ["INDEX(T!B2:B4,2)", "banana"],
      ["INDEX(T!A2:C2,3)", 100],
      ["SUM(INDEX(T!A2:C4,0,3))", 450],
      ["INDEX(T!A1:C4,5,1)", E("#REF!")],
      ["INDEX(T!C:C,3)", 150],
      ["SUM(T!C2:INDEX(T!C2:C4,2))", 250],
      ['MATCH("banana",T!B2:B4,0)', 2],
      ['MATCH("b*",T!B2:B4,0)', 2],
      ["MATCH(2.5,T!A2:A4,1)", 2],
      ["MATCH(2.5,T!A2:A4)", 2],
      ["MATCH(9,T!A2:A4,0)", E("#N/A")],
      ["MATCH(15,D!A1:A3,-1)", 2],
      ['INDEX(T!C2:C4,MATCH("cherry",T!B2:B4,0))', 200],
      ["ROW()", 100],
      ["COLUMN()", 10],
      ["ROW(B5)", 5],
      ["COLUMN(C1:C9)", 3],
      ["ROWS(A1:B5)", 5],
      ["COLUMNS(A1:B5)", 2],
    ],
    TABLES,
  );
  no('XLOOKUP("a",T!B2:B4,T!C2:C4,,1)', TABLES);
  no("XLOOKUP(2,T!A2:A4,T!B2:C4)", TABLES); // a row of two: it spills
  no("MATCH(1,D!A1:A3,1)", TABLES); // sorted down, read as sorted up
  no("ROW(A1:A3)", TABLES);
});

// ---- text ----

test("text functions", () => {
  const sheets = { Sheet1: [["a", "b"], ["c", null]] };
  each(
    [
      ['CONCATENATE("a",1,TRUE)', "a1TRUE"],
      ["CONCAT(A1:B2)", "abc"],
      ['TEXTJOIN(",",TRUE,A1:B2)', "a,b,c"],
      ['TEXTJOIN("-",FALSE,A1:B2)', "a-b-c-"],
      ['TEXTJOIN("-",FALSE,A1:B3)', "a-b-c---"],
      ['LEFT("abc")', "a"],
      ['LEFT("abc",5)', "abc"],
      ['LEFT("abc",-1)', E("#VALUE!")],
      ['RIGHT("abc",2)', "bc"],
      ['RIGHT("abc",0)', ""],
      ['MID("abcdef",2,3)', "bcd"],
      ['MID("abc",0,1)', E("#VALUE!")],
      ['LEN("日本語")', 3],
      ["LEN(123.5)", 5],
      ['UPPER("abc")', "ABC"],
      ['LOWER("ABC")', "abc"],
      ['PROPER("hello o\'neil 2nd")', "Hello O'Neil 2Nd"],
      ['TRIM("  a   b  ")', "a b"],
      ['TRIM("　a")', "　a"],
      ['SUBSTITUTE("a-b-c","-","+")', "a+b+c"],
      ['SUBSTITUTE("a-b-c","-","+",2)', "a-b+c"],
      ['SUBSTITUTE("abc","","x")', "abc"],
      ['FIND("b","abcb")', 2],
      ['FIND("B","abc")', E("#VALUE!")],
      ['FIND("b","abcb",3)', 4],
      ['SEARCH("B","abc")', 2],
      ['SEARCH("b?d","abcd")', 2],
      ['SEARCH("x","abc")', E("#VALUE!")],
      ['VALUE("1,234.5")', 1234.5],
      ['VALUE(" 12 ")', 12],
      ['VALUE("abc")', E("#VALUE!")],
      ['TEXT(1234.5,"#,##0.00")', "1,234.50"],
      ['TEXT(0.25,"0%")', "25%"],
      ['TEXT(DATE(2024,3,5),"yyyy-mm-dd")', "2024-03-05"],
      ['TEXT("abc","0")', "abc"],
      ['TEXT(12,"General")', "12"],
      ['REPT("ab",3)', "ababab"],
      ['EXACT("a","A")', false],
      ['"x"&REPT("y",32767)', E("#VALUE!")],
    ],
    sheets,
  );
  no('TEXT(0.5,"# ?/?")');
  no('TEXT(1/3,"General")'); // General's digits depend on the column's width
  no('VALUE("2024/1/1")');
  no("CONCATENATE(A1:A2)", sheets);
});

// ---- dates ----

test("dates: DATE carries months and days over, the 1900 system keeps 1900-02-29, and the 1904 system", () => {
  each([
    ["DATE(2024,1,1)", 45292],
    ["DATE(2024,2,30)", 45352],
    ["DATE(2024,13,1)", 45658],
    ["DATE(2024,1,0)", 45291],
    ["DATE(2024,0,1)", 45261],
    ["DATE(1900,1,1)", 1],
    ["DATE(1900,2,28)", 59],
    ["DATE(1900,2,29)", 60],
    ["DATE(1900,3,1)", 61],
    ["DATE(24,1,1)=DATE(1924,1,1)", true],
    ["DATE(-1,1,1)", E("#NUM!")],
    ["DAY(60)", 29],
    ["MONTH(60)", 2],
    ["DAY(61)", 1],
    ["YEAR(0)", 1900],
    ["DAY(0)", 0],
    ["YEAR(45292.75)", 2024],
    ["MONTH(DATE(2024,12,31))", 12],
    ["WEEKDAY(45292)", 2],
    ["WEEKDAY(45292,2)", 1],
    ["WEEKDAY(45292,3)", 0],
    ["WEEKDAY(1)", 1],
    ["WEEKDAY(45292,9)", E("#NUM!")],
    ["EOMONTH(DATE(2024,1,15),1)", 45351],
    ["EOMONTH(DATE(2024,1,31),-1)", 45291],
    ["EDATE(DATE(2024,1,31),1)", 45351],
    ["EDATE(DATE(2024,3,31),-1)", 45351],
    ["DAYS(DATE(2024,3,1),DATE(2024,2,1))", 29],
    ['DATEDIF(DATE(2020,5,15),DATE(2024,5,14),"Y")', 3],
    ['DATEDIF(DATE(2020,5,15),DATE(2024,5,14),"M")', 47],
    ['DATEDIF(DATE(2020,5,15),DATE(2024,5,14),"YM")', 11],
    ['DATEDIF(DATE(2024,5,15),DATE(2024,5,14),"D")', E("#NUM!")],
  ]);
  assert.equal(calc("DATE(1904,1,1)", {}, { date1904: true }), 0);
  assert.equal(calc("DATE(2024,1,1)", {}, { date1904: true }), 45292 - 1462);
  assert.equal(calc("WEEKDAY(DATE(2024,1,1))", {}, { date1904: true }), 2);
  assert.equal(calc("YEAR(43830)", {}, { date1904: true }), 2024);
  assert.equal(calc("TODAY()+1", {}, { today: 45600 }), 45601);
  no("TODAY()");
  no("NOW()");
  no('YEAR("2024-01-01")');
  no('DATEDIF(DATE(2020,5,15),DATE(2024,5,14),"MD")');
  no("EDATE(DATE(1900,1,31),1)");
});

// ---- sheets and names ----

test("references to other sheets, quoted names, whole columns cut at the used size, defined names", () => {
  const sheets = { Sheet1: [[0.1], [2], [3]], Sheet2: [[5]], "My Sheet": [[null, 7]], "it's": [[1]] };
  const names = { TaxRate: "Sheet1!$A$1", Rng: "=Sheet1!$A$1:$A$3", Loop: "Loop+1", Bad: "SUM(" };
  each(
    [
      ["Sheet2!A1+'My Sheet'!B1", 12],
      ["'it''s'!A1*2", 2],
      ["sheet2!A1", 5],
      ["Nosuch!A1", E("#REF!")],
      ["SUM(Nosuch!A1:A3)", E("#REF!")],
      ["SUM(A:A)", 5.1],
      ["SUM(Sheet2!A:C)", 5],
      ["TaxRate*100", 10],
      ["SUM(Rng)", 5.1],
      ["Missing+1", E("#NAME?")],
    ],
    sheets,
    { names },
  );
  no("Loop", sheets, { names });
  no("Bad", sheets, { names });
});

test("what is not worked out is Unsupported, and what ctx.cell throws goes through", () => {
  const sheets = { Sheet1: [[1, 2], [3, 4]] };
  for (const f of ["FOO(1)", "SUM({1,2})", "Table1[Col]", "A1:B1", "SUM(A1:B2 B1:B2)", "SUM((A1,B1))", "[1]Sheet1!A1", "Sheet1:Sheet2!A1", "Sheet1!Name", "NOW()", 'INDIRECT("A1")', "OFFSET(A1,0,0)", "RAND()", "_xlfn.SORT(A1:A2)"]) {
    no(f, sheets);
  }
  const ctx = {
    sheet: "S",
    cell: () => {
      throw new Error("a circular reference");
    },
    bounds: () => ({ rows: 1, cols: 1 }),
  };
  assert.throws(() => evaluate(parseFormula("A1+1"), ctx), /circular/);
  for (const f of ["SUM", "AVERAGE", "COUNT", "COUNTA", "COUNTBLANK", "MIN", "MAX", "PRODUCT", "ROUND", "ROUNDUP", "ROUNDDOWN", "INT", "TRUNC", "ABS", "MOD", "POWER", "SQRT", "IF", "IFERROR", "IFNA", "IFS", "AND", "OR", "NOT", "ISBLANK", "ISNUMBER", "ISTEXT", "ISERROR", "ISNA", "SUMIF", "SUMIFS", "COUNTIF", "COUNTIFS", "AVERAGEIF", "AVERAGEIFS", "MAXIFS", "MINIFS", "SUMPRODUCT", "VLOOKUP", "HLOOKUP", "XLOOKUP", "INDEX", "MATCH", "CHOOSE", "CONCATENATE", "CONCAT", "TEXTJOIN", "LEFT", "RIGHT", "MID", "LEN", "UPPER", "LOWER", "TRIM", "SUBSTITUTE", "FIND", "SEARCH", "VALUE", "TEXT", "DATE", "YEAR", "MONTH", "DAY", "WEEKDAY", "EDATE", "EOMONTH", "TODAY", "ROW", "COLUMN", "SUBTOTAL", "MEDIAN"]) {
    assert.ok(FUNCTIONS.has(f), f);
  }
  assert.ok(!FUNCTIONS.has("NOW") && !FUNCTIONS.has("INDIRECT") && !FUNCTIONS.has("OFFSET"));
});
