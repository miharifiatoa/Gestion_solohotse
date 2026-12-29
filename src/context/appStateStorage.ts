/**
 * Persistance localStorage de l'état applicatif (extraite d'`AppContext`
 * au lot 6) : clés `sh_*` et lectures/écritures JSON défensives, inchangées.
 * Partagée par `AppContext` et les sous-hooks de domaine qui possèdent
 * leur persistance (auth, panier, magazine).
 */

export const LS_USER = "sh_user"
export const LS_FAV = "sh_favorites"
export const LS_CART = "sh_cart"
export const LS_MAG = "sh_magazine_cart"
export const LS_QUERIES = "sh_page_queries"

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* quota */
  }
}
