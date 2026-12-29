// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useAuthState } from "./useAuthState"

const { apiGetMock } = vi.hoisted(() => ({ apiGetMock: vi.fn() }))
vi.mock("../services/api", () => ({
  default: { get: apiGetMock },
  getErrorMessage: (e: unknown) => (e instanceof Error ? e.message : String(e)),
}))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

type AuthState = ReturnType<typeof useAuthState>
let latest: AuthState

function Capture() {
  latest = useAuthState()
  return null
}

let container: HTMLDivElement
let root: Root | undefined

async function render() {
  if (!root) {
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  }
  await act(async () => {
    root?.render(<Capture />)
  })
}

beforeEach(() => {
  localStorage.clear()
  apiGetMock.mockReset()
})

afterEach(async () => {
  if (root) {
    const r = root
    root = undefined
    await act(async () => r.unmount())
    container.remove()
  }
})

describe("useAuthState", () => {
  it("sans utilisateur : aucune permission, périmètre nul, refresh sans appel", async () => {
    await render()
    expect(latest.user).toBeNull()
    expect(latest.hasPermission("MEDIA_READ")).toBe(false)
    expect(latest.acces).toBeNull()
    expect(latest.canAccessProgramme(1)).toBe(false)
    await act(async () => {
      await latest.refreshAcces()
    })
    expect(apiGetMock).not.toHaveBeenCalled()
    expect(latest.acces).toBeNull()
  })

  it("hasPermission suit la liste des permissions (et ALL)", async () => {
    localStorage.setItem(
      "sh_user",
      JSON.stringify({
        id: 7,
        email: "a@b.c",
        permissions: ["MEDIA_READ"],
      }),
    )
    await render()
    expect(latest.user?.id).toBe(7)
    expect(latest.hasPermission("MEDIA_READ")).toBe(true)
    expect(latest.hasPermission("ADMIN")).toBe(false)

    await act(async () => {
      latest.setUser({ id: 7, email: "a@b.c", permissions: ["ALL"] } as never)
    })
    expect(latest.hasPermission("ADMIN")).toBe(true)
  })

  it("refreshAcces charge le périmètre effectif et le fusionne dans l'utilisateur", async () => {
    localStorage.setItem("token", "jeton")
    localStorage.setItem(
      "sh_user",
      JSON.stringify({ id: 7, email: "a@b.c", permissions: [] }),
    )
    const perimetre = {
      global: false,
      programmes: [1],
      activites: [2],
      groupements: [],
      localisations: [],
    }
    apiGetMock.mockResolvedValue({ data: perimetre })
    await render()
    // L'effet au montage déclenche déjà refreshAcces (acces absent).
    await act(async () => {
      await Promise.resolve()
    })
    expect(apiGetMock).toHaveBeenCalledWith("/api/acteurs/7/acces/effectif")
    expect(latest.acces).toEqual(perimetre)
    expect(latest.user?.acces).toEqual(perimetre)
    expect(latest.canAccessProgramme(1)).toBe(true)
    expect(latest.canAccessProgramme(99)).toBe(false)
    expect(latest.canAccessActivite(2)).toBe(true)
    expect(latest.canAccessActivite(99)).toBe(false)
  })

  it("persiste l'utilisateur en localStorage à chaque changement", async () => {
    await render()
    await act(async () => {
      latest.setUser({ id: 3, email: "c@d.e", permissions: [] } as never)
    })
    const raw = localStorage.getItem("sh_user")
    expect(raw).toContain('"id":3')
  })
})
