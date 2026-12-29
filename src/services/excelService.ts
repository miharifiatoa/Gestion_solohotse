import readExcelFile from "read-excel-file/browser"

// ==================== TYPES ====================

export interface ExcelCellValue {
  raw: any
  formatted: string
  splitted?: string[]
  detectedSeparator?: string | null
}

export interface ExcelRow {
  rowIndex: number // 0-based (ligne Excel = rowIndex + 2, l'en-tête étant la ligne 1)
  data: Record<string, ExcelCellValue> // key = header name (unique)
  rawArray: any[] // tableau brut
}

export interface ExcelSheet {
  name: string
  index: number
  headers: string[]
  rows: ExcelRow[]
  rawRows: any[][] // toutes les lignes brutes
  columnCount: number
  rowCount: number
  stats: {
    emptyRows: number
    emptyCells: number
  }
}

export interface ExcelWorkbook {
  fileName: string
  fileSize: number
  sheetCount: number
  sheets: ExcelSheet[]
  parsedAt: Date
}

export type SeparatorOption = "," | ";" | "|" | "/" | "\\" | "." | ":" | "\n" | " " | "auto"

export interface SplitOptions {
  separators?: SeparatorOption[] // par défaut auto-détection
  trim?: boolean // trim chaque morceau
  removeEmpty?: boolean
  minLength?: number // longueur min d'un morceau pour être gardé
}

// ==================== SEPARATOR DETECTION ====================

const DEFAULT_SEPARATORS: SeparatorOption[] = [
  ",",
  ";",
  "|",
  "/",
  ":",
  "\n",
  " ",
]

const SEPARATOR_REGEX_MAP: Record<string, RegExp> = {
  ",": /,/,
  ";": /;/,
  "|": /\|/,
  "/": /\//,
  "\\": /\\/,
  ".": /\.(?!\d)/, // point mais pas dans un nombre décimal
  ":": /:/,
  "\n": /\n/,
}

export function detectSeparator(value: string): string | null {
  if (!value || typeof value !== "string") return null
  const trimmed = value.trim()
  if (trimmed.length < 3) return null

  // Priorité aux séparateurs les plus courants
  for (const sep of DEFAULT_SEPARATORS) {
    const regex = SEPARATOR_REGEX_MAP[sep]
    if (!regex) continue
    const parts = trimmed
      .split(regex)
      .map((s) => s.trim())
      .filter(Boolean)
    // Si on a au moins 2 parties non vides avec taille raisonnable
    if (
      parts.length >= 2 &&
      parts.every((p) => p.length >= 1 && p.length < 100)
    ) {
      // Vérifie qu'il n'y a pas trop de séparateurs (évite de splitter une phrase)
      if (parts.length <= 15) {
        return sep
      }
    }
  }
  return null
}

export function splitCellValue(
  value: any,
  options: SplitOptions = {},
): string[] {
  const {
    separators = ["auto"],
    trim = true,
    removeEmpty = true,
    minLength = 1,
  } = options

  if (value == null) return []
  const str = String(value).trim()
  if (!str) return []

  let sepsToUse: string[]

  if (separators.includes("auto" as any)) {
    const detected = detectSeparator(str)
    if (detected) sepsToUse = [detected]
    else sepsToUse = (DEFAULT_SEPARATORS as string[])
  } else {
    sepsToUse = (separators as string[])
  }

  // Essaie chaque séparateur
  let result: string[] = [str]
  for (const sep of sepsToUse) {
    const regex = SEPARATOR_REGEX_MAP[sep] || new RegExp(`\\${sep}`)
    const splitted = result.flatMap((v) => v.split(regex))
    if (splitted.length > result.length) {
      result = splitted
      break // On a trouvé un séparateur qui marche
    }
  }

  let final = result
  if (trim) final = final.map((s) => s.trim())
  if (removeEmpty) final = final.filter((s) => s.length >= minLength)

  // Si pas de split, retourne la valeur originale
  return final.length > 0 ? final : [str]
}

// ==================== CORE PARSER ====================

