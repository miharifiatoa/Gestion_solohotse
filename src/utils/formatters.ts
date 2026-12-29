export const fmtDate = (iso?: string | null) => {
  if (!iso) return "—"
  const d = new Date(iso)
  return isNaN(d.getTime()) ? String(iso) : d.toLocaleString("fr-FR")
}

export const fmtVal = (v: unknown) =>
  v == null ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v)
