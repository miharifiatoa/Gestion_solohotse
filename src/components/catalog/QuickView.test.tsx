// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Media } from "../../services/referenceService"
import { formatPrice, type Info } from "../../utils/catalogMedia"
import { QuickView } from "./QuickView"

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }))
vi.mock("../../services/mediaClassificationService", () => ({
  mediaClassificationService: { get: getMock },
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
  getMock.mockReset()
  getMock.mockResolvedValue(null)
})

const media: Media = {
  idCategorie: 1,
  idNature: 2,
  idMedia: 7,
  typeMedia: "PHOTO",
  statut: "PRET",
  titre: "La forêt d'Androy",
  description: "Sous-bois au lever du soleil.",
  nomAuteur: "M. Rakoto",
  estPublic: true,
  contientPersonne: false,
  contientMineur: false,
  consentement: false,
  creeLe: "2024-03-02T08:00:00Z",
  prix: 25,
  devise: "USD",
  appareil: "Canon EOS R5",
  datePrise: "2024-01-15",
  gpsLatitude: -23.5,
  gpsLongitude: 45.25,
  fichiers: [
    {
      idFichier: 1,
      variante: "WEB",
      cleObjet: "foret-androy.jpg",
      mimeType: "image/jpeg",
      tailleOctets: 2048,
      largeur: 800,
      hauteur: 600,
    },
  ],
  liens: [],
}

const info: Info = {
  cat: "Nature",
  nat: "Photo",
  lang: "fr",
  tags: ["forêt", "rivière"],
}

function props(overrides: Partial<Parameters<typeof QuickView>[0]> = {}) {
  return {
    media,
    src: "https://cdn.example.test/foret.jpg",
    info,
    position: "3 / 12",
    inCart: false,
    owned: false,
    isFav: false,
    adding: false,
    licence: "WEB",
    onLicence: vi.fn(),
    hasPrev: true,
    hasNext: true,
    onPrev: vi.fn(),
    onNext: vi.fn(),
    onClose: vi.fn(),
    onAdd: vi.fn(),
    onBuy: vi.fn(),
    onFav: vi.fn(),
    onFullscreen: vi.fn(),
    onTag: vi.fn(),
    ...overrides,
  }
}

function buttonByLabel(label: string) {
  return Array.from(container.querySelectorAll("button")).find(
    (b) => b.getAttribute("aria-label") === label,
  )
}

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

describe("QuickView (extraction lot 8)", () => {
  it("affiche l'aperçu complet et câble les actions principales", async () => {
    const p = props()
    await render(<QuickView {...p} />)

    expect(getMock).toHaveBeenCalledWith(7)
    expect(container.textContent).toContain("La forêt d'Androy")
    expect(container.textContent).toContain("Nature · Photo · français")
    expect(container.textContent).toContain("M. Rakoto")
    expect(container.textContent).toContain("Sous-bois au lever du soleil.")
    expect(container.textContent).toContain("3 / 12")
    expect(container.textContent).toContain("Canon EOS R5")
    expect(container.textContent).toContain("800 × 600 px")
    expect(container.textContent).toContain(formatPrice(media))
    expect(container.textContent).toContain("agrandir la carte")

    const img = container.querySelector("img")
    expect(img?.getAttribute("src")).toBe("https://cdn.example.test/foret.jpg")
    expect(img?.getAttribute("alt")).toBe("La forêt d'Androy")

    const select = container.querySelector<HTMLSelectElement>("select")
    expect(select).not.toBeNull()
    expect(select?.disabled).toBe(false)
    expect(
      Array.from(select?.options ?? []).map((o) => o.textContent),
    ).toEqual(["Web", "Presse", "Impression", "Commercial", "Exclusive"])

    await click(buttonByText("Ajouter au panier"))
    expect(p.onAdd).toHaveBeenCalledTimes(1)
    await click(buttonByText("Acheter maintenant"))
    expect(p.onBuy).toHaveBeenCalledTimes(1)
    await click(buttonByLabel("Photo précédente"))
    expect(p.onPrev).toHaveBeenCalledTimes(1)
    await click(buttonByLabel("Photo suivante"))
    expect(p.onNext).toHaveBeenCalledTimes(1)
    await click(buttonByLabel("Plein écran"))
    expect(p.onFullscreen).toHaveBeenCalledTimes(1)
    await click(buttonByLabel("Ajouter aux favoris"))
    expect(p.onFav).toHaveBeenCalledTimes(1)
    await click(buttonByText("forêt"))
    expect(p.onTag).toHaveBeenCalledWith("forêt")
  })

  it("charge la classification et rend ses mots-clés cliquables", async () => {
    getMock.mockResolvedValue({
      idMedia: 7,
      idCategorie: 1,
      categorieLibelle: "Paysage",
      idNature: 2,
      natureLibelle: "Photo",
      langue: "fr",
      motsCles: ["mer", "plage"],
    })
    const p = props()
    await render(<QuickView {...p} />)

    expect(container.textContent).toContain("Classification")
    expect(container.textContent).toContain("Paysage")
    await click(buttonByText("#mer"))
    expect(p.onTag).toHaveBeenCalledWith("mer")
  })

  it("répond aux touches clavier (Échap, flèches selon les bornes)", async () => {
    const p = props({ hasPrev: false })
    await render(<QuickView {...p} />)

    expect(buttonByLabel("Photo précédente")).toBeUndefined()
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }))
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }))
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    })
    expect(p.onPrev).not.toHaveBeenCalled()
    expect(p.onNext).toHaveBeenCalledTimes(1)
    expect(p.onClose).toHaveBeenCalledTimes(1)
  })

  it("média déjà acquis et sans titre : achat verrouillé, repli « Sans titre »", async () => {
    const ownedMedia: Media = {
      ...media,
      titre: null,
      description: null,
      prix: null,
      prixWebAffiche: null,
      prixBaseAffiche: null,
      gpsLatitude: null,
      gpsLongitude: null,
    }
    const p = props({ media: ownedMedia, owned: true, isFav: true, src: "" })
    await render(<QuickView {...p} />)

    expect(container.textContent).toContain("Sans titre")
    expect(container.textContent).toContain(
      "Aucune description pour cette photo.",
    )
    expect(container.textContent).toContain("Prix (licence Web)")
    expect(container.textContent).not.toContain("agrandir la carte")

    const add = buttonByText("Déjà acquis")
    expect(add).not.toBeUndefined()
    expect((add as HTMLButtonElement).disabled).toBe(true)
    expect(buttonByText("Acheter maintenant")).toBeUndefined()

    const select = container.querySelector<HTMLSelectElement>("select")
    expect(select?.disabled).toBe(true)

    const fav = buttonByLabel("Retirer des favoris")
    expect(fav?.getAttribute("aria-pressed")).toBe("true")
  })
})
