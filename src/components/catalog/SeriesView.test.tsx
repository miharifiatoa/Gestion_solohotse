// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { MediaSerieDto } from "../../services/mediaSerieService"
import { SeriesView } from "./SeriesView"

const { itemsMock } = vi.hoisted(() => ({ itemsMock: vi.fn() }))
vi.mock("../../services/mediaSerieService", () => ({
  mediaSerieService: { items: itemsMock },
}))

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
  itemsMock.mockReset()
})

const serie = {
  idSerie: 1,
  titre: "Série Androy",
  description: "Chronologie",
  nbItems: 2,
  idMediaReference: 42,
  debut: "2024-01-01",
  fin: null,
} as unknown as MediaSerieDto

function props() {
  return {
    series: [serie],
    srcs: { 42: "https://cdn.example.test/cover.jpg" },
    loadSrc: vi.fn().mockResolvedValue(undefined),
    known: new Set([42]),
    onOpenMedia: vi.fn(),
    onFilter: vi.fn(),
  }
}

describe("SeriesView (extraction lot 8)", () => {
  it("liste les séries et charge les couvertures au montage", async () => {
    const p = props()
    await render(<SeriesView {...p} />)
    expect(container.textContent).toContain("Série Androy")
    expect(container.textContent).toContain("2 photos")
    expect(p.loadSrc).toHaveBeenCalledWith(42)
  })

  it("ouvre une série : charge les items et les groupe par année", async () => {
    itemsMock.mockResolvedValue([
      { idItem: 1, idMedia: 42, annee: 2024, datePrise: "2024-05-01" },
    ])
    const p = props()
    await render(<SeriesView {...p} />)
    const card = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Série Androy"),
    )
    await act(async () => {
      card?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    expect(itemsMock).toHaveBeenCalledWith(1)
    expect(container.textContent).toContain("Voir dans la galerie")
    expect(container.textContent).toContain("2024")
  })

  it("série vide : message explicite", async () => {
    itemsMock.mockResolvedValue([])
    const p = props()
    await render(<SeriesView {...p} />)
    const card = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Série Androy"),
    )
    await act(async () => {
      card?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    expect(container.textContent).toContain(
      "Cette série ne contient pas encore de photo.",
    )
  })
})
