import { useCallback, useEffect, useRef, useState } from "react"
import type { Page } from "../App"
import { getErrorMessage } from "../services/api"
import {
  panierApi,
  type PanierDto,
  type PanierLigneDto,
} from "../services/commerceService"
import { hasToken } from "../utils/token"
import { LS_CART, readJSON, writeJSON } from "./appStateStorage"
import type { CartItem, Photo } from "./AppContext"

/**
 * Domaine panier, extrait d'`AppContext` au lot 6 (code déplacé tel
 * quel) : panier local/serveur, opérations (ajout, achat immédiat,
 * retrait, licence, vidage), totaux dérivés, persistance locale, et les
 * deux ramifications de l'effet de synchronisation utilisateur
 * (`clearServerLines` à la déconnexion, `syncLocalToServer` à la
 * connexion) — l'orchestration reste dans `AppContext`. `setPage` est
 * injecté pour l'achat immédiat (navigation vers le paiement).
 */

const isServerId = (id: string) => /^\d+$/.test(id)

function ligneToItem(l: PanierLigneDto, known?: Photo): CartItem {
  const id = String(l.idMedia)
  const devise = (l.devise ?? "USD").toUpperCase()
  const base: Photo = known ?? {
    id,
    title: l.titre ?? `Media #${id}`,
    photographer: "SOLOHOTSE",
    photographerId: "solohotse",
    price: 0,
    devise,
    category: "Androy",
    keywords: [],
    rating: 0,
    reviewCount: 0,
    sales: 0,
    unsplashId: "",
    description: "",
    status: "approved",
    uploadedAt: new Date().toISOString(),
  }
  const prix = Number(l.prixUnitaire ?? 0)
  return {
    photo: { ...base, title: l.titre ?? base.title, price: prix, devise },
    quantity: l.quantite ?? 1,
    licence: l.licence ?? "WEB",
    idLigne: l.idLigne,
    prixUnitaire: prix,
    devise,
    erreur: l.erreur ?? null,
  }
}

