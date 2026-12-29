import type { Row } from "../services/referenceService"
import type { EntityKey } from "../config/entities"
import { rowId, display } from "../config/resources"
import { pick } from "./data"
import { groupIdsOf, idOf } from "./relations"
import { levelsOf, zonesOfGroupement } from "./zones"
import { classify, benefIdOf, attrIdOf } from "./attributKind"

/* ═════════ Types ═════════ */
export type Subject = "beneficiaires" | "groupements" | "activites" | "valeurs"
export interface DimVal { key: string; label: string; id?: number }
export interface DimOption { key: string; label: string; group: string; entity?: EntityKey }
export interface FactRow { bid?: number; gid?: number; aid?: number; vids: number[] }
export interface Filter { dim: string; value: string }
export interface Bucket {
  key: string; label: string; id?: number; total: number; groups: Map<string, number>
}
export type Model = ReturnType<typeof buildModel>

export const SUBJECTS: { key: Subject; label: string; hint: string }[] = [
  { key: "beneficiaires", label: "Bénéficiaires", hint: "bénéficiaires distincts" },
  { key: "groupements", label: "Groupements", hint: "groupements distincts" },
  { key: "activites", label: "Activités", hint: "activités distinctes" },
  { key: "valeurs", label: "Valeurs saisies", hint: "valeurs saisies" },
]

/* ═════════ Palette & utilitaires de buckets ═════════ */
export const hue = (i: number) => Math.round((i * 137.508) % 360)
export const css = (i: number) => `hsl(${hue(i)} 65% 52%)`

export function limitTop(list: Bucket[], n: number): Bucket[] {
  if (!n || list.length <= n) return list
  const head = list.slice(0, n - 1)
  const rest = list.slice(n - 1)
  const other: Bucket = { key: "__others", label: `Autres (${rest.length})`, total: 0, groups: new Map() }
  rest.forEach((b) => {
    other.total += b.total
    b.groups.forEach((v, k) => other.groups.set(k, (other.groups.get(k) ?? 0) + v))
  })
  return [...head, other]
}
export const sumGroups = (b: Bucket) => {
  let s = 0
  b.groups.forEach((v) => (s += v))
  return s || b.total
}

/* ═════════ Helpers internes ═════════ */
const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim()

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const l = m.get(k)
  if (l) l.push(v)
  else m.set(k, [v])
}
function memo<K, V>(fn: (k: K) => V) {
  const c = new Map<K, V>()
  return (k: K): V => {
    if (c.has(k)) return c.get(k)!
    const v = fn(k)
    c.set(k, v)
    return v
  }
}
const none = (k: string, label = "Sans valeur"): DimVal => ({ key: `none:${k}`, label })
const valid = (n: number | undefined) => n != null && !Number.isNaN(n) && n !== 0

export interface ModelInput {
  data: Record<EntityKey, Row[]>
  find: (t: EntityKey, id: number | null | undefined) => Row | undefined
  /** Listes déjà filtrées par le périmètre de l'acteur (sinon : toute la base) */
  activites?: Row[]
  groupements?: Row[]
  beneficiaires?: Row[]
}

