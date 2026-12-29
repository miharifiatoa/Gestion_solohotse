// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandesTab } from "./CommandesTab"

const { useAppMock, toastMock } = vi.hoisted(() => ({
  useAppMock: vi.fn(),
  toastMock: vi.fn(),
}))
vi.mock("../../context/AppContext", () => ({ useApp: useAppMock }))
vi.mock("../Toast", () => ({
  useToast: () => ({ toast: toastMock }),
}))
vi.mock("../../hooks/useAcces", () => ({
  useAcces: () => ({ acces: null }),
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
    root?.render(<CommandesTab />)
  })
}

function mockApp(commandes: unknown[], refreshCommandes: () => Promise<void>) {
  useAppMock.mockReturnValue({
    commandes,
    refreshCommandes,
    confirmerPaiement: vi.fn().mockResolvedValue({ reference: "CMD-5", statut: "PAYEE" }),
    hasPermission: () => true,
    user: { permissions: ["ALL"] },
  })
}

beforeEach(() => {
  useAppMock.mockReset()
  toastMock.mockClear()
})

afterEach(async () => {
  if (root) {
    const r = root
    root = undefined
    await act(async () => r.unmount())
    container.remove()
  }
})

describe("CommandesTab (smoke test, contexte simulé)", () => {
  it("affiche l'état de chargement et recharge au montage", async () => {
    const refreshCommandes = vi.fn(() => new Promise<void>(() => {}))
    mockApp([], refreshCommandes)
    await render()
    expect(container.textContent).toContain("Mes commandes")
    expect(container.textContent).toContain("Chargement…")
    expect(refreshCommandes).toHaveBeenCalled()
  })

  it("affiche « Aucune commande » quand la liste est vide", async () => {
    mockApp([], vi.fn().mockResolvedValue(undefined))
    await render()
    expect(container.textContent).toContain("Aucune commande.")
  })

  it("affiche une commande avec sa référence et son statut", async () => {
    mockApp(
      [
        {
          idCommande: 5,
          reference: "CMD-5",
          statut: "EN_ATTENTE_PAIEMENT",
          montantTotal: 42,
          devise: "EUR",
          creeLe: "2026-01-15T10:00:00Z",
          lignes: [],
        },
      ],
      vi.fn().mockResolvedValue(undefined),
    )
    await render()
    expect(container.textContent).toContain("CMD-5")
    expect(container.textContent).toContain("42")
  })
})
