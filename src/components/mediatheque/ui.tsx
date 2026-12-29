import {
  useEffect,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import type { DepotStatus, IconName } from "./config"
import { useAppBackground, bgLayerStyle } from "../../context/BackgroundContext"

export const inputStyle: CSSProperties = {
  background: "var(--secondary)",
  color: "var(--foreground)",
  border: "1px solid var(--border)",
}
export const inputCls = "w-full px-3 py-2.5 rounded text-sm outline-none"
export const primaryBtn: CSSProperties = {
  background: "var(--primary)",
  color: "var(--primary-foreground)",
}
export const ghostBtn: CSSProperties = {
  border: "1px solid var(--border)",
  color: "var(--muted-foreground)",
}
export const muted: CSSProperties = { color: "var(--muted-foreground)" }

const PATHS: Record<IconName, ReactNode> = {
  upload: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </>
  ),
  video: (
    <>
      <polygon points="23 7 16 12 23 17 23 7" />
      <rect x="1" y="5" width="15" height="14" rx="2" />
    </>
  ),
  audio: (
    <>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </>
  ),
  file: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </>
  ),
  book: (
    <>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </>
  ),
  report: (
    <>
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
    </>
  ),
  magazine: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="9" y1="21" x2="9" y2="9" />
    </>
  ),
  cart: (
    <>
      <circle cx="9" cy="21" r="1" />
      <circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
    </>
  ),
  library: (
    <>
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </>
  ),
  check: <polyline points="20 6 9 17 4 12" />,
  x: (
    <>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </>
  ),
  eye: (
    <>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  edit: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4z" />
    </>
  ),
  trash: (
    <>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  mic: (
    <>
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
    </>
  ),
  camera: (
    <>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </>
  ),
  clipboard: (
    <>
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <rect x="8" y="2" width="8" height="4" rx="1" />
    </>
  ),
  alert: (
    <>
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </>
  ),
  plus: (
    <>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </>
  ),
  menu: (
    <>
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </>
  ),
  folder: (
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  ),
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" />
      <rect x="14" y="3" width="7" height="5" />
      <rect x="14" y="12" width="7" height="9" />
      <rect x="3" y="16" width="7" height="5" />
    </>
  ),
  users: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  chart: <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />,
  tag: (
    <>
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
      <line x1="7" y1="7" x2="7.01" y2="7" />
    </>
  ),
  checkCircle: (
    <>
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </>
  ),
  log: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </>
  ),
  refresh: (
    <>
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </>
  ),
  lock: (
    <>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </>
  ),
  star: (
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  ),
  panel: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <line x1="9" y1="3" x2="9" y2="21" />
    </>
  ),
  power: (
    <>
      <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
      <line x1="12" y1="2" x2="12" y2="12" />
    </>
  ),
  chevR: <polyline points="9 18 15 12 9 6" />,
  chevL: <polyline points="15 18 9 12 15 6" />,
  chevD: <polyline points="6 9 12 15 18 9" />,
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
    </>
  ),
  layers: (
    <>
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </>
  ),
}

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  )
}

/* ───────────── Modal ───────────── */
const WIDTH = {
  sm: "max-w-md",
  md: "max-w-2xl",
  lg: "max-w-4xl",
  xl: "max-w-[92vw]",
  full: "max-w-[95vw]",
} as const

