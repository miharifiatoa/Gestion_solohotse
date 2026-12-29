import { useCallback, useEffect, useState } from "react"
import { useApp, type Photo } from "../context/AppContext"
import { useToast } from "../components/Toast"
import {
  tarifApi,
  panierApi,
  type Licence,
  type Row,
} from "../services/commerceService"
import type { Media } from "../services/referenceService"
import { fmtMoney } from "../services/deviseService"

/* ═══════════════════════════ Licences (cache module) ═══════════════════════════ */

let cache: Licence[] | null = null
let inflight: Promise<Licence[]> | null = null

/** Repli si /api/licences est inaccessible : on ne peut alors PAS estimer les prix par licence. */
const FALLBACK: Licence[] = [
  "WEB",
  "PRESSE",
  "IMPRESSION",
  "COMMERCIAL",
  "EXCLUSIVE",
].map((code) => ({
  code,
  libelle: code.charAt(0) + code.slice(1).toLowerCase(),
  description: null,
  coefficient: 1,
  variante: "WEB",
  exclusive: code === "EXCLUSIVE",
  actif: true,
}))

/** Licences actives du serveur (public). `fromApi` = false → coefficients inconnus. */
export function useLicences() {
  const [licences, setLicences] = useState<Licence[]>(cache ?? FALLBACK)
  const [fromApi, setFromApi] = useState(!!cache)

  useEffect(() => {
    if (cache) return
    const p = (inflight ??= tarifApi
      .licences()
      .then((l) => (cache = l.filter((x) => x.actif))))
    let alive = true
    p.then((l) => {
      if (!alive) return
      if (l.length) {
        setLicences(l)
        setFromApi(true)
      }
    }).catch(() => {
      inflight = null
    })
    return () => {
      alive = false
    }
  }, [])

  return { licences, fromApi }
}

/* ═══════════════════════════ Prix par licence ═══════════════════════════ */

/** /api/media/{id}/prix renvoie une forme libre : on cherche le montant dans les clés usuelles. */
const PRICE_KEYS = [
  "prixFinal",
  "prix",
  "montant",
  "prixUnitaire",
  "prixTotal",
  "total",
]

export function extractPrice(row: Row | null | undefined): number | null {
  if (!row) return null
  for (const k of PRICE_KEYS) {
    const v = row[k]
    if (typeof v === "number" && Number.isFinite(v)) return v
    if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)))
      return Number(v)
  }
  return null
}

export const extractDevise = (row: Row | null | undefined, fallback = "USD") =>
  typeof row?.devise === "string" && row.devise
    ? row.devise as string
    : fallback

/** Estimation locale (prix de base × coefficient) : indicative, le serveur reste la référence. */
export const estimate = (base: number | null | undefined, l: Licence) =>
  base == null ? null : Math.round(base * l.coefficient * 100) / 100

/* ═══════════════════════════ Helpers prix (Vitrine) ═══════════════════════════ */

/**
 * Prix d'un média pour la licence WEB.
 * Utilise `prixWebAffiche` (dénormalisé serveur) si disponible,
 * sinon retombe sur `prix` (prix public) ou `prixBaseAffiche`.
 */
export function webPrice(m: Media | null | undefined): number | null {
  if (!m) return null
  // Priorité : prixWebAffiche → prix → prixBaseAffiche
  if (
    typeof m.prixWebAffiche === "number" &&
    Number.isFinite(m.prixWebAffiche)
  ) {
    return m.prixWebAffiche
  }
  if (typeof m.prix === "number" && Number.isFinite(m.prix)) {
    return m.prix
  }
  if (
    typeof m.prixBaseAffiche === "number" &&
    Number.isFinite(m.prixBaseAffiche)
  ) {
    return m.prixBaseAffiche
  }
  return null
}

/**
 * Formate un montant dans la devise demandée (ou "USD" par défaut).
 * Délègue au service central `fmtMoney` pour rester cohérent partout.
 */
export function fmtAmount(
  montant: number | null | undefined,
  devise?: string | null,
  options?: { compact?: boolean },
): string {
  return fmtMoney(montant, devise ?? "USD", options)
}

/**
 * Devise commune d'une liste de médias.
 * Retourne la devise si tous les médias ont la même, sinon null.
 */
export function commonDevise(list: Media[] | null | undefined): string | null {
  if (!list || list.length === 0) return null
  const devises = new Set<string>()
  for (const m of list) {
    const d = (m.devise ?? "").toUpperCase()
    if (d) devises.add(d)
    if (devises.size > 1) return null
  }
  return devises.size === 1 ? [...devises][0] : null
}

/* ═══════════════════════════ Conversion Media → Photo ═══════════════════════════ */

export function toPhoto(
  m: Media,
  src: string,
  extra?: { category?: string | null; keywords?: string[] },
): Photo {
  const id = String(m.idMedia)
  const prix = webPrice(m) ?? 0
  return {
    id,
    title: m.titre ?? `Media #${id}`,
    photographer: m.nomAuteur ?? "SOLOHOTSE",
    photographerId: m.nomAuteur ?? "solohotse",
    price: prix,
    devise: m.devise ?? "USD",
    category: extra?.category ?? m.liens?.[0]?.role ?? "—",
    keywords: extra?.keywords ?? [],
    rating: 4,
    reviewCount: 0,
    sales: 0,
    unsplashId: src,
    description: m.description ?? "",
    status: "approved",
    uploadedAt: m.creeLe,
  }
}

/* ═══════════════════════════ Ajout au panier ═══════════════════════════ */

const hasToken = () => {
  try {
    return !!localStorage.getItem("token")
  } catch {
    return false
  }
}

/**
 * Point d'entrée UNIQUE vers le panier pour la vitrine (catalogue, fiche, photographe).
 * Connecté : POST /api/panier/lignes (licence obligatoire) puis refreshCart().
 * Visiteur : panier local, fusionné à la connexion.
 */
export function useCartActions() {
  const { user, addToCart, refreshCart, setPage, cart, orders } = useApp()
  const { toast } = useToast()
  const [addingId, setAddingId] = useState<number | null>(null)

  const inCart = useCallback(
    (id: number | string) => cart.some((i) => i.photo.id === String(id)),
    [cart],
  )
  const owned = useCallback(
    (id: number | string) => orders.includes(String(id)),
    [orders],
  )

  const add = useCallback(
    async (
      media: Media,
      src: string,
      licence = "WEB",
      extra?: { category?: string | null; keywords?: string[] },
    ) => {
      if (media.prix == null) {
        toast("Ce média n'est pas encore en vente.", "error")
        return false
      }
      if (owned(media.idMedia)) {
        toast("Vous avez déjà acquis ce média.")
        return false
      }
      if (inCart(media.idMedia)) {
        setPage("cart")
        return true
      }

      setAddingId(media.idMedia)
      try {
        if (user && hasToken()) {
          await panierApi.ajouter(media.idMedia, licence)
          await refreshCart()
        } else {
          await addToCart(toPhoto(media, src, extra), licence)
        }
        toast(`« ${media.titre ?? "Photo"} » ajouté au panier.`)
        return true
      } catch (e: any) {
        toast(`Échec : ${e?.message ?? "erreur"}`, "error")
        return false
      } finally {
        setAddingId(null)
      }
    },
    [user, addToCart, refreshCart, setPage, inCart, owned, toast],
  )

  return { add, addingId, inCart, owned }
}
