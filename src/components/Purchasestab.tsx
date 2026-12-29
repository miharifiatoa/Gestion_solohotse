import { useEffect, useMemo, useState } from "react"
import { useApp } from "../context/AppContext"
import { useToast } from "./Toast"
import { getErrorMessage } from "../services/api"
import { resolveMediaSrc } from "../services/mediaService"
import type { CommandeDto, CommandeStatut } from "../services/commerceService"
import { useLicences } from "../hooks/useStorefront"
import { EmptyState, Pill, card, type Tone } from "./adminUi"
import { Icon, ghostBtn, muted, primaryBtn } from "./mediatheque/ui"

const TONE: Record<CommandeStatut, Tone> = {
  EN_ATTENTE_PAIEMENT: "warning",
  PAYEE: "success",
  ANNULEE: "danger",
  REMBOURSEE: "muted",
}
const LABEL: Record<CommandeStatut, string> = {
  EN_ATTENTE_PAIEMENT: "En attente de paiement",
  PAYEE: "Payée",
  ANNULEE: "Annulée",
  REMBOURSEE: "Remboursée",
}

const fmtDate = (iso?: string | null) => {
  if (!iso) return "—"
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
}
const fmtMoney = (n: number, devise: string) =>
  `${Number(n).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${devise}`

/** Onglet « Mes achats » : commandes serveur, licence achetée, téléchargement de la variante prévue par la licence. */
export default function PurchasesTab() {
  const { commandes, refreshCommandes } = useApp()
  const { toast } = useToast()
  const { licences } = useLicences()
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    await refreshCommandes()
    setLoading(false)
  }
  useEffect(() => {
    load() /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [])

  const sorted = useMemo(
    () =>
      [...commandes].sort((a, b) =>
        (b.creeLe ?? "").localeCompare(a.creeLe ?? ""),
      ),
    [commandes],
  )
  const paidCount = commandes
    .filter((c) => c.statut === "PAYEE")
    .reduce((n, c) => n + (c.lignes?.length ?? 0), 0)

  const licenceLabel = (code?: string | null) =>
    licences.find((l) => l.code === code)?.libelle ?? code ?? "—"

  const download = async (
    c: CommandeDto,
    idLigne: number,
    idMedia: number,
    code?: string | null,
  ) => {
    const key = `${c.idCommande}-${idLigne}`
    setBusyKey(key)
    try {
      const variante = licences.find((l) => l.code === code)?.variante ?? "WEB"
      const url = await resolveMediaSrc(idMedia, variante as any)
      const a = document.createElement("a")
      a.href = url
      a.target = "_blank"
      a.rel = "noopener"
      a.download = ""
      document.body.appendChild(a)
      a.click()
      a.remove()
    } catch (e) {
      toast(getErrorMessage(e) || "Téléchargement impossible.", "error")
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
          Mes achats{" "}
          <span
            style={{
              ...muted,
              fontFamily: "var(--font-mono)",
              fontSize: "1rem",
            }}
          >
            ({paidCount})
          </span>
        </h2>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded px-3 py-2 text-xs disabled:opacity-50"
          style={ghostBtn}
        >
          <Icon name="refresh" size={13} /> Actualiser
        </button>
      </div>

      {loading && sorted.length === 0 ? (
        <EmptyState icon="cart">Chargement…</EmptyState>
      ) : sorted.length === 0 ? (
        <EmptyState icon="cart">Aucune commande pour le moment.</EmptyState>
      ) : (
        <div className="space-y-4">
          {sorted.map((c) => (
            <section key={c.idCommande} className="rounded-lg p-4" style={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p
                    className="text-sm"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {c.reference}
                  </p>
                  <p className="text-xs" style={muted}>
                    {fmtDate(c.creeLe)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Pill tone={TONE[c.statut] ?? "muted"}>
                    {LABEL[c.statut] ?? c.statut}
                  </Pill>
                  <span
                    className="text-sm"
                    style={{
                      fontFamily: "var(--font-mono)",
                      color: "var(--primary)",
                    }}
                  >
                    {fmtMoney(c.montantTotal, c.devise)}
                  </span>
                </div>
              </div>

              {c.statut === "EN_ATTENTE_PAIEMENT" && (
                <p className="mt-3 text-xs" style={{ color: "#fbbf24" }}>
                  Paiement en attente. Communiquez la référence{" "}
                  <strong>{c.reference}</strong> pour confirmer votre commande ;
                  les fichiers seront disponibles ensuite.
                </p>
              )}

              <ul
                className="mt-3 divide-y"
                style={{ borderColor: "var(--border)" }}
              >
                {(c.lignes ?? []).map((l) => {
                  const key = `${c.idCommande}-${l.idLigne}`
                  const variante = licences.find((x) => x.code === l.licence)
                    ?.variante
                  return (
                    <li
                      key={l.idLigne}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm">
                          {l.titreSnapshot ?? `Média #${l.idMedia}`}
                        </p>
                        <p className="text-xs" style={muted}>
                          Licence {licenceLabel(l.licence)}
                          {variante ? ` · fichier ${variante}` : ""} ·{" "}
                          {fmtMoney(l.prixUnitaire, c.devise)}
                        </p>
                      </div>
                      {c.statut === "PAYEE" && (
                        <button
                          onClick={() =>
                            download(c, l.idLigne, l.idMedia, l.licence)
                          }
                          disabled={busyKey === key}
                          className="rounded px-3 py-1.5 text-xs transition hover:brightness-110 disabled:opacity-50"
                          style={primaryBtn}
                        >
                          {busyKey === key ? "…" : "Télécharger"}
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
