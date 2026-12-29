import { useMemo } from "react"
import { useApp, type Perimetre } from "../context/AppContext"

export function useAcces() {
  const {
    acces,
    canAccessProgramme,
    canAccessActivite,
    canAccessGroupement,
    canAccessLocalisation,
  } = useApp()

  const hasAnyScope = useMemo(
    () =>
      !!acces &&
      (acces.global ||
        acces.programmes.length +
          acces.localisations.length +
          acces.groupements.length >
          0),
    [acces],
  )

  return {
    acces,
    hasAnyScope,
    canAccessProgramme,
    canAccessActivite,
    canAccessGroupement,
    canAccessLocalisation,
  }
}

export const scopeIsGlobal = (p: Perimetre | null) => !!p?.global
