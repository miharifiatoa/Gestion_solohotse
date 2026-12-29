// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useMediaImage } from "./useMediaImage"

const { resolveMediaSrcMock } = vi.hoisted(() => ({
  resolveMediaSrcMock: vi.fn(),
}))
vi.mock("../services/mediaService", () => ({
  resolveMediaSrc: resolveMediaSrcMock,
}))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let latest: string | null

function Capture({ idMedia, enabled }: { idMedia: number; enabled: boolean }) {
  latest = useMediaImage(idMedia, enabled)
  return null
}

let container: HTMLDivElement
let root: Root

async function render(idMedia: number, enabled: boolean) {
  if (!root) {
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  }
  await act(async () => {
    root.render(<Capture idMedia={idMedia} enabled={enabled} />)
    // Laisse la résolution asynchrone du hook se terminer.
    await new Promise((r) => setTimeout(r, 0))
  })
}

const callsFor = (id: number) =>
  resolveMediaSrcMock.mock.calls.filter(([mediaId]) => mediaId === id)

describe("useMediaImage", () => {
  beforeEach(() => {
    resolveMediaSrcMock.mockReset()
  })

  afterEach(() => {
    act(() => root.unmount())
    root = (undefined as unknown as Root)
    container?.remove()
  })

  it("résout la miniature dès que le média est activé", async () => {
    resolveMediaSrcMock.mockImplementation(async (id: number) =>
      id === 101 ? "https://cdn.example.test/mini.jpg" : null,
    )
    await render(101, true)
    expect(latest).toBe("https://cdn.example.test/mini.jpg")
    expect(callsFor(101)).toEqual([[101, "MINIATURE"]])
  })

  it("retombe sur la variante WEB si la miniature échoue", async () => {
    resolveMediaSrcMock.mockImplementation(
      async (_id: number, variant: string) => {
        if (variant === "MINIATURE") throw new Error("absente")
        return "https://cdn.example.test/web.jpg"
      },
    )
    await render(102, true)
    expect(latest).toBe("https://cdn.example.test/web.jpg")
    expect(callsFor(102)).toEqual([
      [102, "MINIATURE"],
      [102, "WEB"],
    ])
  })

  it("ne résout rien tant que `enabled` est faux, puis résout à l'activation", async () => {
    resolveMediaSrcMock.mockImplementation(
      async () => "https://cdn.example.test/tardive.jpg",
    )
    await render(103, false)
    expect(latest).toBeNull()
    expect(callsFor(103)).toHaveLength(0)

    await render(103, true)
    expect(latest).toBe("https://cdn.example.test/tardive.jpg")
    expect(callsFor(103)).toHaveLength(1)
  })

  it("met en cache les résolutions — y compris les échecs — par média", async () => {
    resolveMediaSrcMock.mockImplementation(async (id: number) => {
      if (id === 104) throw new Error("introuvable")
      return "https://cdn.example.test/cache.jpg"
    })
    await render(104, true)
    expect(latest).toBeNull()
    expect(callsFor(104)).toHaveLength(2) // MINIATURE puis WEB

    // Deuxième montée sur le même média : aucun nouvel appel réseau.
    await render(104, true)
    expect(callsFor(104)).toHaveLength(2)
    // Et un média déjà résolu avec succès reste servi depuis le cache.
    resolveMediaSrcMock.mockImplementation(
      async () => "https://cdn.example.test/autre.jpg",
    )
    await render(101, true)
    expect(latest).toBe("https://cdn.example.test/mini.jpg")
  })
})
