import type { FournisseurPaiement } from "../services/paiementService"
import type { CommandeStatut } from "../services/commerceService"
import type { Tone } from "../components/adminUi"

/** Textes affichés au client. À ajuster selon ce que Payoneer et Wise acceptent réellement pour votre compte. */
export const PROVIDER_META: Record<FournisseurPaiement, {
  titre: string
  aide: string
}> = {
  CARTE: {
    titre: "Carte bancaire",
    aide: "Paiement sécurisé : vos données de carte ne passent jamais par notre serveur.",
  },
  PAYPAL: {
    titre: "PayPal",
    aide: "Vous serez redirigé vers PayPal puis ramené ici.",
  },
}

export const STATUT_COMMANDE: Record<CommandeStatut, {
  label: string
  tone: Tone
}> = {
  EN_ATTENTE_PAIEMENT: { label: "En attente de paiement", tone: "warning" },
  PAYEE: { label: "Payée", tone: "success" },
  ANNULEE: { label: "Annulée", tone: "muted" },
  REMBOURSEE: { label: "Remboursée", tone: "danger" },
}
