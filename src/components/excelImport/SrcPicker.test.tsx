// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ExcelSheet } from "../../services/excelService"
import { SHEET_CONST, type Src } from "../../utils/excelImport"
import { ColSelect, Preview, SrcPicker } from "./SrcPicker"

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

const srcNom: Src = { col: "Nom", sep: "-", mode: "first", n: 1 }

describe("Preview (extraction lot 7)", () => {
  it("affiche la source et le résultat extrait", async () => {
    await render(<Preview sample="Dupont-Marie" src={srcNom} />)
    expect(container.textContent).toContain("Source")
    expect(container.textContent).toContain("Dupont-Marie")
    expect(container.textContent).toContain("Dupont")
  })

  it("affiche ∅ quand l'extraction est vide (n hors plage)", async () => {
    await render(
      <Preview
        sample="Awa"
        src={{ col: "Nom", sep: "-", mode: "last", n: 3 }}
      />,
    )
    expect(container.textContent).toContain("∅")
  })
})

describe("ColSelect (extraction lot 7)", () => {
  it("liste les colonnes et les feuilles constantes", async () => {
    await render(
      <ColSelect
        headers={["Nom", "Ville"]}
        value=""
        onChange={vi.fn()}
        sheetNames={["Feuille1"]}
      />,
    )
    const values = Array.from(container.querySelectorAll("option")).map(
      (o) => o.value,
    )
    expect(values).toContain("Nom")
    expect(values).toContain("Ville")
    expect(values).toContain("@sheet")
    expect(values).toContain(`${SHEET_CONST}Feuille1`)
  })
})

describe("SrcPicker (extraction lot 7)", () => {
  it("affiche le sélecteur de séparateur et l'aperçu quand une colonne est choisie", async () => {
    const sheets = [
      {
        name: "Feuille1",
        headers: ["Nom"],
        rows: [
          {
            rowIndex: 0,
            data: { Nom: { raw: "Awa-Diop", formatted: "Awa-Diop" } },
            rawArray: [],
          },
        ],
      },
    ] as unknown as ExcelSheet[]
    await render(
      <SrcPicker
        headers={["Nom"]}
        sheets={sheets}
        sheetNames={["Feuille1"]}
        src={srcNom}
        onChange={vi.fn()}
      />,
    )
    expect(container.textContent).toContain("Entier")
    expect(container.textContent).toContain("Awa")
  })
})
