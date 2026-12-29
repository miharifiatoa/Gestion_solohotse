// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { CommandeDto, PanierDto } from "../services/commerceService"
import { useCommandesState } from "./useCommandesState"

const { mesCommandesMock, passerMock, confirmerMock, panierGetMock } =
  vi.hoisted(() => ({
    mesCommandesMock: vi.fn(),
    passerMock: vi.fn(),
    confirmerMock: vi.fn(),
    panierGetMock: vi.fn(),
  }))
vi.mock("../services/commerceService", () => ({
  commandeApi: {
    mesCommandes: mesCommandesMock,
    passer: passerMock,
    confirmerPaiement: confirmerMock,
  },
  panierApi: { get: panierGetMock },
}))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

type CommandesState = ReturnType<typeof useCommandesState>
let latest: CommandesState
const applyPanierMock = vi.fn()

function Capture() {
  latest = useCommandesState(applyPanierMock)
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

const commande = (
  idCommande: number,
  statut: string,
  mediaIds: number[] = [],
) =>
  ({
    idCommande,
    statut,
    lignes: mediaIds.map((idMedia) => ({ idMedia })),
  }) as unknown as CommandeDto

beforeEach(() => {
  localStorage.clear()
  mesCommandesMock.mockReset()
  passerMock.mockReset()
  confirmerMock.mockReset()
  panierGetMock.mockReset()
  applyPanierMock.mockReset()
})

afterEach(async () => {
  if (root) {
    const r = root
    root = undefined
    await act(async () => r.unmount())
    container.remove()
  }
})

describe("useCommandesState", () => {
  it("sans jeton, refresh ne fait rien", async () => {
    await render()
    await act(async () => {
      await latest.refreshCommandes()
    })
    expect(mesCommandesMock).not.toHaveBeenCalled()
    expect(latest.commandes).toEqual([])
  })

  it("refresh charge les commandes ; orders ne garde que les PAYEE", async () => {
    localStorage.setItem("token", "jeton")
    mesCommandesMock.mockResolvedValue([
      commande(1, "PAYEE", [42, 7]),
      commande(2, "EN_ATTENTE", [9]),
      commande(3, "PAYEE", [42]),
    ])
    await render()
    await act(async () => {
      await latest.refreshCommandes()
    })
    expect(latest.commandes).toHaveLength(3)
    expect(latest.orders).toEqual(["42", "7"])
  })

  it("passerCommande prépend la commande et recharge le panier", async () => {
    const nouvelle = commande(9, "EN_ATTENTE")
    const dto = { lignes: [], total: 0 } as unknown as PanierDto
    passerMock.mockResolvedValue(nouvelle)
    panierGetMock.mockResolvedValue(dto)
    mesCommandesMock.mockResolvedValue([commande(9, "EN_ATTENTE")])
    await render()
    await act(async () => {
      await latest.refreshCommandes()
    })
    let retour: CommandeDto | undefined
    await act(async () => {
      retour = await latest.passerCommande()
    })
    expect(retour).toBe(nouvelle)
    expect(latest.commandes.map((c) => c.idCommande)).toEqual([9])
    expect(applyPanierMock).toHaveBeenCalledWith(dto)
  })

  it("confirmerPaiement fusionne la réponse dans la commande existante", async () => {
    localStorage.setItem("token", "jeton")
    mesCommandesMock.mockResolvedValue([
      commande(1, "EN_ATTENTE"),
      commande(2, "EN_ATTENTE"),
    ])
    confirmerMock.mockResolvedValue({
      idCommande: 2,
      statut: "PAYEE",
      lignes: [],
    })
    await render()
    await act(async () => {
      await latest.refreshCommandes()
      await latest.confirmerPaiement(2, "REF-1")
    })
    expect(confirmerMock).toHaveBeenCalledWith(2, "REF-1")
    expect(latest.commandes[0].statut).toBe("EN_ATTENTE")
    expect(latest.commandes[1].statut).toBe("PAYEE")
  })

  it("resetCommandes vide la liste (déconnexion)", async () => {
    localStorage.setItem("token", "jeton")
    mesCommandesMock.mockResolvedValue([commande(1, "PAYEE", [1])])
    await render()
    await act(async () => {
      await latest.refreshCommandes()
    })
    await act(async () => {
      latest.resetCommandes()
    })
    expect(latest.commandes).toEqual([])
    expect(latest.orders).toEqual([])
  })
})
