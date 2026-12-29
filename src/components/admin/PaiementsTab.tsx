import { useEffect, useMemo, useState } from "react"
import { getErrorMessage } from "../../services/api"
import {
  paiementApi,
  type PaiementAdminDto,
} from "../../services/paiementService"
import { fmtMoney } from "../../services/deviseService"
import { fmtDate } from "../../utils/formatters"
import { useToast } from "../Toast"
import { EmptyState, ErrorBanner, Pill, card } from "../adminUi"
import { muted, primaryBtn } from "../mediatheque/ui"
import { RefreshButton } from "./RefreshButton"

/* ═══════════════════════════════════════════════════════════════════
   Styles
   ═══════════════════════════════════════════════════════════════════ */

const glass = {
  background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
  border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
} as const

/* ═══════════════════════════════════════════════════════════════════
   Filtres de statut
   ═══════════════════════════════════════════════════════════════════ */

type StatutFilter = "ANOMALIE" | "EN_ATTENTE" | "CONFIRME" | "ECHEC" | "REMBOURSE" | "TOUS"

const STATUTS: {
  value: StatutFilter
  label: string
  tone: "danger" | "warning" | "success" | "muted" | "primary"
}[] = [
  { value: "ANOMALIE", label: "Anomalies", tone: "danger" },
  { value: "EN_ATTENTE", label: "En attente", tone: "warning" },
  { value: "CONFIRME", label: "Confirmés", tone: "success" },
  { value: "ECHEC", label: "Échoués", tone: "muted" },
  { value: "REMBOURSE", label: "Remboursés", tone: "primary" },
  { value: "TOUS", label: "Tous", tone: "muted" },
]

const TONE_OF: Record<string, "danger" | "warning" | "success" | "muted" | "primary"> =
  {
    ANOMALIE: "danger",
    EN_ATTENTE: "warning",
    CONFIRME: "success",
    ECHEC: "muted",
    REMBOURSE: "primary",
  }

/* ═══════════════════════════════════════════════════════════════════
   Composant
   ═══════════════════════════════════════════════════════════════════ */

