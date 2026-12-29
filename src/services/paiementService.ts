import api from "./api"
import type { CommandeStatut, PageRes } from "./commerceService"

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

export type FournisseurPaiement = "CARTE" | "PAYPAL"
export type PaiementStatut = "INITIE" | "EN_ATTENTE" | "CONFIRME" | "ECHEC" | "EXPIRE" | "REMBOURSE" | "ANOMALIE"

export interface FournisseurInfo {
  code: FournisseurPaiement
  libelle: string
  actif: boolean
}

export interface PaiementInitDto {
  idPaiement: number
  mode: "STRIPE" | "REDIRECT"
  clientSecret?: string | null
  publishableKey?: string | null
  stripeAccount?: string | null
  urlPaiement?: string | null
}

export interface PaiementStatutDto {
  statut: PaiementStatut
  commandeStatut: CommandeStatut
}

export interface PaiementAdminDto {
  idPaiement: number
  idCommande: number
  referenceCommande: string
  fournisseur: FournisseurPaiement
  statut: PaiementStatut
  montant: number
  devise: string
  acheteur?: string | null
  creeLe: string
}

export const paiementApi = {
  fournisseurs: () =>
    data(api.get<FournisseurInfo[]>("/api/paiements/fournisseurs")),
  initier: (
    idCommande: number,
    fournisseur: FournisseurPaiement,
    idempotencyKey: string,
  ) =>
    data(
      api.post<PaiementInitDto>(
        `/api/commandes/${idCommande}/paiements`,
        { fournisseur },
        { headers: { "Idempotency-Key": idempotencyKey } },
      ),
    ),
  verifier: (idPaiement: number) =>
    data(api.post<PaiementStatutDto>(`/api/paiements/${idPaiement}/verifier`)),
  capturer: (idPaiement: number) =>
    data(api.post<PaiementStatutDto>(`/api/paiements/${idPaiement}/capturer`)),
  rembourser: (idPaiement: number, raison?: string) =>
    api
      .post(`/api/paiements/${idPaiement}/rembourser`, null, {
        params: { raison },
      })
      .then(() => undefined),
  liste: (
    params: { statut?: PaiementStatut; page?: number; size?: number } = {},
  ) => data(api.get<PageRes<PaiementAdminDto>>("/api/paiements", { params })),
}