/* ═════════ Modèle ═════════ */
export function buildModel({ data, find, ...scope }: ModelInput) {
  const activites = scope.activites ?? (data.activites as Row[])
  const groupements = scope.groupements ?? (data.groupements as Row[])
  const benefs = scope.beneficiaires ?? (data.beneficiaires as Row[])
  const levels = levelsOf(data.niveaux as Row[]).filter((l) => l.ordre >= 1)

  const actById = new Map(activites.map((a) => [rowId(a, "idActivite"), a]))
  const grpById = new Map(groupements.map((g) => [rowId(g, "idGroupement"), g]))
  const benById = new Map(benefs.map((b) => [rowId(b, "idBeneficiaire"), b]))

  const benOfGrp = new Map<number, number[]>()
  benefs.forEach((b) => {
    const g = idOf(b.groupement, "idGroupement")
    if (valid(g)) push(benOfGrp, g, rowId(b, "idBeneficiaire"))
  })

  /* ── Attributs : titres / séries / valeurs, une seule classification ── */
  const attrAct = (a: Row) => {
    const v = idOf(a.activite, "idActivite")
    return valid(v) ? v : Number(a.idActivite)
  }
  const attrs = (data.attributs as Row[]).filter((a) => actById.has(attrAct(a)))
  const { titres, series, byAttr } = classify(attrs, data.valeurs as Row[])
  void byAttr

  const attrActivity = new Map<number, number>()
  attrs.forEach((a) => attrActivity.set(rowId(a, "idAttribut"), attrAct(a)))

  const byName = (list: Row[]) => {
    const m = new Map<string, { label: string; ids: Set<number> }>()
    list.forEach((a) => {
      const label = String(a.nomAttribut ?? "").trim()
      if (!label) return
      const k = norm(label)
      const e = m.get(k) ?? { label, ids: new Set<number>() }
      e.ids.add(rowId(a, "idAttribut"))
      m.set(k, e)
    })
    return m
  }
  const serieNames = byName(series)
  const titreNames = byName(titres)
  const serieIds = new Set(series.map((a) => rowId(a, "idAttribut")))
  const titreIds = new Set(titres.map((a) => rowId(a, "idAttribut")))

  /* ── Index des valeurs (multi-valeurs conservées) ── */
  const benSerie = new Map<number, { aid: number; v: string }[]>()
  const titreVals = new Map<number, Set<string>>()
  const benAllVals = new Map<number, { vid: number; aid: number }[]>()
  ;(data.valeurs as Row[]).forEach((v) => {
    const aid = attrIdOf(v)
    if (!attrActivity.has(aid)) return
    const bid = benefIdOf(v)
    const val = String(v.valeur ?? "").trim()
    if (!Number.isNaN(bid) && benById.has(bid)) {
      push(benAllVals, bid, { vid: rowId(v, "idValeur"), aid })
      if (val && serieIds.has(aid)) push(benSerie, bid, { aid, v: val })
    }
    if (val && titreIds.has(aid)) {
      const s = titreVals.get(aid) ?? new Set<string>()
      s.add(val)
      titreVals.set(aid, s)
    }
  })

  /* ── Table de faits : (bénéficiaire × activité) ── */
  const rows: FactRow[] = []
  const covered = new Set<number>()
  const addGroup = (gid: number, aid: number | undefined) => {
    const bens = benOfGrp.get(gid) ?? []
    if (!bens.length) { rows.push({ gid, aid, vids: [] }); return }
    bens.forEach((bid) =>
      rows.push({
        bid, gid, aid,
        vids: aid == null ? [] : (benAllVals.get(bid) ?? []).filter((x) => attrActivity.get(x.aid) === aid).map((x) => x.vid),
      }),
    )
  }
  activites.forEach((act) => {
    const aid = rowId(act, "idActivite")
    const gs = Array.from(groupIdsOf(act)).filter((g) => grpById.has(g))
    if (!gs.length) rows.push({ aid, vids: [] })
    gs.forEach((g) => { covered.add(g); addGroup(g, aid) })
  })
  groupements.forEach((g) => {
    const id = rowId(g, "idGroupement")
    if (!covered.has(id)) addGroup(id, undefined)
  })

  /* ── Dimensions ── */
  const progOf = memo((aid: number | undefined): DimVal => {
    const act = aid != null ? actById.get(aid) : undefined
    const p = act ? (find("programmes", idOf(act.programme, "idProgramme")) ?? act.programme) : undefined
    if (!p) return none("programme", "Sans programme")
    const id = rowId(p, "idProgramme")
    return { key: `p${id}`, label: String(pick(p, "nomProgramme") ?? display(p) ?? `#${id}`), id }
  })
  const actOf = memo((aid: number | undefined): DimVal => {
    const a = aid != null ? actById.get(aid) : undefined
    if (!a) return none("activite", "Sans activité")
    return { key: `a${aid}`, label: String(pick(a, "nomActivite") ?? display(a) ?? `#${aid}`), id: aid }
  })
  const typeOf = memo((aid: number | undefined): DimVal => {
    const a = aid != null ? actById.get(aid) : undefined
    const t = a ? String(pick(a, "typeActivite") ?? "").trim() : ""
    return t ? { key: `t:${t}`, label: t } : none("type", "Sans type")
  })
  const grpOf = memo((gid: number | undefined): DimVal => {
    const g = gid != null ? grpById.get(gid) : undefined
    if (!g) return none("groupement", "Sans groupement")
    return { key: `g${gid}`, label: String(pick(g, "nomGroupement") ?? display(g) ?? `#${gid}`), id: gid }
  })
  const locOf = memo((gid: number | undefined): DimVal => {
    const g = gid != null ? grpById.get(gid) : undefined
    const l = g ? (find("localisations", idOf(g.localisation, "idLocalisation")) ?? g.localisation) : undefined
    if (!l) return none("localisation", "Sans localisation")
    const id = rowId(l, "idLocalisation")
    return { key: `l${id}`, label: String(pick(l, "nomLocalisation") ?? display(l) ?? `#${id}`), id }
  })
  const zonesOf = memo((gid: number | undefined) => {
    const g = gid != null ? grpById.get(gid) : undefined
    return g ? zonesOfGroupement(g, find) : ({} as Record<number, string>)
  })
  const benOf = memo((bid: number | undefined): DimVal => {
    const b = bid != null ? benById.get(bid) : undefined
    if (!b) return none("beneficiaire", "Sans bénéficiaire")
    return {
      key: `b${bid}`, id: bid,
      label: String(b.personne?.nomComplet ?? b.codeIdentificationBeneficiaire ?? `#${bid}`),
    }
  })

  const dimOf = (r: FactRow, key: string): DimVal[] => {
    switch (key) {
      case "programme": return [progOf(r.aid)]
      case "activite": return [actOf(r.aid)]
      case "typeActivite": return [typeOf(r.aid)]
      case "groupement": return [grpOf(r.gid)]
      case "localisation": return [locOf(r.gid)]
      case "beneficiaire": return [benOf(r.bid)]
    }
    if (key.startsWith("z:")) {
      const lid = Number(key.slice(2))
      const name = zonesOf(r.gid)[lid]
      return [name ? { key: `z${lid}:${name}`, label: name } : none(key, "Non renseigné")]
    }
    if (key.startsWith("s:")) {
      const ids = serieNames.get(key.slice(2))?.ids
      if (!ids || r.bid == null) return []
      const seen = new Set<string>()
      const out: DimVal[] = []
      ;(benSerie.get(r.bid) ?? []).forEach((x) => {
        if (!ids.has(x.aid) || (r.aid != null && attrActivity.get(x.aid) !== r.aid) || seen.has(x.v)) return
        seen.add(x.v)
        out.push({ key: `${key}:${x.v}`, label: x.v })
      })
      return out
    }
    if (key.startsWith("t:")) {
      const ids = titreNames.get(key.slice(2))?.ids
      if (!ids || r.aid == null) return []
      const out: DimVal[] = []
      ids.forEach((aid) => {
        if (attrActivity.get(aid) !== r.aid) return
        titreVals.get(aid)?.forEach((v) => out.push({ key: `${key}:${v}`, label: v }))
      })
      return out
    }
    return []
  }

  const dimOptions: DimOption[] = [
    { key: "none", label: "Sans valeur", group: "Structure" },
    { key: "programme", label: "Programme", group: "Structure", entity: "programmes" },
    { key: "activite", label: "Activité", group: "Structure", entity: "activites" },
    { key: "typeActivite", label: "Type d'activité", group: "Structure" },
    { key: "groupement", label: "Groupement", group: "Structure", entity: "groupements" },
    { key: "beneficiaire", label: "Bénéficiaire", group: "Structure", entity: "beneficiaires" },
    { key: "localisation", label: "Localisation (directe)", group: "Zones", entity: "localisations" },
    ...levels.map((l) => ({ key: `z:${l.id}`, label: l.name, group: "Zones", entity: "localisations" as EntityKey })),
    ...Array.from(serieNames).map(([k, v]) => ({ key: `s:${k}`, label: v.label, group: "Séries" })),
    ...Array.from(titreNames).map(([k, v]) => ({ key: `t:${k}`, label: v.label, group: "Titres" })),
  ]

  const valuesOf = memo((key: string): DimVal[] => {
    const m = new Map<string, DimVal>()
    rows.forEach((r) => dimOf(r, key).forEach((v) => m.set(v.key, v)))
    return Array.from(m.values()).sort((a, b) => a.label.localeCompare(b.label, "fr", { numeric: true }))
  })

  let nbValeurs = 0
  benAllVals.forEach((l) => (nbValeurs += l.length))

  return {
    rows, dimOptions, dimOf, valuesOf,
    counts: { beneficiaires: benefs.length, groupements: groupements.length, activites: activites.length, valeurs: nbValeurs },
  }
}