export function PaiementsTab() {
  const { toast } = useToast()

  const [rows, setRows] = useState<PaiementAdminDto[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState<number | "remb" | null>(null)
  const [statut, setStatut] = useState<StatutFilter>("ANOMALIE")

  /* ── Chargement ── */
  const load = async () => {
    setLoading(true)
    setErr(null)
    try {
      const params: any = { page: 0, size: 100 }
      if (statut !== "TOUS") params.statut = statut
      const r = await paiementApi.liste(params)
      setRows(r.content ?? [])
    } catch (e) {
      setErr(
        getErrorMessage(e) ||
          "Paiements inaccessibles (permission PAIEMENT_WRITE requise ?)",
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [statut])

  /* ── Actions ── */
  const verifier = async (p: PaiementAdminDto) => {
    setBusy(p.idPaiement)
    try {
      await paiementApi.verifier(p.idPaiement)
      toast(`Paiement #${p.idPaiement} vérifié`, "success")
      await load()
    } catch (e) {
      toast(getErrorMessage(e) || "Vérification impossible", "error")
    } finally {
      setBusy(null)
    }
  }

  const rembourser = async (p: PaiementAdminDto) => {
    if (
      !window.confirm(
        `Rembourser ${fmtMoney(p.montant, p.devise)} pour la commande ${p.referenceCommande} ?\n\n` +
          `La commande passera en REMBOURSEE et l'accès aux fichiers sera retiré.`,
      )
    )
      return

    setBusy("remb")
    try {
      await paiementApi.rembourser(p.idPaiement)
      toast(`Remboursement du paiement #${p.idPaiement} effectué`, "success")
      await load()
    } catch (e) {
      toast(getErrorMessage(e) || "Remboursement impossible", "error")
    } finally {
      setBusy(null)
    }
  }

  /* ── Statistiques rapides ── */
  const count = useMemo(() => rows.length, [rows])

  /* ═══════════════════════════════════════════════════════════════════
     Rendu
     ═══════════════════════════════════════════════════════════════════ */
  return (
    <div>
      {/* En-tête : titre + compteur + bouton actualiser */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
            Paiements
          </h2>
          <Pill tone="primary">{count}</Pill>
        </div>
        <RefreshButton onClick={load} />
      </div>

      {/* Sélecteur de statut */}
      <div className="flex flex-wrap gap-1.5 mb-4">
        {STATUTS.map((s) => {
          const active = statut === s.value
          return (
            <button
              key={s.value}
              onClick={() => setStatut(s.value)}
              aria-pressed={active}
              className="text-xs px-3 py-1.5 rounded-full transition-colors"
              style={
                active
                  ? primaryBtn
                  : {
                      background:
                        "color-mix(in srgb, var(--secondary) 60%, transparent)",
                      border:
                        "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
                      color: "var(--muted-foreground)",
                    }
              }
            >
              {s.label}
            </button>
          )
        })}
      </div>

      {err && <ErrorBanner>{err}</ErrorBanner>}

      {/* Contenu */}
      {loading ? (
        <EmptyState icon="cart">Chargement…</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState icon="cart">
          {statut === "ANOMALIE"
            ? "Aucune anomalie de paiement. 🎉"
            : `Aucun paiement avec le statut « ${STATUTS.find((s) => s.value === statut)?.label} ».`}
        </EmptyState>
      ) : (
        <div className="rounded-lg overflow-x-auto" style={card}>
          <table className="w-full text-sm">
            <thead>
              <tr style={glass}>
                {[
                  "Commande",
                  "Acheteur",
                  "Fournisseur",
                  "Montant",
                  "Date",
                  "Statut",
                  "Actions",
                ].map((h) => (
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
              {rows.map((p) => (
                <tr
                  key={p.idPaiement}
                  style={{
                    borderTop:
                      "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
                  }}
                >
                  <td
                    className="px-3 py-2 text-xs"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {p.referenceCommande ?? `#${p.idCommande}`}
                  </td>
                  <td className="px-3 py-2 text-xs">{p.acheteur ?? "—"}</td>
                  <td className="px-3 py-2">
                    <Pill tone="primary">{p.fournisseur}</Pill>
                  </td>
                  <td
                    className="px-3 py-2 tabular-nums"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {fmtMoney(p.montant, p.devise)}
                  </td>
                  <td className="px-3 py-2 text-xs" style={muted}>
                    {fmtDate(p.creeLe)}
                  </td>
                  <td className="px-3 py-2">
                    <Pill tone={TONE_OF[p.statut] ?? "muted"}>{p.statut}</Pill>
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {/* Vérifier : disponible pour EN_ATTENTE et ANOMALIE (re-tente un rapprochement) */}
                    {(p.statut === "EN_ATTENTE" || p.statut === "ANOMALIE") && (
                      <button
                        onClick={() => verifier(p)}
                        disabled={busy === p.idPaiement || busy === "remb"}
                        className="text-xs px-3 py-1 rounded disabled:opacity-50 mr-1"
                        style={primaryBtn}
                      >
                        {busy === p.idPaiement ? "…" : "Vérifier"}
                      </button>
                    )}

                    {/* Rembourser : disponible uniquement pour CONFIRME */}
                    {p.statut === "CONFIRME" && (
                      <button
                        onClick={() => rembourser(p)}
                        disabled={busy === "remb"}
                        className="text-xs px-3 py-1 rounded disabled:opacity-50"
                        style={{
                          border: "1px solid rgba(248,113,113,0.4)",
                          color: "#f87171",
                          background: "transparent",
                        }}
                      >
                        Rembourser
                      </button>
                    )}

                    {/* Aucune action pour ECHEC / REMBOURSE / autres */}
                    {p.statut !== "EN_ATTENTE" &&
                      p.statut !== "ANOMALIE" &&
                      p.statut !== "CONFIRME" && (
                        <span className="text-xs" style={muted}>
                          —
                        </span>
                      )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
