import { describe, expect, it } from "vitest"
import { fmtDate, fmtVal } from "./formatters"

describe("formatters — fmtDate", () => {
  it("affiche un tiret pour une valeur vide", () => {
    expect(fmtDate()).toBe("—")
    expect(fmtDate(null)).toBe("—")
    expect(fmtDate("")).toBe("—")
  })

  it("laisse les valeurs illisibles telles quelles", () => {
    expect(fmtDate("invalid")).toBe("invalid")
  })

  it("formate une date ISO", () => {
    expect(fmtDate("2024-01-15")).toContain("2024")
  })
})

describe("formatters — fmtVal", () => {
  it("affiche un tiret pour null/undefined", () => {
    expect(fmtVal(null)).toBe("—")
    expect(fmtVal(undefined)).toBe("—")
  })

  it("convertit scalaires et objets en chaîne", () => {
    expect(fmtVal(12)).toBe("12")
    expect(fmtVal("texte")).toBe("texte")
    expect(fmtVal({ a: 1 })).toBe('{"a":1}')
  })
})
