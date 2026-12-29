import { useEffect, useMemo, useState } from "react"
import { useApp, type Perimetre } from "../context/AppContext"
import { searchRows, type SearchKind } from "../services/searchService"
import {
  acteurAccesService,
  type PerimetreBrut,
} from "../services/acteurAccesService"
import type { Row } from "../services/referenceService"

export interface MonEspaceData {
  programmes: Row[]
  activites: Row[]
  attributs: Row[]
  valeurs: Row[]
  localisations: Row[]
  niveaux: Row[]
  groupements: Row[]
  beneficiaires: Row[]
  loading: boolean
  error: string | null
}

/* ── Helpers d'extraction d'ID tolérants (objet imbriqué OU champ plat) ── */
const num = (v: unknown): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

const firstId = (...candidates: unknown[]): number => {
  for (const c of candidates) {
    const n = num(c)
    if (n) return n
  }
  return 0
}

const progIdOfActivite = (a: any) =>
  firstId(
    a.programme?.idProgramme,
    a.programme?.id,
    a.idProgramme,
    a.programmeId,
    a.id_programme,
  )

const actIdOfAttribut = (at: any) =>
  firstId(
    at.activite?.idActivite,
    at.activite?.id,
    at.idActivite,
    at.activiteId,
    at.id_activite,
  )

const locIdOfGroupement = (g: any) =>
  firstId(
    g.localisation?.idLocalisation,
    g.localisation?.id,
    g.idLocalisation,
    g.localisationId,
    g.id_localisation,
  )

const grpIdOfBeneficiaire = (b: any) =>
  firstId(
    b.groupement?.idGroupement,
    b.groupement?.id,
    b.idGroupement,
    b.groupementId,
    b.id_groupement,
  )

const parentIdOfLocalisation = (l: any) =>
  firstId(
    l.parent?.idLocalisation,
    l.parent?.id,
    l.localisationParent?.idLocalisation,
    l.localisationParent?.id,
    l.parentLocalisation?.idLocalisation,
    l.parentLocalisation?.id,
    l.idParent,
    l.parentId,
    l.idLocalisationParent,
    l.id_parent,
  )

/** Zones autorisées + TOUS leurs descendants (BFS sur parent → enfants) */
function expandLocalisations(locs: Row[], rootIds: Set<number>): Set<number> {
  const children = new Map<number, number[]>()
  for (const l of locs as any[]) {
    const pid = parentIdOfLocalisation(l)
    const id = num(l.idLocalisation ?? l.id)
    if (!pid || !id) continue
    if (!children.has(pid)) children.set(pid, [])
    children.get(pid)!.push(id)
  }
  const result = new Set<number>(rootIds)
  const queue = [...rootIds]
  while (queue.length) {
    const cur = queue.shift()!
    for (const child of children.get(cur) ?? []) {
      if (!result.has(child)) {
        result.add(child)
        queue.push(child)
      }
    }
  }
  return result
}

