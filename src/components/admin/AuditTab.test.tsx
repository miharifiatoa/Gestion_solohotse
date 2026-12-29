// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AuditTab } from "./AuditTab"

const { listMock } = vi.hoisted(() => ({ listMock: vi.fn() }))
vi.mock("../../services/commerceService", () => ({
  auditApi: { list: listMock },
}))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root | undefined

async function render() {
  if (!root) {
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  }
  await act(async () => {
    root?.render(<AuditTab />)
  })
}

beforeEach(() => {
  listMock.mockReset()
})

afterEach(async () => {
  if (root) {
    const r = root
    root = undefined
    await act(async () => r.unmount())
    container.remove()
  }
})

describe("AuditTab (smoke test, service simulé)", () => {
  it("affiche l'état de chargement pendant l'appel", async () => {
    listMock.mockImplementation(() => new Promise(() => {}))
    await render()
    expect(listMock).toHaveBeenCalledWith({ page: 0, size: 25 })
    expect(container.textContent).toContain("Chargement…")
  })

  it("affiche « Aucune entrée » sur une page vide", async () => {
    listMock.mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 1,
    })
    await render()
    expect(container.textContent).toContain("Aucune entrée.")
  })

  it("affiche les entrées du journal", async () => {
    listMock.mockResolvedValue({
      content: [
        {
          idLog: 1,
          creeLe: "2026-01-15T10:00:00Z",
          acteur: "Awa",
          action: "CREATE",
          entite: "Media",
          idEntite: 5,
          details: "Création pièce",
        },
      ],
      totalElements: 1,
      totalPages: 1,
    })
    await render()
    expect(container.textContent).toContain("Awa")
    expect(container.textContent).toContain("CREATE")
    expect(container.textContent).toContain("Media #5")
    expect(container.textContent).toContain("Création pièce")
  })

  it("affiche l'erreur quand le journal est inaccessible", async () => {
    listMock.mockRejectedValue(new Error("Permission refusée"))
    await render()
    expect(container.textContent).toContain("Permission refusée")
  })
})
