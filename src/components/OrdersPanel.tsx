import { useEffect } from "react"
import { useApp } from "../context/AppContext"
import { STATUT_COMMANDE } from "../config/payment"
import { fmtMoney } from "../services/deviseService"
import { fmtDate } from "../utils/formatters"
import { setQueryParam } from "../utils/nav"
import { Pill } from "./adminUi"
import { card, mono, muted, primaryBtn } from "./checkout/styles"

export function OrdersPanel() {
  const { commandes, refreshCommandes, setPage } = useApp()

  useEffect(() => {
    refreshCommandes().catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const reprendre = (id: number) => {
    setQueryParam("commande", String(id), "push")
    setPage("checkout")
  }

  if (commandes.length === 0)
    return (
      <p className="text-sm" style={muted}>
        Aucune commande pour le moment.
      </p>
    )

  return (
    <ul className="space-y-2">
      {commandes.map((c) => {
        const s = STATUT_COMMANDE[c.statut]
        return (
          <li
            key={c.idCommande}
            className="flex flex-wrap items-center gap-3 p-3 rounded-lg"
            style={card}
          >
            <div className="flex-1 min-w-[160px]">
              <p className="text-sm" style={mono}>
                {c.reference}
              </p>
              <p className="text-xs" style={muted}>
                {fmtDate(c.creeLe)}
              </p>
            </div>
            <span className="text-sm tabular-nums" style={mono}>
              {fmtMoney(c.montantTotal, c.devise)}
            </span>
            <Pill tone={s.tone}>{s.label}</Pill>
            {c.statut === "EN_ATTENTE_PAIEMENT" && (
              <button
                onClick={() => reprendre(c.idCommande)}
                className="text-xs px-3 py-1.5 rounded"
                style={primaryBtn}
              >
                Reprendre le paiement
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
