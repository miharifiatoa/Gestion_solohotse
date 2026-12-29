import type { CSSProperties, ReactNode } from "react"
import type { IconName } from "./mediatheque/config"
import {
  Icon,
  Modal,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
} from "./mediatheque/ui"

/* ═══════════════════════════════════════════════════════════════════
   Styles partagés — transparence 60 % (glassmorphism) pour laisser
   apparaître le fond dynamique de l'AdminPage.
   ═══════════════════════════════════════════════════════════════════ */

export const card: CSSProperties = {
  background: "color-mix(in srgb, var(--card) 60%, transparent)",
  backdropFilter: "blur(12px)",
  WebkitBackdropFilter: "blur(12px)",
  border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
}

export const field: CSSProperties = {
  background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
  backdropFilter: "blur(8px)",
  WebkitBackdropFilter: "blur(8px)",
  color: "var(--foreground)",
  border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
}

/* (le reste du fichier reste inchangé) */

export type Tone = "primary" | "danger" | "success" | "warning" | "muted"
const TONES: Record<Tone, string> = {
  primary: "var(--primary)",
  danger: "#f87171",
  success: "#4ade80",
  warning: "#fbbf24",
  muted: "var(--muted-foreground)",
}

export function Pill({
  tone = "muted",
  children,
}: {
  tone?: Tone
  children: ReactNode
}) {
  return (
    <span
      className="text-[11px] px-2 py-0.5 rounded whitespace-nowrap inline-flex items-center gap-1"
      style={{
        color: TONES[tone],
        border: `1px solid ${TONES[tone]}`,
        fontFamily: "var(--font-mono)",
      }}
    >
      {children}
    </span>
  )
}

export function StatCard({
  icon,
  label,
  value,
  onClick,
}: {
  icon: IconName
  label: string
  value: number | string
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left p-4 rounded-lg transition-colors hover:brightness-110"
      style={card}
    >
      <div className="flex items-center justify-between" style={muted}>
        <span
          className="text-[11px] uppercase tracking-wider"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          {label}
        </span>
        <Icon name={icon} size={16} />
      </div>
      <p
        className="text-3xl mt-2"
        style={{ fontFamily: "var(--font-mono)", color: "var(--primary)" }}
      >
        {value}
      </p>
    </button>
  )
}

export function EmptyState({
  icon,
  children,
}: {
  icon: IconName
  children: ReactNode
}) {
  return (
    <div
      className="flex flex-col items-center gap-3 py-12 text-sm text-center"
      style={muted}
    >
      <Icon name={icon} size={28} />
      <div>{children}</div>
    </div>
  )
}

export function IconButton({
  icon,
  label,
  onClick,
  disabled,
  color,
}: {
  icon: IconName
  label: string
  onClick: () => void
  disabled?: boolean
  color?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="p-1.5 rounded transition-colors hover:brightness-150 disabled:opacity-30"
      style={{ color: color ?? "var(--muted-foreground)" }}
    >
      <Icon name={icon} size={16} />
    </button>
  )
}

export function SearchInput({
  value,
  onChange,
  onEnter,
  placeholder,
  className = "",
}: {
  value: string
  onChange: (v: string) => void
  onEnter?: () => void
  placeholder?: string
  className?: string
}) {
  return (
    <div className={`relative ${className}`}>
      <span className="absolute left-3 top-1/2 -translate-y-1/2" style={muted}>
        <Icon name="search" size={15} />
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        onKeyDown={(e) => {
          if (e.key === "Enter") onEnter?.()
        }}
        className={`${inputCls} pl-9`}
        style={inputStyle}
      />
    </div>
  )
}

export function Avatar({ name }: { name: string }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?"
  return (
    <span
      className="w-8 h-8 rounded-full flex items-center justify-center text-xs flex-shrink-0"
      style={{
        background: "var(--secondary)",
        border: "1px solid var(--border)",
        color: "var(--primary)",
        fontFamily: "var(--font-mono)",
      }}
    >
      {initials}
    </span>
  )
}

export function Pagination({
  page,
  totalPages,
  total,
  unit,
  onPage,
}: {
  page: number
  totalPages: number
  total: number
  unit: string
  onPage: (p: number) => void
}) {
  return (
    <div
      className="flex justify-between items-center mt-4 text-xs"
      style={muted}
    >
      <span>
        {total} {unit}
        {total !== 1 ? "s" : ""} — page {page + 1} / {totalPages}
      </span>
      <div className="flex gap-1">
        <button
          disabled={page === 0}
          onClick={() => onPage(Math.max(0, page - 1))}
          aria-label="Page précédente"
          className="px-2 py-1 rounded disabled:opacity-30"
          style={ghostBtn}
        >
          <Icon name="chevL" size={14} />
        </button>
        <button
          disabled={page + 1 >= totalPages}
          onClick={() => onPage(page + 1)}
          aria-label="Page suivante"
          className="px-2 py-1 rounded disabled:opacity-30"
          style={ghostBtn}
        >
          <Icon name="chevR" size={14} />
        </button>
      </div>
    </div>
  )
}

