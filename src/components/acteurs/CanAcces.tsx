import type { ReactNode } from "react"
import { useAcces } from "../../hooks/useAcces"

type Kind = "programme" | "activite" | "groupement" | "localisation"

export function CanAcces({
  type,
  id,
  fallback = null,
  children,
}: {
  type: Kind
  id: number
  fallback?: ReactNode
  children: ReactNode
}) {
  const a = useAcces()
  const ok =
    type === "programme"
      ? a.canAccessProgramme(id)
      : type === "activite"
        ? a.canAccessActivite(id)
        : type === "groupement"
          ? a.canAccessGroupement(id)
          : a.canAccessLocalisation(id)
  return ok ? <>{children}</> : <>{fallback}</>
}
