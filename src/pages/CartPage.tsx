import { useEffect, useState } from "react"
import { useApp } from "../context/AppContext"
import { tarifApi, type Licence } from "../services/commerceService"
import { fmtMoney } from "../services/deviseService"
import { STATUT_COMMANDE } from "../config/payment"
import { setQueryParam } from "../utils/nav"

/* ───────────── Fallback licences (si l'API échoue) ───────────── */
const FALLBACK_LICENCES: Licence[] = [
  {
    code: "WEB",
    libelle: "Web",
    coefficient: 1,
    variante: "WEB",
    exclusive: false,
    actif: true,
  },
  {
    code: "PRESSE",
    libelle: "Presse",
    coefficient: 1.5,
    variante: "WEB",
    exclusive: false,
    actif: true,
  },
  {
    code: "IMPRESSION",
    libelle: "Impression",
    coefficient: 2,
    variante: "WEB",
    exclusive: false,
    actif: true,
  },
  {
    code: "COMMERCIAL",
    libelle: "Commercial",
    coefficient: 3,
    variante: "WEB",
    exclusive: false,
    actif: true,
  },
  {
    code: "EXCLUSIVE",
    libelle: "Exclusive",
    coefficient: 5,
    variante: "WEB",
    exclusive: true,
    actif: true,
  },
]

const money = (n: number, devise: string | null | undefined) =>
  fmtMoney(n, devise ?? "USD")
const BTN =
  "font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 transition rounded-md"
const GHOST =
  "border border-border text-muted-foreground hover:text-foreground hover:border-primary/60 transition rounded-md"