export function Modal({
  title,
  header,
  onClose,
  children,
  footer,
  size = "md",
}: {
  title: string
  header?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: keyof typeof WIDTH
}) {
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  /* Fond en diaporama partagé par toutes les modales de l'app */
  const bg = useAppBackground()

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Calque photo (fondu enchaîné) sous le voile sombre */}
      <div aria-hidden className="absolute inset-0 overflow-hidden">
        {bg.prev && <div style={bgLayerStyle(bg.prev)} />}
        {bg.current && (
          <div
            key={bg.current}
            className="modal-bg-fade"
            style={bgLayerStyle(bg.current)}
          />
        )}
      </div>
      <div
        className="absolute inset-0"
        style={{ background: "rgba(0,0,0,0.72)" }}
        onClick={onClose}
      />
      <div
        className={`relative w-full ${WIDTH[size]} max-h-[90vh] flex flex-col rounded-lg`}
        style={{ background: "var(--card)", border: "1px solid var(--border)" }}
      >
        {header ?? (
          <div
            className="flex items-center justify-between px-5 py-4"
            style={{ borderBottom: "1px solid var(--border)" }}
          >
            <h2 className="text-lg" style={{ fontFamily: "var(--font-serif)" }}>
              {title}
            </h2>
            <button
              onClick={onClose}
              aria-label="Fermer"
              className="p-1 rounded"
              style={muted}
            >
              <Icon name="x" />
            </button>
          </div>
        )}
        <div className="p-5 overflow-y-auto">{children}</div>
        {footer && (
          <div
            className="px-5 py-4 flex justify-end gap-3"
            style={{ borderTop: "1px solid var(--border)" }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

/* ───────────── Step bar ───────────── */
export function StepBar({
  steps,
  current,
  maxReachable,
  onGo,
}: {
  steps: readonly { key: string; label: string }[]
  current: number
  maxReachable: number
  onGo: (i: number) => void
}) {
  return (
    <ol
      className="flex items-center gap-2 overflow-x-auto pb-1"
      aria-label="Étapes du dépôt"
    >
      {steps.map((s, i) => {
        const done = i < current
        const active = i === current
        const locked = i > maxReachable
        return (
          <li
            key={s.key}
            className="flex items-center gap-2 flex-1 last:flex-none min-w-fit"
          >
            <button
              type="button"
              disabled={locked}
              onClick={() => onGo(i)}
              aria-current={active ? "step" : undefined}
              className="flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs flex-shrink-0"
                style={{
                  background:
                    active || done ? "var(--primary)" : "var(--secondary)",
                  color:
                    active || done
                      ? "var(--primary-foreground)"
                      : "var(--muted-foreground)",
                  border: "1px solid var(--border)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {done ? <Icon name="check" size={14} /> : i + 1}
              </span>
              <span
                className="text-sm hidden sm:inline"
                style={{
                  color: active
                    ? "var(--foreground)"
                    : "var(--muted-foreground)",
                }}
              >
                {s.label}
              </span>
            </button>
            {i < steps.length - 1 && (
              <span
                className="flex-1 h-px min-w-4"
                style={{
                  background: done ? "var(--primary)" : "var(--border)",
                }}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}

/* ───────────── Formulaires ───────────── */
export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div>
      <label className="block text-xs mb-1.5" style={muted}>
        {label}
      </label>
      {children}
      {hint && (
        <p className="text-xs mt-1" style={muted}>
          {hint}
        </p>
      )}
    </div>
  )
}

export function Switch({
  checked,
  onChange,
  label,
  desc,
  disabled,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  desc?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="w-full flex items-start gap-3 text-left py-2 disabled:opacity-50"
    >
      <span
        className="mt-0.5 w-9 h-5 rounded-full relative flex-shrink-0 transition-colors"
        style={{
          background: checked ? "var(--primary)" : "var(--secondary)",
          border: "1px solid var(--border)",
        }}
      >
        <span
          className="absolute top-0.5 w-3.5 h-3.5 rounded-full transition-all"
          style={{
            left: checked ? "18px" : "2px",
            background: checked
              ? "var(--primary-foreground)"
              : "var(--muted-foreground)",
          }}
        />
      </span>
      <span>
        <span className="block text-sm">{label}</span>
        {desc && (
          <span className="block text-xs" style={muted}>
            {desc}
          </span>
        )}
      </span>
    </button>
  )
}

export function TagInput({
  value,
  onChange,
  placeholder,
}: {
  value: string[]
  onChange: (v: string[]) => void
  placeholder?: string
}) {
  const [text, setText] = useState("")
  const commit = () => {
    const t = text.trim().replace(/,$/, "").trim()
    if (t && !value.some((v) => v.toLowerCase() === t.toLowerCase()))
      onChange([...value, t])
    setText("")
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault()
      commit()
    } else if (e.key === "Backspace" && !text && value.length)
      onChange(value.slice(0, -1))
  }
  return (
    <div
      className="flex flex-wrap gap-1.5 px-2 py-2 rounded"
      style={inputStyle}
    >
      {value.map((t) => (
        <span
          key={t}
          className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded"
          style={{
            background: "var(--card)",
            border: "1px solid var(--border)",
          }}
        >
          {t}
          <button
            type="button"
            aria-label={`Retirer ${t}`}
            onClick={() => onChange(value.filter((v) => v !== t))}
          >
            <Icon name="x" size={12} />
          </button>
        </span>
      ))}
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKey}
        onBlur={commit}
        placeholder={value.length ? "" : placeholder}
        className="flex-1 min-w-24 bg-transparent outline-none text-sm px-1"
      />
    </div>
  )
}

const STATUS_STYLE: Record<DepotStatus, { label: string; color: string }> = {
  draft: { label: "Prêt", color: "var(--muted-foreground)" },
  uploading: { label: "Envoi…", color: "var(--primary)" },
  done: { label: "Envoyé", color: "#4ade80" },
  error: { label: "Échec", color: "#f87171" },
}

export function StatusBadge({ status }: { status: DepotStatus }) {
  const s = STATUS_STYLE[status]
  return (
    <span
      className="text-[11px] px-1.5 py-0.5 rounded"
      style={{
        color: s.color,
        border: `1px solid ${s.color}`,
        fontFamily: "var(--font-mono)",
      }}
    >
      {s.label}
    </span>
  )
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div
      className="h-1.5 rounded-full overflow-hidden"
      style={{ background: "var(--secondary)" }}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full transition-all"
        style={{
          width: `${Math.min(100, Math.max(0, value))}%`,
          background: "var(--primary)",
        }}
      />
    </div>
  )
}
