// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import ErrorBoundary from "./ErrorBoundary"

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

function Boom(): never {
  throw new Error("boom")
}

let container: HTMLDivElement
let root: Root

function render(node: React.ReactNode) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root.render(node)
  })
}

describe("ErrorBoundary", () => {
  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
  })

  it("affiche les enfants quand aucun erreur ne survient", () => {
    render(
      <ErrorBoundary>
        <p>Contenu normal</p>
      </ErrorBoundary>,
    )
    expect(container.textContent).toContain("Contenu normal")
    expect(container.textContent).not.toContain("Une erreur est survenue")
  })

  it("affiche le message de secours quand un enfant plante", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(container.textContent).toContain("Une erreur est survenue")
    expect(container.textContent).toContain("Réessayer")
    expect(container.textContent).not.toContain("boom")
  })

  it("« Réessayer » réaffiche les enfants une fois l'erreur passée", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    let shouldThrow = true
    function Flaky() {
      if (shouldThrow) throw new Error("boom")
      return <p>Contenu récupéré</p>
    }
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>,
    )
    expect(container.textContent).toContain("Une erreur est survenue")

    shouldThrow = false
    const button = container.querySelector("button")
    act(() => button?.click())
    expect(container.textContent).toContain("Contenu récupéré")
  })
})
