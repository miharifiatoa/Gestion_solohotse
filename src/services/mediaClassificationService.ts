import api from "./api"

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

/* ═══════════════════════════ Types ═══════════════════════════ */

export interface MediaClassificationDto {
  idMedia: number
  idCategorie: number | null
  categorieLibelle: string | null
  idNature: number | null
  natureLibelle: string | null
  langue: string | null
  motsCles: string[]
}

export interface MediaClassificationWriteRequest {
  idCategorie?: number | null
  idNature?: number | null
  langue?: string | null
  motsCles?: string[]
}

/**
 * Corps accepté par l'upsert : la forme d'écriture, plus les champs de
 * lecture (idMedia/libellés) que certains appelants historiques envoient
 * encore dans le payload — acceptés tels quels, sans changement runtime.
 */
export type MediaClassificationUpsertPayload =
  MediaClassificationWriteRequest &
    Partial<
      Pick<
        MediaClassificationDto,
        "idMedia" | "categorieLibelle" | "natureLibelle"
      >
    >

/* ═══════════════════════════ API ═══════════════════════════ */

export const mediaClassificationService = {
  /** Récupère la classification d'un média (null si non classé). */
  // get: (idMedia: number) =>
  //   data(api.get<MediaClassificationDto | null>(`/api/media/${idMedia}/classification`))
  //     .catch(() => null),

  /** Récupère les classifications de plusieurs médias d'un coup (batch). */
  getMany: (ids: number[]) =>
    data(
      api.get<Record<string, MediaClassificationDto>>(
        "/api/media/classifications",
        {
          params: { ids: ids.join(",") },
        },
      ),
    ),

  /** Crée ou met à jour la classification d'un média (upsert). */
  // upsert: (idMedia: number, req: MediaClassificationWriteRequest) =>
  //   data(api.put<MediaClassificationDto>(`/api/media/${idMedia}/classification`, req)),

  /** Supprime la classification d'un média. */
  remove: (idMedia: number) =>
    api.delete(`/api/media/${idMedia}/classification`).then(() => undefined),

  get: async (idMedia: number): Promise<MediaClassificationDto | null> => {
    try {
      const { data } = await api.get(`/api/media/${idMedia}/classification`)
      return data
    } catch (e: any) {
      if (e?.response?.status === 404) return null
      throw e
    }
  },

  upsert: async (
    idMedia: number,
    payload: MediaClassificationUpsertPayload,
  ): Promise<MediaClassificationDto> => {
    const { data } = await api.put(
      `/api/media/${idMedia}/classification`,
      payload,
    )
    return data
  },
}
