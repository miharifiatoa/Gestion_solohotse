// src/utils/profil.ts
import type { User } from "../context/AppContext"

export type ProfilKind = "admin" | "client" | "terrain" | "photographe" | "inconnu"

export function profilOf(user: User | null | undefined): ProfilKind {
  if (!user) return "inconnu"
  const role = String(user.role ?? "").toLowerCase()

  if (role === "admin" || role.includes("admin")) return "admin"
  if (role === "client") return "client"
  if (role === "photographer") return "photographe"

  // ✅ Rôles terrain (retournés par resolveRole de authService)
  if (
    [
      "chef_mission",
      "coordinateur_projet",
      "agent_terrain",
      "responsable_technique",
      "responsable_financier",
      "superviseur_se",
    ].includes(role)
  )
    return "terrain"

  if (role === "actor") return "inconnu" // acteur générique = pas classé
  return "inconnu"
}

export function canUpload(user: User | null | undefined): boolean {
  const perms = new Set<string>((user as any)?.permissions ?? [])
  return perms.has("ALL") || perms.has("MEDIA_WRITE")
}
