import api from "./api"

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

export type Row = Record<string, any>

export interface PageRes<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number?: number
  size?: number
}

/* ═══════════════════════════ Panier ═══════════════════════════ */
export interface PanierLigneDto {
  idLigne: number
  idMedia: number
  titre: string | null
  quantite: number
  prixUnitaire: number
  devise: string
  /** code de licence choisi (WEB, PRESSE, IMPRESSION, COMMERCIAL, EXCLUSIVE) */
  licence?: string | null
  /** non null si le média a été retiré de la vente depuis l'ajout */
  erreur?: string | null
}

export interface PanierDto {
  idPanier: number
  lignes: PanierLigneDto[]
  total: number
  devise: string | null
}

export const panierApi = {
  get: () => data(api.get<PanierDto>("/api/panier")),
  /** Le backend exige la licence (@NotBlank) : WEB par défaut */
  ajouter: (idMedia: number, licence = "WEB") =>
    data(api.post<PanierDto>("/api/panier/lignes", { idMedia, licence })),
  retirer: (idLigne: number) =>
    data(api.delete<PanierDto>(`/api/panier/lignes/${idLigne}`)),
  vider: () => api.delete("/api/panier").then(() => undefined),
}

/* ═══════════════════════════ Commandes ═══════════════════════════ */
export type CommandeStatut = "EN_ATTENTE_PAIEMENT" | "PAYEE" | "ANNULEE" | "REMBOURSEE"

export interface CommandeLigneDto {
  idLigne: number
  idMedia: number
  titreSnapshot: string | null
  quantite: number
  prixUnitaire: number
  licence?: string | null
}

export interface CommandeDto {
  idCommande: number
  reference: string
  statut: CommandeStatut
  montantTotal: number
  devise: string
  creeLe: string
  lignes?: CommandeLigneDto[]
  /** Informations sur le paiement associé (fournisseur + statut) */
  paiement?: { fournisseur: string; statut: string } | null
}

export const commandeApi = {
  passer: () => data(api.post<CommandeDto>("/api/commandes")),
  mesCommandes: () => data(api.get<CommandeDto[]>("/api/commandes")),
  /** Récupérer une commande par son ID */
  get: (idCommande: number) =>
    data(api.get<CommandeDto>(`/api/commandes/${idCommande}`)),
  /** Réservé aux acteurs ayant PAIEMENT_WRITE (ou ALL) */
  confirmerPaiement: (idCommande: number, reference: string) =>
    data(
      api.post<CommandeDto>(`/api/commandes/${idCommande}/paiement`, {
        reference,
      }),
    ),
}

/* ═══════════════════════════ Licences & tarifs ═══════════════════════════ */
export interface Licence {
  code: string
  libelle: string
  description?: string | null
  coefficient: number
  variante: string
  exclusive: boolean
  actif: boolean
}

export interface TarifBase {
  typeMedia: string
  prix: number
  devise: string
}

export interface TarifReq {
  prixBase: number
  devise?: string
  enVente?: boolean
}

export const tarifApi = {
  licences: () => data(api.get<Licence[]>("/api/licences")),
  prix: (idMedia: number, licence = "WEB") =>
    data(api.get<Row>(`/api/media/${idMedia}/prix`, { params: { licence } })),
  fixer: (idMedia: number, req: TarifReq) =>
    data(api.put<Row>(`/api/media/${idMedia}/tarif`, req)),
  historique: (idMedia: number) =>
    data(api.get<Row[]>(`/api/media/${idMedia}/tarif/historique`)),
  retablirTarif: (idMedia: number) =>
    api.delete(`/api/media/${idMedia}/tarif`).then(() => undefined),
  grille: () => data(api.get<TarifBase[]>("/api/tarifs-base")),
  fixerBase: (type: string, req: Pick<TarifReq, "prixBase" | "devise">) =>
    data(
      api.put<TarifBase>(`/api/tarifs-base/${encodeURIComponent(type)}`, req),
    ),
}

/* ═══════════════════════════ Audit ═══════════════════════════ */
export interface JournalAudit {
  idLog: number
  acteur: string | null
  action: string
  entite: string
  idEntite?: number | null
  details?: string | null
  creeLe: string
}

export const auditApi = {
  list: (params: { page?: number; size?: number } = {}) =>
    data(api.get<PageRes<JournalAudit>>("/api/audit", { params })),
}
