import api from "./api"
import type { Perimetre } from "../context/AppContext"
import { profileService, type ActeurApi } from "./profileService"

export type AccesType = "PROGRAMME" | "LOCALISATION" | "GROUPEMENT" | "NIVEAU" | "ACTIVITE"

export interface AccesEntry {
  idAcces?: number | null
  typeAcces: AccesType
  idCible: number
  inclureEnfants: boolean
  libelle?: string
  source?: "ROLE" | "ACTEUR"
}

export interface AccesWriteRequest {
  typeAcces: AccesType
  idCible: number
  inclureEnfants?: boolean
}

/**
 * Périmètre « brut » à partir de /api/acteurs/{id}/acces + /role.
 *
 */
export interface PerimetreBrut {
  global: boolean
  programmeIds: number[]
  localisationIds: number[]
  groupementIds: number[]
  niveauIds: number[]
  activiteIds: number[]
  /** ids dont l'accès inclut les enfants (sous-zones, niveaux inférieurs) */
  enfants: Partial<Record<AccesType, number[]>>
}

export const acteurAccesService = {
  /** Périmètre EFFECTIF (rôle ∪ acteur) — AVEC expansion (à éviter pour filtrage). */
  effectif: (idActeur: number) =>
    api
      .get<Perimetre>(`/api/acteurs/${idActeur}/acces/effectif`)
      .then((r) => r.data),

  /** Périmètre PROPRE à l'acteur (sans rôle, sans expansion). */
  list: (idActeur: number) =>
    api.get<AccesEntry[]>(`/api/acteurs/${idActeur}/acces`).then((r) => r.data),

  /** Périmètre hérité du rôle (sans expansion). */
  roleAcces: (idActeur: number) =>
    api
      .get<AccesEntry[]>(`/api/acteurs/${idActeur}/acces/role`)
      .then((r) => r.data),

  /**
   * Périmètre BRUT effectif = union(accès acteur, accès rôle).
   *
   */
  perimetreBrut: async (idActeur: number): Promise<PerimetreBrut> => {
    const [acteur, role] = await Promise.all([
      acteurAccesService.list(idActeur).catch(() => [] as AccesEntry[]),
      acteurAccesService.roleAcces(idActeur).catch(() => [] as AccesEntry[]),
    ])
    const all = [...acteur, ...role]

    const idsFor = (t: AccesType) =>
      Array.from(
        new Set(
          all.filter((e) => e.typeAcces === t).map((e) => Number(e.idCible)),
        ),
      )

    const programmeIds = idsFor("PROGRAMME")
    const localisationIds = idsFor("LOCALISATION")
    const groupementIds = idsFor("GROUPEMENT")
    const niveauIds = idsFor("NIVEAU")
    const activiteIds = idsFor("ACTIVITE")

    const enfants: PerimetreBrut["enfants"] = {}
    all
      .filter((e) => e.inclureEnfants)
      .forEach((e) => {
        ;(enfants[e.typeAcces] ??= []).push(Number(e.idCible))
      })

    return {
      global: false,
      programmeIds,
      localisationIds,
      groupementIds,
      niveauIds,
      activiteIds,
      enfants,
    }
  },

  replace: (idActeur: number, entries: AccesWriteRequest[]) =>
    api.put(`/api/acteurs/${idActeur}/acces`, entries).then(() => undefined),

  add: (idActeur: number, req: AccesWriteRequest) =>
    api
      .post<AccesEntry>(`/api/acteurs/${idActeur}/acces`, req)
      .then((r) => r.data),

  /**
   * Acteurs qui interviennent sur une cible donnée (programme, localisation,
   * groupement, activité ou niveau).
   * Logique : on utilise le périmètre EFFECTIF de chaque acteur
   *   GET /api/acteurs/{id}/acces/effectif
   * (rôle ∪ acteur, AVEC expansion : un acteur affecté au PROGRAMME 13
   * apparaît bien sur chacune de ses activités, une localisation avec
   * inclureEnfants couvre ses sous-zones, etc.).
   * On essaie d'abord le endpoint agrégé du backend s'il existe.
   */
  acteursDeLaCible: async (
    type: AccesType,
    idCible: number,
    fallbackActeurs?: ActeurApi[],
  ): Promise<ActeurApi[]> => {
    /* 1. Endpoint agrégé du backend (s'il est exposé). */
    try {
      const { data } = await api.get<ActeurApi[]>(
        `/api/acteurs/acces/cibles/${type}/${idCible}/acteurs`,
      )
      if (Array.isArray(data)) return data
    } catch {
      /* pas exposé → bascule sur le calcul par périmètre effectif */
    }

    /* 2. Fallback : liste des acteurs + leur périmètre effectif. */
    const acteurs =
      fallbackActeurs ?? (await profileService.listActeurs().catch(() => [] as ActeurApi[]))
    if (acteurs.length === 0) return []

    const cible = Number(idCible)
    const match = (t: AccesType, p: Perimetre): boolean => {
      switch (t) {
        case "PROGRAMME":
          return p.programmes.includes(cible)
        case "ACTIVITE":
          return p.activites.includes(cible)
        case "LOCALISATION":
          return p.localisations.includes(cible)
        case "GROUPEMENT":
          return p.groupements.includes(cible)
        case "NIVEAU":
          /* l'effectif n'expose pas les niveaux : non filtrable ici */
          return false
      }
    }

    const results = await Promise.all(
      acteurs.map(async (a) => {
        try {
          const p = await acteurAccesService.effectif(a.idActeur)
          return p.global || match(type, p) ? a : null
        } catch {
          return null
        }
      }),
    )
    return results.filter((x): x is ActeurApi => x !== null)
  },

  remove: (idActeur: number, type: AccesType, idCible: number) =>
    api
      .delete(`/api/acteurs/${idActeur}/acces/${type}/${idCible}`)
      .then(() => undefined),
}