/* ═════════ Agrégation ═════════ */
const idsOf = (r: FactRow, s: Subject): string[] =>
  s === "beneficiaires" ? (r.bid != null ? [`b${r.bid}`] : [])
  : s === "groupements" ? (r.gid != null ? [`g${r.gid}`] : [])
  : s === "activites" ? (r.aid != null ? [`a${r.aid}`] : [])
  : r.vids.map((v) => `v${v}`)

export function aggregate(m: Model, subject: Subject, x: string, c: string, filters: Filter[]) {
  type Entry = { b: Bucket; ids: Set<string>; cg: Map<string, Set<string>> }
  const map = new Map<string, Entry>()
  const colorLabels = new Map<string, string>()
  const colorTotals = new Map<string, number>()
  const all = new Set<string>()

  m.rows.forEach((r) => {
    if (filters.length && !filters.every((f) => m.dimOf(r, f.dim).some((v) => v.key === f.value))) return
    const ids = idsOf(r, subject)
    if (!ids.length) return
    const xs = m.dimOf(r, x)
    const xv = xs.length ? xs : [none(x)]
    const cs = c === "none" ? [] : m.dimOf(r, c)
    const cv = xs.length ? cs : cs.length ? cs : [none(c)]
    ids.forEach((id) => all.add(id))
    xv.forEach((xd) => {
      let e = map.get(xd.key)
      if (!e) {
        e = { b: { key: xd.key, label: xd.label, id: xd.id, total: 0, groups: new Map() }, ids: new Set(), cg: new Map() }
        map.set(xd.key, e)
      }
      ids.forEach((id) => e!.ids.add(id))
      cv.forEach((cd) => {
        colorLabels.set(cd.key, cd.label)
        let s = e!.cg.get(cd.key)
        if (!s) { s = new Set(); e!.cg.set(cd.key, s) }
        ids.forEach((id) => s!.add(id))
      })
    })
  })

  const buckets: Bucket[] = []
  map.forEach((e) => {
    e.b.total = e.ids.size
    e.cg.forEach((s, k) => {
      e.b.groups.set(k, s.size)
      colorTotals.set(k, (colorTotals.get(k) ?? 0) + s.size)
    })
    buckets.push(e.b)
  })
  const colorKeys = Array.from(colorTotals.entries()).sort((a, b) => b[1] - a[1]).map(([k]) => k)
  return { buckets, colorKeys, colorLabels, distinct: all.size }
}

