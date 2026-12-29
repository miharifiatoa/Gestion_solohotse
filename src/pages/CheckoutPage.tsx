import { useEffect, useState } from "react"
import { useApp } from "../context/AppContext"
import { usePaiement } from "../hooks/usePaiement"
import { useSearchParam } from "../hooks/useSearchParam"
import type { FournisseurPaiement } from "../services/paiementService"
import { fmtMoney } from "../services/deviseService"
import { photoSrc } from "../utils/mediaHelpers"
import { setQueryParam } from "../utils/nav"
import { OrderLines, type OrderLine } from "../components/checkout/OrderLines"
import { ProviderPicker } from "../components/checkout/ProviderPicker"
import { PaymentStatus } from "../components/checkout/PaymentStatus"
import { GuestGate } from "../components/checkout/GuestGate"
import { StripeCardForm } from "../components/checkout/StripeCardForm"
import {
  card,
  danger,
  mono,
  muted,
  outlineBtn,
  primaryBtn,
} from "../components/checkout/styles"

type Step = "recap" | "paiement" | "carte" | "suivi"

export default function CheckoutPage() {
  const {
    cart,
    cartTotal,
    cartDevise,
    cartBusy,
    cartError,
    user,
    magazineCart,
    setPage,
    removeFromCart,
    passerCommande,
    refreshCommandes,
    openAuth,
  } = useApp()

  const pay = usePaiement({
    creerCommande: passerCommande,
    onSettled: () => {
      refreshCommandes().catch(() => {})
    },
  })

  const [step, setStep] = useState<Step>("recap")
  const [choix, setChoix] = useState<FournisseurPaiement | null>(null)

  const commandeParam = useSearchParam("commande")
  const paiementParam = useSearchParam("paiement")
  const ppParam = useSearchParam("pp")

  /* ═══════════════════════════════════════════════════════════════════
     Retour du fournisseur (PayPal) / « Reprendre le paiement »
     ═══════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    const idC = Number(commandeParam)
    const idP = Number(paiementParam)
    if (!idC || !user) return
    ;(async () => {
      // PayPal annulé : retour au choix du paiement
      if (ppParam === "annule") {
        setQueryParam("pp", null)
        setQueryParam("paiement", null)
        await pay.reprendre(idC)
        setStep("paiement")
        return
      }

      // PayPal OK : capture serveur à serveur, puis rafraîchit la commande.
      // On reste sur « suivi » : la capture vient d'avoir lieu et on attend
      // la confirmation.
      if (ppParam === "ok" && idP) {
        await pay.finaliser("capturer", idP, idC)
        setQueryParam("pp", null)
        setQueryParam("paiement", null)
        await pay.reprendre(idC)
        setStep("suivi")
        return
      }

      // Reprise simple : on affiche le choix du paiement si la commande
      // est encore en attente, sinon le suivi.
      const c2 = await pay.reprendre(idC)
      setStep(c2 && c2.statut === "EN_ATTENTE_PAIEMENT" ? "paiement" : "suivi")
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commandeParam, user])

  /* Un seul fournisseur actif : présélection */
  useEffect(() => {
    const actifs = (pay.fournisseurs ?? []).filter((f) => f.actif)
    if (actifs.length === 1) setChoix(actifs[0].code)
  }, [pay.fournisseurs])

  if (!user) return <GuestGate onLogin={() => openAuth?.()} />

  const c = pay.commande

  /* ═══════════════════════════════════════════════════════════════════
     Écran carte (Stripe.js) — quand on a un clientSecret
     ═══════════════════════════════════════════════════════════════════ */
  if (step === "carte" && pay.init?.clientSecret && c) {
    return (
      <StripeCardForm
        init={pay.init}
        total={fmtMoney(c.montantTotal, c.devise)}
        nom={user.name}
        email={user.email}
        onCancel={() => setStep("paiement")}
        onPaid={async () => {
          await pay.finaliser("verifier", pay.init!.idPaiement, c.idCommande)
          setStep("suivi")
        }}
      />
    )
  }

  /* ── Suivi ── */
  if (step === "suivi" && c) {
    return (
      <PaymentStatus
        commande={c}
        init={pay.init}
        timedOut={pay.timedOut}
        onVerify={pay.verifier}
        onCatalog={() => setPage("catalog")}
        onProfile={() => setPage("profile")}
      />
    )
  }

  /* ── Panier vide (sans commande déjà créée) ── */
  if (cart.length === 0 && !c) {
    return (
      <div className="max-w-md mx-auto px-6 py-20 text-center space-y-4">
        <p style={muted}>Votre panier est vide.</p>
        <button
          onClick={() => setPage("catalog")}
          className="px-5 py-2.5 rounded text-sm"
          style={outlineBtn}
        >
          Retour au catalogue
        </button>
      </div>
    )
  }

  /* Lignes : la commande serveur (si créée) fait foi, sinon le panier */
  const lines: OrderLine[] = c?.lignes?.length
    ? c.lignes.map((l) => ({
        key: String(l.idLigne),
        titre: l.titreSnapshot ?? `Média #${l.idMedia}`,
        licence: l.licence,
        prix: l.prixUnitaire,
        devise: c.devise,
      }))
    : cart.map((i) => ({
        key: `${i.photo.id}-${i.licence}`,
        titre: i.photo.title,
        image: photoSrc(i.photo.unsplashId),
        licence: i.licence,
        prix: i.prixUnitaire ?? i.photo.price,
        devise: i.devise ?? i.photo.devise ?? cartDevise,
        erreur: i.erreur,
        onRemove:
          step === "recap"
            ? () => {
                pay.reset()
                void removeFromCart(i.photo.id)
              }
            : undefined,
      }))

  const bloquees = cart.some((i) => i.erreur)
  const total = c?.montantTotal ?? cartTotal
  const devise = c?.devise ?? cartDevise

  /* ═══════════════════════════════════════════════════════════════════
     Paiement : carte → formulaire embarqué, PayPal → redirection
     ═══════════════════════════════════════════════════════════════════ */
  const go = async () => {
    if (!choix) return
    const r = await pay.payer(choix)
    if (r === "carte") setStep("carte")
  }

  return (
    <div className="max-w-4xl mx-auto px-6 md:px-10 py-10">
      <h1 className="text-3xl mb-1" style={{ fontFamily: "var(--font-serif)" }}>
        Paiement
      </h1>
      <p className="text-sm mb-8" style={muted}>
        Commande au nom de <b>{user.name}</b> · {user.email}
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        <div className="lg:col-span-3 space-y-4">
          <OrderLines lines={lines} />

          {magazineCart.length > 0 && (
            <p className="text-xs p-3 rounded" style={{ ...card, ...muted }}>
              {magazineCart.length} magazine(s) dans votre sélection : leur
              paiement en ligne n'est pas encore disponible et ils ne sont pas
              inclus dans ce total.
            </p>
          )}
          {cartError && (
            <p className="text-xs" style={{ color: danger }}>
              {cartError}
            </p>
          )}

          {step === "recap" ? (
            <button
              onClick={() => setStep("paiement")}
              disabled={cartBusy || bloquees || cart.length === 0}
              className="w-full py-3 rounded font-medium text-sm disabled:opacity-50"
              style={primaryBtn}
            >
              {bloquees
                ? "Retirez les médias indisponibles"
                : "Continuer vers le paiement"}
            </button>
          ) : (
            <div className="space-y-3 pt-2">
              <p className="text-sm font-medium">Moyen de paiement</p>
              <ProviderPicker
                fournisseurs={pay.fournisseurs}
                value={choix}
                onChange={setChoix}
                disabled={pay.busy}
              />
              {pay.err && (
                <p className="text-xs" style={{ color: danger }} role="alert">
                  {pay.err}
                </p>
              )}
              <div className="flex gap-3">
                <button
                  onClick={() => setStep("recap")}
                  disabled={pay.busy}
                  className="px-4 py-2.5 rounded text-sm"
                  style={outlineBtn}
                >
                  Retour
                </button>
                <button
                  onClick={go}
                  disabled={pay.busy || !choix}
                  className="flex-1 py-2.5 rounded font-medium text-sm disabled:opacity-50"
                  style={primaryBtn}
                >
                  {pay.busy ? "…" : `Payer ${fmtMoney(total, devise)}`}
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-2">
          <div className="p-5 rounded-lg" style={card}>
            <h2 className="font-medium mb-4">Résumé</h2>
            <div className="flex justify-between font-medium">
              <span>Total TTC</span>
              <span
                className="tabular-nums"
                style={{ ...mono, color: "var(--primary)", fontSize: "1.1rem" }}
              >
                {fmtMoney(total, devise)}
              </span>
            </div>
            <ul className="mt-4 text-xs space-y-1" style={muted}>
              <li>Téléchargement après confirmation du paiement</li>
              <li>Le prix par licence est figé à l'ajout au panier</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
