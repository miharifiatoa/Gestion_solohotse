import { describe, expect, it, vi } from "vitest"
import type {
  ExcelCellValue,
  ExcelRow,
  ExcelSheet,
  ExcelWorkbook,
} from "../services/excelService"
import {
  ALL,
  EMPTY_CTX,
  NAME_KEY,
  SHEET_COL,
  SHEET_CONST,
  blank,
  cellVal,
  clean,
  countRows,
  extract,
  headersOf,
  miss,
  msg,
  norm,
  pool,
  resolveInline,
  rowsOf,
  sampleOf,
  selSheets,
  shorten,
  stripCode,
  toOpts,
  type Src,
} from "./excelImport"

const cell = (formatted: string): ExcelCellValue => ({ raw: formatted, formatted })

function makeRow(
  rowIndex: number,
  data: Record<string, string>,
): ExcelRow {
  return {
    rowIndex,
    data: Object.fromEntries(
      Object.entries(data).map(([k, v]) => [k, cell(v)]),
    ),
    rawArray: [],
  }
}

function makeSheet(
  name: string,
  index: number,
  headers: string[],
  rows: ExcelRow[],
): ExcelSheet {
  return {
    name,
    index,
    headers,
    rows,
    rawRows: [],
    columnCount: headers.length,
    rowCount: rows.length,
    stats: { emptyRows: 0, emptyCells: 0 },
  }
}

function makeWorkbook(): ExcelWorkbook {
  return {
    fileName: "test.xlsx",
    fileSize: 1,
    sheetCount: 2,
    parsedAt: new Date(),
    sheets: [
      makeSheet("Feuille A", 0, ["Nom", "Code"], [
        makeRow(0, { Nom: " Rakoto ", Code: "A1" }),
        makeRow(1, { Nom: "Naina", Code: "A2" }),
      ]),
      makeSheet("Feuille B", 1, ["Code", "Zone"], [
        makeRow(0, { Code: "B1", Zone: "Nord" }),
      ]),
    ],
  }
}

const src = (overrides: Partial<Src>): Src => ({
  col: "Nom",
  sep: ";",
  mode: "first",
  n: 1,
  ...overrides,
})

describe("excelImport — sélection de feuilles", () => {
  const wb = makeWorkbook()

  it("selSheets résout ALL et les index, et ignore les index invalides", () => {
    expect(selSheets(wb, ALL).map((s) => s.name)).toEqual([
      "Feuille A",
      "Feuille B",
    ])
    expect(selSheets(wb, 1).map((s) => s.name)).toEqual(["Feuille B"])
    expect(selSheets(wb, 9)).toEqual([])
  })

  it("headersOf fusionne les en-têtes en dédupliquant", () => {
    expect(headersOf(wb, ALL)).toEqual(["Nom", "Code", "Zone"])
    expect(headersOf(wb, 0)).toEqual(["Nom", "Code"])
  })

  it("rowsOf annote chaque ligne de sa feuille d'origine", () => {
    const rows = rowsOf(wb, ALL)
    expect(rows.map((r) => r.sheetName)).toEqual([
      "Feuille A",
      "Feuille A",
      "Feuille B",
    ])
    expect(rowsOf(wb, 1)).toHaveLength(1)
  })

  it("countRows additionne les lignes des feuilles sélectionnées", () => {
    expect(countRows(wb, ALL)).toBe(3)
    expect(countRows(wb, 1)).toBe(1)
  })

  it("expose les constantes de sélection attendues par l'UI", () => {
    expect(ALL).toBe(-1)
    expect(SHEET_COL).toBe("@sheet")
    expect(SHEET_CONST).toBe("@sheet:")
    expect(NAME_KEY.programmes).toBe("nomProgramme")
    expect(EMPTY_CTX).toEqual({
      programme: "",
      activite: "",
      localisation: "",
      groupement: "",
      attrs: [],
    })
  })
})

describe("excelImport — valeurs de cellules", () => {
  const wb = makeWorkbook()
  const rowA = rowsOf(wb, ALL)[0]

  it("cellVal lit, trimme et gère les colonnes spéciales", () => {
    expect(cellVal(rowA, "Nom")).toBe("Rakoto")
    expect(cellVal(rowA, "")).toBe("")
    expect(cellVal(rowA, SHEET_COL)).toBe("Feuille A")
    expect(cellVal(rowA, `${SHEET_CONST}valeur fixe`)).toBe("valeur fixe")
    expect(cellVal(rowA, "Absent")).toBe("")
  })

  it("sampleOf trouve la première valeur formatée non vide", () => {
    const sheets = wb.sheets
    expect(sampleOf(sheets, "Zone")).toBe("Nord")
    expect(sampleOf(sheets, "Nom")).toBe(" Rakoto ")
    expect(sampleOf(sheets, "Absent")).toBe("")
    expect(sampleOf(sheets, "")).toBe("")
    expect(sampleOf(sheets, SHEET_COL)).toBe("Feuille A")
    expect(sampleOf(sheets, `${SHEET_CONST}fixe`)).toBe("fixe")
  })

  it("resolveInline suit la source déclarée", () => {
    expect(resolveInline({ source: "manual", ref: "  Zone Nord " }, rowA)).toBe(
      "Zone Nord",
    )
    expect(resolveInline({ source: "column", ref: "Code" }, rowA)).toBe("A1")
    expect(resolveInline({ source: "sheet", ref: SHEET_COL }, rowA)).toBe(
      "Feuille A",
    )
    expect(resolveInline({ source: "column", ref: `${SHEET_CONST}X` }, rowA)).toBe(
      "X",
    )
    // Sans ligne : la référence brute fait foi, sauf (@sheet) vide.
    expect(resolveInline({ source: "column", ref: "Libre" }, null)).toBe("Libre")
    expect(resolveInline({ source: "column", ref: SHEET_COL }, null)).toBe("")
    expect(resolveInline({ source: "column", ref: "" }, rowA)).toBe("")
  })
})