export function ConfirmModal({
  title,
  message,
  confirmLabel = "Confirmer",
  danger,
  busy,
  onConfirm,
  onClose,
}: {
  title: string
  message: ReactNode
  confirmLabel?: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Modal
      title={title}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded text-sm"
            style={ghostBtn}
          >
            Annuler
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
            style={
              danger
                ? { background: "#f87171", color: "#0c0c0e" }
                : {
                    background: "var(--primary)",
                    color: "var(--primary-foreground)",
                  }
            }
          >
            {busy ? "…" : confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm">{message}</p>
    </Modal>
  )
}

export function ErrorBanner({ children }: { children: ReactNode }) {
  return (
    <div
      className="p-2.5 rounded text-xs flex items-center gap-2"
      style={{ background: "rgba(200,60,60,0.15)", color: "#f87171" }}
    >
      <Icon name="alert" size={14} /> {children}
    </div>
  )
}

export function SectionTitle({
  icon,
  title,
  subtitle,
  action,
}: {
  icon?: IconName
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <div className="flex items-center gap-2 min-w-0">
        {icon && (
          <span style={{ color: "var(--primary)" }}>
            <Icon name={icon} size={18} />
          </span>
        )}
        <div className="min-w-0">
          <h3
            className="text-sm font-semibold truncate"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs truncate" style={muted}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action}
    </div>
  )
}

/* ═══════════════════════════ TaxonBadge ═══════════════════════════ */
export function TaxonBadge({
  label,
  axe,
  size = "sm",
}: {
  label: string
  axe: "CATEGORIE" | "NATURE"
  size?: "xs" | "sm"
}) {
  const tone: Tone = axe === "CATEGORIE" ? "primary" : "warning"
  const color = TONES[tone]
  const cls =
    size === "xs" ? "text-[10px] px-1.5 py-0" : "text-[11px] px-2 py-0.5"
  return (
    <span
      className={`${cls} rounded-full whitespace-nowrap inline-flex items-center gap-1`}
      style={{
        color,
        background: `color-mix(in srgb, ${color} 15%, transparent)`,
        border: `1px solid ${color}`,
        fontFamily: "var(--font-mono)",
      }}
    >
      <Icon
        name={axe === "CATEGORIE" ? "tag" : "star"}
        size={size === "xs" ? 9 : 10}
      />
      {label}
    </span>
  )
}

/* ═══════════════════════════ ClassificationBadges ═══════════════════════════ */
export interface ClassificationLite {
  categorieLibelle?: string | null
  natureLibelle?: string | null
  langue?: string | null
  motsCles?: string[]
}

export function ClassificationBadges({
  classification,
  maxMotsCles = 3,
}: {
  classification: ClassificationLite | null | undefined
  maxMotsCles?: number
}) {
  if (!classification) return null
  const { categorieLibelle, natureLibelle, langue, motsCles } = classification
  const mots = (motsCles ?? []).slice(0, maxMotsCles)
  const extraMots = Math.max(0, (motsCles?.length ?? 0) - maxMotsCles)

  const empty =
    !categorieLibelle &&
    !natureLibelle &&
    !langue &&
    (motsCles?.length ?? 0) === 0
  if (empty) return null

  return (
    <div className="flex flex-wrap items-center gap-1">
      {categorieLibelle && (
        <TaxonBadge label={categorieLibelle} axe="CATEGORIE" size="xs" />
      )}
      {natureLibelle && (
        <TaxonBadge label={natureLibelle} axe="NATURE" size="xs" />
      )}
      {langue && (
        <span
          className="text-[10px] px-1.5 rounded-full whitespace-nowrap inline-flex items-center gap-1"
          style={{
            color: "var(--muted-foreground)",
            border: "1px solid var(--border)",
            fontFamily: "var(--font-mono)",
          }}
        >
          {langue.toUpperCase()}
        </span>
      )}
      {mots.map((m) => (
        <span
          key={m}
          className="text-[10px] px-1.5 rounded-full truncate max-w-[80px]"
          style={{
            color: "var(--foreground)",
            background: "var(--secondary)",
            border: "1px solid var(--border)",
          }}
          title={m}
        >
          #{m}
        </span>
      ))}
      {extraMots > 0 && (
        <span className="text-[10px]" style={muted}>
          +{extraMots}
        </span>
      )}
    </div>
  )
}
