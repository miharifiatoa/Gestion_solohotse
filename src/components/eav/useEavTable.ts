import { useCallback, useMemo } from "react"
import { listOf, rowId } from "../../config/resources"
import type { Row } from "../../services/referenceService"
import { classify, benefIdOf } from "../../utils/attributKind"
import { levelsOf, zonesOfGroupement } from "../../utils/zones"
import { isActiveFilter, matchFilter, type ColFilter } from "../ColumnFilter"
import { useEntityStore } from "../../context/EntityStore"
import type { Attribut, Valeur, Line, SortKey } from "./eavTypes"

export interface UseEavTableArgs {
  activite: Row
  only?: number
  canEdit: boolean
  search: string
  group: string
  status: "all" | "missing" | "complete" | "emptyAttrs"
  hidden: Set<number>
  sort: { key: SortKey; dir: 1 | -1 }
  pageSize: number
  page: number
  filters: Record<string, ColFilter>
  serieFilter: { aid: number; value: string } | null
}

export function useEavTable(args: UseEavTableArgs) {
  const {
    activite,
    only,
    canEdit,
    search,
    group,
    status,
    hidden,
    sort,
    pageSize,
    page,
    filters,
    serieFilter,
  } = args
  const idActivite = rowId(activite, "idActivite")
  const { data, rel, find } = useEntityStore()

  const allAttrs = useMemo(
    () =>
      (rel.attributsOfActivite(idActivite) as Attribut[])
        .filter((a) => String(a.portee ?? "BENEFICIAIRE") === "BENEFICIAIRE")
        .filter((a) => only == null || rowId(a, "idAttribut") === only),
    [rel, idActivite, only],
  )

  const { titres, series, valeurs: attrs, byAttr } = useMemo(
    () => classify(allAttrs, data.valeurs),
    [allAttrs, data.valeurs],
  )

  const benefs = useMemo(() => {
    const ids = new Set(
      listOf(activite, "groupements").map((g) => rowId(g, "idGroupement")),
    )
    return data.beneficiaires.filter((b) =>
      ids.has(rowId(b.groupement ?? {}, "idGroupement")),
    )
  }, [data.beneficiaires, activite])

  const zoneCols = useMemo(
    () => levelsOf(data.niveaux).filter((l) => l.ordre >= 1),
    [data.niveaux],
  )

  const lines = useMemo<Line[]>(
    () =>
      benefs.map((b) => ({
        b,
        bid: rowId(b, "idBeneficiaire"),
        name: String(
          b.personne?.nomComplet ?? b.codeIdentificationBeneficiaire ?? "—",
        ),
        code: String(b.codeIdentificationBeneficiaire ?? ""),
        group: String(b.groupement?.nomGroupement ?? "—"),
        zones: zonesOfGroupement(b.groupement, find),
      })),
    [benefs, find],
  )

  const { cells, legacy } = useMemo(() => {
    const cells = new Map<string, Valeur[]>()
    const legacy = new Map<number, Valeur[]>()
    /* Séries incluses : leurs valeurs par bénéficiaire alimentent la colonne série */
    ;[...series, ...attrs].forEach((a) => {
      const aid = rowId(a, "idAttribut")
        ; (byAttr.get(aid) ?? []).forEach((v) => {
          const bid = benefIdOf(v)
          if (Number.isNaN(bid)) {
            legacy.set(aid, [...(legacy.get(aid) ?? []), v])
            return
          }
          const k = `${aid}|${bid}`
          cells.set(k, [...(cells.get(k) ?? []), v])
        })
    })
    cells.forEach((arr) =>
      arr.sort((x, y) =>
        String(y.dateSaisie ?? "").localeCompare(String(x.dateSaisie ?? "")),
      ),
    )
    return { cells, legacy }
  }, [series, attrs, byAttr])

  const valsOf = (aid: number, bid: number) => cells.get(`${aid}|${bid}`) ?? []

  const vAttrs = attrs.filter((a) => !hidden.has(rowId(a, "idAttribut")))
  const sAttrs = series.filter((a) => !hidden.has(rowId(a, "idAttribut")))

  const refAttrs = vAttrs.some((a) => a.requis === true)
    ? vAttrs.filter((a) => a.requis === true)
    : vAttrs

  /* Valeurs visibles d'une cellule : quand un filtre série est actif, seules
     les colonnes à valeurs multiples sont réduites aux positions alignées
     avec la série choisie (même ordre de tri dateSaisie desc). Les colonnes
     à valeur unique, les bénéficiaires et les zones restent inchangés. */
  const visibleVals = useCallback(
    (aid: number, bid: number): Valeur[] => {
      const vals = valsOf(aid, bid)
      if (!serieFilter || aid === serieFilter.aid || vals.length <= 1) return vals
      const byDateDesc = (x: Valeur, y: Valeur) =>
        String(y.dateSaisie ?? "").localeCompare(String(x.dateSaisie ?? ""))
      const sVals = (byAttr.get(serieFilter.aid) ?? [])
        .filter((v) => benefIdOf(v) === bid)
        .sort(byDateDesc)
      const idx = new Set<number>()
      sVals.forEach((v, i) => {
        if (String(v.valeur ?? "").trim() === serieFilter.value) idx.add(i)
      })
      if (idx.size === 0) return vals
      const out = vals.filter((_, i) => idx.has(i))
      return out.length > 0 ? out : vals
    },
    [cells, serieFilter, byAttr],
  )

  const cellText = useCallback(
    (l: Line, key: string): string => {
      if (key === "name") return l.name
      if (key === "group") return l.group
      if (key.startsWith("z:")) return l.zones[Number(key.slice(2))] ?? ""
      return String(visibleVals(Number(key.slice(2)), l.bid)[0]?.valeur ?? "")
    },
    [visibleVals],
  )

  const list = useMemo(() => {
    const q = search.trim().toLowerCase()
    const missing = (l: Line) =>
      refAttrs.some((a) => valsOf(rowId(a, "idAttribut"), l.bid).length === 0)
    const active = Object.entries(filters).filter(([, f]) => isActiveFilter(f))
    const out = lines.filter(
      (l) =>
        (!q ||
          `${l.name} ${l.code} ${l.group} ${Object.values(l.zones).join(" ")}`
            .toLowerCase()
            .includes(q)) &&
        (!group || l.group === group) &&
        (status === "all" ||
          (status === "missing"
            ? missing(l)
            : status === "emptyAttrs"
              ? vAttrs.every(
                (a) => valsOf(rowId(a, "idAttribut"), l.bid).length === 0,
              )
              : vAttrs.length > 0 && !missing(l))) &&
        active.every(([k, f]) => matchFilter(cellText(l, k), f)) &&
        (!serieFilter ||
          (byAttr.get(serieFilter.aid) ?? []).some(
            (v) =>
              benefIdOf(v) === l.bid &&
              String(v.valeur ?? "").trim() === serieFilter.value,
          )),
    )
    const val = (l: Line) => cellText(l, sort.key)
    out.sort((x, y) => {
      const a = val(x)
      const b = val(y)
      if (!a && !b) return 0
      if (!a) return 1
      if (!b) return -1
      return (
        a.localeCompare(b, "fr", { numeric: true, sensitivity: "base" }) *
        sort.dir
      )
    })
    return out
  }, [
    lines,
    search,
    group,
    status,
    sort,
    filters,
    serieFilter,
    refAttrs,
    vAttrs,
    cellText,
  ])

  const pages = Math.max(1, Math.ceil(list.length / pageSize))
  const cur = Math.min(page, pages - 1)
  const pageRows = list.slice(cur * pageSize, cur * pageSize + pageSize)

  const editableCells = useMemo(() => {
    if (!canEdit) return []
    const out: { aid: number; bid: number; aidx: number; bidx: number }[] = []
    vAttrs.forEach((a, aidx) => {
      const aid = rowId(a, "idAttribut")
      pageRows.forEach((l, bidx) => {
        out.push({ aid, bid: l.bid, aidx, bidx })
      })
    })
    return out
  }, [canEdit, vAttrs, pageRows])

  const filledFor = (aid: number, rows: Line[]) =>
    rows.filter((l) => valsOf(aid, l.bid).length > 0).length

  const statFor = (aid: number, rows: Line[]) => {
    const filled = filledFor(aid, rows)
    return {
      filled,
      taux: rows.length ? Math.round((filled / rows.length) * 100) : 0,
    }
  }
  const shownAttrs = [...sAttrs, ...vAttrs]
  const totalCells = lines.length * shownAttrs.length
  const filledCells = shownAttrs.reduce(
    (s, a) => s + statFor(rowId(a, "idAttribut"), lines).filled,
    0,
  )

  const legacyAttrs = [...series, ...attrs].filter(
    (a) => (legacy.get(rowId(a, "idAttribut"))?.length ?? 0) > 0,
  )

  return {
    idActivite,
    allAttrs,
    titres,
    series,
    attrs,
    byAttr,
    benefs,
    zoneCols,
    lines,
    cells,
    legacy,
    legacyAttrs,
    valsOf,
    visibleVals,
    vAttrs,
    sAttrs,
    refAttrs,
    list,
    pages,
    cur,
    pageRows,
    editableCells,
    statFor,
    totalCells,
    filledCells,
    cellText,
  }
}
