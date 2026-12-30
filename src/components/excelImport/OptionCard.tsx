import { useMemo, useState } from "react"
import { Icon, muted } from "../mediatheque/ui"
import { norm, type Opt } from "../../utils/excelImport"
import { field, ghost } from "./styles"

interface OptionCardProps {
  label: string
  options: Opt[]
  value: string
  onChange: (id: string) => void
  placeholder?: string
  detailOf?: (o: Opt) => string
  disabled?: boolean
  allowClear?: boolean
}

export function OptionCard({
  label,
  options,
  value,
  onChange,
  placeholder = "— Aucun —",
  detailOf,
  disabled,
  allowClear = true,
}: OptionCardProps) {
  const [q, setQ] = useState("")
  const selected = options.find((o) => String(o.id) === value)
  const filtered = useMemo(() => {
    const n = norm(q)
    return (
      n ? options.filter((o) => norm(o.label).includes(n)) : options
    ).slice(0, 60)
  }, [options, q])

  return (
    <div className="min-w-0">
      <span
        className="text-[10px] uppercase tracking-wider block mb-0.5"
        style={muted}
      >
        {label}
      </span>
      {selected ? (
        <div
          className="flex items-center gap-2 px-2 py-1 rounded-md mb-1"
          style={{ ...field, borderColor: "var(--primary)" }}
        >
          <Icon name="check" size={12} />
          <span className="text-[11px] truncate flex-1" title={selected.label}>
            {selected.label}
          </span>
          {detailOf && (
            <span className="text-[10px] truncate max-w-[40%]" style={muted}>
              {detailOf(selected)}
            </span>
          )}
          {allowClear && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="text-[10px] px-1 rounded"
              style={ghost}
              title="Retirer"
            >
              ✕
            </button>
          )}
        </div>
      ) : (
        <div className="text-[11px] mb-1 px-1" style={muted}>
          {placeholder}
        </div>
      )}
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Rechercher…"
        className="w-full px-2 py-1 rounded text-[11px] outline-none mb-1"
        style={field}
        disabled={disabled}
      />
      <div
        className="max-h-32 overflow-y-auto rounded-md"
        style={{ border: "1px solid var(--border)" }}
      >
        {filtered.length === 0 ? (
          <p className="p-2 text-[10px]" style={muted}>
            Aucun résultat.
          </p>
        ) : (
          <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
            {filtered.map((o) => {
              const on = String(o.id) === value
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => onChange(String(o.id))}
                    disabled={disabled}
                    className="w-full text-left px-2 py-1 text-[11px] flex items-center gap-2"
                    style={on ? { background: "var(--secondary)" } : undefined}
                  >
                    <span className="truncate flex-1" title={o.label}>
                      {o.label}
                    </span>
                    {detailOf && (
                      <span
                        className="text-[10px] truncate max-w-[45%]"
                        style={muted}
                      >
                        {detailOf(o)}
                      </span>
                    )}
                    {on && <Icon name="check" size={12} />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <p className="text-[10px] mt-0.5" style={muted}>
        {options.length} disponible(s) · liste partagée (store)
      </p>
    </div>
  )
}

