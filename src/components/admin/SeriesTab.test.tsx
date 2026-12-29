// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SeriesTab } from "./SeriesTab"

const mock = vi.hoisted(() => ({
  state: {
    series: [] as unknown[],
    seriesLoading: false,
    refreshSeries: vi.fn(async () => {}),
    deleteSerie: vi.fn(async () => {}),
    getSerieItems: vi.fn(async () => ({})),
    addSerieItem: vi.fn(async () => {}),
    removeSerieItem: vi.fn(async () => {}),
  },
}))
vi.mock("../../context/AppContext", () => ({ useApp: () => mock.state }))
vi.mock("../Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

function render() {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root.render(<SeriesTab />)
  })
}

describe("SeriesTab (extrait d'AdminCommerceTabs, lot 4)", () => {
  beforeEach(() => {
    mock.state.series = []
    mock.state.seriesLoading = false
    vi.clearAllMocks()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it("affiche l'état vide et demande le rechargement au montage", () => {
    render()
    expect(container.textContent).toContain("Aucune série")
    expect(container.textContent).toContain("Nouvelle série")
    expect(mock.state.refreshSeries).toHaveBeenCalled()
  })

  it("affiche le chargement pendant seriesLoading", () => {
    mock.state.seriesLoading = true
    render()
    expect(container.textContent).toContain("Chargement")
    expect(container.textContent).not.toContain("Aucune série")
  })
})
