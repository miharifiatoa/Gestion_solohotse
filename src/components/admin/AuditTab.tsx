import { useEffect, useState } from "react"
import { getErrorMessage } from "../../services/api"
import { auditApi, type JournalAudit } from "../../services/commerceService"
import { fmtDate } from "../../utils/formatters"
import { muted } from "../mediatheque/ui"
import { Pagination, Pill, SearchInput, card } from "../adminUi"
import { RefreshButton } from "./RefreshButton"
import { ErrBox, mono, rowBorder, thGlass } from "./shared"

/* ═══════════════════════════════════════════════════════════════════
   AUDIT — Journal d'audit
   ═══════════════════════════════════════════════════════════════════ */

export function AuditTab() {
  const [rows, setRows] = useState<JournalAudit[]>([])
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [filter, setFilter] = useState("")
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const size = 25

  const load = async () => {
    setLoading(true)
    setErr(null)
    try {
      const res = await auditApi.list({ page, size })
      setRows(res.content ?? [])
      setTotal(res.totalElements ?? 0)
      setTotalPages(Math.max(1, res.totalPages ?? 1))
    } catch (e) {
      setErr(
        getErrorMessage(e) ||
          "Journal inaccessible (permission AUDIT_READ requise ?)",
      )
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    load()
  }, [page])

  const f = filter.trim().toLowerCase()
  const shown = f
    ? rows.filter((r) =>
        `${r.acteur} ${r.action} ${r.entite} ${r.idEntite} ${r.details}`
          .toLowerCase()
          .includes(f),
      )
    : rows

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <SearchInput
          value={filter}
          onChange={setFilter}
          placeholder="Filtrer cette page : acteur, action, entité…"
          className="w-80"
        />
        <RefreshButton onClick={load} />
      </div>
      {err && <ErrBox msg={err} />}
      <div className="rounded-lg overflow-hidden" style={card}>
        <table className="w-full text-sm">
          <thead>
            <tr style={thGlass}>
              {["Date", "Acteur", "Action", "Entité", "Détails"].map((h) => (
                <th
                  key={h}
                  className="text-left px-3 py-2 text-xs font-medium"
                  style={muted}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center" style={muted}>
                  Chargement…
                </td>
              </tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center" style={muted}>
                  Aucune entrée.
                </td>
              </tr>
            ) : (
              shown.map((r, i) => (
                <tr
                  key={r.idLog}
                  style={{ borderTop: i > 0 ? rowBorder : undefined }}
                >
                  <td
                    className="px-3 py-2 text-xs whitespace-nowrap"
                    style={muted}
                  >
                    {fmtDate(r.creeLe)}
                  </td>
                  <td className="px-3 py-2 text-xs">{r.acteur ?? "—"}</td>
                  <td className="px-3 py-2">
                    <Pill tone="primary">{r.action}</Pill>
                  </td>
                  <td className="px-3 py-2 text-xs" style={mono}>
                    {r.entite}
                    {r.idEntite != null ? ` #${r.idEntite}` : ""}
                  </td>
                  <td
                    className="px-3 py-2 text-xs max-w-md truncate"
                    style={muted}
                    title={r.details ?? ""}
                  >
                    {r.details ?? "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={page}
        totalPages={totalPages}
        total={total}
        unit="entrée"
        onPage={setPage}
      />
    </div>
  )
}