export default function CartPage() {
  const {
    cart,
    removeFromCart,
    clearCart,
    changeLicence,
    refreshCart,
    cartTotal,
    cartDevise,
    cartBusy,
    cartError,
    commandes,
    refreshCommandes,
    user,
    setPage,
    magazineCart,
    removeMagazineFromCart,
    openAuth,
  } = useApp()

  const [licences, setLicences] = useState<Licence[]>([])

  useEffect(() => {
    tarifApi
      .licences()
      .then((l) => setLicences(l.filter((x) => x.actif)))
      .catch(() => setLicences(FALLBACK_LICENCES))
    if (user) {
      refreshCart()
      refreshCommandes()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  const blocked = cart.some((i) => i.erreur)
  const magTotal = magazineCart.reduce((s, m) => s + m.price, 0)
  const enAttente = commandes.filter((c) => c.statut === "EN_ATTENTE_PAIEMENT")

  /** Le paiement se fait dans CheckoutPage : la commande est creee a l'etape de paiement, pas ici. */
  const allerAuPaiement = () => {
    setQueryParam("commande", null) // evite de reprendre une ancienne commande
    setPage("checkout")
  }

  const reprendre = (idCommande: number) => {
    setQueryParam("commande", String(idCommande), "push")
    setPage("checkout")
  }

  const empty = cart.length === 0 && magazineCart.length === 0
  const devise = cartDevise ?? "USD"

  return (
    <div className="max-w-5xl mx-auto px-6 md:px-10 py-10">
      <h1 className="font-serif text-3xl mb-1">Panier</h1>
      <p className="text-sm text-muted-foreground mb-8">
        {cart.length} média{cart.length !== 1 ? "s" : ""}
        {magazineCart.length > 0 &&
          ` · ${magazineCart.length} magazine${
            magazineCart.length > 1 ? "s" : ""
          }`}
      </p>

      {cartError && (
        <div className="p-3 rounded-md text-sm mb-4 bg-red-500/10 text-red-400">
          {cartError}
        </div>
      )}

      {user && enAttente.length > 0 && (
        <div className="rounded-lg border border-primary/40 bg-primary/5 p-4 mb-6 flex flex-wrap items-center gap-3">
          <p className="text-sm flex-1 min-w-[220px]">
            {enAttente.length === 1 ? (
              <>
                Vous avez une commande en attente de paiement :{" "}
                <span className="font-mono">{enAttente[0].reference}</span>.
              </>
            ) : (
              <>
                Vous avez {enAttente.length} commandes en attente de paiement.
              </>
            )}
          </p>
          {enAttente.length === 1 && (
            <button
              onClick={() => reprendre(enAttente[0].idCommande)}
              className={`px-4 py-2 text-sm ${BTN}`}
            >
              Reprendre le paiement
            </button>
          )}
        </div>
      )}

      {empty ? (
        <div className="rounded-lg border border-border bg-card p-10 text-center">
          <p className="text-muted-foreground mb-4">Votre panier est vide.</p>
          <button
            onClick={() => setPage("catalog")}
            className={`px-5 py-2 text-sm ${BTN}`}
          >
            Parcourir le catalogue
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[1fr_320px] gap-8 items-start">
          <div className="space-y-3">
            {cart.map((item) => (
              <div
                key={item.photo.id}
                className={`rounded-lg border bg-card p-4 flex flex-wrap items-center gap-4 ${
                  item.erreur ? "border-red-500/50" : "border-border"
                }`}
              >
                <div className="flex-1 min-w-[180px]">
                  <p className="font-medium truncate">{item.photo.title}</p>
                  <p className="text-xs text-muted-foreground font-mono">
                    #{item.photo.id}
                  </p>
                  {item.erreur && (
                    <p className="text-xs text-red-400 mt-1">{item.erreur}</p>
                  )}
                </div>

                <select
                  value={item.licence}
                  disabled={cartBusy || licences.length === 0}
                  onChange={(e) => changeLicence(item.photo.id, e.target.value)}
                  aria-label="Licence"
                  className="px-2 py-1.5 rounded-md text-xs bg-secondary border border-border outline-none focus:border-primary"
                >
                  {(licences.length
                    ? licences
                    : [{ code: item.licence, libelle: item.licence } as Licence]
                  ).map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.libelle}
                    </option>
                  ))}
                </select>

                <p className="font-mono text-primary w-24 text-right">
                  {item.photo.price > 0
                    ? money(
                        item.photo.price * item.quantity,
                        item.devise ?? devise,
                      )
                    : "—"}
                </p>
                <button
                  disabled={cartBusy}
                  onClick={() => removeFromCart(item.photo.id)}
                  aria-label="Retirer"
                  className={`w-8 h-8 text-sm ${GHOST}`}
                >
                  ✕
                </button>
              </div>
            ))}

            {magazineCart.map((m) => (
              <div
                key={m.id}
                className="rounded-lg border border-border bg-card p-4 flex items-center gap-4"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{m.title}</p>
                  <p className="text-xs text-muted-foreground">{m.issue}</p>
                </div>
                <p className="font-mono text-primary">
                  {money(m.price, "USD")}
                </p>
                <button
                  onClick={() => removeMagazineFromCart(m.id)}
                  aria-label="Retirer"
                  className={`w-8 h-8 text-sm ${GHOST}`}
                >
                  ✕
                </button>
              </div>
            ))}

            {cart.length > 0 && (
              <button
                disabled={cartBusy}
                onClick={clearCart}
                className="text-xs text-muted-foreground hover:text-foreground underline"
              >
                Vider les médias du panier
              </button>
            )}
          </div>

          <aside className="rounded-lg border border-border bg-card p-5 lg:sticky lg:top-6">
            <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-muted-foreground mb-4">
              Récapitulatif
            </p>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-muted-foreground">Médias</span>
              <span className="font-mono">{money(cartTotal, devise)}</span>
            </div>
            {magazineCart.length > 0 && (
              <>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-muted-foreground">Magazines</span>
                  <span className="font-mono">{money(magTotal, "USD")}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  Le paiement en ligne des magazines n'est pas encore disponible
                  : ils ne sont pas inclus dans la commande.
                </p>
              </>
            )}
            <div className="flex justify-between text-lg mt-4 pt-4 border-t border-border">
              <span className="font-serif">Total médias</span>
              <span className="font-mono text-primary">
                {money(cartTotal, devise)}
              </span>
            </div>

            {blocked && (
              <p className="text-xs mt-3 text-red-400">
                Retirez les médias indisponibles avant de payer.
              </p>
            )}

            {user ? (
              <button
                disabled={cartBusy || cart.length === 0 || blocked}
                onClick={allerAuPaiement}
                className={`w-full mt-5 py-2.5 text-sm ${BTN}`}
              >
                Passer au paiement
              </button>
            ) : (
              <button
                onClick={() => openAuth?.()}
                className={`w-full mt-5 py-2.5 text-sm ${BTN}`}
              >
                S'identifier pour payer
              </button>
            )}
          </aside>
        </div>
      )}

      {user && commandes.length > 0 && (
        <section className="mt-14">
          <h2 className="font-serif text-2xl mb-4">Mes commandes</h2>
          <div className="rounded-lg border border-border overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary">
                <tr>
                  {["Référence", "Statut", "Montant", "Date", ""].map((h) => (
                    <th
                      key={h}
                      className="text-left px-4 py-2 text-xs font-medium text-muted-foreground"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {commandes.map((c) => {
                  const s = STATUT_COMMANDE[c.statut]
                  return (
                    <tr key={c.idCommande} className="border-t border-border">
                      <td className="px-4 py-2 font-mono">{c.reference}</td>
                      <td className="px-4 py-2">
                        <span
                          className={`text-xs px-2 py-0.5 rounded font-mono ${
                            c.statut === "PAYEE"
                              ? "bg-primary/15 text-primary"
                              : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          {s?.label ?? c.statut}
                        </span>
                      </td>
                      <td className="px-4 py-2 font-mono">
                        {money(c.montantTotal, c.devise)}
                      </td>
                      <td className="px-4 py-2 text-xs text-muted-foreground">
                        {new Date(c.creeLe).toLocaleString("fr-FR")}
                      </td>
                      <td className="px-4 py-2 text-right">
                        {c.statut === "EN_ATTENTE_PAIEMENT" && (
                          <button
                            onClick={() => reprendre(c.idCommande)}
                            className={`px-3 py-1.5 text-xs ${BTN}`}
                          >
                            Reprendre le paiement
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
