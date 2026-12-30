// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { NotificationDto } from "../../services/notificationService"
import { NotificationsTab } from "./NotificationsTab"

const {
  refreshMock,
  marquerMock,
  toutMarquerMock,
  toastMock,
  state,
} = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  marquerMock: vi.fn(),
  toutMarquerMock: vi.fn(),
  toastMock: vi.fn(),
  state: {
    notifications: [] as NotificationDto[],
    notificationsLoading: false,
    unreadCount: 0,
  },
}))
vi.mock("../../context/AppContext", () => ({
  useApp: () => ({
    notifications: state.notifications,
    notificationsLoading: state.notificationsLoading,
    unreadCount: state.unreadCount,
    refreshNotifications: refreshMock,
    marquerNotificationLue: marquerMock,
    marquerToutesNotificationsLues: toutMarquerMock,
  }),
}))
vi.mock("../Toast", () => ({ useToast: () => ({ toast: toastMock }) }))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root | undefined

async function render(node: React.ReactNode) {
  if (!root) {
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  }
  await act(async () => {
    root?.render(node)
  })
}

afterEach(async () => {
  if (root) {
    const r = root
    root = undefined
    await act(async () => r.unmount())
    container.remove()
  }
})

beforeEach(() => {
  refreshMock.mockReset()
  marquerMock.mockReset()
  toutMarquerMock.mockReset()
  toastMock.mockReset()
  refreshMock.mockResolvedValue(undefined)
  marquerMock.mockResolvedValue(undefined)
  toutMarquerMock.mockResolvedValue(undefined)
  state.notifications = []
  state.notificationsLoading = false
  state.unreadCount = 0
})

describe("NotificationsTab (extraction lot 8)", () => {
  it("au montage, recharge la première page et affiche l'état vide", async () => {
    await render(<NotificationsTab />)
    expect(refreshMock).toHaveBeenCalledWith(0, 50)
    expect(container.textContent).toContain("Aucune notification.")
    expect(container.textContent).toContain("0 notification(s)")
  })

  it("chargement en cours : « Chargement… »", async () => {
    state.notificationsLoading = true
    await render(<NotificationsTab />)
    expect(container.textContent).toContain("Chargement…")
  })

  it("notification non lue : titre, compteur et pastille affichés", async () => {
    state.unreadCount = 1
    state.notifications = [
      {
        idNotification: 1,
        type: "TARIF",
        titre: "Prix mis à jour",
        message: "Le prix de la forêt a changé.",
        lien: null,
        lue: false,
        creeLe: "2024-03-02T08:00:00Z",
        ressourceType: null,
        ressourceId: null,
      } as unknown as NotificationDto,
    ]
    await render(<NotificationsTab />)
    expect(container.textContent).toContain("Prix mis à jour")
    expect(container.textContent).toContain("1 non lue(s)")
    expect(container.textContent).toContain("1 notification(s)")
  })
})
