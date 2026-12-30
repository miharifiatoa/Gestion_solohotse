// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { Opt } from "../../utils/excelImport"
import { OptionCard } from "./OptionCard"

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

const options: Opt[] = [
  { id: 1, label: "Alpha" },
  { id: 2, label: "Beta" },
  { id: 3, label: "Gamma" },
]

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

async function setSearch(value: string) {
  const input = container.querySelector<HTMLInputElement>(
    "input[placeholder=\"Rechercher…\"]",
  )
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set
  await act(async () => {
    setter?.call(input, value)
    input?.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

describe("OptionCard (extraction lot 8)", () => {
  it("sans sélection : placeholder, options et compteur affichés", async () => {
    await render(
      <OptionCard
        label="Activité"
        options={options}
        value=""
        onChange={vi.fn()}
      />,
    )
    expect(container.textContent).toContain("Activité")
    expect(container.textContent).toContain("— Aucun —")
    expect(container.textContent).toContain("Alpha")
    expect(container.textContent).toContain(
      "3 disponible(s) · liste partagée (store)",
    )
  })

  it("clic sur une option : onChange avec l'id en chaîne", async () => {
    const onChange = vi.fn()
    await render(
      <OptionCard
        label="Activité"
        options={options}
        value=""
        onChange={onChange}
      />,
    )
    await click(buttonByText("Beta"))
    expect(onChange).toHaveBeenCalledWith("2")
  })

  it("sélection active : puce affichée et bouton Retirer", async () => {
    const onChange = vi.fn()
    await render(
      <OptionCard
        label="Activité"
        options={options}
        value="2"
        onChange={onChange}
      />,
    )
    const clear = Array.from(container.querySelectorAll("button")).find(
      (b) => b.getAttribute("title") === "Retirer",
    )
    expect(clear).not.toBeUndefined()
    await click(clear)
    expect(onChange).toHaveBeenCalledWith("")
  })

  it("recherche : filtre la liste, message si aucun résultat", async () => {
    await render(
      <OptionCard
        label="Activité"
        options={options}
        value=""
        onChange={vi.fn()}
      />,
    )
    await setSearch("beta")
    expect(container.textContent).toContain("Beta")
    expect(container.textContent).not.toContain("Alpha")
    await setSearch("zzz")
    expect(container.textContent).toContain("Aucun résultat.")
  })

  it("detailOf : détail rendu à côté de l'option", async () => {
    await render(
      <OptionCard
        label="Activité"
        options={options}
        value=""
        onChange={vi.fn()}
        detailOf={(o) => `détail-${o.id}`}
      />,
    )
    expect(container.textContent).toContain("détail-3")
  })
})
