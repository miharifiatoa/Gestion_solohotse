// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ExcelWorkbook } from "../../services/excelService"
import { EMPTY_CTX } from "../../utils/excelImport"
import { PlanSummary } from "./PlanSummary"
import type { ImportPlan, SheetConfig, Store } from "./types"

const { runMock } = vi.hoisted(() => ({ runMock: vi.fn() }))
vi.mock("./runImportBatch", () => ({ runImportBatch: runMock }))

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
  runMock.mockReset()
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
      headers: ["Nom"],
      rows: [],
      rawRows: [["Nom"]],
      columnCount: 1,
      rowCount: 3,
      stats: {},
    },
  ],
} as unknown as ExcelWorkbook

const sheetCfg: SheetConfig = {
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

const plan: ImportPlan = {
  wb,
  goal: { target: "mixte" },
  sheets: [sheetCfg],
}

const store = {} as unknown as Store

function buttonByText(text: string) {
  return Array.from(container.querySelectorAll("button")).find((b) =>
    b.textContent?.includes(text),
  )
}

async function click(el: Element | undefined) {
  await act(async () => {
    el?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

describe("PlanSummary (extraction lot 8)", () => {
  it("récapitulatif : objectif, feuilles et lignes", async () => {
    await render(
      <PlanSummary
        plan={plan}
        onClose={vi.fn()}
        onBack={vi.fn()}
        store={store}
      />,
    )
    expect(container.textContent).toContain("Récapitulatif de l'import")
    expect(container.textContent).toContain("Mixte")
    expect(container.textContent).toContain("« Feuille1 »")
    expect(container.textContent).toContain("3 ligne(s)")
    expect(container.textContent).toContain("bénéficiaires + valeurs")
  })

  it("Retour appelle onBack ; envoi appelle runImportBatch puis Terminer ferme", async () => {
    runMock.mockResolvedValue([
      { label: "Feuille1", created: 2, existing: 1, errors: [] },
    ])
    const onClose = vi.fn()
    const onBack = vi.fn()
    await render(
      <PlanSummary
        plan={plan}
        onClose={onClose}
        onBack={onBack}
        store={store}
      />,
    )

    await click(buttonByText("← Retour"))
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(runMock).not.toHaveBeenCalled()

    await click(buttonByText("Envoyer tout au backend"))
    expect(runMock).toHaveBeenCalledTimes(1)
    expect(runMock.mock.calls[0]?.[0]).toBe(plan)
    expect(runMock.mock.calls[0]?.[1]).toBe(store)

    await click(buttonByText("Terminer"))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
