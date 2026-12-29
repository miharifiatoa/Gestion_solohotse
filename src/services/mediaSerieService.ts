import api from "./api"

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

/* ═══════════════════════════ Types ═══════════════════════════ */

export type Saison = "PLUIES" | "SECHE"

export interface MediaSerieDto {
  idSerie: number
  titre: string
  description?: string | null
  latitude?: number | null
  longitude?: number | null
  rayonM: number
  azimutDeg?: number | null
  idLocalisation?: number | null
  idProgramme?: number | null
  autoRattachement: boolean
  idMediaReference?: number | null
  creePar?: string | null
  creeLe: string
  nbItems: number
  debut?: string | null
  fin?: string | null
}

export interface MediaSerieWriteRequest {
  titre: string
  description?: string
  latitude?: number | null
  longitude?: number | null
  rayonM?: number
  azimutDeg?: number | null
  idLocalisation?: number | null
  idProgramme?: number | null
  autoRattachement?: boolean
  idMediaReference?: number | null
}

export interface MediaSerieItemDto {
  idItem: number
  idSerie: number
  idMedia: number
  mediaTitre: string | null
  mediaCleObjet: string | null
  datePrise: string
  annee: number
  saison: Saison
  saisonLibelle: string
  commentaire: string | null
  estReference: boolean
  origine: "AUTO" | "MANUEL"
  creeLe: string
}

export interface MediaSerieItemWriteRequest {
  idMedia: number
  datePrise?: string | null
  commentaire?: string
  estReference?: boolean
}

/* ═══════════════════════════ API ═══════════════════════════ */

export const mediaSerieService = {
  /** Toutes les séries (avec stats nbItems / debut / fin). */
  list: () => data(api.get<MediaSerieDto[]>("/api/media-series")),

  get: (id: number) => data(api.get<MediaSerieDto>(`/api/media-series/${id}`)),

  create: (req: MediaSerieWriteRequest) =>
    data(api.post<MediaSerieDto>("/api/media-series", req)),

  update: (id: number, req: MediaSerieWriteRequest) =>
    data(api.put<MediaSerieDto>(`/api/media-series/${id}`, req)),

  remove: (id: number) =>
    api.delete(`/api/media-series/${id}`).then(() => undefined),

  /** Items triés par date de prise (timeline). */
  items: (idSerie: number) =>
    data(api.get<MediaSerieItemDto[]>(`/api/media-series/${idSerie}/items`)),

  addItem: (idSerie: number, req: MediaSerieItemWriteRequest) =>
    data(
      api.post<MediaSerieItemDto>(`/api/media-series/${idSerie}/items`, req),
    ),

  removeItem: (idSerie: number, idMedia: number) =>
    api
      .delete(`/api/media-series/${idSerie}/items/${idMedia}`)
      .then(() => undefined),

  ofMedia: (idMedia: number) =>
    data(api.get<MediaSerieItemDto[]>(`/api/media/${idMedia}/series`)),
  /**
   * Crée une série à partir d'un média existant.
   * Le GPS est extrait automatiquement du média si non fourni.
   */
  createFromMedia: (
    idMedia: number,
    req: Partial<MediaSerieWriteRequest> = {},
  ) =>
    data(
      api.post<MediaSerieDto>(`/api/media-series/from-media/${idMedia}`, req),
    ),
}
