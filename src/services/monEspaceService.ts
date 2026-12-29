import api from "./api"
import { searchRows, type SearchKind } from "./searchService"
import type { Perimetre } from "../context/AppContext"

export const monEspaceService = {
  /**
   * Périmètre effectif de l'acteur connecté (via /api/acteurs/{id}/acces/effectif).
   * Utilise l'endpoint déjà présent sur ActeurAccesController.
   */
  perimetre: async (idActeur: number): Promise<Perimetre> => {
    const { data } = await api.get<Perimetre>(
      `/api/acteurs/${idActeur}/acces/effectif`,
    )
    return data
  },

  /**
   * Programmes visibles (filtrés par périmètre côté front).
   * Appelle /api/search/programmes (SearchController).
   */
  programmes: async (perimetre: Perimetre | null): Promise<any[]> => {
    if (!perimetre) return []
    if (perimetre.global) {
      return searchRows("programmes" as SearchKind, {}, 500)
    }
    if (perimetre.programmes.length === 0) return []
    const all = await searchRows("programmes" as SearchKind, {}, 500)
    const wanted = new Set(perimetre.programmes)
    return all.filter((p: any) => wanted.has(Number(p.idProgramme)))
  },

  /**
   * Activités visibles (filtrées par périmètre côté front).
   * Appelle /api/search/activites (SearchController).
   */
  activites: async (perimetre: Perimetre | null): Promise<any[]> => {
    if (!perimetre) return []
    if (perimetre.global) {
      return searchRows("activites" as SearchKind, {}, 500)
    }
    if (perimetre.activites.length === 0) return []
    const all = await searchRows("activites" as SearchKind, {}, 500)
    const wanted = new Set(perimetre.activites)
    return all.filter((a: any) => wanted.has(Number(a.idActivite)))
  },

  /**
   * Localisations visibles (filtrées par périmètre côté front).
   * Appelle /api/search/localisations (SearchController).
   * Supporte le paramètre "niveau" pour filtrer par niveau.
   */
  localisations: async (
    perimetre: Perimetre | null,
    niveauId?: number,
  ): Promise<any[]> => {
    if (!perimetre) return []
    if (perimetre.global) {
      return searchRows(
        "localisations" as SearchKind,
        niveauId ? { niveau: String(niveauId) } : {},
        500,
      )
    }
    if (perimetre.localisations.length === 0) return []
    const all = await searchRows(
      "localisations" as SearchKind,
      niveauId ? { niveau: String(niveauId) } : {},
      500,
    )
    const wanted = new Set(perimetre.localisations)
    return all.filter((l: any) => wanted.has(Number(l.idLocalisation)))
  },
}
