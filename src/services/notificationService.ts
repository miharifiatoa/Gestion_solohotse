import api from "./api"
import type { PageRes } from "./commerceService"

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

/* ═══════════════════════════ Types ═══════════════════════════ */

export type NotificationType = "MEDIA_SOUMIS" | "MEDIA_VALIDE" | "MEDIA_REJETE" | "MEDIA_PRET" | "MEDIA_ECHEC" | "MEDIA_SUPPRIME" | "SERIE_AJOUT" | "SYSTEME"

export type NotificationAudience = "ADMIN" | "TOUS"

export interface NotificationDto {
  idNotification: number
  type: NotificationType
  idDestinataire: number | null
  audience: NotificationAudience | null
  titre: string
  message: string | null
  ressourceType: string | null // MEDIA, SERIE, COMMANDE…
  ressourceId: number | null
  idActeurSource: number | null
  lien: string | null // ex. /media/42
  lue: boolean
  lueLe: string | null
  creeLe: string
}

/* ═══════════════════════════ API ═══════════════════════════ */

export const notificationService = {
  /** Boîte de réception de l'acteur connecté (paginée). */
  inbox: (page = 0, size = 20) =>
    data(
      api.get<PageRes<NotificationDto>>("/api/notifications", {
        params: { page, size },
      }),
    ),

  /** Compteur pour le badge navbar. */
  countNonLues: () =>
    data(api.get<{ count: number }>("/api/notifications/count-non-lues")).then(
      (r) => r.count,
    ),

  /** Créer / diffuser une notification (ADMIN). */
  create: (req: {
    type: NotificationType
    audience: NotificationAudience
    titre: string
    message?: string | null
  }) => data(api.post<NotificationDto>("/api/notifications", req)),

  marquerLue: (id: number) =>
    api.patch(`/api/notifications/${id}/lue`).then(() => undefined),

  marquerToutesLues: () =>
    api.patch("/api/notifications/tout-lu").then(() => undefined),
}
