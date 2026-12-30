// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ExcelWorkbook } from "../../services/excelService"
import { GoalScreen } from "./GoalScreen"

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

function makeSheet(name: string, index: number) {
  return {
    name,
    index,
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
  }
}

const wb = {
  fileName: "test.xlsx",
  fileSize: 1,
  sheetCount: 2,
  parsedAt: new Date(),
  sheets: [makeSheet("Feuille1", 0), makeSheet("Feuille2", 1)],
} as unknown as ExcelWorkbook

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

describe("GoalScreen (extraction lot 8)", () => {
  it("affiche les onglets de feuilles et les trois objectifs", async () => {
    await render(
      <GoalScreen wb={wb} goal={null} setGoal={vi.fn()} onNext={vi.fn()} />,
    )
    expect(container.textContent).toContain("Feuille1")
    expect(container.textContent).toContain("Feuille2")
    expect(container.textContent).toContain("Objectif de l'import (global)")
    expect(container.textContent).toContain("Bénéficiaires")
    expect(container.textContent).toContain("Valeurs")
    expect(container.textContent).toContain("Mixte")
  })

  it("choix d'objectif : setGoal, puis Suivant : onNext", async () => {
    const setGoal = vi.fn()
    const onNext = vi.fn()
    await render(
      <GoalScreen wb={wb} goal={null} setGoal={setGoal} onNext={onNext} />,
    )
    await click(buttonByText("Mixte"))
    expect(setGoal).toHaveBeenCalledWith({
      target: "mixte",
      rootProgramme: undefined,
    })
    await click(buttonByText("Fixer l'objectif et choisir les feuilles"))
    expect(onNext).toHaveBeenCalledTimes(1)
  })
})
