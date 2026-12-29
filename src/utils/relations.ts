import { listOf, rowId } from "../config/resources"
import type { EntityKey } from "../config/entities"
import type { Row } from "../services/referenceService"
import type { PerimetreBrut } from "../services/acteurAccesService"

export type Data = Record<EntityKey, Row[]>
export type Finder = (
  type: EntityKey,
  id: number | null | undefined,
) => Row | undefined

// Identifiant d'un objet imbriqué (objet, ou nombre directement)
export const idOf = (o: unknown, key: string): number =>
  o && typeof o === "object"
    ? rowId(o as Row, key)
    : typeof o === "number"
      ? o
      : NaN

// Le parent d'un niveau arrive soit en objet (niveauParent), soit en nombre (idNiveauParent)
export const parentNiveauId = (n: Row): number =>
  n.niveauParent
    ? idOf(n.niveauParent, "idNiveau")
    : n.idNiveauParent != null
      ? Number(n.idNiveauParent)
      : NaN

export const parentLocId = (l: Row): number =>
  idOf(l.localisationParent ?? l.parent, "idLocalisation")

// Nom réel du champ « parent » dans le JSON des localisations
export const locParentField = (rows: Row[]): string =>
  ["localisationParent", "parent"].find((k) => rows.some((r) => k in r)) ??
  "localisationParent"

export const groupIdsOf = (a: Row): Set<number> =>
  new Set(listOf(a, "groupements").map((g) => idOf(g, "idGroupement")))

const uniq = (rows: Row[], key: string): Row[] => {
  const seen = new Map<number, Row>()
  rows.forEach((r) => {
    const id = rowId(r, key)
    if (!seen.has(id)) seen.set(id, r)
  })
  return Array.from(seen.values())
}

const ids = (a?: number[]) => new Set<number>((a ?? []).map(Number))

/** Descendants (BFS) d'un ensemble de racines, selon une fonction parent. */
function descendants(
  rows: Row[],
  idKey: string,
  parentOf: (r: Row) => number,
  roots: Set<number>,
) {
  const kids = new Map<number, number[]>()
  rows.forEach((r) => {
    const p = parentOf(r),
      id = rowId(r, idKey)
    if (!p || Number.isNaN(p)) return
    kids.set(p, [...(kids.get(p) ?? []), id])
  })
  const out = new Set(roots),
    q = [...roots]
  while (q.length)
    for (const c of kids.get(q.shift()!) ?? [])
      if (!out.has(c)) {
        out.add(c)
        q.push(c)
      }
  return out
}

