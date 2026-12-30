// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TarifsTab } from "./TarifsTab"

const { grilleMock, fixerBaseMock, licencesMock, toastMock } = vi.hoisted(
  () => ({
    grilleMock: vi.fn(),
    fixerBaseMock: vi.fn(),
    licencesMock: vi.fn(),
    toastMock: vi.fn(),
  }),
)
vi.mock("../../services/commerceService", () => ({
  tarifApi: { grille: grilleMock, fixerBase: fixerBaseMock },
}))
vi.mock("../../hooks/useLicences", () => ({ useLicences: licencesMock }))
vi.mock("../Toast", () => ({ useToast: () => ({ toast: toastMock }) }))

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
  grilleMock.mockReset()
  fixerBaseMock.mockReset()
  licencesMock.mockReset()
  toastMock.mockReset()
  licencesMock.mockReturnValue({ licences: [], loading: false })
})

function buttonByText(text: string) {
  return Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === text,
  )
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

describe("TarifsTab (extraction lot 8)", () => {
  it("chargement : « Chargement… » tant que la grille n'arrive pas", async () => {
    grilleMock.mockReturnValue(new Promise(() => {}))
    await render(<TarifsTab />)
    expect(container.textContent).toContain("Chargement…")
    expect(container.textContent).toContain("Prix de base par type de média")
  })

  it("grille et licences vides : messages explicites", async () => {
    grilleMock.mockResolvedValue([])
    await render(<TarifsTab />)
    expect(container.textContent).toContain("Aucun tarif de base.")
    expect(container.textContent).toContain("Aucune licence.")
  })

  it("ligne tarifaire : modification puis Enregistrer", async () => {
    grilleMock.mockResolvedValue([
      { typeMedia: "PHOTO", prix: 10, devise: "EUR" },
    ])
    licencesMock.mockReturnValue({
      licences: [
        {
          code: "WEB",
          libelle: "Usage web",
          coefficient: 1,
          variante: "WEB",
          actif: true,
          exclusive: false,
        },
      ],
      loading: false,
    })
    fixerBaseMock.mockResolvedValue({
      typeMedia: "PHOTO",
      prix: 20,
      devise: "EUR",
    })
    await render(<TarifsTab />)

    expect(container.textContent).toContain("PHOTO")
    expect(container.textContent).toContain("Usage web")

    const prixInput =
      container.querySelector<HTMLInputElement>("input[type=\"number\"]")
    expect(prixInput?.value).toBe("10")
    const save = buttonByText("Enregistrer") as HTMLButtonElement
    expect(save.disabled).toBe(true)

    await setInputValue(prixInput as HTMLInputElement, "20")
    expect(save.disabled).toBe(false)

    await act(async () => {
      save.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    expect(fixerBaseMock).toHaveBeenCalledWith("PHOTO", {
      prixBase: 20,
      devise: "EUR",
    })
    expect(toastMock).toHaveBeenCalledWith(
      "Prix de base PHOTO mis à jour",
      "success",
    )
  })

  it("erreur de chargement : message affiché", async () => {
    grilleMock.mockRejectedValue(new Error("boom"))
    await render(<TarifsTab />)
    expect(container.textContent).toContain("boom")
  })
})
