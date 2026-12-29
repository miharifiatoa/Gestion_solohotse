import type { ReactNode } from "react"
import type { ExcelSheet } from "../../services/excelService"
import {
  extract,
  sampleOf,
  shorten,
  SHEET_COL,
  SHEET_CONST,
  type Mode,
  type Src,
} from "../../utils/excelImport"
import { muted } from "../mediatheque/ui"
import { field } from "./styles"

/**
 * Sélecteurs de source d'import Excel (colonne, séparateur d'extraction,
 * mode/n-ième) avec aperçu du résultat — extraits de la modale au lot 7.
 */

const SEPS: [string, string][] = [
  ["-", "-"],
  ["_", "_"],
  ["/", "/"],
  ["|", "|"],
  [";", ";"],
  [",", ","],
  [":", ":"],
  [".", "."],
  [" ", "espace"],
]
const MODES: [Mode, string][] = [
  ["last", "n-ième depuis la fin"],
  ["first", "n-ième depuis le début"],
  ["head", "tout sauf les n derniers"],
  ["tail", "tout sauf les n premiers"],
]

export function ColSelect({
  headers,
  value,
  onChange,
  placeholder = "— Colonne —",
  sheetNames,
}: {
  headers: string[]
  value: string
  onChange: (v: string) => void
  placeholder?: string
  sheetNames?: string[]
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="flex-1 min-w-0 px-1.5 py-1 rounded text-[11px] outline-none"
      style={field}
    >
      <option value="">{placeholder}</option>
      {sheetNames && sheetNames.length > 0 && (
        <optgroup label="Variables · feuilles">
          <option value={SHEET_COL}>Nom de la feuille courante</option>
          {sheetNames.map((n) => (
            <option key={n} value={`${SHEET_CONST}${n}`}>
              « {n} »
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="Colonnes">
        {headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </optgroup>
    </select>
  )
}

export function Preview({ sample, src }: { sample: string; src: Src }) {
  const out = extract(sample, src)
  const empty = !out
  return (
    <div className="mt-0.5 text-[10px] leading-tight" style={muted}>
      <p className="truncate" title={sample}>
        <span className="opacity-70">Source :</span> « {shorten(sample, 44)} »
        {sample.length > 44 && (
          <span className="opacity-60"> ({sample.length} car.)</span>
        )}
      </p>
      <p className="break-all">
        <span className="opacity-70">→</span>{" "}
        <b style={{ color: empty ? "#f87171" : "var(--foreground)" }}>
          « {out || "∅"} »
        </b>
        {!empty && out !== sample && (
          <span className="opacity-60"> ({out.length} car.)</span>
        )}
      </p>
    </div>
  )
}

export function SrcPicker({
  headers,
  sheets,
  sheetNames,
  src,
  onChange,
  placeholder,
  lead,
  children,
}: {
  headers: string[]
  sheets: ExcelSheet[]
  sheetNames: string[]
  src: Src
  onChange: (p: Partial<Src>) => void
  placeholder?: string
  lead?: ReactNode
  children?: ReactNode
}) {
  const sample = sampleOf(sheets, src.col)
  return (
    <>
      <div className="flex gap-1">
        {lead}
        <ColSelect
          headers={headers}
          sheetNames={sheetNames}
          value={src.col}
          onChange={(v) => onChange({ col: v })}
          placeholder={placeholder}
        />
        {src.col && (
          <select
            value={src.sep}
            onChange={(e) => onChange({ sep: e.target.value })}
            title="Extraire une partie de la cellule"
            className="w-[74px] px-1 py-1 rounded text-[11px] outline-none"
            style={field}
          >
            <option value="">Entier</option>
            {SEPS.map(([v, l]) => (
              <option key={v} value={v}>
                Couper « {l} »
              </option>
            ))}
          </select>
        )}
        {children}
      </div>
      {src.col && src.sep && (
        <>
          <div className="flex gap-1 mt-1">
            <select
              value={src.mode}
              onChange={(e) => onChange({ mode: e.target.value as Mode })}
              className="flex-1 min-w-0 px-1 py-0.5 rounded text-[11px] outline-none"
              style={field}
            >
              {MODES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={src.n}
              onChange={(e) => onChange({ n: Number(e.target.value) || 1 })}
              className="w-12 px-1 py-0.5 rounded text-[11px] outline-none"
              style={field}
              title="n"
            />
          </div>
          {sample && <Preview sample={sample} src={src} />}
        </>
      )}
    </>
  )
}

