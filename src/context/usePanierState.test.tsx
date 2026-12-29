// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Page } from "../App"
import type { PanierDto } from "../services/commerceService"
import type { Photo } from "./AppContext"
import { usePanierState } from "./usePanierState"

const { ajouterMock, getMock, retirerMock, viderMock } = vi.hoisted(() => ({
  ajouterMock: vi.fn(),
  getMock: vi.fn(),
  retirerMock: vi.fn(),
  viderMock: vi.fn(),
}))
vi.mock("../services/commerceService", () => ({
  panierApi: {
    ajouter: ajouterMock,
    get: getMock,
    retirer: retirerMock,
    vider: viderMock,
  },
}))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

type PanierState = ReturnType<typeof usePanierState>
let latest: PanierState
const setPageMock = vi.fn<(page: Page) => void>()

function Capture() {
  latest = usePanierState(setPageMock)
  return null
}

let container: HTMLDivElement
let root: Root | undefined

async function render() {
  if (!root) {
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  }
  await act(async () => {
    root?.render(<Capture />)
  })
}

const photo = (id: string, devise?: string) =>
  ({ id, title: `Media ${id}`, price: 10, devise }) as unknown as Photo

const dtoVelo = {
  lignes: [
    {
      idMedia: 42,
      idLigne: 7,
      titre: "Vélo",
      prixUnitaire: 10,
      quantite: 1,
      licence: "WEB",
      devise: "EUR",
      erreur: null,
    },
  ],
  total: 10,
  devise: "EUR",
} as unknown as PanierDto

const seedItem = (id: string, idLigne?: number, licence = "WEB") => ({
  photo: { id, title: `Media ${id}`, price: 10, devise: "USD" },
  quantity: 1,
  licence,
  devise: "USD",
  ...(idLigne ? { idLigne } : {}),
})

beforeEach(() => {
  localStorage.clear()
  ajouterMock.mockReset()
  getMock.mockReset()
  retirerMock.mockReset()
  viderMock.mockReset()
  setPageMock.mockClear()
})

afterEach(async () => {
  if (root) {
    const r = root
    root = undefined
    await act(async () => r.unmount())
    container.remove()
  }
})

describe("usePanierState", () => {
  it("ajout local sans jeton : append dédupliqué, devise USD par défaut", async () => {
    await render()
    await act(async () => {
      await latest.addToCart(photo("42"))
      await latest.addToCart(photo("42"))
    })
    expect(latest.cart).toHaveLength(1)
    expect(latest.cart[0].photo.devise).toBe("USD")
    expect(latest.cart[0].licence).toBe("WEB")
    expect(latest.cartTotal).toBe(10)
    expect(ajouterMock).not.toHaveBeenCalled()
  })

  it("ajout serveur avec jeton : le DTO de réponse pilote le panier et les totaux", async () => {
    localStorage.setItem("token", "jeton")
    ajouterMock.mockResolvedValue(dtoVelo)
    await render()
    await act(async () => {
      await latest.addToCart(photo("42", "EUR"))
    })
    expect(ajouterMock).toHaveBeenCalledWith(42, "WEB")
    expect(latest.cart).toHaveLength(1)
    expect(latest.cart[0].idLigne).toBe(7)
    expect(latest.cart[0].prixUnitaire).toBe(10)
    expect(latest.cartTotal).toBe(10)
    expect(latest.cartDevise).toBe("EUR")
  })

  it("retrait et changement de licence en local", async () => {
    await render()
    await act(async () => {
      await latest.addToCart(photo("42"))
    })
    // Séparé comme dans l'UI réelle : changeLicence lit le panier via
    // cartRef, rafraîchi au rendu suivant l'ajout.
    await act(async () => {
      await latest.changeLicence("42", "PRESSE")
    })
    expect(latest.cart[0].licence).toBe("PRESSE")
    await act(async () => {
      await latest.removeFromCart("42")
    })
    expect(latest.cart).toEqual([])
  })

  it("buyNow navigue vers le paiement après ajout", async () => {
    await render()
    await act(async () => {
      await latest.buyNow(photo("42"))
    })
    expect(latest.cart).toHaveLength(1)
    expect(setPageMock).toHaveBeenCalledWith("checkout")
  })

  it("clearServerLines ne conserve que les lignes locales (déconnexion)", async () => {
    localStorage.setItem(
      "sh_cart",
      JSON.stringify([seedItem("42", 3), seedItem("x1")]),
    )
    await render()
    expect(latest.cart).toHaveLength(2)
    await act(async () => {
      latest.clearServerLines()
    })
    expect(latest.cart.map((i) => i.photo.id)).toEqual(["x1"])
  })

  it("syncLocalToServer pousse les lignes locales à identifiant serveur", async () => {
    localStorage.setItem("token", "jeton")
    localStorage.setItem(
      "sh_cart",
      JSON.stringify([seedItem("42", undefined, "PRESSE")]),
    )
    ajouterMock.mockResolvedValue(dtoVelo)
    await render()
    await act(async () => {
      await latest.syncLocalToServer()
    })
    expect(ajouterMock).toHaveBeenCalledWith(42, "PRESSE")
    expect(getMock).not.toHaveBeenCalled()
    expect(latest.cart[0].idLigne).toBe(7)
    expect(latest.cartBusy).toBe(false)
  })
})
