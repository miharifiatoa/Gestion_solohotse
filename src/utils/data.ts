import type { Row } from "../services/referenceService"

// Premier champ non vide parmi plusieurs noms possibles
export function pick(r: Row | null | undefined, ...keys: string[]): any {
  if (!r) return undefined
  for (const k of keys) if (r[k] != null && r[k] !== "") return r[k]
  return undefined
}

export function fmtDate(v: unknown): string {
  if (!v) return "—"
  const d = new Date(String(v))
  return isNaN(d.getTime())
    ? String(v)
    : d.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
}

// Statut et avancement déduits des dates du programme
export function periodStatus(
  debut?: unknown,
  fin?: unknown,
): { label: string; progress: number | null } {
  const d = debut ? new Date(String(debut)).getTime() : NaN
  const f = fin ? new Date(String(fin)).getTime() : NaN
  if (isNaN(d) || isNaN(f) || f <= d) return { label: "—", progress: null }
  const now = Date.now()
  if (now < d) return { label: "Planifié", progress: 0 }
  if (now > f) return { label: "Terminé", progress: 100 }
  return {
    label: "En cours",
    progress: Math.round(((now - d) / (f - d)) * 100),
  }
}

// Export CSV (séparateur ; et BOM pour une ouverture correcte dans Excel)
export function exportCsv(rows: string[][], filename: string) {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
  const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(";")).join("\n")
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  )
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
