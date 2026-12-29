import api from "./api"
import type { Row } from "./referenceService"

/** Ressources exposées par SearchController (/api/search/...) */
export type SearchKind = "programmes" | "activites" | "attributs" | "niveaux" | "localisations" | "groupements" | "beneficiaires"

/**
 * Recherche paginée côté serveur. Retourne directement les lignes.
 * Paramètres acceptés par le contrôleur :
 *  programmes     nom, collaborateur, description
 *  activites      nom, type, programme
 *  attributs      nom, type, activite
 *  niveaux        nom
 *  localisations  nom, niveau
 *  groupements    nom, localisation
 *  beneficiaires  code, groupement, localisation
 */
export async function searchRows(
  kind: SearchKind,
  params: Record<string, string | undefined>,
  size = 50,
): Promise<Row[]> {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v != null && v !== ""),
  )
  const { data } = await api.get(`/api/search/${kind}`, {
    params: { ...clean, size },
  })
  return Array.isArray(data) ? data : (data?.content ?? [])
}
