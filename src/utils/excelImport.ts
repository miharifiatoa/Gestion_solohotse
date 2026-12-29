import { ID_KEY, type EntityKey } from "../config/entities"
import { display, rowId } from "../config/resources"
import { getErrorMessage } from "../services/api"
import type {
  ExcelRow,
  ExcelSheet,
  ExcelWorkbook,
} from "../services/excelService"
import type { Row } from "../services/referenceService"
import { pick } from "./data"

/**
 * Helpers purs de l'assistant d'import Excel (extraits d'ExcelImportModal au
 * lot 4, code inchangé sauf `msg` typé). Sélection des feuilles, extraction
 * des cellules (séparateurs, modes first/last/head/tail) et file de tâches
 * bornée de l'import batch.
 */

export type Mode = "first" | "last" | "head" | "tail"

export interface Src {
  col: string
  sep: string
  mode: Mode
  n: number
}

export interface FieldSpec {
  key: string
  label: string
  required?: boolean
  ref?: EntityKey
  multi?: boolean
  parent?: boolean
  noCtx?: boolean
  create?: { parentVia?: string }
  syn?: string[]
}

export interface Ctx {
  programme: string
  activite: string
  localisation: string
  groupement: string
  attrs: number[]
}

export interface Opt {
  id: number
  label: string
}

export interface InlineName {
  source: "sheet" | "column" | "manual"
  ref: string
}

export interface SRow extends ExcelRow {
  sheetName: string
}

export const NAME_KEY: Partial<Record<EntityKey, string>> = {
  niveaux: "nomNiveau",
  localisations: "nomLocalisation",
  groupements: "nomGroupement",
  programmes: "nomProgramme",
  activites: "nomActivite",
}

export const EMPTY_CTX: Ctx = {
  programme: "",
  activite: "",
  localisation: "",
  groupement: "",
  attrs: [],
}

export const ALL = -1
export const SHEET_COL = "@sheet"
export const SHEET_CONST = "@sheet:"

export const selSheets = (wb: ExcelWorkbook, sel: number): ExcelSheet[] =>
  (sel === ALL ? wb.sheets : [wb.sheets[sel]]).filter(Boolean)

export const headersOf = (wb: ExcelWorkbook, sel: number): string[] => {
  const seen = new Set<string>()
  const out: string[] = []
  selSheets(wb, sel).forEach((s) =>
    s.headers.forEach((h) => {
      if (!seen.has(h)) {
        seen.add(h)
        out.push(h)
      }
    }),
  )
  return out
}

export const rowsOf = (wb: ExcelWorkbook, sel: number): SRow[] =>
  selSheets(wb, sel).flatMap((s) =>
    s.rows.map((r) => ({ ...r, sheetName: s.name })),
  )

export const countRows = (wb: ExcelWorkbook, sel: number) =>
  selSheets(wb, sel).reduce((a, s) => a + s.rowCount, 0)

export function cellVal(r: SRow, col: string): string {
  if (!col) return ""
  if (col === SHEET_COL) return r.sheetName
  if (col.startsWith(SHEET_CONST)) return col.slice(SHEET_CONST.length)
  return (r.data[col]?.formatted ?? "").trim()
}

export function sampleOf(sheets: ExcelSheet[], col: string): string {
  if (!col) return ""
  if (col === SHEET_COL) return sheets[0]?.name ?? ""
  if (col.startsWith(SHEET_CONST)) return col.slice(SHEET_CONST.length)
  for (const s of sheets) {
    const r = s.rows.find((x) => x.data[col]?.formatted)
    if (r) return r.data[col].formatted
  }
  return ""
}

export const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()

export const clean = (o: Row): Row =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null))

export const msg = (e: unknown): string => {
  const o = e as { response?: unknown; message?: string } | null | undefined
  return o?.response ? getErrorMessage(e) : (o?.message ?? String(e))
}

export const miss = (m: string) => Object.assign(new Error(m), { miss: true })

export const blank = (col = ""): Src => ({ col, sep: "", mode: "last", n: 1 })

export function extract(raw: string, s: Src): string {
  if (!s.sep || !raw) return raw
  const parts = raw.split(s.sep).map((x) => x.trim())
  const n = Math.max(1, Math.floor(s.n) || 1)
  switch (s.mode) {
    case "first":
      return parts[n - 1] ?? ""
    case "last":
      return parts[parts.length - n] ?? ""
    case "head":
      return parts.length > n
        ? parts.slice(0, parts.length - n).join(s.sep)
        : ""
    case "tail":
      return parts.length > n ? parts.slice(n).join(s.sep) : ""
  }
}

export const shorten = (s: string, max = 40): string => {
  if (!s || s.length <= max) return s
  const keep = Math.max(4, Math.floor((max - 1) / 2))
  return `${s.slice(0, keep)}…${s.slice(-keep)}`
}

export const stripCode = (s: string) => s.replace(/[\s\-_/]+\d+$/, "").trim()

export const toOpts = (k: EntityKey, rows: Row[]): Opt[] =>
  rows
    .map((r) => ({
      id: rowId(r, ID_KEY[k]),
      label: String(pick(r, NAME_KEY[k]!) ?? display(r) ?? ""),
    }))
    .filter((o) => o.label && !Number.isNaN(o.id))
    .sort((a, b) => a.label.localeCompare(b.label))

export async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) await fn(items[i++])
    }),
  )
}

export function resolveInline(spec: InlineName, r: SRow | null): string {
  if (!spec.ref) return ""
  if (spec.source === "manual") return spec.ref.trim()
  if (!r) {
    if (spec.ref === SHEET_COL) return ""
    if (spec.ref.startsWith(SHEET_CONST))
      return spec.ref.slice(SHEET_CONST.length)
    return spec.ref
  }
  if (spec.ref === SHEET_COL) return r.sheetName
  if (spec.ref.startsWith(SHEET_CONST))
    return spec.ref.slice(SHEET_CONST.length)
  return (r.data[spec.ref]?.formatted ?? "").trim()
}