export function useMonEspaceData(
  accesEffectif: Perimetre | null,
): MonEspaceData {
  const { user } = useApp()
  const [raw, setRaw] = useState<Record<string, Row[]>>({})
  const [perimetre, setPerimetre] = useState<PerimetreBrut | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const isGlobal = !!accesEffectif?.global

  useEffect(() => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    const userId = user.id

    let cancelled = false
    setLoading(true)
    setError(null)

    const fetchAll = async (kind: SearchKind, size = 5000): Promise<Row[]> => {
      try {
        return await searchRows(kind, {}, size)
      } catch (e) {
        console.warn(`[useMonEspaceData] ${kind} failed:`, e)
        return []
      }
    }
    ;(async () => {
      try {
        const [
          brut,
          programmes,
          activites,
          attributs,
          localisations,
          niveaux,
          groupements,
          beneficiaires,
        ] = await Promise.all([
          acteurAccesService.perimetreBrut(userId),
          fetchAll("programmes"),
          fetchAll("activites"),
          fetchAll("attributs"),
          fetchAll("localisations"),
          fetchAll("niveaux"),
          fetchAll("groupements"),
          fetchAll("beneficiaires"),
        ])

        if (cancelled) return

        // 🔎 Diagnostic : à supprimer une fois les noms de champs confirmés
        console.log("[useMonEspaceData] périmètre brut:", brut)
        console.log("[useMonEspaceData] exemple activité:", activites[0])
        console.log(
          "[useMonEspaceData] exemple localisation:",
          localisations[0],
        )
        console.log("[useMonEspaceData] exemple niveau:", niveaux[0])
        console.log("[useMonEspaceData] exemple groupement:", groupements[0])

        // Mise à jour groupée : raw + perimetre + loading dans le même rendu
        setRaw({
          programmes,
          activites,
          attributs,
          localisations,
          niveaux,
          groupements,
          beneficiaires,
        })
        setPerimetre({ ...brut, global: isGlobal })
      } catch (e: any) {
        if (cancelled) return
        console.error("[useMonEspaceData] error:", e)
        setError(e?.message ?? "Erreur de chargement")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [user?.id, isGlobal])

  return useMemo<MonEspaceData>(() => {
    if (loading || !perimetre) {
      return {
        programmes: [],
        activites: [],
        attributs: [],
        valeurs: [],
        localisations: [],
        niveaux: [],
        groupements: [],
        beneficiaires: [],
        loading,
        error,
      }
    }

    const all = !!perimetre.global
    const rawProg = raw.programmes ?? []
    const rawAct = raw.activites ?? []
    const rawAttr = raw.attributs ?? []
    const rawLoc = raw.localisations ?? []
    const rawNiv = raw.niveaux ?? []
    const rawGrp = raw.groupements ?? []
    const rawBen = raw.beneficiaires ?? []

    if (all) {
      return {
        programmes: rawProg,
        activites: rawAct,
        attributs: rawAttr,
        valeurs: [],
        localisations: rawLoc,
        niveaux: rawNiv,
        groupements: rawGrp,
        beneficiaires: rawBen,
        loading,
        error,
      }
    }

    const progIds = new Set<number>((perimetre.programmeIds ?? []).map(Number))
    const grpIdsExplicit = new Set<number>(
      (perimetre.groupementIds ?? []).map(Number),
    )
    const actIdsExplicit = new Set<number>(
      (perimetre.activiteIds ?? []).map(Number),
    )

    // ✅ Zones autorisées + descendants
    const locRoots = new Set<number>(
      (perimetre.localisationIds ?? []).map(Number),
    )
    const locIds = expandLocalisations(rawLoc, locRoots)

    /* Programmes */
    const programmes = rawProg.filter((p: any) =>
      progIds.has(firstId(p.idProgramme, p.id)),
    )

    /* Activités : programme autorisé OU activité explicite */
    const activites = rawAct.filter((a: any) => {
      const aid = firstId(a.idActivite, a.id)
      return actIdsExplicit.has(aid) || progIds.has(progIdOfActivite(a))
    })
    const actIds = new Set(
      activites.map((a: any) => firstId(a.idActivite, a.id)),
    )

    /* Attributs des activités autorisées */
    const attributs = rawAttr.filter((at: any) =>
      actIds.has(actIdOfAttribut(at)),
    )

    /* Localisations : autorisées + descendants */
    const localisations = rawLoc.filter((l: any) =>
      locIds.has(firstId(l.idLocalisation, l.id)),
    )

    /* Groupements : dans une zone autorisée (sous-zones incluses) OU explicites */
    const groupements = rawGrp.filter((g: any) => {
      const gid = firstId(g.idGroupement, g.id)
      return grpIdsExplicit.has(gid) || locIds.has(locIdOfGroupement(g))
    })
    const grpIdsFinal = new Set(
      groupements.map((g: any) => firstId(g.idGroupement, g.id)),
    )

    /* Bénéficiaires des groupements autorisés */
    const beneficiaires = rawBen.filter((b: any) =>
      grpIdsFinal.has(grpIdOfBeneficiaire(b)),
    )

    console.log("[useMonEspaceData] résultat:", {
      locRoots: [...locRoots],
      locIdsEtendus: locIds.size,
      programmes: programmes.length,
      activites: activites.length,
      attributs: attributs.length,
      localisations: localisations.length,
      groupements: groupements.length,
      beneficiaires: beneficiaires.length,
    })

    return {
      programmes,
      activites,
      attributs,
      valeurs: [],
      localisations,
      niveaux: rawNiv,
      groupements,
      beneficiaires,
      loading,
      error,
    }
  }, [raw, perimetre, loading, error])
}
