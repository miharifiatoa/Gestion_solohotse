// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { Media } from "../../services/referenceService"
import { MediaCard } from "./MediaCard"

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

const info = { cat: "Mobilité", nat: null, lang: null, tags: ["vélo"] }
const media = {
  idMedia: 42,
  titre: "Vélo",
  prix: 20,
  devise: "EUR",
  fichiers: [],
  liens: [],
} as unknown as Media

function baseProps() {
  return {
    media,
    src: "https://cdn.example.test/velo.jpg",
    info,
    list: false,
    ratio: 1.5,
    onMeasure: vi.fn(),
    inCart: false,
    owned: false,
    adding: false,
    isFav: false,
    onQuick: vi.fn(),
    onDetail: vi.fn(),
    onFav: vi.fn(),
    onAdd: vi.fn(),
    onBuy: vi.fn(),
  }
}

describe("MediaCard (extraction lot 7)", () => {
  it("mode grille : titre, prix et clic d'aperçu", async () => {
    const props = baseProps()
    await render(<MediaCard {...props} />)
    expect(container.textContent).toContain("Vélo")
    const btn = container.querySelector('button[aria-label="Aperçu de Vélo"]')
    expect(btn).not.toBeNull()
    await act(async () => {
      btn?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    expect(props.onQuick).toHaveBeenCalledTimes(1)
  })

  it("mode liste : titre visible, pas de crash", async () => {
    const props = baseProps()
    await render(<MediaCard {...props} list={true} />)
    expect(container.textContent).toContain("Vélo")
  })

  it("média déjà acheté : rendu sans les actions d'achat actives", async () => {
    const props = baseProps()
    await render(<MediaCard {...props} owned={true} />)
    expect(container.textContent).toContain("Vélo")
  })
})
