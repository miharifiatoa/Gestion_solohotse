// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { describe, expect, it } from "vitest"
import { GpsMap } from "./GpsMap"

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

describe("GpsMap", () => {
  it("construit l'iframe OpenStreetMap centrée sur le point, avec lien d'agrandissement", async () => {
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(<GpsMap lat={48.8566} lon={2.3522} />)
    })
    const iframe = container.querySelector("iframe")
    expect(iframe?.getAttribute("title")).toBe("Position de la photo")
    expect(iframe?.getAttribute("src")).toContain("marker=48.8566%2C2.3522")
    const link = container.querySelector("a")
    expect(link?.getAttribute("href")).toContain("mlat=48.8566")
    expect(container.textContent).toContain("agrandir la carte")
    await act(async () => root.unmount())
    container.remove()
  })
})
