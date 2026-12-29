import api from "./api"
import type { PageRes } from "./commerceService"
import type { Media } from "./referenceService"

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

/**
 * Médias rattachés à une entité métier (programme, activité, groupement).
 * Ces endpoints sont exposés par `EntiteMediaController` côté backend.
 */
export const mediaRelationService = {
  /** Médias liés à un programme */
  ofProgramme: (idProgramme: number, page = 0, size = 24) =>
    data(
      api.get<PageRes<Media>>(`/api/programmes/${idProgramme}/medias`, {
        params: { page, size },
      }),
    ),

  /** Médias liés à une activité */
  ofActivite: (idActivite: number, page = 0, size = 24) =>
    data(
      api.get<PageRes<Media>>(`/api/activites/${idActivite}/medias`, {
        params: { page, size },
      }),
    ),

  /** Médias liés à un groupement */
  ofGroupement: (idGroupement: number, page = 0, size = 24) =>
    data(
      api.get<PageRes<Media>>(`/api/groupements/${idGroupement}/medias`, {
        params: { page, size },
      }),
    ),
}
