import { afterEach, describe, expect, it, vi } from "vitest"
import { fmtDate, periodStatus, pick } from "./data"

describe("data — pick", () => {
  it("retourne le premier champ non vide parmi les alias", () => {
    expect(pick({ a: "", b: 2, c: 3 }, "a", "b", "c")).toBe(2)
    expect(pick({ a: 0 }, "a")).toBe(0)
    expect(pick({ b: "x" }, "a", "b")).toBe("x")
  })

  it("retourne undefined sans ligne ni champ renseigné", () => {
    expect(pick(null, "a")).toBeUndefined()
    expect(pick(undefined, "a")).toBeUndefined()
    expect(pick({}, "a", "b")).toBeUndefined()
  })
})

describe("data — fmtDate", () => {
  it("affiche un tiret pour une valeur vide", () => {
    expect(fmtDate("")).toBe("—")
    expect(fmtDate(null)).toBe("—")
    expect(fmtDate(undefined)).toBe("—")
  })

  it("laisse les valeurs illisibles telles quelles", () => {
    expect(fmtDate("pas-une-date")).toBe("pas-une-date")
  })

  it("formate une date ISO en français", () => {
    const s = fmtDate("2024-01-15")
    expect(s).toContain("15")
    expect(s).toContain("2024")
  })
})

describe("data — periodStatus", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("déduit le statut des dates du programme", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2020-01-06T00:00:00Z"))
    expect(periodStatus("2020-01-01", "2020-01-11")).toEqual({
      label: "En cours",
      progress: 50,
    })

    vi.setSystemTime(new Date("2019-01-01T00:00:00Z"))
    expect(periodStatus("2020-01-01", "2020-01-11")).toEqual({
      label: "Planifié",
      progress: 0,
    })

    vi.setSystemTime(new Date("2021-01-01T00:00:00Z"))
    expect(periodStatus("2020-01-01", "2020-01-11")).toEqual({
      label: "Terminé",
      progress: 100,
    })
  })

  it("retourne un statut neutre pour des bornes invalides ou inversées", () => {
    expect(periodStatus()).toEqual({ label: "—", progress: null })
    expect(periodStatus("2020-01-11", "2020-01-01")).toEqual({
      label: "—",
      progress: null,
    })
    expect(periodStatus("n/a", "2020-01-01")).toEqual({
      label: "—",
      progress: null,
    })
  })
})
