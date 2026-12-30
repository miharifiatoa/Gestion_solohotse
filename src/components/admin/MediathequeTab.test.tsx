// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Media } from "../../services/referenceService"
import { MediathequeTab } from "./MediathequeTab"

const { pretsMock, getTarifMock, getSeriesMock, classifMock, toastMock } =
  vi.hoisted(() => ({
    pretsMock: vi.fn(),
    getTarifMock: vi.fn(),
    getSeriesMock: vi.fn(),
    classifMock: vi.fn(),
    toastMock: vi.fn(),
  }))
vi.mock("../../context/AppContext", () => ({
  useApp: () => ({ categories: [], natures: [], series: [] }),
}))
vi.mock("../Toast", () => ({ useToast: () => ({ toast: toastMock }) }))
vi.mock("../../hooks/usePretsMedias", () => ({ usePretsMedias: pretsMock }))
vi.mock("../../hooks/useMediaImage", () => ({ useMediaImage: () => null }))
vi.mock("../../services/mediaAdminService", () => ({
  mediaAdmin: { getTarif: getTarifMock, getSeriesForMedia: getSeriesMock },
}))
vi.mock("../../services/mediaClassificationService", () => ({
  mediaClassificationService: { get: classifMock },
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
  pretsMock.mockReset()
  getTarifMock.mockReset()
  getSeriesMock.mockReset()
  classifMock.mockReset()
  toastMock.mockReset()
  getTarifMock.mockResolvedValue(null)
  getSeriesMock.mockResolvedValue([])
  classifMock.mockResolvedValue(null)
})

const media = {
  idCategorie: 1,
  idNature: 2,
  idMedia: 7,
  typeMedia: "PHOTO",
  statut: "PRET",
  titre: "Forêt d'Androy",
  estPublic: true,
  contientPersonne: false,
  contientMineur: false,
  consentement: false,
  creeLe: "2024-03-02T08:00:00Z",
  prix: null,
  prixWebAffiche: null,
  prixBaseAffiche: null,
  fichiers: [],
  liens: [],
} as unknown as Media

describe("MediathequeTab (extraction lot 8)", () => {
  it("chargement : ligne « Chargement… » dans le tableau", async () => {
    pretsMock.mockReturnValue({ medias: [], loading: true, reload: vi.fn() })
    await render(<MediathequeTab />)
    expect(container.textContent).toContain("Chargement…")
    expect(container.textContent).toContain("Prix actuel")
    expect(pretsMock).toHaveBeenCalledWith(300)
  })

  it("aucun média : message du filtre vide", async () => {
    pretsMock.mockReturnValue({ medias: [], loading: false, reload: vi.fn() })
    await render(<MediathequeTab />)
    expect(container.textContent).toContain("Aucun média pour ce filtre.")
    expect(getTarifMock).not.toHaveBeenCalled()
  })

  it("un média prêt : la ligne s'affiche et les enrichissements sont chargés", async () => {
    pretsMock.mockReturnValue({
      medias: [media],
      loading: false,
      reload: vi.fn(),
    })
    await render(<MediathequeTab />)
    expect(container.textContent).toContain("Forêt d'Androy")
    expect(container.textContent).not.toContain("Aucun média pour ce filtre.")
    expect(getTarifMock).toHaveBeenCalledWith(7)
    expect(classifMock).toHaveBeenCalledWith(7)
    expect(getSeriesMock).toHaveBeenCalledWith(7)
  })
})
