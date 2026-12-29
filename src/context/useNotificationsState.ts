import { useCallback, useEffect, useState } from "react"
import { getErrorMessage } from "../services/api"
import {
  notificationService,
  type NotificationDto,
} from "../services/notificationService"
import { hasToken } from "../utils/token"
import type { User } from "./AppContext"

/**
 * Domaine notifications, extrait d'`AppContext` au lot 5 (code déplacé
 * tel quel) : état de la boîte de réception, rechargement, marquage
 * lu/tout-lu, et polling du compteur de non-lues (60 s) tant qu'un
 * utilisateur est connecté. `resetNotifications` sert au nettoyage à la
 * déconnexion, dans l'effet utilisateur resté dans `AppContext`.
 */
export function useNotificationsState(user: User | null) {
  const [notifications, setNotifications] = useState<NotificationDto[]>([])
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)

  const refreshNotifications = useCallback(async (page = 0, size = 20) => {
    if (!hasToken()) {
      setNotifications([])
      setUnreadCount(0)
      return
    }
    setNotificationsLoading(true)
    try {
      const [inbox, count] = await Promise.all([
        notificationService.inbox(page, size),
        notificationService.countNonLues(),
      ])
      setNotifications(inbox.content ?? [])
      setUnreadCount(count)
    } catch (e) {
      console.warn("Notifications indisponibles :", getErrorMessage(e))
    } finally {
      setNotificationsLoading(false)
    }
  }, [])

  const marquerNotificationLue = useCallback(async (id: number) => {
    await notificationService.marquerLue(id)
    setNotifications((prev) =>
      prev.map((n) => (n.idNotification === id ? { ...n, lue: true } : n)),
    )
    setUnreadCount((c) => Math.max(0, c - 1))
  }, [])

  const marquerToutesNotificationsLues = useCallback(async () => {
    await notificationService.marquerToutesLues()
    setNotifications((prev) => prev.map((n) => ({ ...n, lue: true })))
    setUnreadCount(0)
  }, [])

  const resetNotifications = useCallback(() => {
    setNotifications([])
    setUnreadCount(0)
  }, [])

  // Polling du compteur de non-lues (60 s) tant que connecté.
  useEffect(() => {
    if (!user || !hasToken()) return
    const id = setInterval(() => {
      notificationService
        .countNonLues()
        .then(setUnreadCount)
        .catch(() => {})
    }, 60_000)
    return () => clearInterval(id)
  }, [user])

  return {
    notifications,
    notificationsLoading,
    unreadCount,
    refreshNotifications,
    marquerNotificationLue,
    marquerToutesNotificationsLues,
    resetNotifications,
  }
}
