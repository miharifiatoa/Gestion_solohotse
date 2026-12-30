// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ExcelWorkbook } from "../../services/excelService"
import { EMPTY_CTX } from "../../utils/excelImport"
import { BenefSection } from "./BenefSection"
import type { SheetConfig, Store } from "./types"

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

const wb = {
  fileName: "test.xlsx",
  fileSize: 1,
  sheetCount: 1,
  parsedAt: new Date(),
  sheets: [
    {
      name: "Feuille1",
      index: 0,
      headers: ["Nom", "Code", "Téléphone"],
      rows: [
        {
          data: {
            Nom: { formatted: "Rakoto Andry" },
            Code: { formatted: "R1" },
            Téléphone: { formatted: "034" },
          },
        },
      ],
      rawRows: [
        ["Nom", "Code", "Téléphone"],
        ["Rakoto Andry", "R1", "034"],
      ],
      columnCount: 3,
      rowCount: 1,
      stats: {},
    },
  ],
} as unknown as ExcelWorkbook

const cfg: SheetConfig = {
  sheetIndex: 0,
  sheetName: "Feuille1",
  enabled: true,
  ctx: EMPTY_CTX,
  benef: {
    enabled: true,
    match: "nom",
    cols: {},
    identCol: { col: "Nom", sep: "-", mode: "first", n: 1 },
    zoneCols: {},
    niveau: "",
    createZones: false,
    autoCode: false,
    groupement: "",
    localisation: "",
  },
  values: {
    enabled: false,
    activite: "",
    existingAttrs: {},
    newAttrs: [],
    multi: false,
    autoLinkGroupement: false,
  },
}

const store = {
  data: {
    niveaux: [],
    localisations: [],
    groupements: [],
    programmes: [],
    activites: [],
    beneficiaires: [],
  },
} as unknown as Store

const rel = {} as unknown as Store["rel"]

describe("BenefSection (extraction lot 8)", () => {
  it("rend la section bénéficiaires avec ses champs de colonnes", async () => {
    await render(
      <BenefSection
        cfg={cfg}
        wb={wb}
        sheetNames={["Feuille1"]}
        patch={vi.fn()}
        rel={rel}
        store={store}
      />,
    )
    expect(container.textContent).toContain("Bénéficiaires")
    expect(container.textContent).toContain("Nom complet")
    expect(container.textContent).toContain("Téléphone")
    expect(container.textContent).toContain("E-mail")
    expect(container.textContent).toContain(
      "Zones : une colonne par niveau (du plus haut au plus bas)",
    )
    expect(container.textContent).toContain(
      "Niveau de rattachement des groupements",
    )
  })
})
