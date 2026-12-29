import { listOf, rowId } from "../config/resources"
import type { EntityKey } from "../config/entities"
import type { Row } from "../services/referenceService"
import { idOf, parentLocId, type Data, type Finder } from "./relations"

export type Portee = "ACTIVITE" | "LOCALISATION" | "GROUPEMENT" | "BENEFICIAIRE"

export interface AvancementResult {
  taux: number
  filled: number
  expected: number
  remaining: number
  benefsComplete: number
  benefsPartial: number
  benefsEmpty: number
  firstSaisie: string | null
  lastSaisie: string | null
  rythme: number
  estimatedEnd: string | null
  byAttr: {
    aid: number
    name: string
    portee: Portee
    requis: boolean
    filled: number
    expected: number
    remaining: number
    lastSaisie: string | null
  }[]
  byDate: { date: string; cells: number }[]
  byGroupement: {
    gid: number
    name: string
    benefs: number
    filled: number
    expected: number
    missingAttrs: string[]
  }[]
  benefDetails: {
    bid: number
    name: string
    group: string
    missing: string[]
    status: "complete" | "partial" | "empty"
    completeAt: string | null
  }[]
}

function norm(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
}

function onlyDate(iso: string | undefined): string | null {
  if (!iso) return null
  return iso.split("T")[0]
}

function parseDate(d: string | null): Date | null {
  if (!d) return null
  const dt = new Date(d)
  return isNaN(dt.getTime()) ? null : dt
}

