// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { MagazineIssue } from "./AppContext"
import { useMagazineState } from "./useMagazineState"

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

type MagazineState = ReturnType<typeof useMagazineState>
let latest: MagazineState

function Capture() {
  latest = useMagazineState()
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

const issue = (id: string) => ({ id }) as unknown as MagazineIssue

beforeEach(() => {
  localStorage.clear()
})

afterEach(async () => {
  if (root) {
    const r = root
    root = undefined
    await act(async () => r.unmount())
    container.remove()
  }
})

describe("useMagazineState", () => {
  it("relit le panier magazine persisté au démarrage", async () => {
    localStorage.setItem("sh_magazine_cart", JSON.stringify([{ id: "m9" }]))
    await render()
    expect(latest.magazineCart.map((i) => i.id)).toEqual(["m9"])
    expect(latest.magazineOrders).toEqual([])
  })

  it("ajoute sans doublon, persiste, retire et vide", async () => {
    await render()
    await act(async () => {
      latest.addMagazineToCart(issue("m1"))
      latest.addMagazineToCart(issue("m1"))
      latest.addMagazineToCart(issue("m2"))
    })
    expect(latest.magazineCart.map((i) => i.id)).toEqual(["m1", "m2"])
    expect(localStorage.getItem("sh_magazine_cart")).toContain('"id":"m2"')

    await act(async () => {
      latest.removeMagazineFromCart("m1")
    })
    expect(latest.magazineCart.map((i) => i.id)).toEqual(["m2"])

    await act(async () => {
      latest.clearMagazineCart()
    })
    expect(latest.magazineCart).toEqual([])
    expect(localStorage.getItem("sh_magazine_cart")).toBe("[]")
  })

  it("les commandes magazine sont dédupliquées et indépendantes du panier", async () => {
    await render()
    await act(async () => {
      latest.addMagazineOrder(issue("m1"))
      latest.addMagazineOrder(issue("m1"))
      latest.addMagazineOrder(issue("m2"))
    })
    expect(latest.magazineOrders.map((i) => i.id)).toEqual(["m1", "m2"])
    expect(latest.magazineCart).toEqual([])
  })
})
