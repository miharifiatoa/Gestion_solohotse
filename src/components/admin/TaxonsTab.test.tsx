// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TaxonsTab } from "./TaxonsTab"

const mock = vi.hoisted(() => ({
  state: {
    categories: [] as unknown[],
    natures: [] as unknown[],
    taxonsLoading: false,
    refreshTaxons: vi.fn(async () => {}),
    deleteTaxon: vi.fn(async () => {}),
    createTaxon: vi.fn(async () => {}),
    updateTaxon: vi.fn(async () => {}),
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
    root.render(<TaxonsTab />)
  })
}

describe("TaxonsTab (extrait d'AdminCommerceTabs, lot 4)", () => {
  beforeEach(() => {
    mock.state.categories = []
    mock.state.natures = []
    mock.state.taxonsLoading = false
    vi.clearAllMocks()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it("affiche l'état vide et demande le rechargement au montage", () => {
    render()
    expect(container.textContent).toContain("Aucun taxon")
    expect(mock.state.refreshTaxons).toHaveBeenCalled()
  })

  it("affiche le chargement pendant taxonsLoading", () => {
    mock.state.taxonsLoading = true
    render()
    expect(container.textContent).toContain("Chargement")
    expect(container.textContent).not.toContain("Aucun taxon")
  })
})
