// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { MediaTarifDto } from "../../services/mediaAdminService"
import type { Media } from "../../services/referenceService"
import { FixerPrixModal } from "./FixerPrixModal"

const { fixerMock, toastMock } = vi.hoisted(() => ({
  fixerMock: vi.fn(),
  toastMock: vi.fn(),
}))
vi.mock("../../services/commerceService", () => ({
  tarifApi: { fixer: fixerMock },
}))
vi.mock("../Toast", () => ({ useToast: () => ({ toast: toastMock }) }))
vi.mock("./MediaCards", () => ({ MediaTarifInsights: () => null }))
vi.mock("../mediatheque/ui", () => ({
  Modal: ({
    title,
    children,
    footer,
  }: {
    title: string
    children: React.ReactNode
    footer: React.ReactNode
  }) => (
    <div>
      <h2>{title}</h2>
      {children}
      {footer}
    </div>
  ),
  ghostBtn: {},
  primaryBtn: {},
  muted: {},
  inputCls: "",
  inputStyle: {},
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
  fixerMock.mockReset()
  toastMock.mockReset()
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
  prix: 12,
  devise: "USD",
  fichiers: [],
  liens: [],
} as unknown as Media

const tarifActuel: MediaTarifDto = {
  idMedia: 7,
  prixBase: 30,
  devise: "EUR",
  enVente: false,
}

function props(tarif: MediaTarifDto | null = tarifActuel) {
  return {
    media,
    tarifActuel: tarif,
    onClose: vi.fn(),
    onSaved: vi.fn(),
  }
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

async function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set
  await act(async () => {
    setter?.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

describe("FixerPrixModal (extraction lot 8)", () => {
  it("pré-remplit depuis le tarif actuel et enregistre la modification", async () => {
    fixerMock.mockResolvedValue(undefined)
    const p = props()
    await render(<FixerPrixModal {...p} />)

    expect(container.textContent).toContain("Fixer le prix · #7")
    expect(container.textContent).toContain("La forêt d'Androy — PHOTO")

    const prixInput =
      container.querySelector<HTMLInputElement>("input[type=\"number\"]")
    expect(prixInput?.value).toBe("30")
    const deviseSelect =
      container.querySelector<HTMLSelectElement>("select")
    expect(deviseSelect?.value).toBe("EUR")
    const enVente =
      container.querySelector<HTMLInputElement>("input[type=\"checkbox\"]")
    expect(enVente?.checked).toBe(false)

    await setInputValue(prixInput as HTMLInputElement, "25.5")
    await click(buttonByText("Enregistrer"))

    expect(fixerMock).toHaveBeenCalledWith(7, {
      prixBase: 25.5,
      devise: "EUR",
      enVente: false,
    })
    expect(toastMock).toHaveBeenCalledWith(
      "Prix média #7 : 25.50 EUR",
      "success",
    )
    expect(p.onSaved).toHaveBeenCalledTimes(1)
  })

  it("sans tarif actuel : repli sur le prix du média", async () => {
    const p = props(null)
    await render(<FixerPrixModal {...p} />)
    const prixInput =
      container.querySelector<HTMLInputElement>("input[type=\"number\"]")
    expect(prixInput?.value).toBe("12")
    const deviseSelect =
      container.querySelector<HTMLSelectElement>("select")
    expect(deviseSelect?.value).toBe("USD")
  })

  it("prix invalide : toast d'erreur et aucun appel API", async () => {
    const p = props()
    await render(<FixerPrixModal {...p} />)
    const prixInput =
      container.querySelector<HTMLInputElement>("input[type=\"number\"]")!
    await setInputValue(prixInput, "")
    await click(buttonByText("Enregistrer"))
    expect(toastMock).toHaveBeenCalledWith("Prix invalide", "error")
    expect(fixerMock).not.toHaveBeenCalled()
    expect(p.onSaved).not.toHaveBeenCalled()
  })

  it("échec API : toast Échec avec le message", async () => {
    fixerMock.mockRejectedValue(new Error("boom"))
    const p = props()
    await render(<FixerPrixModal {...p} />)
    await click(buttonByText("Enregistrer"))
    expect(toastMock).toHaveBeenCalledWith("Échec : boom", "error")
    expect(p.onSaved).not.toHaveBeenCalled()
  })

  it("Annuler ferme la modale sans enregistrer", async () => {
    const p = props()
    await render(<FixerPrixModal {...p} />)
    await click(buttonByText("Annuler"))
    expect(p.onClose).toHaveBeenCalledTimes(1)
    expect(fixerMock).not.toHaveBeenCalled()
  })
})

