import api from "./api"

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

/* ═══════════════════════════ Types ═══════════════════════════ */

export type TaxonAxe = "CATEGORIE" | "NATURE"

export interface MediaTaxonDto {
  idTaxon: number
  axe: TaxonAxe
  code: string
  libelle: string
  description?: string | null
  idParent?: number | null
  ordre: number
  actif: boolean
}

export interface MediaTaxonWriteRequest {
  axe: TaxonAxe
  code: string
  libelle: string
  description?: string
  idParent?: number | null
  ordre?: number
  actif?: boolean
}

/* ═══════════════════════════ API ═══════════════════════════ */

export const mediaTaxonService = {
  /** Liste les taxons d'un axe (CATEGORIE ou NATURE). */
  list: (axe: TaxonAxe, actifSeulement = true) =>
    data(
      api.get<MediaTaxonDto[]>("/api/media-taxons", {
        params: { axe, actifSeulement },
      }),
    ),

  create: (req: MediaTaxonWriteRequest) =>
    data(api.post<MediaTaxonDto>("/api/media-taxons", req)),

  update: (id: number, req: MediaTaxonWriteRequest) =>
    data(api.put<MediaTaxonDto>(`/api/media-taxons/${id}`, req)),

  remove: (id: number) =>
    api.delete(`/api/media-taxons/${id}`).then(() => undefined),
}
