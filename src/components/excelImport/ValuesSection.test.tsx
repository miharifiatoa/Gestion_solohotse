// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ExcelWorkbook } from "../../services/excelService"
import { EMPTY_CTX } from "../../utils/excelImport"
import type { SheetConfig, Store } from "./types"
import { ValuesSection } from "./ValuesSection"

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
      headers: ["Nom", "Valeur"],
      rows: [
        {
          data: {
            Nom: { formatted: "Rakoto Andry" },
            Valeur: { formatted: "42" },
          },
        },
      ],
      rawRows: [
        ["Nom", "Valeur"],
        ["Rakoto Andry", "42"],
      ],
      columnCount: 2,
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
    enabled: false,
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
    enabled: true,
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
    attributs: [],
    beneficiaires: [],
  },
} as unknown as Store

const rel = {
  attributsOfActivite: () => [],
  programmeOfActivite: () => undefined,
} as unknown as Store["rel"]

describe("ValuesSection (extraction lot 8)", () => {
  it("rend la section valeurs avec le sélecteur d'activité", async () => {
    const patch = vi.fn()
    await render(
      <ValuesSection
        cfg={cfg}
        wb={wb}
        sheetNames={["Feuille1"]}
        patch={patch}
        options={{}}
        rel={rel}
        store={store}
      />,
    )
    expect(container.textContent).toContain(
      "Valeurs (attributs & bénéficiaires)",
    )
    expect(container.textContent).toContain("Activité (existante)")
  })
})
