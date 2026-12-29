import { useCallback, useEffect, useState } from "react"
import api, { getErrorMessage } from "../services/api"
import { hasToken } from "../utils/token"
import { LS_USER, readJSON, writeJSON } from "./appStateStorage"
import type { Perimetre, User } from "./AppContext"

/**
 * Domaine session/périmètre, extrait d'`AppContext` au lot 6 (code
 * déplacé tel quel) : utilisateur courant (persisté), permissions,
 * périmètre effectif rechargé depuis l'API, et gardes d'accès
 * programme/activité/groupement/localisation. L'effet de synchronisation
 * inter-domaines (panier, commandes, notifications…) reste dans
 * `AppContext`, qui consomme `user` et `hasPermission` depuis ce hook.
 */
export function useAuthState() {
  const [user, setUser] = useState<User | null>(() =>
    readJSON<User | null>(LS_USER, null),
  )

  /* ⬇️ hasPermission AVANT useEffect */
  const hasPermission = useCallback(
    (permission: string) => {
      const perms = user?.permissions
      if (!perms) return false
      return perms.includes("ALL") || perms.includes(permission)
    },
    [user],
  )

  /* ⬇️ Périmètre */
  const [acces, setAcces] = useState<Perimetre | null>(
    () => user?.acces ?? null,
  )

  const refreshAcces = useCallback(async () => {
    if (!user?.id || !hasToken()) {
      setAcces(null)
      return
    }
    try {
      const { data } = await api.get<Perimetre>(
        `/api/acteurs/${user.id}/acces/effectif`,
      )
      setAcces(data)
      setUser((prev) => (prev ? { ...prev, acces: data } : prev))
    } catch (e) {
      console.warn("Accès indisponible :", getErrorMessage(e))
    }
  }, [user?.id])

  useEffect(() => {
    if (!user || !hasToken()) {
      setAcces(null)
      return
    }
    if (user.acces) setAcces(user.acces)
    else refreshAcces()
  }, [user, refreshAcces])

  const canAccessProgramme = useCallback(
    (id: number) => !!acces && (acces.global || acces.programmes.includes(id)),
    [acces],
  )
  const canAccessActivite = useCallback(
    (id: number) => !!acces && (acces.global || acces.activites.includes(id)),
    [acces],
  )
  const canAccessGroupement = useCallback(
    (id: number) => !!acces && (acces.global || acces.groupements.includes(id)),
    [acces],
  )
  const canAccessLocalisation = useCallback(
    (id: number) =>
      !!acces && (acces.global || acces.localisations.includes(id)),
    [acces],
  )

  useEffect(() => {
    if (user) {
      writeJSON(LS_USER, user)
      if (localStorage.getItem("token"))
        localStorage.setItem("user", JSON.stringify(user))
    } else {
      localStorage.removeItem(LS_USER)
    }
  }, [user])

  return {
    user,
    setUser,
    hasPermission,
    acces,
    refreshAcces,
    canAccessProgramme,
    canAccessActivite,
    canAccessGroupement,
    canAccessLocalisation,
  }
}
