/**
 * Service devise avec :
 * - USD comme devise par défaut
 * - Taux de change en temps réel via Frankfurter (gratuit, sans clé)
 * - Détection automatique de la devise du visiteur
 * - Formatage localisé avec Intl.NumberFormat
 */

const DEFAULT_DEVISE = "USD"
const FRANKFURTER_API = "https://api.frankfurter.dev/v2"
const CACHE_KEY = "sh_exchange_rates"
const CACHE_TTL_MS = 1000 * 60 * 60 // 1 heure

// ═══════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════

export interface ExchangeRates {
  base: string
  date: string
  rates: Record<string, number>
  fetchedAt: number
}

export interface DeviseInfo {
  code: string
  libelle: string
  symbole: string
  tauxVersUsd: number // 1 USD = X devise
}

// ═══════════════════════════════════════════════════════════════════
// Cache local (localStorage + mémoire)
// ═══════════════════════════════════════════════════════════════════

let _memoryCache: ExchangeRates | null = null

function loadFromStorage(): ExchangeRates | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ExchangeRates
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) return null
    return parsed
  } catch {
    return null
  }
}

function saveToStorage(rates: ExchangeRates) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(rates))
  } catch {
    /* quota plein */
  }
}

// ═══════════════════════════════════════════════════════════════════
// Récupération des taux
// ═══════════════════════════════════════════════════════════════════

/**
 * Récupère les taux de change depuis Frankfurter (base USD).
 * Cache en mémoire + localStorage (TTL 1h).
 */
export async function fetchExchangeRates(
  force = false,
): Promise<ExchangeRates> {
  if (
    !force &&
    _memoryCache &&
    Date.now() - _memoryCache.fetchedAt < CACHE_TTL_MS
  ) {
    return _memoryCache
  }

  if (!force) {
    const cached = loadFromStorage()
    if (cached) {
      _memoryCache = cached
      return cached
    }
  }

  try {
    const res = await fetch(`${FRANKFURTER_API}/rates?base=${DEFAULT_DEVISE}`)
    if (!res.ok) throw new Error(`Frankfurter HTTP ${res.status}`)
    const data = await res.json()

    const rates: ExchangeRates = {
      base: data.base ?? DEFAULT_DEVISE,
      date: data.date ?? new Date().toISOString().slice(0, 10),
      rates: { ...data.rates, [DEFAULT_DEVISE]: 1 }, // USD = 1
      fetchedAt: Date.now(),
    }

    _memoryCache = rates
    saveToStorage(rates)
    return rates
  } catch (e) {
    console.warn("Impossible de récupérer les taux de change :", e)
    // Fallback : taux statiques si l'API est indisponible
    return {
      base: DEFAULT_DEVISE,
      date: new Date().toISOString().slice(0, 10),
      rates: {
        USD: 1,
        EUR: 0.92,
        MGA: 4575,
        GBP: 0.78,
        CAD: 1.36,
        CHF: 0.88,
        JPY: 150,
      },
      fetchedAt: Date.now(),
    }
  }
}

// ═══════════════════════════════════════════════════════════════════
// Détection de la devise du visiteur
// ═══════════════════════════════════════════════════════════════════

/**
 * Détecte la devise préférée du visiteur :
 * 1. Devise sauvegardée dans localStorage (choix manuel)
 * 2. Devise du navigateur (Intl.DateTimeFormat)
 * 3. Devise par défaut (USD)
 */
export function detectUserDevise(): string {
  try {
    // 1. Choix manuel sauvegardé
    const saved = localStorage.getItem("sh_devise_pref")
    if (saved && /^[A-Z]{3}$/.test(saved)) return saved

    // 2. Devise du navigateur
    const locale = navigator.language || "en-US"
    const currency = new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "USD",
    }).resolvedOptions().currency

    if (currency && /^[A-Z]{3}$/.test(currency)) return currency
  } catch {
    /* ignore */
  }

  return DEFAULT_DEVISE
}

/** Sauvegarde le choix manuel de devise de l'utilisateur. */
export function setUserDevise(code: string) {
  try {
    localStorage.setItem("sh_devise_pref", code.toUpperCase())
  } catch {
    /* ignore */
  }
}

// ═══════════════════════════════════════════════════════════════════
// Formatage et conversion
// ═══════════════════════════════════════════════════════════════════

/**
 * Formate un montant dans une devise donnée.
 * Si `convert` est true, convertit d'abord USD → devise cible.
 */
export function fmtMoney(
  montant: number | null | undefined,
  devise: string | null | undefined,
  options?: { compact?: boolean; rates?: ExchangeRates },
): string {
  if (montant == null) return "—"
  const dev = (devise ?? DEFAULT_DEVISE).toUpperCase()

  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: dev,
      minimumFractionDigits: options?.compact ? 0 : 2,
      maximumFractionDigits: options?.compact ? 0 : 2,
    }).format(montant)
  } catch {
    return `${montant.toLocaleString("fr-FR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${dev}`
  }
}

/**
 * Convertit un montant depuis USD vers la devise cible.
 * Si les taux ne sont pas fournis, tente de les récupérer.
 */
export async function convertFromUsd(
  montantUsd: number,
  deviseCible: string,
  rates?: ExchangeRates,
): Promise<number> {
  const r = rates ?? (await fetchExchangeRates())
  const taux = r.rates[deviseCible.toUpperCase()]
  if (!taux) return montantUsd // devise inconnue → pas de conversion
  return montantUsd * taux
}

/**
 * Formate un montant USD dans la devise du visiteur.
 * Utilise les taux en cache (pas d'appel réseau si déjà chargé).
 */
export async function fmtMoneyForUser(
  montantUsd: number | null | undefined,
  options?: { compact?: boolean },
): Promise<string> {
  if (montantUsd == null) return "—"
  const devise = detectUserDevise()
  const rates = await fetchExchangeRates()
  const converted = await convertFromUsd(montantUsd, devise, rates)
  return fmtMoney(converted, devise, options)
}

// ═══════════════════════════════════════════════════════════════════
// Hook React pour les taux
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useState } from "react"

export function useExchangeRates() {
  const [rates, setRates] = useState<ExchangeRates | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchExchangeRates()
      .then(setRates)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  return { rates, loading, error }
}

/** Devise active du visiteur (réactive). */
export function useUserDevise() {
  const [devise, setDevise] = useState<string>(() => detectUserDevise())

  const change = (code: string) => {
    setUserDevise(code)
    setDevise(code.toUpperCase())
  }

  return { devise, change }
}
