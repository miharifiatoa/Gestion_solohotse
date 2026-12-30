import { useEffect, useState } from "react"
import { useApp } from "../../context/AppContext"
import { useToast } from "../Toast"
import { type NotificationDto } from "../../services/notificationService"
import { fmtDate } from "../../utils/formatters"
import { NOTIF_TONE } from "../../utils/toneMaps"
import { Icon, ghostBtn, inputCls, muted, primaryBtn } from "../mediatheque/ui"
import { EmptyState, Pill, card } from "../adminUi"
import { RefreshButton } from "./RefreshButton"
import { fieldGlass, panelGlass } from "./shared"

/* ═══════════════════════════════════════════════════════════════════
   NOTIFICATIONS — Inbox
   ═══════════════════════════════════════════════════════════════════ */

export function NotificationsTab({
  onNavigate,
}: {
  onNavigate?: (url: string) => void
}) {
  const { toast } = useToast()
  const {
    notifications,
    notificationsLoading,
    unreadCount,
    refreshNotifications,
    marquerNotificationLue,
    marquerToutesNotificationsLues,
  } = useApp()
  const [filterType, setFilterType] = useState<string>("")
  const [onlyUnread, setOnlyUnread] = useState(false)

  useEffect(() => {
    refreshNotifications(0, 50).catch(() => {})
  }, [refreshNotifications])

  const filtered = notifications.filter((n) => {
    if (onlyUnread && n.lue) return false
    if (filterType && n.type !== filterType) return false
    return true
  })

  const types = Array.from(new Set(notifications.map((n) => n.type))).sort()

  const openNotification = (n: NotificationDto) => {
    if (!n.lue) marquerNotificationLue(n.idNotification).catch(() => {})
    if (n.lien && onNavigate) onNavigate(n.lien)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
            Notifications
          </h2>
          {unreadCount > 0 && (
            <Pill tone="danger">{unreadCount} non lue(s)</Pill>
          )}
        </div>
        <div className="flex items-center gap-2">
          <RefreshButton
            onClick={() =>
              refreshNotifications(0, 50)
                .then(() => toast("Notifications actualisées", "success"))
                .catch(() => {})
            }
            label="Actualiser"
          />
          <button
            onClick={() =>
              marquerToutesNotificationsLues()
                .then(() => toast("Tout marqué comme lu", "success"))
                .catch(() => {})
            }
            disabled={unreadCount === 0}
            className="px-3 py-2 rounded text-xs disabled:opacity-50"
            style={primaryBtn}
          >
            Tout marquer comme lu
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className={`${inputCls} !w-auto`}
          style={fieldGlass}
        >
          <option value="">Tous types</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <label
          className="inline-flex items-center gap-2 text-xs px-3 py-2 rounded"
          style={panelGlass}
        >
          <input
            type="checkbox"
            checked={onlyUnread}
            onChange={(e) => setOnlyUnread(e.target.checked)}
          />
          Non lues seulement
        </label>
        <span className="text-xs ml-auto self-center" style={muted}>
          {filtered.length} notification(s)
        </span>
      </div>

      {notificationsLoading ? (
        <EmptyState icon="log">Chargement…</EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState icon="log">Aucune notification.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {filtered.map((n) => {
            const clickable = !!n.lien && !!onNavigate
            return (
              <li
                key={n.idNotification}
                className={`p-4 rounded-lg flex items-start gap-3 ${
                  clickable ? "cursor-pointer" : ""
                } transition-colors hover:brightness-110`}
                style={{
                  ...card,
                  opacity: n.lue ? 0.7 : 1,
                  borderLeft: n.lue ? undefined : "3px solid var(--primary)",
                }}
                role={clickable ? "button" : undefined}
                tabIndex={clickable ? 0 : undefined}
                onClick={clickable ? () => openNotification(n) : undefined}
                onKeyDown={
                  clickable
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          openNotification(n)
                        }
                      }
                    : undefined
                }
              >
                <span
                  style={{
                    color: n.lue ? "var(--muted-foreground)" : "var(--primary)",
                  }}
                >
                  <Icon name="log" size={18} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Pill tone={NOTIF_TONE[n.type] ?? "muted"}>{n.type}</Pill>
                    <span className="text-sm font-medium truncate">
                      {n.titre}
                    </span>
                  </div>
                  {n.message && (
                    <p
                      className="text-xs mt-1 whitespace-pre-line"
                      style={muted}
                    >
                      {n.message}
                    </p>
                  )}
                  <p
                    className="text-[10px] mt-1"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    {fmtDate(n.creeLe)}
                    {n.ressourceType &&
                      n.ressourceId != null &&
                      ` · ${n.ressourceType}#${n.ressourceId}`}
                  </p>
                </div>
                {!n.lue && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      marquerNotificationLue(n.idNotification).catch(() => {})
                    }}
                    className="text-xs px-2 py-1 rounded"
                    style={ghostBtn}
                    title="Marquer comme lue"
                  >
                    <Icon name="check" size={13} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