export function scopeData(d: Data, p: PerimetreBrut): Data {
  /* ── Niveaux (avec enfants si demandé) ── */
  const nivRoots = ids(p.niveauIds)
  const nivWithKids = descendants(
    d.niveaux,
    "idNiveau",
    parentNiveauId,
    ids(p.enfants.NIVEAU?.filter((i) => nivRoots.has(i))),
  )
  const nivIds = new Set([...nivRoots, ...nivWithKids])

  /* ── Localisations : explicites + niveaux + descendants si inclureEnfants ── */
  const locRoots = ids(p.localisationIds)
  d.localisations.forEach((l) => {
    if (nivIds.has(idOf(l.niveau, "idNiveau")))
      locRoots.add(rowId(l, "idLocalisation"))
  })
  const withKids = ids([
    ...(p.enfants.LOCALISATION ?? []),
    ...(p.enfants.NIVEAU ?? []),
  ])
  const kidsRoots = new Set(
    [...locRoots].filter((i) => withKids.has(i) || p.enfants.NIVEAU?.length),
  )
  const locIds = descendants(
    d.localisations,
    "idLocalisation",
    parentLocId,
    kidsRoots,
  )
  locRoots.forEach((i) => locIds.add(i))

  /* ── Programmes / activités ── */
  const progIds = ids(p.programmeIds),
    actExplicit = ids(p.activiteIds)
  const activites = d.activites.filter(
    (a) =>
      actExplicit.has(rowId(a, "idActivite")) ||
      progIds.has(idOf(a.programme, "idProgramme")),
  )
  const actIds = new Set(activites.map((a) => rowId(a, "idActivite")))
  const programmes = d.programmes.filter(
    (x) =>
      progIds.has(rowId(x, "idProgramme")) ||
      activites.some(
        (a) => idOf(a.programme, "idProgramme") === rowId(x, "idProgramme"),
      ),
  )
  const attributs = d.attributs.filter((a) =>
    actIds.has(idOf(a.activite, "idActivite")),
  )
  const attrIds = new Set(attributs.map((a) => rowId(a, "idAttribut")))

  /* ── Terrain ── */
  const grpExplicit = ids(p.groupementIds)
  const byId = new Map(
    d.localisations.map((l) => [rowId(l, "idLocalisation"), l]),
  )
  const ctxIds = new Set<number>()
  locIds.forEach((id) => {
    const seen = new Set<number>()
    let p = byId.get(id) ? parentLocId(byId.get(id)!) : NaN
    while (!Number.isNaN(p) && !seen.has(p)) {
      seen.add(p)
      if (!locIds.has(p)) ctxIds.add(p)
      p = byId.get(p) ? parentLocId(byId.get(p)!) : NaN
    }
  })
  const localisations = d.localisations
    .filter(
      (l) =>
        locIds.has(rowId(l, "idLocalisation")) ||
        ctxIds.has(rowId(l, "idLocalisation")),
    )
    .map((l) =>
      locIds.has(rowId(l, "idLocalisation")) ? l : { ...l, _contexte: true },
    )
  const groupements = d.groupements.filter(
    (g) =>
      grpExplicit.has(rowId(g, "idGroupement")) ||
      locIds.has(idOf(g.localisation, "idLocalisation")),
  )
  const grpIds = new Set(groupements.map((g) => rowId(g, "idGroupement")))
  const beneficiaires = d.beneficiaires.filter((b) =>
    grpIds.has(idOf(b.groupement, "idGroupement")),
  )
  const benIds = new Set(beneficiaires.map((b) => rowId(b, "idBeneficiaire")))

  /* ── Valeurs : attribut autorisé ET (générale OU bénéficiaire autorisé) ── */
  const valeurs = d.valeurs.filter(
    (v) =>
      attrIds.has(idOf(v.attribut, "idAttribut")) &&
      (!v.beneficiaire || benIds.has(idOf(v.beneficiaire, "idBeneficiaire"))),
  )
  const personnes = d.personnes.filter((x) =>
    beneficiaires.some(
      (b) => idOf(b.personne, "idPersonne") === rowId(x, "idPersonne"),
    ),
  )

  /* ── Nettoyage des objets imbriqués (le JSON en contient hors périmètre) ── */
  const benOk = (v: Row) =>
    !v.beneficiaire || benIds.has(idOf(v.beneficiaire, "idBeneficiaire"))
  const cleanAttr = (at: Row): Row =>
    Array.isArray(at.valeurs)
      ? { ...at, valeurs: at.valeurs.filter(benOk) }
      : at

  const activitesClean = activites.map((a) => ({
    ...a,
    ...(Array.isArray(a.groupements)
      ? {
          groupements: a.groupements.filter((g: Row) =>
            grpIds.has(idOf(g, "idGroupement")),
          ),
        }
      : {}),
    ...(Array.isArray(a.attributDefinitions)
      ? {
          attributDefinitions: a.attributDefinitions
            .filter((at: Row) => attrIds.has(rowId(at, "idAttribut")))
            .map(cleanAttr),
        }
      : {}),
  }))
  const attributsClean = attributs.map(cleanAttr)
  const programmesClean = programmes.map((p) =>
    Array.isArray(p.activites)
      ? {
          ...p,
          activites: p.activites.filter((a: Row) =>
            actIds.has(rowId(a, "idActivite")),
          ),
        }
      : p,
  )
  const localisationsClean = localisations.map((l) =>
    Array.isArray(l.groupements)
      ? {
          ...l,
          groupements: l.groupements.filter((g: Row) =>
            grpIds.has(idOf(g, "idGroupement")),
          ),
        }
      : l,
  )

  return {
    ...d,
    programmes: programmesClean,
    activites: activitesClean,
    attributs: attributsClean,
    valeurs,
    localisations: localisationsClean,
    groupements,
    beneficiaires,
    personnes,
  }
}

/** Niveaux triés par ordre (pour affichage zones du plus haut au plus bas). */
export function levelsOf(niveaux: Row[]): { id: number; name: string }[] {
  return niveaux
    .map((n) => ({
      id: rowId(n, "idNiveau"),
      name: String(n.nomNiveau ?? ""),
      ordre: Number(n.ordre ?? 99),
    }))
    .sort((a, b) => a.ordre - b.ordre)
    .map(({ id, name }) => ({ id, name }))
}

