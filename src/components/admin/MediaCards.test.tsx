// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Media } from "../../services/referenceService"
import { MediaBgCard, MediaTarifInsights, MediaThumb } from "./MediaCards"

const { prixMock, histoMock, licencesMock, imageMock } = vi.hoisted(() => ({
  prixMock: vi.fn(),
  histoMock: vi.fn(),
  licencesMock: vi.fn(),
  imageMock: vi.fn(),
}))
vi.mock("../../services/commerceService", () => ({
  tarifApi: { prix: prixMock, historique: histoMock },
}))
vi.mock("../../hooks/useLicences", () => ({ useLicences: licencesMock }))
vi.mock("../../hooks/useMediaImage", () => ({ useMediaImage: imageMock }))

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
  prixMock.mockReset()
  histoMock.mockReset()
  licencesMock.mockReset()
  imageMock.mockReset()
  licencesMock.mockReturnValue({ licences: [], loading: false })
  imageMock.mockReturnValue("https://cdn.example.test/thumb.jpg")
})

const media = {
  idCategorie: 1,
  idNature: 2,
  idMedia: 7,
  typeMedia: "PHOTO",
  statut: "PRET",
  titre: "La forêt d'Androy",
  estPublic: true,
  contientPersonne: false,
  contientMineur: false,
  consentement: false,
  creeLe: "2024-03-02T08:00:00Z",
  fichiers: [],
  liens: [],
} as unknown as Media

function buttonByText(text: string) {
  return Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === text,
  )
}

async function click(el: Element | undefined) {
  await act(async () => {
    el?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

describe("MediaCards (extraction lot 8)", () => {
  describe("MediaTarifInsights", () => {
    it("simulation : licence WEB de repli puis prix affiché après Calculer", async () => {
      prixMock.mockResolvedValue({ montant: 42, devise: "USD" })
      await render(<MediaTarifInsights idMedia={7} />)

      expect(container.textContent).toContain("Simulation & historique")
      const select = container.querySelector<HTMLSelectElement>("select")
      expect(select?.value).toBe("WEB")
      expect(container.textContent).toContain("WEB — Usage web")

      await click(buttonByText("Calculer"))
      expect(prixMock).toHaveBeenCalledWith(7, "WEB")
      expect(container.textContent).toContain("montant")
      expect(container.textContent).toContain("42")
    })

    it("licences fournies par le hook : options du sélecteur", async () => {
      licencesMock.mockReturnValue({
        licences: [{ code: "PRESSE", libelle: "Presse" }],
        loading: false,
      })
      await render(<MediaTarifInsights idMedia={7} />)
      expect(container.textContent).toContain("PRESSE — Presse")
      expect(container.textContent).not.toContain("WEB — Usage web")
    })

    it("historique vide : message explicite", async () => {
      histoMock.mockResolvedValue([])
      await render(<MediaTarifInsights idMedia={7} />)
      await click(buttonByText("Historique"))
      expect(histoMock).toHaveBeenCalledWith(7)
      expect(container.textContent).toContain(
        "Aucun changement de prix enregistré.",
      )
    })

    it("échec de simulation : erreur affichée", async () => {
      prixMock.mockRejectedValue(new Error("Prix indisponible (test)"))
      await render(<MediaTarifInsights idMedia={7} />)
      await click(buttonByText("Calculer"))
      expect(container.textContent).toContain("Prix indisponible (test)")
    })
  })

  describe("MediaBgCard", () => {
    it("rend l'image de fond, les slots et câble la sélection", async () => {
      const onToggleSelect = vi.fn()
      await render(
        <MediaBgCard
          media={media}
          selected
          onToggleSelect={onToggleSelect}
          header={<span>En-tête</span>}
          footer={<span>Pied</span>}
        >
          Corps de carte
        </MediaBgCard>,
      )

      // Pas d'IntersectionObserver sous jsdom : visible immédiatement.
      expect(imageMock).toHaveBeenCalledWith(7, true)
      const card = container.querySelector('[id="media-7"]')
      expect(card).not.toBeNull()
      expect((card as HTMLElement).style.backgroundImage).toContain(
        "https://cdn.example.test/thumb.jpg",
      )
      expect(container.textContent).toContain("En-tête")
      expect(container.textContent).toContain("Corps de carte")
      expect(container.textContent).toContain("Pied")

      const checkbox =
        container.querySelector<HTMLInputElement>("input[type=\"checkbox\"]")
      expect(checkbox?.getAttribute("aria-label")).toBe("Sélectionner 7")
      expect(checkbox?.checked).toBe(true)
      await act(async () => {
        checkbox?.click()
      })
      expect(onToggleSelect).toHaveBeenCalledTimes(1)
    })
  })

  describe("MediaThumb", () => {
    it("affiche l'image résolue", async () => {
      await render(<MediaThumb media={media} />)
      const img = container.querySelector("img")
      expect(img?.getAttribute("src")).toBe(
        "https://cdn.example.test/thumb.jpg",
      )
    })

    it("sans image : repli icône", async () => {
      imageMock.mockReturnValue(null)
      await render(<MediaThumb media={media} size={48} />)
      expect(container.querySelector("img")).toBeNull()
      expect(container.querySelector("svg")).not.toBeNull()
    })
  })
})
