import { useEffect, useMemo, useRef, useState } from "react"
import { ghostBtn, inputStyle, muted, primaryBtn } from "./mediatheque/ui"

export type Op = "contains" | "equals" | "starts" | "empty" | "nonempty"
export interface ColFilter {
  sel: Set<string> | null
  op: Op
  text: string
}
export const EMPTY_FILTER: ColFilter = { sel: null, op: "contains", text: "" }

export const isActiveFilter = (f?: ColFilter) =>
  !!f &&
  (f.sel !== null ||
    f.text.trim() !== "" ||
    f.op === "empty" ||
    f.op === "nonempty")

const norm = (s: string) =>
  s.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

export function matchFilter(value: string, f: ColFilter): boolean {
  if (f.sel && !f.sel.has(value)) return false
  const v = norm(value),
    t = norm(f.text.trim())
  switch (f.op) {
    case "empty":
      return value === ""
    case "nonempty":
      return value !== ""
    case "equals":
      return !t || v === t
    case "starts":
      return !t || v.startsWith(t)
    default:
      return !t || v.includes(t)
  }
}

const OPS: [Op, string][] = [
  ["contains", "Contient"],
  ["equals", "Est égal à"],
  ["starts", "Commence par"],
  ["empty", "Est vide"],
  ["nonempty", "N'est pas vide"],
]

export function ColumnFilterButton({
  values,
  filter,
  onChange,
  sort,
  onSort,
}: {
  values: () => Map<string, number>
  filter?: ColFilter
  onChange: (f: ColFilter) => void
  sort: 0 | 1 | -1
  onSort: (d: 1 | -1) => void
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const [q, setQ] = useState("")
  const btn = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const f = filter ?? EMPTY_FILTER
  const active = isActiveFilter(filter)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(
    () =>
      open
        ? Array.from(values().entries()).sort((a, b) =>
            a[0].localeCompare(b[0], "fr", {
              numeric: true,
              sensitivity: "base",
            }),
          )
        : [],
    [open],
  )
  const label = (v: string) => (v === "" ? "(Vides)" : v)
  const shown = all.filter(([v]) => !q || norm(label(v)).includes(norm(q)))

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      const t = e.target as Node
      if (!pop.current?.contains(t) && !btn.current?.contains(t)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", close)
    document.addEventListener("keydown", esc)
    return () => {
      document.removeEventListener("mousedown", close)
      document.removeEventListener("keydown", esc)
    }
  }, [open])

  const toggleOpen = () => {
    if (!open && btn.current) {
      const r = btn.current.getBoundingClientRect()
      setPos({
        top: Math.min(r.bottom + 4, window.innerHeight - 420),
        left: Math.max(8, Math.min(r.left, window.innerWidth - 272)),
      })
    }
    setQ("")
    setOpen(!open)
  }

  const toggleVal = (v: string) => {
    const cur = new Set(f.sel ?? all.map(([x]) => x))
    if (cur.has(v)) cur.delete(v)
    else cur.add(v)
    onChange({ ...f, sel: cur.size === all.length ? null : cur })
  }

  return (
    <>
      <button
        ref={btn}
        onClick={toggleOpen}
        title="Filtrer / trier"
        className="text-[10px] px-1 rounded hover:opacity-100"
        style={{
          opacity: active || sort ? 1 : 0.5,
          color: active ? "var(--primary)" : undefined,
        }}
      >
        {sort === 1 ? "▲" : sort === -1 ? "▼" : "▾"}
        {active ? "●" : ""}
      </button>
      {open && (
        <div
          ref={pop}
          className="rounded-lg p-2 space-y-2 shadow-xl text-xs font-normal"
          style={{
            position: "fixed",
            top: pos.top,
            left: pos.left,
            width: 264,
            zIndex: 80,
            background: "var(--card)",
            border: "1px solid var(--border)",
            color: "var(--foreground)",
          }}
        >
          <div className="flex gap-1">
            <button
              onClick={() => onSort(1)}
              className="flex-1 px-2 py-1 rounded"
              style={sort === 1 ? primaryBtn : ghostBtn}
            >
              A → Z
            </button>
            <button
              onClick={() => onSort(-1)}
              className="flex-1 px-2 py-1 rounded"
              style={sort === -1 ? primaryBtn : ghostBtn}
            >
              Z → A
            </button>
          </div>
          <div className="flex gap-1">
            <select
              value={f.op}
              onChange={(e) => onChange({ ...f, op: e.target.value as Op })}
              className="px-1.5 py-1 rounded outline-none"
              style={inputStyle}
            >
              {OPS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            {(f.op === "contains" ||
              f.op === "equals" ||
              f.op === "starts") && (
              <input
                value={f.text}
                onChange={(e) => onChange({ ...f, text: e.target.value })}
                placeholder="Texte…"
                className="flex-1 min-w-0 px-2 py-1 rounded outline-none"
                style={inputStyle}
              />
            )}
          </div>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher dans les valeurs…"
            className="w-full px-2 py-1 rounded outline-none"
            style={inputStyle}
          />
          <div className="flex gap-1 flex-wrap" style={muted}>
            <button
              onClick={() => onChange({ ...f, sel: null })}
              className="underline"
            >
              Tout
            </button>
            <button
              onClick={() => onChange({ ...f, sel: new Set() })}
              className="underline"
            >
              Aucun
            </button>
            {q && (
              <button
                onClick={() =>
                  onChange({ ...f, sel: new Set(shown.map(([v]) => v)) })
                }
                className="underline"
              >
                Seulement les résultats
              </button>
            )}
          </div>
          <div
            className="max-h-52 overflow-y-auto rounded p-1 space-y-0.5"
            style={{ border: "1px solid var(--border)" }}
          >
            {shown.length === 0 && (
              <p className="p-1" style={muted}>
                Aucune valeur.
              </p>
            )}
            {shown.map(([v, n]) => (
              <label
                key={v}
                className="flex items-center gap-2 px-1 py-0.5 rounded cursor-pointer hover:bg-[var(--secondary)]"
              >
                <input
                  type="checkbox"
                  checked={f.sel ? f.sel.has(v) : true}
                  onChange={() => toggleVal(v)}
                />
                <span className="flex-1 truncate" title={label(v)}>
                  {label(v)}
                </span>
                <span style={muted}>{n}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-between">
            <button
              onClick={() => {
                onChange(EMPTY_FILTER)
              }}
              className="px-2 py-1 rounded"
              style={ghostBtn}
            >
              Effacer
            </button>
            <button
              onClick={() => setOpen(false)}
              className="px-3 py-1 rounded"
              style={primaryBtn}
            >
              OK
            </button>
          </div>
        </div>
      )}
    </>
  )
}
