// src/utils/mediaHelpers.ts
import { resolveMediaSrc } from "../services/mediaService"

/**
 * URL MinIO en 127.0.0.1 inutilisable depuis un autre poste :
 * on remplace uniquement l'hôte.
 */
export function fixLocalHost(u: string): string {
  try {
    const url = new URL(u)
    const local = ["127.0.0.1", "localhost"]
    const pageHost = window.location.hostname
    if (local.includes(url.hostname) && !local.includes(pageHost)) {
      url.hostname = pageHost
      return url.toString()
    }
  } catch {
    /* URL relative ou invalide : inchangée */
  }
  return u
}

/**
 * Résout l'URL signée d'un média (WEB → MINIATURE), avec fallback silencieux.
 */
export async function resolveMediaUrl(id: number | string): Promise<string> {
  for (const variant of ["WEB", "MINIATURE"] as const) {
    try {
      const u = await resolveMediaSrc(id, variant)
      if (u) return fixLocalHost(u)
    } catch {
      /* variante suivante */
    }
  }
  return ""
}

/**
 * Miniature d'un média du panier : URL complète, ou identifiant Unsplash hérité de la démo.
 * - Si `s` est vide → ""
 * - Si `s` est une URL absolue (http(s), blob, data) → inchangée
 * - Sinon → considérée comme un ID Unsplash (démo) → URL images.unsplash.com
 */
export const photoSrc = (s?: string | null) =>
  !s
    ? ""
    : /^(https?:|blob:|data:)/.test(s)
      ? s
      : `https://images.unsplash.com/${s}?w=112&h=80&fit=crop&auto=format`
