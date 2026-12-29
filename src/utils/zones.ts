import { rowId } from "../config/resources"
import type { Row } from "../services/referenceService"
import { idOf, parentLocId, type Finder } from "./relations"

export interface Level {
  id: number
  name: string
  ordre: number
}

/** Niveaux triés du plus haut (ordre 1 : province) au plus bas. */
export const levelsOf = (niveaux: Row[]): Level[] =>
  niveaux
    .map((n) => ({
      id: rowId(n, "idNiveau"),
      name: String(n.nomNiveau ?? "Niveau"),
      ordre: Number(n.ordre ?? 99),
    }))
    .sort((a, b) => a.ordre - b.ordre)

/** Id d'une relation, imbriquée ou à plat (idX). NaN si absent. */
export const flatId = (obj: unknown, key: string, flat?: unknown): number => {
  const a = idOf(obj, key)
  return Number.isNaN(a) ? (flat == null ? NaN : Number(flat)) : a
}

/** Chaîne de zones, de la plus haute à la plus basse. */
export function chainOf(loc: Row | null | undefined, find: Finder): Row[] {
  const out: Row[] = []
  const seen = new Set<number>()
  let cur: Row | undefined = loc
    ? (find("localisations", idOf(loc, "idLocalisation")) ?? loc)
    : undefined
  while (cur) {
    const id = rowId(cur, "idLocalisation")
    if (Number.isNaN(id) || seen.has(id)) break
    seen.add(id)
    out.unshift(cur)
    const p = parentLocId(cur)
    cur = Number.isNaN(p) ? undefined : find("localisations", p)
  }
  return out
}

export const nivIdOfLoc = (l: Row): number =>
  flatId(l.niveau, "idNiveau", l.idNiveau)

/** niveau → nom de la zone, pour un groupement. */
export function zonesOfGroupement(
  g: Row | undefined,
  find: Finder,
): Record<number, string> {
  const z: Record<number, string> = {}
  chainOf(g?.localisation, find).forEach((l) => {
    const nid = nivIdOfLoc(l)
    if (!Number.isNaN(nid)) z[nid] = String(l.nomLocalisation ?? "")
  })
  return z
}
