import type { CSSProperties } from "react"
import { ErrorBanner, Pill, type Tone } from "../adminUi"
import { inputStyle } from "../mediatheque/ui"

/**
 * Styles « glass » et petits composants partagés des onglets admin
 * (extraits d'AdminCommerceTabs au lot 4, inchangés).
 */

/* ═══════════════════════════════════════════════════════════════════
   Styles locaux — transparence 60 % (glassmorphism)
   ═══════════════════════════════════════════════════════════════════ */

export const thGlass: CSSProperties = {
  background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
  backdropFilter: "blur(8px)",
  WebkitBackdropFilter: "blur(8px)",
}

export const panelGlass: CSSProperties = {
  background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
  backdropFilter: "blur(8px)",
  WebkitBackdropFilter: "blur(8px)",
  border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
}

export const fieldGlass: CSSProperties = {
  ...inputStyle,
  background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
  backdropFilter: "blur(6px)",
  WebkitBackdropFilter: "blur(6px)",
  border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
}

export const rowBorder = "1px solid color-mix(in srgb, var(--border) 60%, transparent)"

export const mono = { fontFamily: "var(--font-mono)" } as const

export function ErrBox({ msg }: { msg: string | null }) {
  if (!msg) return null
  return <ErrorBanner>{msg}</ErrorBanner>
}

export function StatutBadge({ statut }: { statut: string }) {
  const ok = statut === "PAYEE"
  const bad = statut === "ANNULEE" || statut === "REMBOURSEE"
  const tone: Tone = ok ? "success" : bad ? "danger" : "muted"
  return <Pill tone={tone}>{statut}</Pill>
}
