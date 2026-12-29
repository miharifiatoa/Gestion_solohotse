// src/services/authService.ts
import api from "./api"
import type { User, Perimetre } from "../context/AppContext"

export interface AuthResponse {
  isFirstLogin: boolean
  idPersonne: number
  idActeur: number
  token: string
  nomUtilisateur: string
  nomComplet?: string | null
  email?: string | null
  avatar?: string | null
  role: string
  roleCode?: string
  permissions?: string[]
  accesGlobal?: boolean
  acces?: Perimetre
}

/** Normalise "Responsable suivi-evaluation" → "responsable_suivi_evaluation" */
function normalize(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\s\-]+/g, "_")
    .replace(/_+/g, "_")
}

/**
 * Détermine le rôle front à partir de TOUTES les infos disponibles.
 * On regarde dans l'ordre :
 *   1. roleCode normalisé (match direct)
 *   2. role (label) normalisé
 *   3. heuristique sur les permissions
 */
export function resolveRole(r: AuthResponse): User["role"] {
  const codeNorm = normalize(r.roleCode ?? "")
  const labelNorm = normalize(r.role ?? "")

  /* ── 1. Match direct par code/label (mots-clés) ── */
  const all = [codeNorm, labelNorm]

  // Admin
  if (all.some((s) => /admin|super/.test(s))) return "admin"

  // Client
  if (all.some((s) => s === "client" || s.includes("client"))) return "client"

  // Photographe
  if (all.some((s) => /photograph|photo$/.test(s))) return "photographer"

  // Rôles projet par mots-clés (regex larges, résistants aux codes custom)
  if (all.some((s) => /chef.*mission|mission.*chef/.test(s)))
    return "chef_mission"
  if (all.some((s) => /coordinat/.test(s))) return "coordinateur_projet"
  if (all.some((s) => /responsable.*techni|techni.*responsable/.test(s)))
    return "responsable_technique"
  if (all.some((s) => /agent.*terrain|terrain.*agent/.test(s)))
    return "agent_terrain"
  if (all.some((s) => /financ/.test(s))) return "responsable_financier"
  if (all.some((s) => /suivi.*[eé]val|eval.*suivi|svevl|svvl|se\b/.test(s)))
    return "superviseur_se"

  /* ── 2. Fallback : heuristique sur les permissions ── */
  const perms = new Set(r.permissions ?? [])

  if (perms.has("ALL")) return "admin"

  // Si l'acteur peut écrire bénéficiaires/valeurs → terrain
  if (
    perms.has("BENEFICIAIRE_WRITE") ||
    perms.has("VALEUR_WRITE") ||
    perms.has("GROUPEMENT_WRITE")
  ) {
    // Sous-classification par permissions
    if (perms.has("IMPORT_EXCEL") && perms.has("ANALYTICS_READ"))
      return "superviseur_se"
    if (perms.has("PROGRAMME_READ") && perms.has("ACTIVITE_WRITE"))
      return "coordinateur_projet"
    return "agent_terrain"
  }

  // Si l'acteur écrit des médias → photographe
  if (perms.has("MEDIA_WRITE")) return "photographer"

  // Client
  if (perms.has("COMMANDE_READ") && !perms.has("PROGRAMME_READ"))
    return "client"

  /* ── 3. Fallback ultime ── */
  return "actor"
}

export function toUser(r: AuthResponse): User {
  return {
    id: r.idActeur,
    name: r.nomComplet || r.nomUtilisateur,
    email: r.email ?? "",
    role: resolveRole(r),
    roleCode: r.roleCode ?? r.role,
    permissions: r.permissions ?? [],
    avatar:
      r.avatar ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(
        r.nomComplet || r.nomUtilisateur,
      )}&background=random`,
    isFirstLogin: r.isFirstLogin,
    acces: r.acces ?? {
      global: r.accesGlobal ?? false,
      programmes: [],
      localisations: [],
      groupements: [],
      niveaux: [],
      activites: [],
    },
  }
}

function persist(data: AuthResponse): User {
  const user = toUser(data)
  localStorage.setItem("token", data.token)
  localStorage.setItem("user", JSON.stringify(user))
  return user
}

export const authService = {
  async login(nomUtilisateur: string, motDePasse: string): Promise<User> {
    const { data } = await api.post<AuthResponse>("/api/auth/login", {
      nomUtilisateur,
      motDePasse,
    })
    return persist(data)
  },
  async demanderCode(email: string, nom?: string): Promise<void> {
    await api.post("/api/auth/otp/demande", { email, nom })
  },
  async verifierCode(email: string, code: string): Promise<User> {
    const { data } = await api.post<AuthResponse>("/api/auth/otp/verifier", {
      email,
      code,
    })
    return persist(data)
  },
  async me(): Promise<User> {
    const { data } = await api.get<AuthResponse & { idActeur: number }>(
      "/api/auth/me",
    )
    return toUser(data)
  },
  logout() {
    localStorage.removeItem("token")
    localStorage.removeItem("user")
  },
  restore(): User | null {
    const token = localStorage.getItem("token")
    const raw = localStorage.getItem("user")
    if (!token || !raw) return null
    try {
      return JSON.parse(raw) as User
    } catch {
      return null
    }
  },
}