export function buildRelations(data: Data, find: Finder) {
  const activitesOfProgramme = (pid: number) =>
    data.activites.filter((a) => idOf(a.programme, "idProgramme") === pid)

  const groupementsOfActivite = (a: Row): Row[] =>
    listOf(a, "groupements")
      .map((g) => find("groupements", idOf(g, "idGroupement")))
      .filter((g): g is Row => !!g)

  const groupementsOfProgramme = (pid: number) =>
    uniq(
      activitesOfProgramme(pid).flatMap(groupementsOfActivite),
      "idGroupement",
    )

  const benefsOfGroups = (ids: Set<number>) =>
    data.beneficiaires.filter((b) =>
      ids.has(idOf(b.groupement, "idGroupement")),
    )

  const benefsOfGroupement = (gid: number) =>
    data.beneficiaires.filter((b) => idOf(b.groupement, "idGroupement") === gid)

  const benefsOfActivite = (a: Row) => benefsOfGroups(groupIdsOf(a))

  const benefsOfProgramme = (pid: number) =>
    benefsOfGroups(
      new Set(groupementsOfProgramme(pid).map((g) => rowId(g, "idGroupement"))),
    )

  const activitesOfGroupement = (gid: number) =>
    data.activites.filter((a) => groupIdsOf(a).has(gid))

  const attributsOfActivite = (aid: number) => {
    const act = find("activites", aid)
    return uniq(
      [
        ...data.attributs.filter((x) => idOf(x.activite, "idActivite") === aid),
        ...(act ? listOf(act, "attributDefinitions") : []),
      ],
      "idAttribut",
    )
  }

  const valeursOfAttribut = (attrId: number) => {
    const attr = find("attributs", attrId)
    return uniq(
      [
        ...data.valeurs.filter(
          (v) => idOf(v.attribut, "idAttribut") === attrId,
        ),
        ...(attr ? listOf(attr, "valeurs") : []),
      ],
      "idValeur",
    )
  }

  const valeursOfActivite = (aid: number) =>
    attributsOfActivite(aid).flatMap((at) =>
      valeursOfAttribut(rowId(at, "idAttribut")),
    )

  const valeursOfBeneficiaire = (bid: number) =>
    data.valeurs.filter((v) => idOf(v.beneficiaire, "idBeneficiaire") === bid)

  const childrenLoc = (lid: number) =>
    data.localisations.filter((l) => parentLocId(l) === lid)
  const groupementsOfLoc = (lid: number) =>
    data.groupements.filter(
      (g) => idOf(g.localisation, "idLocalisation") === lid,
    )
  const childrenNiveau = (nid: number) =>
    data.niveaux.filter((n) => parentNiveauId(n) === nid)
  const locsOfNiveau = (nid: number) =>
    data.localisations.filter((l) => idOf(l.niveau, "idNiveau") === nid)

  const benefOfPersonne = (p: Row) =>
    p.beneficiaire
      ? find("beneficiaires", idOf(p.beneficiaire, "idBeneficiaire"))
      : undefined

  const programmeOfActivite = (a: Row) =>
    find("programmes", idOf(a.programme, "idProgramme")) ?? a.programme

  return {
    activitesOfProgramme,
    groupementsOfActivite,
    groupementsOfProgramme,
    benefsOfGroupement,
    benefsOfActivite,
    benefsOfProgramme,
    activitesOfGroupement,
    attributsOfActivite,
    valeursOfAttribut,
    valeursOfActivite,
    valeursOfBeneficiaire,
    childrenLoc,
    groupementsOfLoc,
    childrenNiveau,
    locsOfNiveau,
    benefOfPersonne,
    programmeOfActivite,
  }
}

/** Recursively collects all descendant localisation IDs (for "+ enfants" semantics). */
export function getLocDescendants(
  data: { localisations: Row[] },
  rootIds: number[],
): Set<number> {
  const result = new Set<number>(rootIds)
  const byParent = new Map<number, number[]>()
  data.localisations.forEach((l) => {
    const pid = parentLocId(l)
    if (!Number.isNaN(pid)) {
      const arr = byParent.get(pid) ?? []
      arr.push(rowId(l, "idLocalisation"))
      byParent.set(pid, arr)
    }
  })
  const queue = [...rootIds]
  while (queue.length) {
    const id = queue.pop()!
    const kids = byParent.get(id)
    if (kids) {
      kids.forEach((kid) => {
        if (!result.has(kid)) {
          result.add(kid)
          queue.push(kid)
        }
      })
    }
  }
  return result
}

export type Relations = ReturnType<typeof buildRelations>
