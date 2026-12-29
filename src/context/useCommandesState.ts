import { useCallback, useMemo, useState } from "react"
import { getErrorMessage } from "../services/api"
import {
  commandeApi,
  panierApi,
  type CommandeDto,
  type PanierDto,
} from "../services/commerceService"
import { hasToken } from "../utils/token"

/**
 * Domaine commandes, extrait d'`AppContext` au lot 6 (code déplacé tel
 * quel) : liste des commandes de l'utilisateur, passage de commande,
 * confirmation de paiement, dérivé `orders` (médias achetés) et
 * `resetCommandes` pour la déconnexion. `applyPanier` est injecté par
 * `AppContext` : le passage de commande recharge le panier serveur
 * (couplage historique panier↔commandes, conservé tel quel).
 */
export function useCommandesState(applyPanier: (p: PanierDto) => void) {
  const [commandes, setCommandes] = useState<CommandeDto[]>([])

  const refreshCommandes = useCallback(async () => {
    if (!hasToken()) return
    try {
      setCommandes(await commandeApi.mesCommandes())
    } catch (e) {
      console.warn("Commandes indisponibles :", getErrorMessage(e))
    }
  }, [])

  const passerCommande = useCallback(async (): Promise<CommandeDto> => {
    const c = await commandeApi.passer()
    setCommandes((prev) => [
      c,
      ...prev.filter((x) => x.idCommande !== c.idCommande),
    ])
    try {
      applyPanier(await panierApi.get())
    } catch {
      /* ignore */
    }
    return c
  }, [applyPanier])

  const confirmerPaiement = useCallback(
    async (idCommande: number, reference: string): Promise<CommandeDto> => {
      const c = await commandeApi.confirmerPaiement(idCommande, reference)
      setCommandes((prev) =>
        prev.map((x) => (x.idCommande === c.idCommande ? { ...x, ...c } : x)),
      )
      return c
    },
    [],
  )

  const orders = useMemo(
    () =>
      Array.from(
        new Set(
          commandes
            .filter((c) => c.statut === "PAYEE")
            .flatMap((c) => (c.lignes ?? []).map((l) => String(l.idMedia))),
        ),
      ),
    [commandes],
  )

  const resetCommandes = useCallback(() => {
    setCommandes((prev) => (prev.length ? [] : prev))
  }, [])

  return {
    commandes,
    refreshCommandes,
    passerCommande,
    confirmerPaiement,
    orders,
    resetCommandes,
  }
}