export function computeAvancement(
  data: Data,
  find: Finder,
  activite: Row,
  rel: ReturnType<typeof import("./relations").buildRelations>,
): AvancementResult {
  const aid = rowId(activite, "idActivite")
  const attrs = rel
    .attributsOfActivite(aid)
    .filter((a) => String(a.portee ?? "BENEFICIAIRE") === "BENEFICIAIRE")
  const refAttrs = attrs.some((a) => a.requis === true)
    ? attrs.filter((a) => a.requis === true)
    : attrs

  const groups = rel.groupementsOfActivite(activite)
  const groupIds = new Set(groups.map((g) => rowId(g, "idGroupement")))
  const benefs = data.beneficiaires.filter((b) =>
    groupIds.has(idOf(b.groupement, "idGroupement")),
  )

  const valsByAttrBenef = new Map<number, Map<number, Row[]>>()
  data.valeurs.forEach((v) => {
    const attrId = idOf(v.attribut, "idAttribut")
    const benId = idOf(v.beneficiaire, "idBeneficiaire")
    if (Number.isNaN(attrId) || Number.isNaN(benId)) return
    if (!valsByAttrBenef.has(attrId)) valsByAttrBenef.set(attrId, new Map())
    valsByAttrBenef
      .get(attrId)!
      .set(benId, [...(valsByAttrBenef.get(attrId)!.get(benId) ?? []), v])
  })

  let filled = 0
  let expected = 0
  const firstDates: Date[] = []
  const lastDates: Date[] = []

  const byAttr = refAttrs.map((at) => {
    const attrId = rowId(at, "idAttribut")
    const benMap = valsByAttrBenef.get(attrId) ?? new Map()
    let attrFilled = 0
    let attrExpected = 0
    let attrLastSaisie: string | null = null

    benefs.forEach((b) => {
      const bid = rowId(b, "idBeneficiaire")
      attrExpected++
      const vals = benMap.get(bid) ?? []
      if (vals.length > 0) {
        attrFilled++
        const first = onlyDate(
          vals.sort((x: Row, y: Row) =>
            String(x.dateSaisie).localeCompare(String(y.dateSaisie)),
          )[0]?.dateSaisie,
        )
        const last = onlyDate(
          vals.sort((x: Row, y: Row) =>
            String(y.dateSaisie).localeCompare(String(x.dateSaisie)),
          )[0]?.dateSaisie,
        )
        if (first) firstDates.push(parseDate(first)!)
        if (last) lastDates.push(parseDate(last)!)
        if (!attrLastSaisie || last! > attrLastSaisie) attrLastSaisie = last
      }
    })

    filled += attrFilled
    expected += attrExpected

    return {
      aid: attrId,
      name: String(at.nomAttribut ?? "—"),
      portee: String(at.portee ?? "BENEFICIAIRE") as Portee,
      requis: at.requis === true,
      filled: attrFilled,
      expected: attrExpected,
      remaining: attrExpected - attrFilled,
      lastSaisie: attrLastSaisie,
    }
  })

  const benefDetails = benefs.map((b) => {
    const bid = rowId(b, "idBeneficiaire")
    const missing: string[] = []
    let benefFirst: Date | null = null
    for (const at of refAttrs) {
      const attrId = rowId(at, "idAttribut")
      const vals = valsByAttrBenef.get(attrId)?.get(bid) ?? []
      if (vals.length === 0) {
        missing.push(String(at.nomAttribut ?? "—"))
      } else if (!benefFirst) {
        const first = onlyDate(
          vals.sort((x, y) =>
            String(x.dateSaisie).localeCompare(String(y.dateSaisie)),
          )[0]?.dateSaisie,
        )
        if (first) benefFirst = parseDate(first)
      }
    }
    const status: "complete" | "empty" | "partial" =
      missing.length === 0
        ? "complete"
        : missing.length === refAttrs.length
          ? "empty"
          : "partial"
    return {
      bid,
      name: String(
        b.personne?.nomComplet ?? b.codeIdentificationBeneficiaire ?? "—",
      ),
      group: String(b.groupement?.nomGroupement ?? "—"),
      missing,
      status,
      completeAt: benefFirst?.toISOString().split("T")[0] ?? null,
    }
  })

  const benefsComplete = benefDetails.filter(
    (b) => b.status === "complete",
  ).length
  const benefsPartial = benefDetails.filter(
    (b) => b.status === "partial",
  ).length
  const benefsEmpty = benefDetails.filter((b) => b.status === "empty").length

  const firstSaisie = firstDates.length
    ? new Date(Math.min(...firstDates.map((d) => d.getTime())))
        .toISOString()
        .split("T")[0]
    : null
  const lastSaisie = lastDates.length
    ? new Date(Math.max(...lastDates.map((d) => d.getTime())))
        .toISOString()
        .split("T")[0]
    : null

  const byDateMap = new Map<string, number>()
  data.valeurs.forEach((v) => {
    if (!v.beneficiaire) return
    const benId = idOf(v.beneficiaire, "idBeneficiaire")
    if (!benefs.some((b) => rowId(b, "idBeneficiaire") === benId)) return
    const d = onlyDate(v.dateSaisie)
    if (d) byDateMap.set(d, (byDateMap.get(d) ?? 0) + 1)
  })
  const byDate = Array.from(byDateMap.entries())
    .map(([date, cells]) => ({ date, cells }))
    .sort((a, b) => a.date.localeCompare(b.date))

  const recent = byDate.filter((d) => {
    const dt = parseDate(d.date)
    if (!dt) return false
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    return dt >= sevenDaysAgo
  })
  const activeDays = recent.length
  const recentCells = recent.reduce((s, d) => s + d.cells, 0)
  const rythme = activeDays > 0 ? recentCells / activeDays : 0
  const estimatedEnd =
    rythme > 0 && lastSaisie
      ? new Date(
          new Date(lastSaisie).getTime() +
            Math.ceil((expected - filled) / rythme) * 86400000,
        )
          .toISOString()
          .split("T")[0]
      : null

  const byGroupement = groups.map((g) => {
    const gid = rowId(g, "idGroupement")
    const gBenefs = benefs.filter(
      (b) => idOf(b.groupement, "idGroupement") === gid,
    )
    const gFilled = gBenefs.reduce((s, b) => {
      const bid = rowId(b, "idBeneficiaire")
      return (
        s +
        refAttrs.filter(
          (at) =>
            valsByAttrBenef.get(rowId(at, "idAttribut"))?.get(bid)?.length,
        ).length
      )
    }, 0)
    const gExpected = gBenefs.length * refAttrs.length
    const missingAttrs = refAttrs
      .filter((at) =>
        gBenefs.every(
          (b) =>
            !valsByAttrBenef
              .get(rowId(at, "idAttribut"))
              ?.get(rowId(b, "idBeneficiaire"))?.length,
        ),
      )
      .map((at) => String(at.nomAttribut ?? "—"))
    return {
      gid,
      name: String(g.nomGroupement ?? "—"),
      benefs: gBenefs.length,
      filled: gFilled,
      expected: gExpected,
      missingAttrs,
    }
  })

  const taux = expected > 0 ? Math.round((filled / expected) * 100) : 0

  return {
    taux,
    filled,
    expected,
    remaining: expected - filled,
    benefsComplete,
    benefsPartial,
    benefsEmpty,
    firstSaisie,
    lastSaisie,
    rythme: Math.round(rythme * 10) / 10,
    estimatedEnd,
    byAttr,
    byDate,
    byGroupement,
    benefDetails,
  }
}

export function porteeOf(a: Row): Portee {
  return String(a.portee ?? "BENEFICIAIRE") as Portee
}