/** Formate une cellule : dates en yyyy-mm-dd (heure locale), le reste en texte trimé */
function fmtCell(v: any): string {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return ""
    const p = (x: number) => String(x).padStart(2, "0")
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`
  }
  return String(v ?? "").trim()
}

// ==================== LIMITES & LECTURE ====================

/**
 * Gardes anti-abus appliquées avant et pendant le parsing (lot 5).
 * La bibliothèque précédente (`xlsx`) n'exposait aucun correctif sur le
 * registre npm (paquet abandonné, vulnérabilités prototype-pollution et
 * ReDoS) : le parsing passe par `read-excel-file` pour les .xlsx et par
 * un lecteur CSV intégré. Les plafonds sont volontairement très
 * au-dessus des usages légitimes (imports terrain de quelques milliers
 * de lignes) : ce sont des butées anti-déni de service, pas des quotas.
 */
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024
export const MAX_SHEETS = 50
export const MAX_ROWS_PER_SHEET = 200_000
export const MAX_COLUMNS = 1_000

function checkFileSize(file: File): void {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      `Fichier trop volumineux : ${Math.ceil(file.size / (1024 * 1024))} Mo (max ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} Mo)`,
    )
  }
}

/** Transforme les lignes brutes d'une feuille en ExcelSheet (en-têtes uniques, lignes entièrement vides écartées, comme l'ancien `blankrows: false`). */
function toExcelSheet(
  name: string,
  index: number,
  input: unknown[][],
): ExcelSheet {
  const rawRows: any[][] = input
    .map((row) => row.map((c) => c ?? ""))
    .filter((row) => row.some((c) => c !== ""))

  if (rawRows.length > MAX_ROWS_PER_SHEET) {
    throw new Error(
      `Feuille « ${name} » trop grande : ${rawRows.length} lignes (max ${MAX_ROWS_PER_SHEET})`,
    )
  }

  if (rawRows.length === 0) {
    return {
      name,
      index,
      headers: [],
      rows: [],
      rawRows: [],
      columnCount: 0,
      rowCount: 0,
      stats: { emptyRows: 0, emptyCells: 0 },
    }
  }

  const width = rawRows.reduce((m, r) => Math.max(m, r.length), 0)
  if (width > MAX_COLUMNS) {
    throw new Error(
      `Feuille « ${name} » trop large : ${width} colonnes (max ${MAX_COLUMNS})`,
    )
  }

  // En-têtes uniques : "Nom", "Nom_2", ... (sinon les doublons s'écrasent dans row.data)
  const seen = new Map<string, number>()
  const headers = Array.from({ length: width }, (_, i) => {
    const base = String(rawRows[0][i] ?? "").trim() || `Col_${i + 1}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n === 1 ? base : `${base}_${n}`
  })

  const dataRows = rawRows.slice(1)
  let emptyRows = 0
  let emptyCells = 0

  const rows: ExcelRow[] = dataRows.map((rowArr, rowIdx) => {
    const isEmpty = rowArr.every((c) => c === "" || c == null)
    if (isEmpty) emptyRows++

    const data: Record<string, ExcelCellValue> = {}
    headers.forEach((header, colIdx) => {
      const raw = rowArr[colIdx] ?? ""
      const formatted = fmtCell(raw)
      if (!formatted) emptyCells++
      data[header] = { raw, formatted }
    })

    return {
      rowIndex: rowIdx,
      data,
      rawArray: rowArr,
    }
  })

  return {
    name,
    index,
    headers,
    rows,
    rawRows,
    columnCount: headers.length,
    rowCount: rows.length,
    stats: { emptyRows, emptyCells },
  }
}

/** Décode un CSV : UTF-8 strict, sinon Windows-1252 (exports Excel francophones courants). */
async function decodeCsv(file: File): Promise<string> {
  const buf = await file.arrayBuffer()
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder("windows-1252").decode(buf)
  }
}

