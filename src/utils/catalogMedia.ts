import type { Photo } from "../context/AppContext"
import { fmtAmount, webPrice } from "../hooks/useStorefront"
import type { Media } from "../services/referenceService"

/**
 * Helpers purs du catalogue (extraits de CatalogPage au lot 4, code inchangé
 * sauf `metaRatio` typé sans `any`). Les définitions navigateur (`hasToken`,
 * `readParam`) tolèrent l'absence de localStorage/window comme avant.
 */

export interface Info {
  cat: string | null
  nat: string | null
  lang: string | null
  tags: string[]
}

/* Mosaïque : bornes du ratio largeur/hauteur d'une carte */
export const RATIO_MIN = 0.5
export const RATIO_MAX = 2

export const hasToken = () => {
  try {
    return !!localStorage.getItem("token")
  } catch {
    return false
  }
}

export const readParam = (k: string, d: string) => {
  try {
    return new URLSearchParams(window.location.search).get(k) ?? d
  } catch {
    return d
  }
}

/** En vente = un prix affichable existe (prix Web calculé ou prix de base) */
export const isForSale = (m: Media) => (webPrice(m) ?? m.prix) != null

export const formatPrice = (m: Media) => {
  const p = webPrice(m)
  return p == null ? "—" : fmtAmount(p, m.devise)
}

export const formatDate = (s?: string | null) => {
  if (!s) return ""
  const d = new Date(s)
  return Number.isNaN(d.getTime())
    ? s.slice(0, 10)
    : d.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
}

export const langLabel = (l: string) => {
  try {
    return new Intl.DisplayNames(["fr"], { type: "language" }).of(l) ?? l
  } catch {
    return l
  }
}

interface MediaFileDims {
  variante?: string
  largeur?: number | null
  hauteur?: number | null
}

// `metadonnees` n'est pas déclaré sur Media mais peut être renvoyé par le
// backend : lecture défensive typée (remplace les `any` historiques).
interface MediaDims {
  fichiers?: MediaFileDims[]
  largeur?: number | null
  hauteur?: number | null
  metadonnees?: { largeur?: number | null; hauteur?: number | null } | null
}

/** Ratio largeur/hauteur annoncé par le serveur (variantes générées, sinon original) ; null si inconnu */
export function metaRatio(m: Media): number | null {
  const a = m as unknown as MediaDims
  const files: MediaFileDims[] = a.fichiers ?? []
  const withDims = (f: MediaFileDims | undefined) =>
    f != null &&
    f.largeur != null &&
    f.hauteur != null &&
    f.largeur > 0 &&
    f.hauteur > 0
  const pick =
    ["APERCU", "MINIATURE", "WEB", "ORIGINAL"]
      .map((v) => files.find((f) => f.variante === v && withDims(f)))
      .find(Boolean) ?? files.find(withDims)
  const w = pick?.largeur ?? a.largeur ?? a.metadonnees?.largeur
  const h = pick?.hauteur ?? a.hauteur ?? a.metadonnees?.hauteur
  return w != null && h != null && w > 0 && h > 0 ? w / h : null
}

export const clampRatio = (r: number) =>
  Math.min(RATIO_MAX, Math.max(RATIO_MIN, r))

/**
 * Conversion Media → Photo propre au catalogue. Volontairement distincte de
 * `toPhoto` (useStorefront) : `photographerId` constant et pas de `devise` —
 * écart historique conservé tel quel, unification à décider (lot 4).
 */
export function catalogToPhoto(m: Media, src: string, info?: Info): Photo {
  const id = String(m.idMedia)
  return {
    id,
    title: m.titre ?? `Media #${id}`,
    photographer: m.nomAuteur ?? "SOLOHOTSE",
    photographerId: "solohotse",
    price: webPrice(m) ?? 0,
    category: info?.cat ?? m.liens?.[0]?.role ?? "—",
    keywords: info?.tags ?? [],
    rating: 4,
    reviewCount: 0,
    sales: 0,
    unsplashId: src,
    description: m.description ?? "",
    status: "approved",
    uploadedAt: m.creeLe,
  }
}

/** Comptage par valeur (facettes du catalogue), tri décroissant puis alphabétique */
export function facet(
  list: Media[],
  get: (m: Media) => string | null | undefined | (string | null | undefined)[],
) {
  const map = new Map<string, number>()
  list.forEach((m) => {
    const v = get(m)
    ;(Array.isArray(v) ? v : [v]).forEach((x) => {
      if (x) map.set(x, (map.get(x) ?? 0) + 1)
    })
  })
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))
    .map(([value, count]) => ({ value, count }))
}
