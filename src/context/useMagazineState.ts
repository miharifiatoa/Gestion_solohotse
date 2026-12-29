import { useCallback, useEffect, useState } from "react"
import { LS_MAG, readJSON, writeJSON } from "./appStateStorage"
import type { MagazineIssue } from "./AppContext"

/**
 * Domaine magazine, extrait d'`AppContext` au lot 6 (code déplacé tel
 * quel) : panier magazine (persisté en localStorage) et historique des
 * magazines commandés, avec leurs quatre actions. Aucune dépendance aux
 * autres domaines.
 */
export function useMagazineState() {
  const [magazineCart, setMagazineCart] = useState<MagazineIssue[]>(() =>
    readJSON<MagazineIssue[]>(LS_MAG, []),
  )
  const [magazineOrders, setMagazineOrders] = useState<MagazineIssue[]>([])

  useEffect(() => {
    writeJSON(LS_MAG, magazineCart)
  }, [magazineCart])

  const addMagazineToCart = useCallback((issue: MagazineIssue) => {
    setMagazineCart((prev) =>
      prev.some((item) => item.id === issue.id) ? prev : [...prev, issue],
    )
  }, [])
  const removeMagazineFromCart = useCallback((id: string) => {
    setMagazineCart((prev) => prev.filter((item) => item.id !== id))
  }, [])
  const clearMagazineCart = useCallback(() => {
    setMagazineCart([])
  }, [])
  const addMagazineOrder = useCallback((issue: MagazineIssue) => {
    setMagazineOrders((prev) =>
      prev.some((item) => item.id === issue.id) ? prev : [...prev, issue],
    )
  }, [])

  return {
    magazineCart,
    magazineOrders,
    addMagazineToCart,
    removeMagazineFromCart,
    clearMagazineCart,
    addMagazineOrder,
  }
}