/** Petit lecteur CSV (guillemets type RFC 4180), délimiteur deviné sur la première ligne non vide. */
function parseCsvText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "")
  const firstLine = clean.split(/\r\n|\r|\n/).find((l) => l.trim() !== "") ?? ""
  let delimiter = ","
  let best = -1
  for (const d of [";", "\t", ","]) {
    const n = firstLine.split(d).length - 1
    if (n > best) {
      best = n
      delimiter = d
    }
  }
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  const pushCell = () => {
    row.push(cell)
    cell = ""
  }
  const pushRow = () => {
    pushCell()
    rows.push(row)
    row = []
  }
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        cell += ch
      }
    } else if (ch === '"' && cell === "") {
      quoted = true
    } else if (ch === delimiter) {
      pushCell()
    } else if (ch === "\r") {
      if (clean[i + 1] !== "\n") pushRow()
    } else if (ch === "\n") {
      pushRow()
    } else {
      cell += ch
    }
  }
  if (cell !== "" || row.length > 0) pushRow()
  return rows
}

export async function parseExcelFile(file: File): Promise<ExcelWorkbook> {
  checkFileSize(file)
  const lowerName = file.name.toLowerCase()
  let rawSheets: { name: string; data: unknown[][] }[]
  if (lowerName.endsWith(".csv")) {
    rawSheets = [
      { name: file.name, data: parseCsvText(await decodeCsv(file)) },
    ]
  } else if (lowerName.endsWith(".xlsx")) {
    const sheets = await readExcelFile(file, { trim: false })
    if (sheets.length > MAX_SHEETS) {
      throw new Error(
        `Classeur trop volumineux : ${sheets.length} feuilles (max ${MAX_SHEETS})`,
      )
    }
    rawSheets = sheets.map((s) => ({ name: s.sheet, data: s.data }))
  } else {
    throw new Error(
      "Format non pris en charge : utilisez un fichier .xlsx ou .csv",
    )
  }
  return {
    fileName: file.name,
    fileSize: file.size,
    sheetCount: rawSheets.length,
    sheets: rawSheets.map((s, i) => toExcelSheet(s.name, i, s.data)),
    parsedAt: new Date(),
  }
}

// ==================== UTILITAIRES ====================

/** Extraire toutes les colonnes uniques de tout le workbook */
export function getAllColumns(workbook: ExcelWorkbook): string[] {
  const set = new Set<string>()
  workbook.sheets.forEach((s) => s.headers.forEach((h) => set.add(h)))
  return Array.from(set)
}

/** Aplatir toutes les lignes de toutes les feuilles */
export function flattenRows(
  workbook: ExcelWorkbook,
): (ExcelRow & { sheetName: string })[] {
  return workbook.sheets.flatMap((sheet) =>
    sheet.rows.map((r) => ({ ...r, sheetName: sheet.name })),
  )
}

/** Convertir en format compatible avec ton EavEditor / beneficiaires */
export function toBeneficiairePayload(
  rows: ExcelRow[],
  mapping: Record<string, string>,
) {
  // mapping = { "Nom Excel": "nomComplet", "CIN Excel": "cin", ... }
  return rows.map((row) => {
    const payload: any = { personne: {} }
    Object.entries(mapping).forEach(([excelCol, targetField]) => {
      const cell = row.data[excelCol]
      if (!cell) return
      const val = cell.formatted
      if (targetField.startsWith("personne.")) {
        const key = targetField.split(".")[1]
        payload.personne[key] = val
      } else {
        payload[targetField] = val
      }
    })
    return payload
  })
}

/** Recherche rapide dans tout le workbook */
export function searchInWorkbook(
  workbook: ExcelWorkbook,
  query: string,
): ExcelRow[] {
  const q = query.toLowerCase()
  return flattenRows(workbook).filter((row) =>
    Object.values(row.data).some((cell) =>
      cell.formatted.toLowerCase().includes(q),
    ),
  )
}

// Export par défaut
const excelService = {
  parseExcelFile,
  detectSeparator,
  splitCellValue,
  getAllColumns,
  flattenRows,
  toBeneficiairePayload,
  searchInWorkbook,
}

export default excelService
