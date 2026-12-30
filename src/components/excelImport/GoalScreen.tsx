import { useState } from "react"
import type { ExcelWorkbook } from "../../services/excelService"
import { Icon, muted, primaryBtn } from "../mediatheque/ui"
import { card, field, thStyle } from "./styles"
import type { ImportGoal } from "./types"

// ==================== ÉCRAN OBJECTIF GLOBAL ====================

export function GoalScreen({
  wb,
  goal,
  setGoal,
  onNext,
}: {
  wb: ExcelWorkbook
  goal: ImportGoal | null
  setGoal: (g: ImportGoal) => void
  onNext: () => void
}) {
  const [sheetIdx, setSheetIdx] = useState(0)
  const sheet = wb.sheets[sheetIdx]

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2">
      <div className="flex gap-1 overflow-x-auto flex-shrink-0 pb-0.5">
        {wb.sheets.map((s, i) => (
          <button
            key={i}
            onClick={() => setSheetIdx(i)}
            className="px-2.5 py-1 rounded-md text-[11px] whitespace-nowrap flex-shrink-0"
            style={i === sheetIdx ? primaryBtn : { ...field, ...muted }}
          >
            <Icon name="file" size={12} /> {s.name}{" "}
            <span className="opacity-70">
              ({s.rowCount} × {s.columnCount})
            </span>
          </button>
        ))}
      </div>
      <div
        key={sheetIdx}
        className="flex-1 min-h-0 overflow-auto rounded-md"
        style={{ border: "1px solid var(--border)" }}
      >
        {!sheet || sheet.headers.length === 0 ? (
          <p className="p-6 text-xs text-center" style={muted}>
            Feuille vide.
          </p>
        ) : (
          <table className="w-full text-[11px] border-separate border-spacing-0">
            <thead>
              <tr>
                <th
                  className="sticky top-0 z-10 p-1.5 text-left w-8 font-medium"
                  style={{ ...thStyle, ...muted }}
                >
                  #
                </th>
                {sheet.headers.map((h) => (
                  <th
                    key={h}
                    className="sticky top-0 z-10 p-1.5 text-left whitespace-nowrap font-medium"
                    style={thStyle}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sheet.rows.slice(0, 100).map((row, idx) => (
                <tr key={idx}>
                  <td
                    className="p-1.5"
                    style={{
                      ...muted,
                      borderBottom: "1px solid var(--border)",
                    }}
                  >
                    {row.rowIndex + 2}
                  </td>
                  {sheet.headers.map((h) => (
                    <td
                      key={h}
                      className="p-1.5 max-w-[300px] truncate"
                      title={row.data[h]?.formatted}
                      style={{ borderBottom: "1px solid var(--border)" }}
                    >
                      {row.data[h]?.formatted || (
                        <span style={{ opacity: 0.3 }}>—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="rounded-lg p-3 space-y-2 flex-shrink-0" style={card}>
        <span
          className="text-[10px] uppercase tracking-wider block"
          style={muted}
        >
          Objectif de l'import (global)
        </span>
        <div className="flex flex-wrap gap-1">
          {([
            ["beneficiaires", "Bénéficiaires", "users"],
            ["valeurs", "Valeurs", "tag"],
            ["mixte", "Mixte", "layers"],
          ] as const).map(([v, l, icon]) => {
            const on = (goal?.target ?? "mixte") === v
            return (
              <button
                key={v}
                type="button"
                onClick={() =>
                  setGoal({ target: v, rootProgramme: goal?.rootProgramme })
                }
                className="px-2.5 py-1 rounded-md text-[11px] flex items-center gap-1"
                style={on ? primaryBtn : { ...field, ...muted }}
              >
                <Icon name={icon} size={12} /> {l}
              </button>
            )
          })}
        </div>
        <p className="text-[10px]" style={muted}>
          L'objectif est fixé une fois pour toutes les feuilles. Vous choisirez
          ensuite librement les feuilles à configurer, sans verrouillage.
        </p>
      </div>
      <div className="flex justify-end flex-shrink-0">
        <button
          type="button"
          onClick={onNext}
          className="px-3 py-1.5 rounded text-xs"
          style={primaryBtn}
        >
          Fixer l'objectif et choisir les feuilles →
        </button>
      </div>
    </div>
  )
}

