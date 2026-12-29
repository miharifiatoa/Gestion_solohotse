import { afterEach, describe, expect, it, vi } from "vitest"
import { fixLocalHost, photoSrc } from "./mediaHelpers"

describe("mediaHelpers — photoSrc", () => {
  it("retourne une chaîne vide sans source", () => {
    expect(photoSrc()).toBe("")
    expect(photoSrc(null)).toBe("")
    expect(photoSrc("")).toBe("")
  })

  it("laisse les URLs absolues inchangées", () => {
    expect(photoSrc("https://cdn.example.test/a.jpg")).toBe(
      "https://cdn.example.test/a.jpg",
    )
    expect(photoSrc("blob:quelque-chose")).toBe("blob:quelque-chose")
    expect(photoSrc("data:image/png;base64,AAAA")).toBe(
      "data:image/png;base64,AAAA",
    )
  })

  it("construit l'URL Unsplash pour un identifiant hérité de la démo", () => {
    expect(photoSrc("photo-123")).toBe(
      "https://images.unsplash.com/photo-123?w=112&h=80&fit=crop&auto=format",
    )
  })
})

describe("mediaHelpers — fixLocalHost", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("remplace 127.0.0.1 par l'hôte de la page quand il est distant", () => {
    vi.stubGlobal("window", { location: { hostname: "example.test" } })
    expect(fixLocalHost("http://127.0.0.1:9000/a.jpg")).toBe(
      "http://example.test:9000/a.jpg",
    )
    expect(fixLocalHost("https://cdn.example.test/a.jpg")).toBe(
      "https://cdn.example.test/a.jpg",
    )
  })

  it("laisse les URLs relatives ou invalides inchangées", () => {
    vi.stubGlobal("window", { location: { hostname: "example.test" } })
    expect(fixLocalHost("/images/a.jpg")).toBe("/images/a.jpg")
    expect(fixLocalHost("pas une url")).toBe("pas une url")
  })
})
