// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { NotificationDto } from "../services/notificationService"
import { useNotificationsState } from "./useNotificationsState"

const { inboxMock, countMock, marquerLueMock, marquerToutesMock } = vi.hoisted(
  () => ({
    inboxMock: vi.fn(),
    countMock: vi.fn(),
    marquerLueMock: vi.fn(),
    marquerToutesMock: vi.fn(),
  }),
)
vi.mock("../services/notificationService", () => ({
  notificationService: {
    inbox: inboxMock,
    countNonLues: countMock,
    marquerLue: marquerLueMock,
    marquerToutesLues: marquerToutesMock,
  },
}))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

type NotifsState = ReturnType<typeof useNotificationsState>
let latest: NotifsState

function Capture({ loggedIn }: { loggedIn: boolean }) {
  latest = useNotificationsState(loggedIn ? ({ id: 1 } as never) : null)
  return null
}

let container: HTMLDivElement
let root: Root

async function render(loggedIn = false) {
  if (!root) {
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  }
  await act(async () => {
    root.render(<Capture loggedIn={loggedIn} />)
  })
}

const notif = (idNotification: number, lue: boolean) =>
  ({ idNotification, lue }) as unknown as NotificationDto

beforeEach(() => {
  localStorage.clear()
  inboxMock.mockReset()
  countMock.mockReset()
  marquerLueMock.mockReset()
  marquerToutesMock.mockReset()
  marquerLueMock.mockResolvedValue(undefined)
  marquerToutesMock.mockResolvedValue(undefined)
})

afterEach(async () => {
  if (root) {
    await act(async () => root.unmount())
    root = undefined as unknown as Root
    container.remove()
  }
  vi.useRealTimers()
})

describe("useNotificationsState", () => {
  it("sans jeton, refresh vide la boîte sans appeler le service", async () => {
    await render()
    await act(async () => {
      await latest.refreshNotifications()
    })
    expect(latest.notifications).toEqual([])
    expect(latest.unreadCount).toBe(0)
    expect(inboxMock).not.toHaveBeenCalled()
  })

  it("avec jeton, refresh remplit la boîte et le compteur", async () => {
    localStorage.setItem("token", "jeton")
    inboxMock.mockResolvedValue({
      content: [notif(1, false), notif(2, true)],
    })
    countMock.mockResolvedValue(5)
    await render()
    await act(async () => {
      await latest.refreshNotifications()
    })
    expect(inboxMock).toHaveBeenCalledWith(0, 20)
    expect(latest.notifications).toHaveLength(2)
    expect(latest.unreadCount).toBe(5)
    expect(latest.notificationsLoading).toBe(false)
  })

  it("marquer une notification lue la passe et décrémente le compteur", async () => {
    localStorage.setItem("token", "jeton")
    inboxMock.mockResolvedValue({ content: [notif(1, false), notif(2, false)] })
    countMock.mockResolvedValue(2)
    await render()
    await act(async () => {
      await latest.refreshNotifications()
    })
    await act(async () => {
      await latest.marquerNotificationLue(1)
    })
    expect(marquerLueMock).toHaveBeenCalledWith(1)
    expect(latest.notifications[0].lue).toBe(true)
    expect(latest.notifications[1].lue).toBe(false)
    expect(latest.unreadCount).toBe(1)
  })

  it("marquer toutes lues remet le compteur à zéro", async () => {
    localStorage.setItem("token", "jeton")
    inboxMock.mockResolvedValue({ content: [notif(1, false)] })
    countMock.mockResolvedValue(3)
    await render()
    await act(async () => {
      await latest.refreshNotifications()
      await latest.marquerToutesNotificationsLues()
    })
    expect(latest.notifications[0].lue).toBe(true)
    expect(latest.unreadCount).toBe(0)
  })

  it("resetNotifications vide boîte et compteur (déconnexion)", async () => {
    localStorage.setItem("token", "jeton")
    inboxMock.mockResolvedValue({ content: [notif(1, false)] })
    countMock.mockResolvedValue(3)
    await render()
    await act(async () => {
      await latest.refreshNotifications()
    })
    await act(async () => {
      latest.resetNotifications()
    })
    expect(latest.notifications).toEqual([])
    expect(latest.unreadCount).toBe(0)
  })

  it("polling : le compteur est rechargé toutes les 60 s quand connecté", async () => {
    localStorage.setItem("token", "jeton")
    countMock.mockResolvedValue(7)
    vi.useFakeTimers()
    await render(true)
    expect(countMock).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(countMock).toHaveBeenCalledTimes(1)
    expect(latest.unreadCount).toBe(7)
  })
})
