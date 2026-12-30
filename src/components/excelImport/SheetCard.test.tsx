// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ExcelSheet, ExcelWorkbook } from "../../services/excelService"
import { EMPTY_CTX } from "../../utils/excelImport"
import { CardGrid, SheetCard } from "./SheetCard"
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

const sheet = {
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
} as unknown as ExcelSheet

const wb = {
  fileName: "test.xlsx",
  fileSize: 1,
  sheetCount: 1,
  parsedAt: new Date(),
  sheets: [sheet],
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

describe("SheetCard (extraction lot 8)", () => {
  it("ouverte : nom, dimensions, statut et sections bénéficiaires/valeurs", async () => {
    const onToggle = vi.fn()
    await render(
      <SheetCard
        cfg={cfg}
        open
        onToggle={onToggle}
        onPatch={vi.fn()}
        sheet={sheet}
        wb={wb}
        sheetNames={["Feuille1"]}
        options={{}}
        rel={rel}
        store={store}
      />,
    )
    expect(container.textContent).toContain("Feuille1")
    expect(container.textContent).toContain("1 × 2")
    expect(container.textContent).toContain("Configurée")
    expect(container.textContent).toContain("Bénéficiaires")
    expect(container.textContent).toContain(
      "Valeurs (attributs & bénéficiaires)",
    )

    const header = container.querySelector("button[aria-expanded=\"true\"]")
    expect(header).not.toBeNull()
    await act(async () => {
      header?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it("fermée : les sections ne sont pas rendues", async () => {
    await render(
      <SheetCard
        cfg={cfg}
        open={false}
        onToggle={vi.fn()}
        onPatch={vi.fn()}
        sheet={sheet}
        wb={wb}
        sheetNames={["Feuille1"]}
        options={{}}
        rel={rel}
        store={store}
      />,
    )
    expect(container.textContent).toContain("Feuille1")
    expect(container.textContent).not.toContain("Nom complet")
  })
})

describe("CardGrid (extraction lot 8)", () => {
  it("en-tête avec compteur et objectif, carte de la feuille présente", async () => {
    await render(
      <CardGrid
        wb={wb}
        configs={{ 0: cfg }}
        openSheet={0}
        setOpenSheet={vi.fn()}
        patchSheet={vi.fn()}
        goal={{ target: "mixte" }}
        options={{}}
        rel={rel}
        store={store}
      />,
    )
    expect(container.textContent).toContain("Feuilles du classeur")
    expect(container.textContent).toContain("1/1 configurée(s)")
    expect(container.textContent).toContain("Mixte")
    expect(container.textContent).toContain("Feuille1")
  })
})
