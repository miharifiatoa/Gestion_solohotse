import { useEffect, useMemo, useState } from "react"
import { useApp } from "../../context/AppContext"
import { getErrorMessage } from "../../services/api"
import { fmtMoney } from "../../services/deviseService"
import { useAcces } from "../../hooks/useAcces"
import { fmtDate } from "../../utils/formatters"
import { useToast } from "../Toast"
import { muted, primaryBtn } from "../mediatheque/ui"
import { card } from "../adminUi"
import { RefreshButton } from "./RefreshButton"
import { StatutBadge, fieldGlass, mono, rowBorder, thGlass } from "./shared"

/* ═══════════════════════════════════════════════════════════════════
   COMMANDES — Liste + confirmation paiement
   ═══════════════════════════════════════════════════════════════════ */

export function CommandesTab() {
  const { toast } = useToast()
  const {
    commandes,
    refreshCommandes,
    confirmerPaiement,
    hasPermission,
    user,
  } = useApp()
  const canPay = !user?.permissions || hasPermission("PAIEMENT_WRITE")
  const [loading, setLoading] = useState(true)
  const [refs, setRefs] = useState<Record<number, string>>({})
  const [manual, setManual] = useState({ id: "", reference: "" })
  const [busy, setBusy] = useState<number | "manual" | null>(null)

  const { acces } = useAcces()
  const visibleCommandes = useMemo(() => {
    if (!acces || acces.global) return commandes
    return commandes.filter((c) =>
      c.lignes?.some((l) =>
        acces.programmes.includes((l as any).programmeId ?? 0),
      ),
    )
  }, [commandes, acces])

  const reload = async () => {
    setLoading(true)
    await refreshCommandes()
    setLoading(false)
  }
  useEffect(() => {
    reload()
  }, [])

  const pay = async (id: number, reference: string, key: number | "manual") => {
    if (!reference.trim()) {
      toast("Référence de paiement requise", "error")
      return
    }
    setBusy(key)
    try {
      const c = await confirmerPaiement(id, reference.trim())
      toast(`Commande ${c.reference} : ${c.statut}`, "success")
      if (key === "manual") setManual({ id: "", reference: "" })
    } catch (e) {
      toast(getErrorMessage(e) || "Paiement refusé", "error")
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
            Mes commandes
          </h2>
          <RefreshButton onClick={reload} />
        </div>
        <div className="rounded-lg overflow-hidden" style={card}>
          <table className="w-full text-sm">
            <thead>
              <tr style={thGlass}>
                {["Référence", "Statut", "Montant", "Date", "Paiement"].map(
                  (h) => (
                    <th
                      key={h}
                      className="text-left px-4 py-2 text-xs font-medium"
                      style={muted}
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center"
                    style={muted}
                  >
                    Chargement…
                  </td>
                </tr>
              ) : commandes.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center"
                    style={muted}
                  >
                    Aucune commande.
                  </td>
                </tr>
              ) : (
                commandes.map((c, i) => (
                  <tr
                    key={c.idCommande}
                    style={{ borderTop: i > 0 ? rowBorder : undefined }}
                  >
                    <td className="px-4 py-2">
                      <span style={mono}>{c.reference}</span>
                      <span className="block text-xs" style={muted}>
                        #{c.idCommande}
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      <StatutBadge statut={c.statut} />
                    </td>
                    <td className="px-4 py-2" style={mono}>
                      {fmtMoney(c.montantTotal, c.devise)}
                    </td>
                    <td className="px-4 py-2 text-xs" style={muted}>
                      {fmtDate(c.creeLe)}
                    </td>
                    <td className="px-4 py-2">
                      {c.statut === "EN_ATTENTE_PAIEMENT" && canPay ? (
                        <div className="flex gap-1">
                          <input
                            placeholder="Réf. paiement"
                            value={refs[c.idCommande] ?? ""}
                            onChange={(e) =>
                              setRefs({
                                ...refs,
                                [c.idCommande]: e.target.value,
                              })
                            }
                            className="w-36 px-2 py-1 rounded text-xs outline-none"
                            style={fieldGlass}
                          />
                          <button
                            disabled={busy === c.idCommande}
                            onClick={() =>
                              pay(
                                c.idCommande,
                                refs[c.idCommande] ?? "",
                                c.idCommande,
                              )
                            }
                            className="text-xs px-2 py-1 rounded disabled:opacity-40"
                            style={primaryBtn}
                          >
                            Confirmer
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs" style={muted}>
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {canPay && (
        <section className="p-4 rounded-lg" style={card}>
          <h3 className="text-sm font-medium mb-1">
            Confirmer le paiement d'une commande client
          </h3>
          <p className="text-xs mb-3" style={muted}>
            Le backend ne liste que vos propres commandes : saisissez le numéro
            de la commande (visible chez le client) et la référence du paiement
            reçu.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="number"
              placeholder="N° commande"
              value={manual.id}
              onChange={(e) => setManual({ ...manual, id: e.target.value })}
              className="w-36 px-3 py-2 rounded text-sm outline-none"
              style={fieldGlass}
            />
            <input
              placeholder="Référence de paiement"
              value={manual.reference}
              onChange={(e) =>
                setManual({ ...manual, reference: e.target.value })
              }
              className="flex-1 min-w-[200px] px-3 py-2 rounded text-sm outline-none"
              style={fieldGlass}
            />
            <button
              disabled={busy === "manual" || !manual.id}
              onClick={() => pay(Number(manual.id), manual.reference, "manual")}
              className="px-4 py-2 rounded text-sm disabled:opacity-40"
              style={primaryBtn}
            >
              Confirmer le paiement
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

