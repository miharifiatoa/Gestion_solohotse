import axios from "axios"
import api from "./api"
import type { AccesWriteRequest } from "./acteurAccesService"

export interface Profil {
  idActeur: number
  idPersonne: number
  nomUtilisateur: string
  actif: boolean
  role: string
  roleId: number | null
  codeRole: string | null
  nomComplet: string | null
  email: string | null
  telephone: string | null
  cin: string | null
}

export interface ProfilUpdate {
  nomComplet: string
  email: string
  telephone: string
}

export interface RoleActeur {
  idRoleActeur: number
  code: string
  designationRole: string
  description?: string | null
  niveauHierarchique?: number
  accesGlobal: boolean
  includeChildren: boolean
  isSystem: boolean
  permissions: string[]
  localisationIds?: number[]
  programmeIds?: number[]
  groupementIds?: number[]
}

interface PersonneApi {
  idPersonne: number
  nomComplet?: string | null
  email?: string | null
  telephone?: string | null
  cin?: string | null
  [key: string]: unknown
}

export interface ActeurApi {
  idActeur: number
  nomUtilisateur: string
  actif?: boolean | null
  personne: PersonneApi
  role?: RoleActeur | null
  roleActeur?: RoleActeur | null
}

export interface ActeurCreatePayload {
  nomUtilisateur: string
  motDePasse: string
  actif: boolean
  idRoleActeur: number
  personne: {
    nomComplet: string
    email?: string | null
    telephone?: string | null
    cin?: string | null
  }
  accesInitiaux?: AccesWriteRequest[]
}

const plain = axios.create({ baseURL: import.meta.env.VITE_API_URL })

function currentActeurId(): number {
  try {
    const id = JSON.parse(localStorage.getItem("user") ?? "null")?.id
    if (id) return Number(id)
  } catch {
    // Stockage illisible : la session est de toute façon invalide.
  }
  throw new Error("Session invalide : veuillez vous reconnecter.")
}

async function fetchActeur(): Promise<ActeurApi> {
  const { data } = await api.get<ActeurApi>(`/api/acteurs/${currentActeurId()}`)
  return data
}

function toProfil(a: ActeurApi): Profil {
  const p = a.personne
  const role = a.role ?? a.roleActeur
  return {
    idActeur: a.idActeur,
    idPersonne: p.idPersonne,
    nomUtilisateur: a.nomUtilisateur,
    actif: a.actif !== false,
    role: role?.designationRole ?? "",
    roleId: role?.idRoleActeur ?? null,
    codeRole: role?.code ?? null,
    nomComplet: p.nomComplet ?? null,
    email: p.email ?? null,
    telephone: p.telephone ?? null,
    cin: p.cin ?? null,
  }
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export const profileService = {
  async get(): Promise<Profil> {
    return toProfil(await fetchActeur())
  },

  // --- ADMIN : vue globale ---
  async listActeurs(): Promise<ActeurApi[]> {
    const { data } = await api.get<ActeurApi[]>("/api/acteurs")
    return data
  },
  async getActeur(id: number): Promise<ActeurApi> {
    const { data } = await api.get<ActeurApi>(`/api/acteurs/${id}`)
    return data
  },
  async createActeur(payload: ActeurCreatePayload): Promise<ActeurApi> {
    const { data } = await api.post<ActeurApi>("/api/acteurs", payload)
    return data
  },
  async updateActeur(
    id: number,
    payload: Partial<ActeurCreatePayload> & { actif?: boolean },
  ): Promise<ActeurApi> {
    const { data } = await api.put<ActeurApi>(`/api/acteurs/${id}`, payload)
    return data
  },
  async toggleActif(id: number, actif: boolean): Promise<ActeurApi> {
    const { data } = await api.patch<ActeurApi>(`/api/acteurs/${id}/actif`, {
      actif,
    })
    return data
  },
  async deleteActeur(id: number): Promise<void> {
    await api.delete(`/api/acteurs/${id}`)
  },

  // Roles - correspond à ton RoleActeurRepository optimisé
  async listRoles(): Promise<RoleActeur[]> {
    const { data } = await api.get<RoleActeur[]>("/api/role-acteurs")
    return data
  },
  async listRolesNonSystem(): Promise<RoleActeur[]> {
    const all = await this.listRoles()
    return all.filter((r) => !r.isSystem)
  },

  async update(d: ProfilUpdate): Promise<Profil> {
    const nomComplet = d.nomComplet.trim()
    const email = d.email.trim()
    if (!nomComplet) throw new Error("Le nom complet est obligatoire.")
    if (email && !EMAIL_RE.test(email))
      throw new Error("Adresse e-mail invalide.")
    const { personne } = await fetchActeur()
    await api.put(`/api/personnes/${personne.idPersonne}`, {
      ...personne,
      nomComplet,
      email: email || null,
      telephone: d.telephone.trim() || null,
    })
    return profileService.get()
  },

  async changePassword(
    ancienMotDePasse: string,
    nouveauMotDePasse: string,
  ): Promise<void> {
    if (nouveauMotDePasse.length < 8) throw new Error("8 caractères minimum.")
    if (ancienMotDePasse === nouveauMotDePasse)
      throw new Error(
        "Le nouveau mot de passe doit être différent de l'ancien.",
      )
    const acteur = await fetchActeur()
    const email = acteur.personne.email
    if (!email) throw new Error("Renseignez d'abord une adresse e-mail.")
    try {
      await plain.post("/api/auth/login", {
        nomUtilisateur: acteur.nomUtilisateur,
        motDePasse: ancienMotDePasse,
      })
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.status === 401) {
        const error = new Error("Ancien mot de passe incorrect.")
        // `cause` explicite (lib ES2020 : pas d'option au constructeur).
        ;(error as Error & { cause?: unknown }).cause = e
        throw error
      }
      throw e
    }
    const { data } = await api.post<{ resetToken: string }>(
      "/api/auth/forgot-password",
      { email },
    )
    await api.post("/api/auth/reset-password", {
      token: data.resetToken,
      nouveauMotDePasse,
    })
  },
}
