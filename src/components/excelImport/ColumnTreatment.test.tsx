// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { Src } from "../../utils/excelImport"
import { ColumnTreatment } from "./ColumnTreatment"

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

const src: Src = { col: "Nom", sep: "-", mode: "first", n: 1 }

describe("ColumnTreatment (extraction lot 8)", () => {
  it("affiche le libellé et le sélecteur de source", async () => {
    await render(
      <ColumnTreatment
        label="Nom du bénéficiaire"
        headers={["Nom", "Ville"]}
        sheets={[]}
        sheetNames={[]}
        src={src}
        onChange={vi.fn()}
      />,
    )
    expect(container.textContent).toContain("Nom du bénéficiaire")
    const values = Array.from(container.querySelectorAll("option")).map(
      (o) => o.value,
    )
    expect(values).toContain("Nom")
    expect(values).toContain("Ville")
  })

  it("required : astérisque ajouté au libellé", async () => {
    await render(
      <ColumnTreatment
        label="Code"
        headers={["Code"]}
        sheets={[]}
        sheetNames={[]}
        src={src}
        onChange={vi.fn()}
        required
      />,
    )
    expect(container.textContent).toContain("Code *")
  })
})