describe("excelImport — normalisation et utilitaires", () => {
  it("norm supprime accents et espaces superflus (tirets conservés)", () => {
    expect(norm("  Élève-Dupont ")).toBe("eleve-dupont")
    expect(norm("Jean  Élodie")).toBe("jean elodie")
    expect(norm(null)).toBe("")
    expect(norm(undefined)).toBe("")
  })

  it("clean retire les valeurs vides et nulles mais garde 0 et false", () => {
    expect(clean({ a: "", b: null, c: undefined, d: 0, e: false, f: "x" })).toEqual({
      d: 0,
      e: false,
      f: "x",
    })
  })

  it("msg remonte le message d'erreur ou convertit la valeur", () => {
    expect(msg(new Error("boom"))).toBe("boom")
    expect(msg("texte")).toBe("texte")
    expect(msg(42)).toBe("42")
  })

  it("miss produit une erreur marquée", () => {
    const e = miss("introuvable") as Error & { miss?: boolean }
    expect(e).toBeInstanceOf(Error)
    expect(e.message).toBe("introuvable")
    expect(e.miss).toBe(true)
  })

  it("blank construit une source vide par défaut", () => {
    expect(blank()).toEqual({ col: "", sep: "", mode: "last", n: 1 })
    expect(blank("Nom")).toEqual({ col: "Nom", sep: "", mode: "last", n: 1 })
  })

  it("shorten tronque au milieu avec une ellipse", () => {
    expect(shorten("court")).toBe("court")
    expect(shorten("")).toBe("")
    const long = shorten("a".repeat(50))
    expect(long).toContain("…")
    expect(long.length).toBe(39)
    expect(shorten("a".repeat(50), 4)).toHaveLength(9)
  })

  it("stripCode retire le suffixe numérique précédé d'un séparateur", () => {
    expect(stripCode("TOPO-123")).toBe("TOPO")
    expect(stripCode("Nom 456")).toBe("Nom")
    expect(stripCode("AB12")).toBe("AB12")
    expect(stripCode("Nom_prenom-78")).toBe("Nom_prenom")
  })

  it("toOpts construit des options triées et écarte les lignes sans id", () => {
    const opts = toOpts("programmes", [
      { idProgramme: 2, nomProgramme: "Zeta" },
      { idProgramme: 1, nomProgramme: "Alpha" },
      { nomProgramme: "Sans identifiant" },
      { idProgramme: 3, code: "X1" },
    ])
    expect(opts).toEqual([
      { id: 1, label: "Alpha" },
      { id: 3, label: "X1" },
      { id: 2, label: "Zeta" },
    ])
  })
})

describe("excelImport — extract (séparateurs et modes)", () => {
  it("sans séparateur ou valeur vide, retourne la valeur telle quelle", () => {
    expect(extract("a;b", src({ sep: "" }))).toBe("a;b")
    expect(extract("", src({}))).toBe("")
  })

  it("mode first/last choisit la n-ième partie (trim incluse)", () => {
    expect(extract(" a ;b; c ", src({ mode: "first", n: 1 }))).toBe("a")
    expect(extract("a;b;c", src({ mode: "first", n: 2 }))).toBe("b")
    expect(extract("a;b;c", src({ mode: "first", n: 9 }))).toBe("")
    expect(extract("a;b;c", src({ mode: "last", n: 1 }))).toBe("c")
    expect(extract("a;b;c", src({ mode: "last", n: 2 }))).toBe("b")
    expect(extract("a;b;c", src({ mode: "last", n: 9 }))).toBe("")
    expect(extract("a;b;c", src({ mode: "first", n: 0 }))).toBe("a")
  })

  it("modes head/tail rejoignent les parties restantes", () => {
    expect(extract("a;b;c", src({ mode: "head", n: 1 }))).toBe("a;b")
    expect(extract("a;b;c", src({ mode: "head", n: 3 }))).toBe("")
    expect(extract("a;b;c", src({ mode: "tail", n: 1 }))).toBe("b;c")
    expect(extract("a;b;c", src({ mode: "tail", n: 9 }))).toBe("")
  })
})

describe("excelImport — pool", () => {
  it("traite tout en bornant la concurrence demandée", async () => {
    let active = 0
    let maxActive = 0
    const done: number[] = []
    await pool([1, 2, 3, 4, 5, 6], 2, async (x) => {
      active++
      maxActive = Math.max(maxActive, active)
      await new Promise((r) => setTimeout(r, 1))
      active--
      done.push(x)
    })
    expect([...done].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6])
    expect(maxActive).toBe(2)
  })

  it("ne fait rien sur une liste vide", async () => {
    const fn = vi.fn(async () => {})
    await pool([], 4, fn)
    expect(fn).not.toHaveBeenCalled()
  })
})