/* ═════════ Présélections ═════════ */
/** "@serie" = première dimension de type série disponible */
export interface Preset { id: string; label: string; subject: Subject; x: string; c: string; chart: ChartType }
export type ChartType = "bar" | "pie" | "heatmap" | "treemap" | "line" | "bar3d" | "table"

export const PRESETS: { group: string; items: Preset[] }[] = [
  { group: "Bénéficiaires", items: [
    { id: "b-act", label: "par activité", subject: "beneficiaires", x: "activite", c: "none", chart: "bar" },
    { id: "b-loc", label: "par localisation × activité", subject: "beneficiaires", x: "localisation", c: "activite", chart: "bar" },
    { id: "b-grp", label: "par groupement × activité", subject: "beneficiaires", x: "groupement", c: "activite", chart: "bar" },
  ] },
  { group: "Activités", items: [
    { id: "a-loc", label: "par localisation", subject: "activites", x: "localisation", c: "typeActivite", chart: "bar" },
    { id: "a-grp", label: "par groupement", subject: "activites", x: "groupement", c: "none", chart: "treemap" },
    { id: "a-ben", label: "par bénéficiaire", subject: "activites", x: "beneficiaire", c: "none", chart: "bar" },
  ] },
  { group: "Séries", items: [
    { id: "s-1", label: "série × localisation", subject: "beneficiaires", x: "@serie", c: "localisation", chart: "heatmap" },
    { id: "s-2", label: "série × activité", subject: "beneficiaires", x: "@serie", c: "activite", chart: "bar" },
    { id: "s-3", label: "série × groupement", subject: "beneficiaires", x: "@serie", c: "groupement", chart: "table" },
  ] },
]