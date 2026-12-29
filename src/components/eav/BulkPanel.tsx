import type { Row } from "../../services/referenceService"
import { rowId } from "../../config/resources"
import { ghostBtn, primaryBtn } from "../mediatheque/ui"
import { field } from "../adminUi"
import { ValueInput } from "./EavInputs"
import type { Attribut, Line, Valeur } from "./eavTypes"

export function BulkPanel({
  open,
  bulk,
  setBulk,
  attrs,
  bulkAttr,
  lines,
  list,
  valsOf,
  busy,
  onAssign,
}: {
  open: boolean
  bulk: { aid: string; value: string }
  setBulk: (b: { aid: string; value: string; open: boolean }) => void
  attrs: Attribut[]
  bulkAttr?: Attribut
  lines: Line[]
  list: Line[]
  valsOf: (aid: number, bid: number) => Valeur[]
  busy: boolean
  onAssign: (mode: "restants" | "filtres" | "tous") => void
}) {
  if (!open) return null
  return (
    <div
      className="mx-3 p-2 rounded-lg space-y-1.5"
      style={{
        background: "rgba(232,201,126,0.08)",
        border: "1px dashed rgba(232,201,126,0.4)",
      }}
    >
      <p
        className="text-[10px] font-semibold uppercase tracking-wider"
        style={{ color: "var(--primary)" }}
      >
        Attribution en masse
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          value={bulk.aid}
          onChange={(e) =>
            setBulk({ ...bulk, open: true, aid: e.target.value, value: "" })
          }
          className="px-2 py-1 rounded text-xs outline-none min-w-[150px]"
          style={field}
        >
          <option value="">Attribut…</option>
          {attrs.map((a) => (
            <option key={rowId(a, "idAttribut")} value={rowId(a, "idAttribut")}>
              {String(a.nomAttribut)} ({String(a.typeDonnee)})
            </option>
          ))}
        </select>
        {bulkAttr && (
          <ValueInput
            type={bulkAttr.typeDonnee}
            value={bulk.value}
            onChange={(v) => setBulk({ ...bulk, open: true, value: v })}
          />
        )}
        <button
          disabled={busy || !bulkAttr}
          onClick={() => onAssign("restants")}
          className="px-2.5 py-1 rounded text-[11px] disabled:opacity-50"
          style={primaryBtn}
        >
          Aux restants{" "}
          {bulkAttr &&
            `(${lines.filter((l) => valsOf(rowId(bulkAttr, "idAttribut"), l.bid).length === 0).length})`}
        </button>
        <button
          disabled={busy || !bulkAttr}
          onClick={() => onAssign("filtres")}
          className="px-2 py-1 rounded text-[11px] disabled:opacity-50"
          style={ghostBtn}
        >
          Aux {list.length} filtrés
        </button>
        <button
          disabled={busy || !bulkAttr}
          onClick={() => onAssign("tous")}
          className="px-2 py-1 rounded text-[11px] disabled:opacity-50"
          style={ghostBtn}
        >
          À tous ({lines.length})
        </button>
      </div>
    </div>
  )
}
