import { STATUT_COMMANDE } from "../../config/payment"
import { fmtMoney } from "../../services/deviseService"
import type { CommandeDto } from "../../services/commerceService"
import type { PaiementInitDto } from "../../services/paiementService"
import { Pill } from "../adminUi"
import { card, mono, muted, outlineBtn, primaryBtn } from "./styles"

interface Props {
  commande: CommandeDto
  init: PaiementInitDto | null
  timedOut: boolean
  onVerify: () => void
  onCatalog: () => void
  onProfile: () => void
}

export function PaymentStatus({
  commande,
  init,
  timedOut,
  onVerify,
  onCatalog,
  onProfile,
}: Props) {
  const payee = commande.statut === "PAYEE"
  const fin = commande.statut === "ANNULEE" || commande.statut === "REMBOURSEE"
  const attente = !payee && !fin
  const meta = STATUT_COMMANDE[commande.statut]

  return (
    <div
      className="max-w-lg mx-auto px-6 py-16 text-center space-y-5"
      aria-live="polite"
    >
      <h1 className="text-3xl" style={{ fontFamily: "var(--font-serif)" }}>
        {payee
          ? "Paiement confirmé"
          : fin
            ? "Commande terminée"
            : "En attente de paiement"}
      </h1>

      <p
        className="text-xs px-3 py-2 rounded inline-flex items-center gap-2"
        style={{ ...card, ...mono, ...muted }}
      >
        {commande.reference} ·{" "}
        {fmtMoney(commande.montantTotal, commande.devise)}
        <Pill tone={meta.tone}>{meta.label}</Pill>
      </p>

      {attente && (
        <p className="text-sm" style={muted}>
          {timedOut
            ? "Nous n'avons pas encore reçu de confirmation. Vous pouvez quitter cette page : la commande reste dans « Mes commandes »."
            : "Cette page se met à jour automatiquement dès réception du paiement."}
        </p>
      )}

      <div className="flex flex-wrap gap-3 justify-center">
        {payee && (
          <button
            onClick={onProfile}
            className="px-5 py-2.5 rounded text-sm font-medium"
            style={primaryBtn}
          >
            Mes téléchargements
          </button>
        )}
        {attente && (
          <button
            onClick={onVerify}
            className="px-5 py-2.5 rounded text-sm"
            style={outlineBtn}
          >
            Vérifier maintenant
          </button>
        )}
        <button
          onClick={onCatalog}
          className="px-5 py-2.5 rounded text-sm"
          style={outlineBtn}
        >
          Retour au catalogue
        </button>
      </div>
    </div>
  )
}
