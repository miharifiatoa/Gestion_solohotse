import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  convertFromUsd,
  detectUserDevise,
  fetchExchangeRates,
  fmtMoney,
  setUserDevise,
  type ExchangeRates,
} from "./deviseService"

const rates: ExchangeRates = {
  base: "USD",
  date: "2026-01-01",
  rates: { USD: 1, EUR: 0.5, MGA: 4000 },
  fetchedAt: 0,
}

function stubLocalStorage() {
  const store = new Map<string, string>()
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  })
  return store
}

describe("deviseService — formatage", () => {
  it("affiche un tiret pour un montant absent", () => {
    expect(fmtMoney(null, "EUR")).toBe("—")
    expect(fmtMoney(undefined, "EUR")).toBe("—")
    expect(fmtMoney(undefined, undefined)).toBe("—")
  })

  it("formate un montant dans la devise demandée", () => {
    expect(fmtMoney(10, "EUR")).toContain("€")
    expect(fmtMoney(10, "EUR")).toContain("10")
  })

  it("retombe sur le code devise pour un code invalide rejeté par Intl", () => {
    expect(fmtMoney(10, "EURO")).toContain("EURO")
  })
})

describe("deviseService — conversion", () => {
  it("convertit depuis USD avec les taux fournis", async () => {
    await expect(convertFromUsd(100, "EUR", rates)).resolves.toBe(50)
    await expect(convertFromUsd(2, "MGA", rates)).resolves.toBe(8000)
    await expect(convertFromUsd(100, "usd", rates)).resolves.toBe(100)
  })

  it("laisse le montant inchangé pour une devise sans taux", async () => {
    await expect(convertFromUsd(100, "ZZZ", rates)).resolves.toBe(100)
  })
})

describe("deviseService — taux de change (fetch simulé)", () => {
  beforeEach(() => {
    stubLocalStorage()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("utilise la réponse de l'API et force USD = 1", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          base: "USD",
          date: "2026-01-01",
          rates: { EUR: 0.9 },
        }),
      })),
    )
    const r = await fetchExchangeRates(true)
    expect(r.base).toBe("USD")
    expect(r.rates.EUR).toBe(0.9)
    expect(r.rates.USD).toBe(1)
  })

  it("retombe sur les taux statiques quand l'API est indisponible", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("hors ligne")
      }),
    )
    const r = await fetchExchangeRates(true)
    expect(r.base).toBe("USD")
    expect(r.rates.USD).toBe(1)
    expect(r.rates.EUR).toBe(0.92)
    expect(r.rates.MGA).toBe(4575)
  })
})

describe("deviseService — devise de l'utilisateur", () => {
  beforeEach(() => {
    stubLocalStorage()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("respecte le choix manuel sauvegardé", () => {
    setUserDevise("eur")
    expect(detectUserDevise()).toBe("EUR")
  })

  it("ignore une préférence sauvegardée invalide et retombe sur USD", () => {
    setUserDevise("EUROS")
    expect(detectUserDevise()).toBe("USD")
  })
})
