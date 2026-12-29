// services/mediaAdminService.ts
import api from "./api"
import {
  mediaApi,
  type Media,
  type MediaStatut,
  type MediaType,
  type MediaLien,
} from "./referenceService"

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

export interface MediaSearchParams {
  q?: string
  typeMedia?: MediaType
  statut?: MediaStatut
  page?: number
  size?: number
}

export interface MediaPatch {
  titre?: string
  description?: string
  credit?: string
  estPublic?: boolean
  contientPersonne?: boolean
  contientMineur?: boolean
  consentement?: boolean
}

export interface MediaTarifDto {
  idMedia: number
  prixBase: number
  devise: string
  enVente: boolean
}

export const mediaAdmin = {
  /** Liste paginée — réutilise le search existant */
  search: (p: MediaSearchParams) => mediaApi.search(p),

  /** ✅ Récupérer un média par son ID (nécessite GET /api/media/{id} côté backend) */
  get: (id: number) => mediaApi.get(id),

  /** Mettre à jour les métadonnées */
  update: (id: number, patch: MediaPatch) =>
    data(api.patch<Media>(`/api/media/${id}`, patch)),

  /** Changer le statut (publier / rejeter) — usage exceptionnel */
  changerStatut: (id: number, statut: MediaStatut) =>
    data(api.patch<Media>(`/api/media/${id}/statut`, { statut })),

  /** Valide un média en attente */
  valider: (id: number, commentaire?: string) =>
    api.post(`/api/media/${id}/valider`, { commentaire }).then(() => undefined),

  /** Rejette un média en attente */
  rejeter: (id: number, motif?: string) =>
    api.post(`/api/media/${id}/rejeter`, { motif }).then(() => undefined),

  /** ✅ NOUVEAU — Lire le tarif actuel d'un média */
  getTarif: (id: number) =>
    data(api.get<MediaTarifDto | null>(`/api/media/${id}/tarif`)).catch(
      () => null,
    ),

  /** Définir le prix (MediaTarif) */
  setPrix: (id: number, prixBase: number, devise = "EUR", enVente = true) =>
    data(
      api.put<MediaTarifDto>(`/api/media/${id}/tarif`, {
        prixBase,
        devise,
        enVente,
      }),
    ),

  /** Supprimer le prix spécifique */
  retablirTarif: (id: number) =>
    api.delete(`/api/media/${id}/tarif`).then(() => undefined),

  /** ✅ NOUVEAU — Force la re-résolution des prix pour tous les médias (admin) */
  resolvePrixAll: () =>
    data(api.post<{ medias: number }>(`/api/media/resolve-prix`)).then(
      (r) => r.medias,
    ),

  /** Suppression logique */
  remove: (id: number) => mediaApi.remove(id),

  /** Lier à une entité métier */
  lier: (id: number, lien: MediaLien) => mediaApi.lier(id, lien),
  liens: (id: number) => mediaApi.liens(id),

  /** URL signée de lecture */
  signedUrl: (id: number, variante: "WEB" | "MINIATURE" | "ORIGINAL" = "WEB") =>
    mediaApi.signedUrl(id, variante),

  // Récupérer les séries d'un média
  getSeriesForMedia: async (idMedia: number) => {
    const { data } = await api.get(`/api/media/${idMedia}/series`)
    return data
  },
}
