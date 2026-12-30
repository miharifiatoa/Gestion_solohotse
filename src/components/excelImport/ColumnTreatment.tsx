import type { ExcelSheet } from "../../services/excelService"
import { muted } from "../mediatheque/ui"
import { SrcPicker } from "./SrcPicker"
import type { Src } from "../../utils/excelImport"

// ==================== COMPOSANTS UI ====================

export function ColumnTreatment({
  label,
  headers,
  sheets,
  sheetNames,
  src,
  onChange,
  required,
}: {
  label: string
  headers: string[]
  sheets: ExcelSheet[]
  sheetNames: string[]
  src: Src
  onChange: (p: Partial<Src>) => void
  required?: boolean
}) {
  return (
    <div className="min-w-0">
      <span
        className="text-[10px] uppercase tracking-wider block mb-0.5 truncate"
        style={muted}
        title={label}
      >
        {label}
        {required && " *"}
      </span>
      <SrcPicker
        headers={headers}
        sheets={sheets}
        sheetNames={sheetNames}
        src={src}
        onChange={onChange}
      />
    </div>
  )
}

