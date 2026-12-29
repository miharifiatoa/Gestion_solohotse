// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useAppState, type MagazineIssue } from "./AppContext"

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

type AppState = ReturnType<typeof useAppState>

let latest: AppState

function Capture({ onClientAuth }: { onClientAuth: () => void }) {
  latest = useAppState({
    openClientAuth: onClientAuth,
    openEquipeAuth: () => {},
  })
  return null
}

const issue: MagazineIssue = {
  id: "issue-1",
  title: "Numéro test",
  issue: "N°1",
  date: "2026-01-01",
  summary: "Résumé",
  contents: [],
  price: 10,
  image: "",
}

let container: HTMLDivElement
let root: Root

function render(onClientAuth: () => void = () => {}) {
  if (!root) {
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  }
  act(() => {
    root.render(<Capture onClientAuth={onClientAuth} />)
  })
}

describe("AppContext — valeur mémoïsée (lot 4)", () => {
  afterEach(() => {
    act(() => root.unmount())
    root = (undefined as unknown as Root)
    container?.remove()
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it("conserve l'identité de la valeur tant que l'état ne change pas", () => {
    render()
    const first = latest
    // Re-rendu sans changement d'état (ex. modale ouverte dans App).
    render()
    expect(latest).toBe(first)

    act(() => latest.setPage("catalog"))
    expect(latest).not.toBe(first)
    expect(latest.page).toBe("catalog")
  })

  it("openClientAuth appelle toujours le handler le plus récent", () => {
    const premier = vi.fn()
    const second = vi.fn()
    render(premier)
    render(second)
    act(() => latest.openClientAuth())
    expect(second).toHaveBeenCalledTimes(1)
    expect(premier).not.toHaveBeenCalled()
    // openAuth est le même point d'entrée.
    act(() => latest.openAuth())
    expect(second).toHaveBeenCalledTimes(2)
  })

  it("les actions magazine gardent leurs gardes anti-doublon", () => {
    render()
    act(() => latest.addMagazineToCart(issue))
    expect(latest.magazineCart.map((i) => i.id)).toEqual(["issue-1"])
    act(() => latest.addMagazineToCart(issue))
    expect(latest.magazineCart).toHaveLength(1)

    act(() => latest.addMagazineOrder(issue))
    act(() => latest.addMagazineOrder(issue))
    expect(latest.magazineOrders).toHaveLength(1)

    act(() => latest.removeMagazineFromCart(issue.id))
    expect(latest.magazineCart).toHaveLength(0)
    act(() => latest.clearMagazineCart())
    expect(latest.magazineCart).toHaveLength(0)
  })
})