export function usePanierState(setPage: (page: Page) => void) {
  const [cart, setCart] = useState<CartItem[]>(() =>
    readJSON<CartItem[]>(LS_CART, []).map((i) => {
      const devise = (i.devise ?? i.photo?.devise ?? "USD").toUpperCase()
      return {
        ...i,
        licence: i.licence || "WEB",
        devise,
        photo: { ...i.photo, devise },
      }
    }),
  )
  const [serverTotal, setServerTotal] = useState<{
    total: number
    devise: string | null
  } | null>(null)
  const [cartBusy, setCartBusy] = useState(false)
  const [cartError, setCartError] = useState<string | null>(null)

  const cartRef = useRef(cart)
  cartRef.current = cart

  useEffect(() => {
    writeJSON(LS_CART, cart)
  }, [cart])

  const applyPanier = useCallback((p: PanierDto) => {
    setCart((prev) => {
      const mapped = (p.lignes ?? []).map((l) =>
        ligneToItem(
          l,
          prev.find((i) => i.photo.id === String(l.idMedia))?.photo,
        ),
      )
      const keep = prev.filter((i) => !i.idLigne && !isServerId(i.photo.id))
      return [...mapped, ...keep]
    })
    setServerTotal({ total: Number(p.total ?? 0), devise: p.devise ?? null })
  }, [])

  const run = useCallback(
    async (fn: () => Promise<void>): Promise<string | null> => {
      setCartBusy(true)
      setCartError(null)
      try {
        await fn()
        return null
      } catch (e) {
        const msg = getErrorMessage(e) || "Opération impossible"
        setCartError(msg)
        return msg
      } finally {
        setCartBusy(false)
      }
    },
    [],
  )

  const refreshCart = useCallback(async () => {
    if (!hasToken()) return
    await run(async () => {
      applyPanier(await panierApi.get())
    })
  }, [run, applyPanier])

  const addToCart = useCallback(
    async (photo: Photo, licence = "WEB"): Promise<string | null> => {
      const devise = photo.devise ?? "USD"
      if (hasToken() && isServerId(photo.id)) {
        return run(async () => {
          applyPanier(await panierApi.ajouter(Number(photo.id), licence))
        })
      }
      setCart((prev) =>
        prev.some((i) => i.photo.id === photo.id)
          ? prev
          : [
              ...prev,
              { photo: { ...photo, devise }, quantity: 1, licence, devise },
            ],
      )
      return null
    },
    [run, applyPanier],
  )

  const buyNow = useCallback(
    async (photo: Photo, licence = "WEB"): Promise<string | null> => {
      if (!cartRef.current.some((i) => i.photo.id === photo.id)) {
        const err = await addToCart(photo, licence)
        if (err) return err
      }
      setPage("checkout" as Page)
      return null
    },
    [addToCart, setPage],
  )

  const removeFromCart = useCallback(
    async (id: string) => {
      const item = cartRef.current.find((i) => i.photo.id === id)
      if (item?.idLigne && hasToken()) {
        const idLigne = item.idLigne
        await run(async () => {
          applyPanier(await panierApi.retirer(idLigne))
        })
        return
      }
      setCart((prev) => prev.filter((i) => i.photo.id !== id))
    },
    [applyPanier, run],
  )

  const changeLicence = useCallback(
    async (id: string, licence: string) => {
      const item = cartRef.current.find((i) => i.photo.id === id)
      if (!item || item.licence === licence) return
      if (item.idLigne && hasToken()) {
        const idLigne = item.idLigne
        await run(async () => {
          try {
            await panierApi.retirer(idLigne)
            applyPanier(await panierApi.ajouter(Number(id), licence))
          } catch (e) {
            try {
              applyPanier(await panierApi.get())
            } catch {
              /* ignore */
            }
            throw e
          }
        })
        return
      }
      setCart((prev) =>
        prev.map((i) => (i.photo.id === id ? { ...i, licence } : i)),
      )
    },
    [applyPanier, run],
  )

  const clearCart = useCallback(async () => {
    if (hasToken() && cartRef.current.some((i) => i.idLigne)) {
      let ok = true
      await run(async () => {
        try {
          await panierApi.vider()
        } catch (e) {
          ok = false
          throw e
        }
      })
      if (!ok) return
    }
    setCart([])
    setServerTotal(null)
  }, [run])

  /** Déconnexion : retire les lignes serveur du panier affiché (elles restent côté serveur). */
  const clearServerLines = useCallback(() => {
    setCart((prev) =>
      prev.some((i) => i.idLigne) ? prev.filter((i) => !i.idLigne) : prev,
    )
    setServerTotal(null)
  }, [])

  /** Connexion : pousse les lignes locales à identifiant serveur vers le panier serveur, puis applique le résultat. */
  const syncLocalToServer = useCallback(async () => {
    setCartBusy(true)
    try {
      let last: PanierDto | null = null
      const locals = cartRef.current.filter(
        (i) => !i.idLigne && isServerId(i.photo.id),
      )
      for (const i of locals) {
        try {
          last = await panierApi.ajouter(Number(i.photo.id), i.licence || "WEB")
        } catch {
          /* ignore */
        }
      }
      applyPanier(last ?? (await panierApi.get()))
    } catch (e) {
      setCartError(getErrorMessage(e) || "Panier indisponible")
    } finally {
      setCartBusy(false)
    }
  }, [applyPanier])

  const hasLocalOnly = cart.some((i) => !i.idLigne)
  const cartTotal =
    serverTotal && !hasLocalOnly
      ? serverTotal.total
      : cart.reduce(
          (s, i) => s + (i.prixUnitaire ?? i.photo.price) * i.quantity,
          0,
        )
  const cartDevise =
    serverTotal?.devise ?? cart.find((i) => i.devise)?.devise ?? "USD"

  return {
    cart,
    addToCart,
    buyNow,
    removeFromCart,
    clearCart,
    changeLicence,
    refreshCart,
    cartTotal,
    cartDevise,
    cartBusy,
    cartError,
    applyPanier,
    clearServerLines,
    syncLocalToServer,
  }
}
