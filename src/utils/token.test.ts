import { afterEach, describe, expect, it, vi } from "vitest"
import { hasToken } from "./token"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("hasToken", () => {
  it("vrai quand un token est présent", () => {
    vi.stubGlobal("localStorage", { getItem: () => "abc" })
    expect(hasToken()).toBe(true)
  })

  it("faux sans token", () => {
    vi.stubGlobal("localStorage", { getItem: () => null })
    expect(hasToken()).toBe(false)
  })

  it("faux si localStorage lève (navigation privée)", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied")
      },
    })
    expect(hasToken()).toBe(false)
  })

  it("faux en l'absence de localStorage", () => {
    vi.stubGlobal("localStorage", undefined)
    expect(hasToken()).toBe(false)
  })
})
