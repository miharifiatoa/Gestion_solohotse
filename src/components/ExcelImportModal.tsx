import { useMemo, useState, type ReactNode } from "react"
import { ATTRIBUT_TYPES, display, rowId } from "../config/resources"
import { ID_KEY, type EntityKey } from "../config/entities"
import { useEntityStore } from "../context/EntityStore"
import { endpoints, type Row } from "../services/referenceService"
import { searchRows } from "../services/searchService"
import { getErrorMessage } from "../services/api"
import { pick } from "../utils/data"
import {
  groupIdsOf,
  idOf,
  locParentField,
  parentLocId,
  levelsOf,
} from "../utils/relations"
import type {
  ExcelRow,
  ExcelSheet,
  ExcelWorkbook,
} from "../services/excelService"
import {
  Icon,
  Modal,
  ghostBtn,
  primaryBtn,
  muted,
  inputStyle,
} from "./mediatheque/ui"
import { SearchInput } from "./adminUi"
import {
  autoCode,
  cleanCode,
  cleanEmail,
  cleanLabel,
  cleanName,
  cleanPhone,
  cleanValue,
  detectColumns,
  diagnose,
  extractCin,
  inferType,
  matchHeader,
  matchLevel,
  normZ,
  splitIdentity,
  statOf,
  type Kind,
} from "../utils/cleaning"

type Store = ReturnType<typeof useEntityStore>

const card = { background: "var(--card)", border: "1px solid var(--border)" }
const field = {
  background: "var(--secondary)",
  color: "var(--foreground)",
  border: "1px solid var(--border)",
}
const ghost = {
  border: "1px solid var(--border)",
  color: "var(--muted-foreground)",
}
const thStyle = {
  background: "var(--secondary)",
  borderBottom: "1px solid var(--border)",
}

// ==================== TYPES & CONFIG ====================

type TargetKey = "programmes" | "localisations" | "groupements" | "activites" | "beneficiaires"
type CtxKey = "programme" | "activite" | "localisation" | "groupement"
type Mode = "first" | "last" | "head" | "tail"
type CreatableKey = "programmes" | "localisations" | "groupements"

interface Src {
  col: string
  sep: string
  mode: Mode
  n: number
}
interface FieldSpec {
  key: string
  label: string
  required?: boolean
  ref?: EntityKey
  multi?: boolean
  parent?: boolean
  noCtx?: boolean
  create?: { parentVia?: string }
  syn?: string[]
}
interface TargetSpec {
  key: TargetKey
  label: string
  icon: string
  fields: FieldSpec[]
}
interface Ctx {
  programme: string
  activite: string
  localisation: string
  groupement: string
  attrs: number[]
}
interface Log {
  label: string
  created: number
  existing: number
  skipped?: number
  errors: string[]
}
interface Opt {
  id: number
  label: string
}

export type GoalTarget = "beneficiaires" | "valeurs" | "mixte"

export interface ImportGoal {
  target: GoalTarget
  rootProgramme?: string
}

export interface InlineName {
  source: "sheet" | "column" | "manual"
  ref: string
}

export interface BenefConfig {
  enabled: boolean
  match: "nom" | "code"
  cols: Record<string, Src>
  identCol: Src // colonne mixte Nom / Code / CIN, analysée cellule par cellule
  zoneCols: Record<string, Src> // id du niveau → colonne (Région, District, Commune, Fokontany…)
  niveau: string // niveau auquel les groupements sont rattachés
  createZones: boolean
  autoCode: boolean
  groupement: string
  localisation: string
  groupementCol?: Src
}

export interface ExistingAttrMap {
  col: string
  partiel: boolean
}

export interface NewAttrSpec {
  name: InlineName
  col?: string // colonne des valeurs (si le nom n'est pas lu dans une colonne)
  typeDonnee: string
  partiel: boolean
}

export interface ActivityCreate {
  name: InlineName
  programmeId: string
}

export interface ValuesConfig {
  enabled: boolean
  activite: string
  activiteCreate?: ActivityCreate
  existingAttrs: Record<string, ExistingAttrMap>
  newAttrs: NewAttrSpec[]
  multi: boolean // une ligne = une valeur (plusieurs valeurs par bénéficiaire)
  autoLinkGroupement: boolean // rattacher auto le groupement du bénéficiaire à l'activité si absent
}

export interface SheetConfig {
  sheetIndex: number
  sheetName: string
  enabled: boolean
  ctx: Ctx
  benef: BenefConfig
  values: ValuesConfig
}

export interface ImportPlan {
  wb: ExcelWorkbook
  goal: ImportGoal
  sheets: SheetConfig[]
}

const NAME_KEY: Partial<Record<EntityKey, string>> = {
  niveaux: "nomNiveau",
  localisations: "nomLocalisation",
  groupements: "nomGroupement",
  programmes: "nomProgramme",
  activites: "nomActivite",
}
const CTX_OF: Partial<Record<EntityKey, CtxKey>> = {
  programmes: "programme",
  activites: "activite",
  localisations: "localisation",
  groupements: "groupement",
}
const REF_KEYS: EntityKey[] = [
  "niveaux",
  "localisations",
  "groupements",
  "programmes",
  "activites",
]
const REMOTE = new Set<EntityKey>([
  "programmes",
  "activites",
  "localisations",
  "groupements",
])
const NEEDS_PARENT = new Set<EntityKey>(["localisations", "groupements"])
const PARENT_HINT: Partial<Record<EntityKey, string>> = {
  localisations: "indiquez le niveau (valeur fixe ou colonne)",
  groupements: "renseignez sa localisation",
}

const SEPS: [string, string][] = [
  ["-", "-"],
  ["_", "_"],
  ["/", "/"],
  ["|", "|"],
  [";", ";"],
  [",", ","],
  [":", ":"],
  [".", "."],
  [" ", "espace"],
]
const MODES: [Mode, string][] = [
  ["last", "n-ième depuis la fin"],
  ["first", "n-ième depuis le début"],
  ["head", "tout sauf les n derniers"],
  ["tail", "tout sauf les n premiers"],
]

const ICONS: Record<TargetKey, string> = {
  programmes: "folder",
  localisations: "globe",
  groupements: "users",
  activites: "log",
  beneficiaires: "users",
}

const TARGETS: TargetSpec[] = [
  {
    key: "programmes",
    label: "Programmes",
    icon: "folder",
    fields: [
      {
        key: "nomProgramme",
        label: "Nom du programme",
        required: true,
        syn: ["programme", "nom"],
      },
      { key: "dateDebut", label: "Date de début", syn: ["debut", "date"] },
      { key: "duree", label: "Durée" },
      { key: "collaborateur", label: "Collaborateur", syn: ["partenaire"] },
      { key: "description", label: "Description" },
    ],
  },
  {
    key: "localisations",
    label: "Localisations",
    icon: "globe",
    fields: [
      {
        key: "nomLocalisation",
        label: "Nom de la localisation",
        required: true,
        syn: ["localisation", "commune", "fokontany", "village", "nom"],
      },
      {
        key: "niveau",
        label: "Niveau",
        required: true,
        ref: "niveaux",
        parent: true,
      },
      {
        key: "parentLoc",
        label: "Localisation parente",
        ref: "localisations",
        noCtx: true,
        syn: ["parent", "district", "region"],
      },
    ],
  },
  {
    key: "groupements",
    label: "Groupements",
    icon: "users",
    fields: [
      {
        key: "nomGroupement",
        label: "Nom du groupement",
        required: true,
        syn: ["groupement", "nom"],
      },
      {
        key: "localisation",
        label: "Localisation",
        required: true,
        ref: "localisations",
        parent: true,
        create: { parentVia: "locNiveau" },
        syn: ["commune", "fokontany", "village"],
      },
      {
        key: "locNiveau",
        label: "Niveau (si la localisation est à créer)",
        ref: "niveaux",
        noCtx: true,
        syn: ["niveau"],
      },
    ],
  },
  {
    key: "activites",
    label: "Activités",
    icon: "log",
    fields: [
      {
        key: "nomActivite",
        label: "Nom de l'activité",
        required: true,
        syn: ["activite", "nom"],
      },
      { key: "typeActivite", label: "Type", syn: ["type"] },
      { key: "objectifActivite", label: "Objectif", syn: ["objectif"] },
      {
        key: "programme",
        label: "Programme",
        required: true,
        ref: "programmes",
        parent: true,
        create: {},
      },
      {
        key: "groupements",
        label: "Groupements (séparés par , ; |)",
        ref: "groupements",
        multi: true,
        syn: ["groupement"],
      },
    ],
  },
  {
    key: "beneficiaires",
    label: "Bénéficiaires",
    icon: "users",
    fields: [
      {
        key: "personne.nomComplet",
        label: "Nom complet",
        required: true,
        syn: ["nom", "name", "beneficiaire"],
      },
      { key: "personne.cin", label: "CIN" },
      {
        key: "personne.telephone",
        label: "Téléphone",
        syn: ["tel", "phone", "contact"],
      },
      { key: "personne.email", label: "E-mail", syn: ["mail"] },
      {
        key: "codeIdentificationBeneficiaire",
        label: "Code d'identification",
        syn: ["code", "identifiant", "matricule"],
      },
      {
        key: "groupement",
        label: "Groupement",
        required: true,
        ref: "groupements",
        parent: true,
        create: { parentVia: "grpLoc" },
      },
      {
        key: "grpLoc",
        label: "Localisation du groupement (si à créer)",
        ref: "localisations",
        create: { parentVia: "grpNiveau" },
        syn: ["commune", "fokontany", "village"],
      },
      {
        key: "grpNiveau",
        label: "Niveau de cette localisation",
        ref: "niveaux",
        noCtx: true,
        syn: ["niveau"],
      },
    ],
  },
]

const EMPTY_CTX: Ctx = {
  programme: "",
  activite: "",
  localisation: "",
  groupement: "",
  attrs: [],
}

// ==================== FEUILLES : VARIABLES & SÉLECTION ====================

const ALL = -1
const SHEET_COL = "@sheet"
const SHEET_CONST = "@sheet:"

interface SRow extends ExcelRow {
  sheetName: string
}

const selSheets = (wb: ExcelWorkbook, sel: number): ExcelSheet[] =>
  (sel === ALL ? wb.sheets : [wb.sheets[sel]]).filter(Boolean)
const headersOf = (wb: ExcelWorkbook, sel: number): string[] => {
  const seen = new Set<string>()
  const out: string[] = []
  selSheets(wb, sel).forEach((s) =>
    s.headers.forEach((h) => {
      if (!seen.has(h)) {
        seen.add(h)
        out.push(h)
      }
    }),
  )
  return out
}
const rowsOf = (wb: ExcelWorkbook, sel: number): SRow[] =>
  selSheets(wb, sel).flatMap((s) =>
    s.rows.map((r) => ({ ...r, sheetName: s.name })),
  )
const countRows = (wb: ExcelWorkbook, sel: number) =>
  selSheets(wb, sel).reduce((a, s) => a + s.rowCount, 0)
const sheetLabel = (wb: ExcelWorkbook, sel: number) =>
  sel === ALL
    ? "toutes les feuilles"
    : `feuille « ${wb.sheets[sel]?.name ?? "?"} »`

function cellVal(r: SRow, col: string): string {
  if (!col) return ""
  if (col === SHEET_COL) return r.sheetName
  if (col.startsWith(SHEET_CONST)) return col.slice(SHEET_CONST.length)
  return (r.data[col]?.formatted ?? "").trim()
}
function sampleOf(sheets: ExcelSheet[], col: string): string {
  if (!col) return ""
  if (col === SHEET_COL) return sheets[0]?.name ?? ""
  if (col.startsWith(SHEET_CONST)) return col.slice(SHEET_CONST.length)
  for (const s of sheets) {
    const r = s.rows.find((x) => x.data[col]?.formatted)
    if (r) return r.data[col].formatted
  }
  return ""
}
const whereTxt = (r: SRow, multi: boolean) =>
  multi
    ? `Feuille « ${r.sheetName} », ligne ${r.rowIndex + 2}`
    : `Ligne ${r.rowIndex + 2}`

// ==================== UTILITAIRES ====================

const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
const clean = (o: Row): Row =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null))
const splitMulti = (s: string) =>
  s.split(/[,;|/]/)
    .map((x) => x.trim())
    .filter(Boolean)
const msg = (e: any) =>
  e?.response ? getErrorMessage(e) : (e?.message ?? String(e))
const miss = (m: string) => Object.assign(new Error(m), { miss: true })

const blank = (col = ""): Src => ({ col, sep: "", mode: "last", n: 1 })

function extract(raw: string, s: Src): string {
  if (!s.sep || !raw) return raw
  const parts = raw.split(s.sep).map((x) => x.trim())
  const n = Math.max(1, Math.floor(s.n) || 1)
  switch (s.mode) {
    case "first":
      return parts[n - 1] ?? ""
    case "last":
      return parts[parts.length - n] ?? ""
    case "head":
      return parts.length > n
        ? parts.slice(0, parts.length - n).join(s.sep)
        : ""
    case "tail":
      return parts.length > n ? parts.slice(n).join(s.sep) : ""
  }
}

const shorten = (s: string, max = 40): string => {
  if (!s || s.length <= max) return s
  const keep = Math.max(4, Math.floor((max - 1) / 2))
  return `${s.slice(0, keep)}…${s.slice(-keep)}`
}

const stripCode = (s: string) => s.replace(/[\s\-_/]+\d+$/, "").trim()

const ctxId = (ctx: Ctx, ref?: EntityKey) => {
  const k = ref && CTX_OF[ref]
  return k ? ctx[k] : ""
}
const toOpts = (k: EntityKey, rows: Row[]): Opt[] =>
  rows
    .map((r) => ({
      id: rowId(r, ID_KEY[k]),
      label: String(pick(r, NAME_KEY[k]!) ?? display(r) ?? ""),
    }))
    .filter((o) => o.label && !Number.isNaN(o.id))
    .sort((a, b) => a.label.localeCompare(b.label))

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) await fn(items[i++])
    }),
  )
}

function guess(headers: string[], f: FieldSpec): string {
  const cands = [f.label, f.key.split(".").pop() ?? "", ...(f.syn ?? [])]
    .map(norm)
    .filter((c) => c.length >= 2)
  const hs = headers.map((h) => [h, norm(h)] as const)
  return (
    hs.find(([, n]) => cands.includes(n))?.[0] ??
    hs.find(([, n]) => cands.some((c) => n.includes(c)))?.[0] ??
    ""
  )
}

function resolveInline(spec: InlineName, r: SRow | null): string {
  if (!spec.ref) return ""
  if (spec.source === "manual") return spec.ref.trim()
  if (!r) {
    if (spec.ref === SHEET_COL) return ""
    if (spec.ref.startsWith(SHEET_CONST))
      return spec.ref.slice(SHEET_CONST.length)
    return spec.ref
  }
  if (spec.ref === SHEET_COL) return r.sheetName
  if (spec.ref.startsWith(SHEET_CONST))
    return spec.ref.slice(SHEET_CONST.length)
  return (r.data[spec.ref]?.formatted ?? "").trim()
}

// ==================== MOTEUR D'IMPORT BATCH ====================

export async function runImportBatch(
  plan: ImportPlan,
  store: Store,
  tick: () => void,
): Promise<Log[]> {
  const logs: Log[] = []

  const look: Record<string, Map<string, number>> = {}
  const alias: Record<string, Map<string, number>> = {}
  const scoped: Record<string, Map<string, number>> = {}

  const parentOfRow = (k: EntityKey, r: Row): string => {
    if (k === "localisations") return String(idOf(r.niveau, "idNiveau"))
    if (k === "groupements")
      return String(idOf(r.localisation, "idLocalisation"))
    if (k === "activites") {
      const p = store.rel.programmeOfActivite(r)
      return p ? String(rowId(p, "idProgramme")) : ""
    }
    return ""
  }
  ;(Object.keys(NAME_KEY) as EntityKey[]).forEach((k) => {
    const m = new Map<string, number>()
    const sc = new Map<string, number>()
    ;(store.data[k] as Row[]).forEach((r) => {
      const n = pick(r, NAME_KEY[k]!)
      if (n == null || n === "") return
      const id = rowId(r, ID_KEY[k])
      m.set(norm(n), id)
      sc.set(`${norm(n)}@${parentOfRow(k, r)}`, id)
    })
    look[k] = m
    scoped[k] = sc
    alias[k] = new Map()
  })
  const register = (
    k: EntityKey,
    id: number,
    name: string,
    full: string,
    scope: string,
  ) => {
    if (!look[k].has(norm(name))) look[k].set(norm(name), id)
    scoped[k].set(`${norm(name)}@${scope}`, id)
    if (full) alias[k].set(norm(full), id)
  }

  const benIdx = new Map<string, number>()
  const benGroup = new Map<number, number>()
  const benByCin = new Map<string, number>()
  const indexBenef = (
    id: number,
    gid: number,
    code: string,
    nom: string,
    cin = "",
  ) => {
    benGroup.set(id, gid)
    if (code) {
      benIdx.set(`c:${norm(code)}`, id)
      benIdx.set(`${gid}|c:${norm(code)}`, id)
    }
    if (nom) {
      benIdx.set(`n:${norm(nom)}`, id)
      benIdx.set(`${gid}|n:${norm(nom)}`, id)
    }
    if (cin) benByCin.set(cin, id)
  }
  ;(store.data.beneficiaires as Row[]).forEach((b) =>
    indexBenef(
      rowId(b, "idBeneficiaire"),
      idOf(b.groupement, "idGroupement"),
      String(b.codeIdentificationBeneficiaire ?? ""),
      String(b.personne?.nomComplet ?? ""),
      extractCin(String(b.personne?.cin ?? "")),
    ),
  )

  // personnes existantes par CIN : réutilisées au lieu de provoquer « CIN déjà existant »
  const personByCin = new Map<string, number>()
  ;(store.data.personnes as Row[]).forEach((p) => {
    const c = extractCin(String(p.cin ?? ""))
    if (c) personByCin.set(c, rowId(p, "idPersonne"))
  })

  const actGroups = new Map<number, Set<number>>()
  ;(store.data.activites as Row[]).forEach((a) =>
    actGroups.set(rowId(a, "idActivite"), new Set(groupIdsOf(a))),
  )

  const attrIdx = new Map<string, number>()
  const attrAct = new Map<number, number>()
  ;(store.data.attributs as Row[]).forEach((a) => {
    const aid = rowId(a, "idAttribut")
    const act = idOf(a.activite, "idActivite")
    attrIdx.set(`${act}|${norm(a.nomAttribut)}`, aid)
    attrAct.set(aid, act)
  })

  const cellSet = new Set<string>() // attribut|bénéficiaire
  const valSet = new Set<string>() // attribut|bénéficiaire|valeur
  ;(store.data.valeurs as Row[]).forEach((v) => {
    const k = `${idOf(v.attribut, "idAttribut")}|${idOf(v.beneficiaire, "idBeneficiaire")}`
    cellSet.add(k)
    valSet.add(`${k}|${norm(v.valeur)}`)
  })

  const inflight = new Map<string, Promise<number | undefined>>()
  const variants = (name: string, full: string) =>
    Array.from(
      new Set(
        [name, full, stripCode(name)].map((x) => x.trim()).filter(Boolean),
      ),
    )

  const findRemote = async (
    k: EntityKey,
    name: string,
    full: string,
    scope?: string,
  ): Promise<number | undefined> => {
    for (const v of variants(name, full)) {
      let rows: Row[] = []
      try {
        rows = await searchRows(k as any, { nom: v })
      } catch {
        return undefined
      }
      const want = norm(v)
      const hit = rows.find(
        (r) =>
          norm(pick(r, NAME_KEY[k]!)) === want &&
          (!scope || parentOfRow(k, r) === scope),
      )
      if (hit) {
        const id = rowId(hit, ID_KEY[k])
        register(
          k,
          id,
          String(pick(hit, NAME_KEY[k]!) ?? v),
          full,
          scope ?? parentOfRow(k, hit),
        )
        return id
      }
    }
    return undefined
  }

  const createEntity = async (
    k: CreatableKey,
    name: string,
    full: string,
    parentId?: number,
  ) => {
    const body: Row =
      k === "programmes"
        ? { nomProgramme: name }
        : k === "localisations"
          ? { nomLocalisation: name }
          : { nomGroupement: name }
    const created = await endpoints[k].create(parentId ?? null, body)
    const id = rowId(created, ID_KEY[k])
    register(k, id, name, full, parentId != null ? String(parentId) : "")
    return id
  }

  const resolveRef = (
    k: EntityKey,
    name: string,
    full: string,
    scope: string | undefined,
    create?: () => Promise<number>,
  ) => {
    const key = `${k}|${norm(full)}|${norm(name)}|${scope ?? ""}`
    let p = inflight.get(key)
    if (!p) {
      p = (async () => {
        const mem =
          alias[k].get(norm(full)) ??
          (scope
            ? scoped[k].get(`${norm(name)}@${scope}`)
            : look[k].get(norm(name)))
        if (mem != null) return mem
        if (REMOTE.has(k)) {
          const id = await findRemote(k, name, full, scope)
          if (id != null) return id
        }
        return create ? await create() : undefined
      })()
      inflight.set(key, p)
      p.catch(() => inflight.delete(key))
    }
    return p
  }

  // résolution des zones par niveau, sensible au parent
  const zoneKey = (name: string, niveau: number, parent: number) =>
    `${normZ(name)}@${niveau}@${parent}`
  const zoneIdx = new Map<string, number>()
  ;(store.data.localisations as Row[]).forEach((l) => {
    const p = parentLocId(l)
    zoneIdx.set(
      zoneKey(
        String(l.nomLocalisation),
        idOf(l.niveau, "idNiveau"),
        Number.isNaN(p) ? 0 : p,
      ),
      rowId(l, "idLocalisation"),
    )
  })
  const zoneBusy = new Map<string, Promise<number>>()

  const zone = (
    name: string,
    niveau: number,
    parent: number | undefined,
    mayCreate: boolean,
  ): Promise<number> => {
    const key = zoneKey(name, niveau, parent ?? 0)
    const hit = zoneIdx.get(key) ?? zoneIdx.get(zoneKey(name, niveau, 0)) // zone existante sans parent renseigné
    if (hit != null) return Promise.resolve(hit)
    let p = zoneBusy.get(key)
    if (!p) {
      p = (async () => {
        if (!mayCreate)
          throw miss(
            `Zone introuvable : « ${name} » (cochez « Créer les zones manquantes »)`,
          )
        const body: Row = { nomLocalisation: name }
        if (parent != null)
          body[locParentField(store.data.localisations as Row[])] = {
            idLocalisation: parent,
          }
        const created = await endpoints.localisations.create(niveau, body)
        const id = rowId(created, "idLocalisation")
        zoneIdx.set(key, id)
        return id
      })()
      zoneBusy.set(key, p)
      p.catch(() => zoneBusy.delete(key))
    }
    return p
  }

  function identityOf(r: SRow, b: BenefConfig) {
    const col = (k: string) => {
      const s = b.cols[k]
      return s?.col ? extract(cellVal(r, s.col), s) : ""
    }
    const mixed = b.identCol?.col
      ? splitIdentity(extract(cellVal(r, b.identCol.col), b.identCol))
      : null
    return {
      nom: cleanName(col("personne.nomComplet")) || mixed?.nom || "",
      cin: extractCin(col("personne.cin")) || mixed?.cin || "",
      code:
        cleanCode(col("codeIdentificationBeneficiaire")) || mixed?.code || "",
      tel: cleanPhone(col("personne.telephone")),
      email: cleanEmail(col("personne.email")),
    }
  }

  for (const sc of plan.sheets) {
    if (!sc.enabled) continue
    const rows = rowsOf(plan.wb, sc.sheetIndex)
    if (!rows.length) continue
    const multi = sc.sheetIndex === ALL
    const log: Log = {
      label: `« ${sc.sheetName} »`,
      created: 0,
      existing: 0,
      skipped: 0,
      errors: [],
    }
    logs.push(log)
    const b = sc.benef
    const levels = (store.data.niveaux as Row[])
      .map((n) => ({ id: rowId(n, "idNiveau"), ordre: Number(n.ordre ?? 99) }))
      .sort((x, y) => x.ordre - y.ordre)

    // erreurs regroupées par motif : « 2 800 lignes : introuvable » au lieu de 2 800 lignes d'erreur
    const fails = new Map<string, string[]>()
    const fail = (r: SRow, m: string, detail = "") => {
      const w = `${multi ? `${r.sheetName}:` : ""}${r.rowIndex + 2}${
        detail ? ` (${detail})` : ""
      }`
      fails.set(m, [...(fails.get(m) ?? []), w])
    }

    /** Zone de rattachement : chaîne Région → District → Commune → Fokontany, jusqu'au niveau choisi. */
    const resolveZone = async (r: SRow): Promise<number | undefined> => {
      let parent: number | undefined
      for (const lv of levels) {
        const src = b.zoneCols[String(lv.id)]
        if (src?.col) {
          const name = cleanLabel(extract(cellVal(r, src.col), src))
          if (name) parent = await zone(name, lv.id, parent, b.createZones)
        }
        if (b.niveau && String(lv.id) === b.niveau) break
      }
      return parent ?? (b.localisation ? Number(b.localisation) : undefined)
    }

    /* ---------- BÉNÉFICIAIRES ---------- */
    if (b.enabled) {
      const seen = new Set<string>()
      const todo: SRow[] = []
      rows.forEach((r) => {
        const id = identityOf(r, b)
        const zk = Object.values(b.zoneCols)
          .map((s) => (s.col ? cellVal(r, s.col) : ""))
          .join("|")
        const k =
          id.cin ||
          id.code ||
          (id.nom && `${norm(id.nom)}|${b.groupement}|${norm(zk)}`)
        if (!k) {
          log.skipped!++
          return tick()
        }
        if (seen.has(k)) return tick() // même ménage sur plusieurs lignes
        seen.add(k)
        todo.push(r)
      })

      await pool(todo, 4, async (r) => {
        try {
          const id = identityOf(r, b)

          // 1. déjà connu ? CIN → code (mémoire puis base)
          if (id.cin && benByCin.has(id.cin)) {
            log.existing++
            return
          }
          if (id.code && benIdx.has(`c:${norm(id.code)}`)) {
            log.existing++
            return
          }
          if (id.code) {
            const found = await searchRows("beneficiaires", {
              code: id.code,
            }).catch(() => [] as Row[])
            const hit = found.find(
              (x) => norm(x.codeIdentificationBeneficiaire) === norm(id.code),
            )
            if (hit) {
              indexBenef(
                rowId(hit, "idBeneficiaire"),
                idOf(hit.groupement, "idGroupement"),
                id.code,
                String(hit.personne?.nomComplet ?? ""),
                extractCin(String(hit.personne?.cin ?? "")),
              )
              log.existing++
              return
            }
          }

          // 2. rattachement : zone → groupement
          const locId = await resolveZone(r)
          let grpId: number | undefined = b.groupement
            ? Number(b.groupement)
            : undefined
          if (b.groupementCol?.col) {
            const gname = cleanLabel(
              extract(cellVal(r, b.groupementCol.col), b.groupementCol),
            )
            if (gname) {
              grpId =
                (await resolveRef(
                  "groupements",
                  gname,
                  gname,
                  locId != null ? String(locId) : undefined,
                  async () => {
                    if (locId == null)
                      throw new Error("Zone requise pour créer le groupement")
                    const created = await endpoints.groupements.create(locId, {
                      nomGroupement: gname,
                    })
                    return rowId(created, "idGroupement")
                  },
                )) ?? grpId
            }
          }
          if (grpId == null)
            throw miss(
              "Groupement cible manquant (choisir un groupement ou mapper une colonne)",
            )

          // 3. création : nom, code et personne existante
          if (!id.nom && !id.cin && !id.code) {
            log.skipped!++
            return
          }
          const nom = id.nom || `Ménage ${id.code || id.cin}`
          if (!id.code && !id.cin && benIdx.has(`${grpId}|n:${norm(nom)}`)) {
            log.existing++
            return
          }
          const code =
            id.code ||
            id.cin ||
            (b.autoCode ? autoCode(nom, String(grpId)) : "")
          if (!code)
            throw new Error(
              "Code d'identification absent (cochez « Générer un code si absent »)",
            )
          if (benIdx.has(`c:${norm(code)}`)) {
            log.existing++
            return
          }

          const pid = id.cin ? personByCin.get(id.cin) : undefined
          const created = await endpoints.beneficiaires.create(
            grpId,
            clean({
              codeIdentificationBeneficiaire: code,
              personne: pid
                ? { idPersonne: pid }
                : clean({
                    nomComplet: nom,
                    cin: id.cin,
                    telephone: id.tel,
                    email: id.email,
                  }),
            }),
          )
          indexBenef(rowId(created, "idBeneficiaire"), grpId, code, nom, id.cin)
          log.created++
        } catch (e) {
          fail(r, msg(e))
        } finally {
          tick()
        }
      })
    }

    /* ---------- VALEURS ---------- */
    if (sc.values.enabled) {
      const v = sc.values
      let actId: number | undefined = v.activite
        ? Number(v.activite)
        : undefined

      if (v.activiteCreate) {
        const programmeId = Number(v.activiteCreate.programmeId)
        const name = resolveInline(v.activiteCreate.name, rows[0] ?? null)
        if (!programmeId)
          log.errors.push("Activité : programme parent obligatoire")
        else if (!name)
          log.errors.push(
            "Activité : nom introuvable (feuille, colonne ou manuel)",
          )
        else {
          try {
            actId =
              (await resolveRef(
                "activites",
                name,
                name,
                String(programmeId),
                async () => {
                  const created = await endpoints.activites.create(
                    programmeId,
                    { nomActivite: name },
                  )
                  return rowId(created, "idActivite")
                },
              )) ?? undefined
          } catch (e) {
            log.errors.push(`Activité « ${name} » : ${msg(e)}`)
          }
        }
      }

      if (actId == null) {
        log.errors.push(
          "Valeurs : activité manquante (choisissez-en une ou créez-la)",
        )
      } else {
        const typeOf = (aid: number) =>
          String(
            (store.data.attributs as Row[]).find(
              (x) => rowId(x, "idAttribut") === aid,
            )?.typeDonnee ?? "String",
          )

        const cols: {
          aid: number
          col: string
          partiel: boolean
          type: string
        }[] = Object.entries(v.existingAttrs)
          .filter(([, m]) => m.col)
          .map(([aid, m]) => ({
            aid: Number(aid),
            col: m.col,
            partiel: m.partiel,
            type: typeOf(Number(aid)),
          }))

        for (const spec of v.newAttrs) {
          const name = resolveInline(spec.name, rows[0] ?? null)
          const col =
            spec.col || (spec.name.source === "column" ? spec.name.ref : "")
          if (!name) {
            log.errors.push("Attribut : nom introuvable")
            continue
          }
          if (!col) {
            log.errors.push(
              `Attribut « ${name} » : colonne des valeurs non choisie`,
            )
            continue
          }
          const key = `${actId}|${norm(name)}`
          let aid = attrIdx.get(key)
          if (aid == null) {
            try {
              const created = await endpoints.attributs.create(actId, {
                nomAttribut: name,
                typeDonnee: spec.typeDonnee,
              })
              aid = rowId(created, "idAttribut")
              attrIdx.set(key, aid)
              attrAct.set(aid, actId)
              log.created++
            } catch (e) {
              log.errors.push(`Attribut « ${name} » : ${msg(e)}`)
              continue
            }
          } else log.existing++
          cols.push({ aid, col, partiel: spec.partiel, type: spec.typeDonnee })
        }

        /** Bénéficiaire : CIN → code → nom (dans le groupement choisi s'il y en a un). */
        const findBenef = async (r: SRow): Promise<number | undefined> => {
          const id = identityOf(r, b)
          if (id.cin && benByCin.has(id.cin)) return benByCin.get(id.cin)
          if (id.code) {
            const k = benIdx.get(`c:${norm(id.code)}`)
            if (k != null) return k
            const found = await searchRows("beneficiaires", {
              code: id.code,
            }).catch(() => [] as Row[])
            const hit = found.find(
              (x) => norm(x.codeIdentificationBeneficiaire) === norm(id.code),
            )
            if (hit) {
              const bid = rowId(hit, "idBeneficiaire")
              indexBenef(
                bid,
                idOf(hit.groupement, "idGroupement"),
                id.code,
                String(hit.personne?.nomComplet ?? ""),
                extractCin(String(hit.personne?.cin ?? "")),
              )
              return bid
            }
          }
          if (id.nom)
            return benIdx.get(
              `${b.groupement ? `${b.groupement}|` : ""}n:${norm(id.nom)}`,
            )
          return undefined
        }

        await pool(rows, 4, async (r) => {
          try {
            const id = identityOf(r, b)
            const label = id.cin || id.code || id.nom
            if (!label) {
              log.skipped!++
              return
            }
            const bid = await findBenef(r)
            if (bid == null) {
              fail(
                r,
                "Bénéficiaire introuvable (ni CIN, ni code, ni nom connus)",
                label,
              )
              return
            }

            for (const x of cols) {
              const val = cleanValue(r.data[x.col]?.formatted ?? "", x.type)
              if (!val) continue
              const gs = actGroups.get(attrAct.get(x.aid) ?? -1)
              const bg = benGroup.get(bid)
              if (gs && gs.size && bg != null && !gs.has(bg)) {
                if (v.autoLinkGroupement) {
                  try {
                    await endpoints.activites.linkGroupement(actId, bg)
                    gs.add(bg)
                  } catch {
                    fail(
                      r,
                      "Le groupement du bénéficiaire ne participe pas à l'activité (échec rattachement auto)",
                      label,
                    )
                    break
                  }
                } else {
                  fail(
                    r,
                    "Le groupement du bénéficiaire ne participe pas à l'activité",
                    label,
                  )
                  break
                }
              }
              const cell = `${x.aid}|${bid}`
              const full = `${cell}|${norm(val)}`
              if (v.multi ? valSet.has(full) : cellSet.has(cell)) {
                log.existing++
                continue
              }
              await endpoints.valeurs.create(x.aid, {
                valeur: val,
                description: x.partiel ? "partiel" : "complet",
                beneficiaire: { idBeneficiaire: bid },
              })
              cellSet.add(cell)
              valSet.add(full)
              log.created++
            }
          } catch (e) {
            fail(r, msg(e))
          } finally {
            tick()
          }
        })
      }
    }

    fails.forEach((where, m) =>
      log.errors.push(
        `${m} — ${where.length} ligne(s) : ${where.slice(0, 8).join(", ")}${
          where.length > 8 ? " …" : ""
        }`,
      ),
    )
    log.errors.sort()
  }

  await store.reload()
  return logs
}

// ==================== COMPOSANTS UI ====================

function ColSelect({
  headers,
  value,
  onChange,
  placeholder = "— Colonne —",
  sheetNames,
}: {
  headers: string[]
  value: string
  onChange: (v: string) => void
  placeholder?: string
  sheetNames?: string[]
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="flex-1 min-w-0 px-1.5 py-1 rounded text-[11px] outline-none"
      style={field}
    >
      <option value="">{placeholder}</option>
      {sheetNames && sheetNames.length > 0 && (
        <optgroup label="Variables · feuilles">
          <option value={SHEET_COL}>Nom de la feuille courante</option>
          {sheetNames.map((n) => (
            <option key={n} value={`${SHEET_CONST}${n}`}>
              « {n} »
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="Colonnes">
        {headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </optgroup>
    </select>
  )
}

function Preview({ sample, src }: { sample: string; src: Src }) {
  const out = extract(sample, src)
  const empty = !out
  return (
    <div className="mt-0.5 text-[10px] leading-tight" style={muted}>
      <p className="truncate" title={sample}>
        <span className="opacity-70">Source :</span> « {shorten(sample, 44)} »
        {sample.length > 44 && (
          <span className="opacity-60"> ({sample.length} car.)</span>
        )}
      </p>
      <p className="break-all">
        <span className="opacity-70">→</span>{" "}
        <b style={{ color: empty ? "#f87171" : "var(--foreground)" }}>
          « {out || "∅"} »
        </b>
        {!empty && out !== sample && (
          <span className="opacity-60"> ({out.length} car.)</span>
        )}
      </p>
    </div>
  )
}

function SrcPicker({
  headers,
  sheets,
  sheetNames,
  src,
  onChange,
  placeholder,
  lead,
  children,
}: {
  headers: string[]
  sheets: ExcelSheet[]
  sheetNames: string[]
  src: Src
  onChange: (p: Partial<Src>) => void
  placeholder?: string
  lead?: ReactNode
  children?: ReactNode
}) {
  const sample = sampleOf(sheets, src.col)
  return (
    <>
      <div className="flex gap-1">
        {lead}
        <ColSelect
          headers={headers}
          sheetNames={sheetNames}
          value={src.col}
          onChange={(v) => onChange({ col: v })}
          placeholder={placeholder}
        />
        {src.col && (
          <select
            value={src.sep}
            onChange={(e) => onChange({ sep: e.target.value })}
            title="Extraire une partie de la cellule"
            className="w-[74px] px-1 py-1 rounded text-[11px] outline-none"
            style={field}
          >
            <option value="">Entier</option>
            {SEPS.map(([v, l]) => (
              <option key={v} value={v}>
                Couper « {l} »
              </option>
            ))}
          </select>
        )}
        {children}
      </div>
      {src.col && src.sep && (
        <>
          <div className="flex gap-1 mt-1">
            <select
              value={src.mode}
              onChange={(e) => onChange({ mode: e.target.value as Mode })}
              className="flex-1 min-w-0 px-1 py-0.5 rounded text-[11px] outline-none"
              style={field}
            >
              {MODES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={src.n}
              onChange={(e) => onChange({ n: Number(e.target.value) || 1 })}
              className="w-12 px-1 py-0.5 rounded text-[11px] outline-none"
              style={field}
              title="n"
            />
          </div>
          {sample && <Preview sample={sample} src={src} />}
        </>
      )}
    </>
  )
}

function ColumnTreatment({
  label,
  headers,
  sheets,
  sheetNames,
  src,
  onChange,
  required,
}: {
  label: string
  headers: string[]
  sheets: ExcelSheet[]
  sheetNames: string[]
  src: Src
  onChange: (p: Partial<Src>) => void
  required?: boolean
}) {
  return (
    <div className="min-w-0">
      <span
        className="text-[10px] uppercase tracking-wider block mb-0.5 truncate"
        style={muted}
        title={label}
      >
        {label}
        {required && " *"}
      </span>
      <SrcPicker
        headers={headers}
        sheets={sheets}
        sheetNames={sheetNames}
        src={src}
        onChange={onChange}
      />
    </div>
  )
}

interface OptionCardProps {
  label: string
  options: Opt[]
  value: string
  onChange: (id: string) => void
  placeholder?: string
  detailOf?: (o: Opt) => string
  disabled?: boolean
  allowClear?: boolean
}

function OptionCard({
  label,
  options,
  value,
  onChange,
  placeholder = "— Aucun —",
  detailOf,
  disabled,
  allowClear = true,
}: OptionCardProps) {
  const [q, setQ] = useState("")
  const selected = options.find((o) => String(o.id) === value)
  const filtered = useMemo(() => {
    const n = norm(q)
    return (
      n ? options.filter((o) => norm(o.label).includes(n)) : options
    ).slice(0, 60)
  }, [options, q])

  return (
    <div className="min-w-0">
      <span
        className="text-[10px] uppercase tracking-wider block mb-0.5"
        style={muted}
      >
        {label}
      </span>
      {selected ? (
        <div
          className="flex items-center gap-2 px-2 py-1 rounded-md mb-1"
          style={{ ...field, borderColor: "var(--primary)" }}
        >
          <Icon name="check" size={12} />
          <span className="text-[11px] truncate flex-1" title={selected.label}>
            {selected.label}
          </span>
          {detailOf && (
            <span className="text-[10px] truncate max-w-[40%]" style={muted}>
              {detailOf(selected)}
            </span>
          )}
          {allowClear && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="text-[10px] px-1 rounded"
              style={ghost}
              title="Retirer"
            >
              ✕
            </button>
          )}
        </div>
      ) : (
        <div className="text-[11px] mb-1 px-1" style={muted}>
          {placeholder}
        </div>
      )}
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Rechercher…"
        className="w-full px-2 py-1 rounded text-[11px] outline-none mb-1"
        style={field}
        disabled={disabled}
      />
      <div
        className="max-h-32 overflow-y-auto rounded-md"
        style={{ border: "1px solid var(--border)" }}
      >
        {filtered.length === 0 ? (
          <p className="p-2 text-[10px]" style={muted}>
            Aucun résultat.
          </p>
        ) : (
          <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
            {filtered.map((o) => {
              const on = String(o.id) === value
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => onChange(String(o.id))}
                    disabled={disabled}
                    className="w-full text-left px-2 py-1 text-[11px] flex items-center gap-2"
                    style={on ? { background: "var(--secondary)" } : undefined}
                  >
                    <span className="truncate flex-1" title={o.label}>
                      {o.label}
                    </span>
                    {detailOf && (
                      <span
                        className="text-[10px] truncate max-w-[45%]"
                        style={muted}
                      >
                        {detailOf(o)}
                      </span>
                    )}
                    {on && <Icon name="check" size={12} />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <p className="text-[10px] mt-0.5" style={muted}>
        {options.length} disponible(s) · liste partagée (store)
      </p>
    </div>
  )
}

// ==================== SECTION BÉNÉFICIAIRES ====================

function BenefSection({
  cfg,
  wb,
  sheetNames,
  patch,
  rel,
  store,
}: {
  cfg: SheetConfig
  wb: ExcelWorkbook
  sheetNames: string[]
  patch: (p: Partial<SheetConfig>) => void
  rel: Store["rel"]
  store: Store
}) {
  const b = cfg.benef
  const sheets = selSheets(wb, cfg.sheetIndex)
  const headers = headersOf(wb, cfg.sheetIndex)
  const levels = useMemo(
    () => levelsOf(store.data.niveaux as Row[]),
    [store.data.niveaux],
  )
  const rows = useMemo(
    () => rowsOf(wb, cfg.sheetIndex).slice(0, 1500),
    [wb, cfg.sheetIndex],
  )
  const valuesOfCol = (col: string) => rows.map((r) => cellVal(r, col))
  const zoneNames = useMemo(
    () =>
      new Set(
        (store.data.localisations as Row[]).map((l) =>
          normZ(l.nomLocalisation),
        ),
      ),
    [store.data.localisations],
  )

  const patchB = (p: Partial<BenefConfig>) => patch({ benef: { ...b, ...p } })
  const setCol = (key: string, s: Partial<Src>) =>
    patchB({
      cols: { ...b.cols, [key]: { ...(b.cols[key] ?? blank()), ...s } },
    })

  const autoDetect = () => {
    const f = detectColumns(headers, (h) => valuesOfCol(h).slice(0, 400))
    const cols = { ...b.cols }
    const put = (k: string, h?: string) => {
      if (h) cols[k] = blank(h)
    }
    put("personne.nomComplet", f.nom)
    put("personne.cin", f.cin)
    put("codeIdentificationBeneficiaire", f.code)
    put("personne.telephone", f.tel)
    put("personne.email", f.email)
    const zoneCols: Record<string, Src> = {}
    levels.forEach((l) => {
      const h = headers.find((x) => matchLevel(l.name, x))
      if (h) zoneCols[String(l.id)] = blank(h)
    })
    const deepest = levels.filter((l) => zoneCols[String(l.id)]).pop()
    patchB({
      enabled: true,
      cols,
      identCol: f.ident ? blank(f.ident) : b.identCol,
      zoneCols: Object.keys(zoneCols).length ? zoneCols : b.zoneCols,
      niveau: deepest ? String(deepest.id) : b.niveau,
    })
  }

  const locOpts = useMemo(
    () =>
      toOpts(
        "localisations",
        (store.data.localisations as Row[]).filter(
          (l) => !b.niveau || idOf(l.niveau, "idNiveau") === Number(b.niveau),
        ),
      ),
    [store.data.localisations, b.niveau],
  )
  const grpOpts = useMemo(() => {
    let r = store.data.groupements as Row[]
    if (b.localisation) {
      const inLoc = new Set(
        rel
          .groupementsOfLoc(Number(b.localisation))
          .map((g: Row) => rowId(g, "idGroupement")),
      )
      r = r.filter((g) => inLoc.has(rowId(g, "idGroupement")))
    }
    return toOpts("groupements", r)
  }, [store.data, rel, b.localisation])

  const diag = (role: "nom" | "cin" | "code" | "ident", src?: Src) => {
    if (!src?.col) return null
    const st = statOf(valuesOfCol(src.col).map((v) => extract(v, src)))
    const warn = diagnose(role, st, zoneNames)
    const kinds = ([
      "cin",
      "code",
      "nom",
      "tel",
      "nombre",
      "date",
    ] as Kind[]).filter((k) => st.counts[k] > 0)
    return (
      <div className="text-[10px] mt-0.5" style={muted}>
        {kinds.map((k) => `${k} ${st.counts[k]}`).join(" · ")}
        {kinds.length ? " · " : ""}vide {st.counts.vide} · {st.distinct}{" "}
        distinct(s)
        {st.samples.length > 0 && <> · ex. « {st.samples.join(" », « ")} »</>}
        {warn.map((w, i) => (
          <p key={i} style={{ color: "#fbbf24" }}>
            ⚠ {w}
          </p>
        ))}
      </div>
    )
  }
  const unknownZones = (lvId: number, col: string) => {
    const known = new Set(
      (store.data.localisations as Row[])
        .filter((l) => idOf(l.niveau, "idNiveau") === lvId)
        .map((l) => normZ(l.nomLocalisation)),
    )
    return Array.from(
      new Set(valuesOfCol(col).map(cleanLabel).filter(Boolean)),
    ).filter((n) => !known.has(normZ(n)))
  }

  const field1 = (
    key: string,
    label: string,
    role: "nom" | "cin" | "code",
    required = false,
  ) => (
    <div className="min-w-0">
      <ColumnTreatment
        label={label}
        required={required}
        headers={headers}
        sheets={sheets}
        sheetNames={sheetNames}
        src={b.cols[key] ?? blank()}
        onChange={(p) => setCol(key, p)}
      />
      {diag(role, b.cols[key])}
    </div>
  )

  return (
    <div className="rounded-lg p-2 space-y-2" style={card}>
      <div className="flex items-center gap-2 flex-wrap">
        <input
          type="checkbox"
          checked={b.enabled}
          onChange={(e) => {
            patchB({ enabled: e.target.checked })
            if (
              e.target.checked &&
              !Object.keys(b.cols).length &&
              !b.identCol.col
            )
              autoDetect()
          }}
        />
        <span className="flex items-center gap-1 text-xs font-semibold">
          <Icon name="users" size={12} /> Bénéficiaires
        </span>
        {b.enabled && (
          <button
            type="button"
            onClick={autoDetect}
            className="text-[10px] px-2 py-0.5 rounded"
            style={ghostBtn}
          >
            Détecter les colonnes automatiquement
          </button>
        )}
      </div>

      {b.enabled && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-3">
            <div className="sm:col-span-2 min-w-0">
              <ColumnTreatment
                label="Colonne mixte Nom / Code / CIN (chaque cellule est analysée)"
                headers={headers}
                sheets={sheets}
                sheetNames={sheetNames}
                src={b.identCol}
                onChange={(p) => patchB({ identCol: { ...b.identCol, ...p } })}
              />
              {diag("ident", b.identCol)}
              <p className="text-[10px]" style={muted}>
                Une cellule de 12 chiffres est un CIN (un numéro d'ordre devant
                est ignoré), du texte est un nom, un mélange lettres + chiffres
                est un code. Les colonnes ci-dessous ont priorité sur la colonne
                mixte.
              </p>
            </div>
            {field1("personne.nomComplet", "Nom complet", "nom", true)}
            {field1("personne.cin", "CIN (12 chiffres)", "cin")}
            {field1(
              "codeIdentificationBeneficiaire",
              "Code d'identification",
              "code",
            )}
            <ColumnTreatment
              label="Téléphone"
              headers={headers}
              sheets={sheets}
              sheetNames={sheetNames}
              src={b.cols["personne.telephone"] ?? blank()}
              onChange={(p) => setCol("personne.telephone", p)}
            />
            <ColumnTreatment
              label="E-mail"
              headers={headers}
              sheets={sheets}
              sheetNames={sheetNames}
              src={b.cols["personne.email"] ?? blank()}
              onChange={(p) => setCol("personne.email", p)}
            />
          </div>

          <div>
            <span
              className="text-[10px] uppercase tracking-wider block mb-1"
              style={muted}
            >
              Zones : une colonne par niveau (du plus haut au plus bas)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {levels.map((lv) => {
                const col = b.zoneCols[String(lv.id)]?.col ?? ""
                const unk = col ? unknownZones(lv.id, col) : []
                return (
                  <div key={lv.id} className="min-w-0">
                    <span className="text-[10px] block truncate" style={muted}>
                      {lv.name}
                    </span>
                    <ColSelect
                      headers={headers}
                      sheetNames={sheetNames}
                      value={col}
                      placeholder="— Aucune —"
                      onChange={(c) =>
                        patchB({
                          zoneCols: {
                            ...b.zoneCols,
                            [String(lv.id)]: blank(c),
                          },
                        })
                      }
                    />
                    {unk.length > 0 && (
                      <p className="text-[10px]" style={{ color: "#fbbf24" }}>
                        {unk.length} nom(s) inconnu(s) :{" "}
                        {unk.slice(0, 3).join(", ")}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-2">
              <label
                className="flex items-center gap-1 text-[11px]"
                style={muted}
              >
                Niveau de rattachement des groupements
                <select
                  value={b.niveau}
                  onChange={(e) =>
                    patchB({ niveau: e.target.value, localisation: "" })
                  }
                  className="px-1.5 py-0.5 rounded outline-none"
                  style={field}
                >
                  <option value="">— Le plus bas renseigné —</option>
                  {levels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <label
                className="flex items-center gap-1 text-[11px]"
                style={muted}
              >
                <input
                  type="checkbox"
                  checked={b.createZones}
                  onChange={(e) => patchB({ createZones: e.target.checked })}
                />
                Créer les zones manquantes
              </label>
              <label
                className="flex items-center gap-1 text-[11px]"
                style={muted}
              >
                <input
                  type="checkbox"
                  checked={b.autoCode}
                  onChange={(e) => patchB({ autoCode: e.target.checked })}
                />
                Générer un code si absent
              </label>
            </div>
            <p className="text-[10px]" style={muted}>
              La création de zones est désactivée par défaut : elle a produit
              des quartiers en double. Vérifiez d'abord les noms inconnus
              ci-dessus. Un nom est cherché sous son parent (« Commune ›
              Quartier »), sans tenir compte des accents, tirets ni majuscules.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-3 pt-1">
            <OptionCard
              label={`Zone fixe${
                b.niveau ? ` (niveau choisi)` : ""
              } · utilisée si aucune colonne de zone`}
              options={locOpts}
              value={b.localisation}
              onChange={(v) => patchB({ localisation: v, groupement: "" })}
              placeholder="— Aucune —"
            />
            <div className="space-y-2">
              <OptionCard
                label="Groupement cible"
                options={grpOpts}
                value={b.groupement}
                onChange={(v) => patchB({ groupement: v })}
                placeholder="— Choisir un groupement —"
                allowClear
              />
              <ColumnTreatment
                label="Ou colonne Groupement"
                headers={headers}
                sheets={sheets}
                sheetNames={sheetNames}
                src={b.groupementCol ?? blank()}
                onChange={(p) =>
                  patchB({
                    groupementCol: { ...(b.groupementCol ?? blank()), ...p },
                  })
                }
              />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// ==================== SECTION VALEURS ====================

function ValuesSection({
  cfg,
  wb,
  sheetNames,
  patch,
  options,
  rel,
  store,
}: {
  cfg: SheetConfig
  wb: ExcelWorkbook
  sheetNames: string[]
  patch: (p: Partial<SheetConfig>) => void
  options: Record<string, Opt[]>
  rel: Store["rel"]
  store: Store
}) {
  const v = cfg.values
  const headers = headersOf(wb, cfg.sheetIndex)
  const patchV = (p: Partial<ValuesConfig>) => patch({ values: { ...v, ...p } })

  const actOpts = toOpts("activites", store.data.activites as Row[])
  const detailAct = (o: Opt) => {
    const a = (store.data.activites as Row[]).find(
      (x) => rowId(x, "idActivite") === o.id,
    )
    const p = a ? rel.programmeOfActivite(a) : undefined
    return p ? String(pick(p, "nomProgramme") ?? "") : ""
  }

  const attrRows: Row[] = v.activite
    ? rel.attributsOfActivite(Number(v.activite))
    : []
  const attrName = (id: number) => {
    const a = (store.data.attributs as Row[]).find(
      (x) => rowId(x, "idAttribut") === id,
    )
    return a ? `${a.nomAttribut} (${a.typeDonnee ?? "String"})` : `#${id}`
  }

  const canCreateAct =
    !!v.activiteCreate?.programmeId && !!v.activiteCreate?.name.ref

  const benefCols = new Set(
    [
      ...Object.values(cfg.benef.cols).map((s) => s.col),
      cfg.benef.identCol.col,
      cfg.benef.groupementCol?.col ?? "",
      ...Object.values(cfg.benef.zoneCols).map((s) => s.col),
    ].filter(Boolean),
  )

  /** Un attribut prend automatiquement la colonne de même nom (exact, puis proche). */
  const autoMap = (
    actId: number,
    keep: Record<string, ExistingAttrMap> = {},
  ) => {
    const out = { ...keep }
    const taken = new Set([
      ...benefCols,
      ...Object.values(out)
        .map((m) => m.col)
        .filter(Boolean),
    ])
    ;(rel.attributsOfActivite(actId) as Row[]).forEach((a) => {
      const id = String(rowId(a, "idAttribut"))
      if (out[id]?.col) return
      const col = matchHeader(String(a.nomAttribut ?? ""), headers, taken)
      if (col) {
        taken.add(col)
        out[id] = { col, partiel: false }
      }
    })
    return out
  }

  const mappedCols = new Set(
    [
      ...benefCols,
      ...Object.values(v.existingAttrs).map((m) => m.col),
      ...v.newAttrs.map(
        (s) => s.col || (s.name.source === "column" ? s.name.ref : ""),
      ),
    ].filter(Boolean),
  )
  const restant = headers.filter((h) => !mappedCols.has(h))
  const sampleCol = (h: string) =>
    rowsOf(wb, cfg.sheetIndex)
      .slice(0, 300)
      .map((r) => cellVal(r, h))

  return (
    <div className="rounded-lg p-2 space-y-2" style={card}>
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={v.enabled}
          onChange={(e) => patchV({ enabled: e.target.checked })}
        />
        <span className="flex items-center gap-1 text-xs font-semibold">
          <Icon name="tag" size={12} /> Valeurs (attributs & bénéficiaires)
        </span>
      </div>

      {v.enabled && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-3">
            <OptionCard
              label="Activité (existante)"
              options={actOpts}
              value={v.activite}
              onChange={(id) =>
                patchV({
                  activite: id,
                  activiteCreate: id ? undefined : v.activiteCreate,
                  existingAttrs: id ? autoMap(Number(id)) : {}, // mappage automatique
                })
              }
              detailOf={detailAct}
              placeholder="— Choisir une activité —"
            />
            <div className="min-w-0">
              <span
                className="text-[10px] uppercase tracking-wider block mb-0.5"
                style={muted}
              >
                Ou créer une activité
              </span>
              <div className="space-y-1">
                <select
                  value={v.activiteCreate?.name.source ?? "manual"}
                  onChange={(e) =>
                    patchV({
                      activiteCreate: {
                        programmeId: v.activiteCreate?.programmeId ?? "",
                        name: {
                          source: e.target.value as InlineName["source"],
                          ref: v.activiteCreate?.name.ref ?? "",
                        },
                      },
                    })
                  }
                  className="w-full px-1.5 py-1 rounded text-[11px] outline-none"
                  style={field}
                >
                  <option value="manual">Saisie manuelle</option>
                  <option value="column">Nom de colonne</option>
                  <option value="sheet">Nom de feuille</option>
                </select>
                {v.activiteCreate?.name.source === "column" ? (
                  <ColSelect
                    headers={headers}
                    sheetNames={sheetNames}
                    value={v.activiteCreate.name.ref}
                    onChange={(ref) =>
                      patchV({
                        activiteCreate: {
                          ...v.activiteCreate!,
                          name: { ...v.activiteCreate!.name, ref },
                        },
                      })
                    }
                  />
                ) : v.activiteCreate?.name.source === "sheet" ? (
                  <ColSelect
                    headers={[]}
                    sheetNames={sheetNames}
                    value={v.activiteCreate.name.ref}
                    onChange={(ref) =>
                      patchV({
                        activiteCreate: {
                          ...v.activiteCreate!,
                          name: { ...v.activiteCreate!.name, ref },
                        },
                      })
                    }
                  />
                ) : (
                  <input
                    value={v.activiteCreate?.name.ref ?? ""}
                    onChange={(e) =>
                      patchV({
                        activiteCreate: {
                          programmeId: v.activiteCreate?.programmeId ?? "",
                          name: { source: "manual", ref: e.target.value },
                        },
                      })
                    }
                    placeholder="Nom de l'activité"
                    className="w-full px-1.5 py-1 rounded text-[11px] outline-none"
                    style={field}
                  />
                )}
                <OptionCard
                  label="Programme parent * (obligatoire, store)"
                  options={options.programmes ?? []}
                  value={v.activiteCreate?.programmeId ?? ""}
                  onChange={(id) =>
                    patchV({
                      activiteCreate: {
                        programmeId: id,
                        name: v.activiteCreate?.name ?? {
                          source: "manual",
                          ref: "",
                        },
                      },
                    })
                  }
                  placeholder="— Choisir un programme —"
                  allowClear={false}
                />
                {!canCreateAct && (
                  <p className="text-[10px]" style={{ color: "#fbbf24" }}>
                    Renseignez le nom et le programme parent pour créer
                    l'activité.
                  </p>
                )}
              </div>
            </div>
          </div>

          {v.activite && attrRows.length > 0 && (
            <div>
              <span
                className="text-[10px] uppercase tracking-wider block mb-1"
                style={muted}
              >
                Attributs existants → colonne (partiel par benef × attribut)
              </span>
              <button
                type="button"
                className="text-[10px] px-2 py-0.5 rounded mb-1"
                style={ghostBtn}
                onClick={() =>
                  patchV({
                    existingAttrs: autoMap(Number(v.activite), v.existingAttrs),
                  })
                }
              >
                Mapper automatiquement les noms identiques
              </button>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2">
                {attrRows.map((a) => {
                  const id = rowId(a, "idAttribut")
                  const cur = v.existingAttrs[String(id)] ?? {
                    col: "",
                    partiel: false,
                  }
                  return (
                    <div key={id} className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span
                          className="text-[11px] truncate flex-1"
                          title={attrName(id)}
                        >
                          {attrName(id)}
                        </span>
                        <label
                          className="flex items-center gap-1 text-[10px]"
                          style={muted}
                          title="Marquer les valeurs comme partielles"
                        >
                          <input
                            type="checkbox"
                            checked={cur.partiel}
                            onChange={(e) =>
                              patchV({
                                existingAttrs: {
                                  ...v.existingAttrs,
                                  [String(id)]: {
                                    ...cur,
                                    partiel: e.target.checked,
                                  },
                                },
                              })
                            }
                          />
                          partiel
                        </label>
                      </div>
                      <ColSelect
                        headers={headers}
                        value={cur.col}
                        onChange={(col) =>
                          patchV({
                            existingAttrs: {
                              ...v.existingAttrs,
                              [String(id)]: { ...cur, col },
                            },
                          })
                        }
                        placeholder="— Ignorer —"
                      />
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {!cfg.benef.enabled && (
            <div
              className="rounded p-2"
              style={{
                background: "var(--secondary)",
                border: "1px solid var(--border)",
              }}
            >
              <ColumnTreatment
                label="Identifier le bénéficiaire : colonne Nom / Code / CIN"
                required
                headers={headers}
                sheets={selSheets(wb, cfg.sheetIndex)}
                sheetNames={sheetNames}
                src={cfg.benef.identCol}
                onChange={(p) =>
                  patch({
                    benef: {
                      ...cfg.benef,
                      identCol: { ...cfg.benef.identCol, ...p },
                    },
                  })
                }
              />
              <p className="text-[10px]" style={muted}>
                Le bénéficiaire est cherché par CIN, puis par code, puis par
                nom. Pour des colonnes séparées, activez la section
                Bénéficiaires.
              </p>
            </div>
          )}

          <label className="flex items-center gap-1 text-[11px]" style={muted}>
            <input
              type="checkbox"
              checked={v.multi}
              onChange={(e) => patchV({ multi: e.target.checked })}
            />
            Une ligne = une valeur (plusieurs articles ou distributions par
            bénéficiaire)
          </label>

          <label className="flex items-center gap-1 text-[11px]" style={muted}>
            <input
              type="checkbox"
              checked={v.autoLinkGroupement}
              onChange={(e) => patchV({ autoLinkGroupement: e.target.checked })}
            />
            Rattacher auto le groupement du bénéficiaire à l'activité si absent
            (données témoins)
          </label>

          {restant.length > 0 && (
            <button
              type="button"
              className="text-[10px] px-2 py-0.5 rounded"
              style={ghostBtn}
              onClick={() =>
                patchV({
                  newAttrs: [
                    ...v.newAttrs,
                    ...restant.map(
                      (h): NewAttrSpec => ({
                        name: { source: "manual", ref: h },
                        col: h,
                        typeDonnee: inferType(sampleCol(h), ATTRIBUT_TYPES),
                        partiel: false,
                      }),
                    ),
                  ],
                })
              }
            >
              Ajouter les {restant.length} colonne(s) restante(s) comme nouveaux
              attributs
            </button>
          )}

          <div>
            <div className="flex items-center gap-2 mb-1">
              <span
                className="text-[10px] uppercase tracking-wider"
                style={muted}
              >
                Nouveaux attributs ({v.newAttrs.length})
              </span>
              <button
                type="button"
                className="text-[10px] px-1.5 rounded"
                style={ghostBtn}
                onClick={() =>
                  patchV({
                    newAttrs: [
                      ...v.newAttrs,
                      {
                        name: { source: "manual", ref: "" },
                        typeDonnee: "String",
                        partiel: false,
                      },
                    ],
                  })
                }
              >
                + Ajouter
              </button>
            </div>
            {v.newAttrs.length === 0 ? (
              <p className="text-[10px]" style={muted}>
                Aucun. Ajoutez un attribut (nom via feuille, colonne ou manuel).
              </p>
            ) : (
              <div className="space-y-1.5">
                {v.newAttrs.map((spec, idx) => {
                  const setSpec = (p: Partial<NewAttrSpec>) => {
                    const arr = [...v.newAttrs]
                    arr[idx] = { ...arr[idx], ...p }
                    patchV({ newAttrs: arr })
                  }
                  return (
                    <div
                      key={idx}
                      className="space-y-2 p-2 rounded"
                      style={{
                        background: "var(--secondary)",
                        border: "1px solid var(--border)",
                      }}
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={spec.name.source}
                          onChange={(e) =>
                            setSpec({
                              name: {
                                source: e.target.value as InlineName["source"],
                                ref: spec.name.ref,
                              },
                            })
                          }
                          className="px-1.5 py-1 rounded text-[11px] outline-none"
                          style={field}
                        >
                          <option value="manual">Manuel</option>
                          <option value="column">Colonne</option>
                          <option value="sheet">Feuille</option>
                        </select>
                        {spec.name.source === "manual" ? (
                          <input
                            value={spec.name.ref}
                            onChange={(e) =>
                              setSpec({
                                name: { source: "manual", ref: e.target.value },
                              })
                            }
                            placeholder="Nom de l'attribut"
                            className="px-1.5 py-1 rounded text-[11px] outline-none"
                            style={field}
                          />
                        ) : (
                          <ColSelect
                            headers={
                              spec.name.source === "column" ? headers : []
                            }
                            sheetNames={sheetNames}
                            value={spec.name.ref}
                            onChange={(ref) =>
                              setSpec({
                                name: { source: spec.name.source, ref },
                              })
                            }
                          />
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={spec.typeDonnee}
                          onChange={(e) =>
                            setSpec({ typeDonnee: e.target.value })
                          }
                          className="px-1.5 py-1 rounded text-[11px] outline-none"
                          style={field}
                        >
                          {ATTRIBUT_TYPES.map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                        <label
                          className="flex items-center gap-1 text-[10px]"
                          style={muted}
                        >
                          <input
                            type="checkbox"
                            checked={spec.partiel}
                            onChange={(e) =>
                              setSpec({ partiel: e.target.checked })
                            }
                          />
                          partiel
                        </label>
                        {spec.name.source !== "column" && (
                          <ColSelect
                            headers={headers}
                            sheetNames={[]}
                            value={spec.col ?? ""}
                            placeholder="— Colonne des valeurs —"
                            onChange={(col) => setSpec({ col })}
                          />
                        )}
                        <button
                          type="button"
                          className="justify-self-end text-[10px] px-1.5 rounded"
                          style={ghostBtn}
                          onClick={() =>
                            patchV({
                              newAttrs: v.newAttrs.filter((_, j) => j !== idx),
                            })
                          }
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <p className="text-[10px]" style={muted}>
            Une valeur est créée par bénéficiaire × attribut. « partiel » est
            écrit dans la description de la valeur. Les attributs/activités
            créés sont réutilisables par les autres feuilles.
          </p>
        </>
      )}
    </div>
  )
}

// ==================== CARTE DE FEUILLE ====================

function SheetCard({
  cfg,
  open,
  onToggle,
  onPatch,
  sheet,
  wb,
  sheetNames,
  options,
  rel,
  store,
}: {
  cfg: SheetConfig
  open: boolean
  onToggle: () => void
  onPatch: (p: Partial<SheetConfig>) => void
  sheet: ExcelSheet
  wb: ExcelWorkbook
  sheetNames: string[]
  options: Record<string, Opt[]>
  rel: Store["rel"]
  store: Store
}) {
  const configured = cfg.enabled && (cfg.benef.enabled || cfg.values.enabled)
  const status = !cfg.enabled
    ? { label: "Ignorée", color: "var(--muted-foreground)" }
    : configured
      ? { label: "Configurée", color: "#34d399" }
      : { label: "À configurer", color: "#fbbf24" }

  return (
    <div
      className="rounded-lg overflow-hidden transition-colors"
      style={{
        ...card,
        borderColor: open ? "var(--primary)" : "var(--border)",
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
      >
        <input
          type="checkbox"
          checked={cfg.enabled}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onPatch({ enabled: e.target.checked })}
          title="Inclure cette feuille dans l'import"
        />
        <Icon name={open ? "chevron-down" : "chevron-right"} size={14} />
        <Icon name="file" size={14} />
        <span className="text-xs font-semibold truncate">{cfg.sheetName}</span>
        <span className="text-[10px]" style={muted}>
          {sheet.rowCount} × {sheet.columnCount}
        </span>
        <span className="ml-auto flex items-center gap-2">
          {cfg.benef.enabled && (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded-full"
              style={{ ...field, ...muted }}
            >
              <Icon name="users" size={10} /> Bénéf.
            </span>
          )}
          {cfg.values.enabled && (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded-full"
              style={{ ...field, ...muted }}
            >
              <Icon name="tag" size={10} /> Valeurs
            </span>
          )}
          <span
            className="text-[10px] font-medium"
            style={{ color: status.color }}
          >
            ● {status.label}
          </span>
        </span>
      </button>

      {open && (
        <div
          className="px-3 pb-3 pt-1 space-y-3"
          style={{ borderTop: "1px solid var(--border)" }}
        >
          <BenefSection
            cfg={cfg}
            wb={wb}
            sheetNames={sheetNames}
            patch={onPatch}
            rel={rel}
            store={store}
          />
          <ValuesSection
            cfg={cfg}
            wb={wb}
            sheetNames={sheetNames}
            patch={onPatch}
            options={options}
            rel={rel}
            store={store}
          />
          <p className="text-[10px]" style={muted}>
            Cette carte reste re-cliquable : revenez à tout moment pour ajuster
            la configuration.
          </p>
        </div>
      )}
    </div>
  )
}

// ==================== GRILLE DE CARTES ====================

function CardGrid({
  wb,
  configs,
  openSheet,
  setOpenSheet,
  patchSheet,
  goal,
  options,
  rel,
  store,
}: {
  wb: ExcelWorkbook
  configs: Record<number, SheetConfig>
  openSheet: number | null
  setOpenSheet: (i: number | null) => void
  patchSheet: (i: number, p: Partial<SheetConfig>) => void
  goal: ImportGoal
  options: Record<string, Opt[]>
  rel: Store["rel"]
  store: Store
}) {
  const total = wb.sheets.length
  const active = Object.values(configs).filter(
    (c) => c.enabled && (c.benef.enabled || c.values.enabled),
  ).length

  return (
    <section
      className="rounded-xl p-3"
      style={{ ...card, borderColor: "var(--border)" }}
      aria-label="Feuilles du classeur"
    >
      <header className="flex items-center gap-2 mb-2 flex-wrap">
        <Icon name="library" size={14} />
        <h3 className="text-xs font-semibold">Feuilles du classeur</h3>
        <span className="text-[10px]" style={muted}>
          {active}/{total} configurée(s) · objectif :{" "}
          <b style={{ color: "var(--foreground)" }}>
            {goal.target === "beneficiaires"
              ? "Bénéficiaires"
              : goal.target === "valeurs"
                ? "Valeurs"
                : "Mixte"}
          </b>
        </span>
        <div className="flex-1" />
        <button
          type="button"
          className="text-[10px] px-2 py-0.5 rounded"
          style={ghostBtn}
          onClick={() => setOpenSheet(openSheet !== null ? null : 0)}
        >
          {openSheet !== null ? "Replier" : "Déplier la 1re"}
        </button>
      </header>
      <div className="grid gap-2">
        {wb.sheets.map((s, i) => (
          <SheetCard
            key={i}
            cfg={configs[i]}
            sheet={s}
            open={openSheet === i}
            onToggle={() => setOpenSheet(openSheet === i ? null : i)}
            onPatch={(p) => patchSheet(i, p)}
            wb={wb}
            sheetNames={wb.sheets.map((x) => x.name)}
            options={options}
            rel={rel}
            store={store}
          />
        ))}
      </div>
    </section>
  )
}

// ==================== ÉCRAN OBJECTIF GLOBAL ====================

function GoalScreen({
  wb,
  goal,
  setGoal,
  onNext,
}: {
  wb: ExcelWorkbook
  goal: ImportGoal | null
  setGoal: (g: ImportGoal) => void
  onNext: () => void
}) {
  const [sheetIdx, setSheetIdx] = useState(0)
  const sheet = wb.sheets[sheetIdx]

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2">
      <div className="flex gap-1 overflow-x-auto flex-shrink-0 pb-0.5">
        {wb.sheets.map((s, i) => (
          <button
            key={i}
            onClick={() => setSheetIdx(i)}
            className="px-2.5 py-1 rounded-md text-[11px] whitespace-nowrap flex-shrink-0"
            style={i === sheetIdx ? primaryBtn : { ...field, ...muted }}
          >
            <Icon name="file" size={12} /> {s.name}{" "}
            <span className="opacity-70">
              ({s.rowCount} × {s.columnCount})
            </span>
          </button>
        ))}
      </div>
      <div
        key={sheetIdx}
        className="flex-1 min-h-0 overflow-auto rounded-md"
        style={{ border: "1px solid var(--border)" }}
      >
        {!sheet || sheet.headers.length === 0 ? (
          <p className="p-6 text-xs text-center" style={muted}>
            Feuille vide.
          </p>
        ) : (
          <table className="w-full text-[11px] border-separate border-spacing-0">
            <thead>
              <tr>
                <th
                  className="sticky top-0 z-10 p-1.5 text-left w-8 font-medium"
                  style={{ ...thStyle, ...muted }}
                >
                  #
                </th>
                {sheet.headers.map((h) => (
                  <th
                    key={h}
                    className="sticky top-0 z-10 p-1.5 text-left whitespace-nowrap font-medium"
                    style={thStyle}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sheet.rows.slice(0, 100).map((row, idx) => (
                <tr key={idx}>
                  <td
                    className="p-1.5"
                    style={{
                      ...muted,
                      borderBottom: "1px solid var(--border)",
                    }}
                  >
                    {row.rowIndex + 2}
                  </td>
                  {sheet.headers.map((h) => (
                    <td
                      key={h}
                      className="p-1.5 max-w-[300px] truncate"
                      title={row.data[h]?.formatted}
                      style={{ borderBottom: "1px solid var(--border)" }}
                    >
                      {row.data[h]?.formatted || (
                        <span style={{ opacity: 0.3 }}>—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="rounded-lg p-3 space-y-2 flex-shrink-0" style={card}>
        <span
          className="text-[10px] uppercase tracking-wider block"
          style={muted}
        >
          Objectif de l'import (global)
        </span>
        <div className="flex flex-wrap gap-1">
          {([
            ["beneficiaires", "Bénéficiaires", "users"],
            ["valeurs", "Valeurs", "tag"],
            ["mixte", "Mixte", "layers"],
          ] as const).map(([v, l, icon]) => {
            const on = (goal?.target ?? "mixte") === v
            return (
              <button
                key={v}
                type="button"
                onClick={() =>
                  setGoal({ target: v, rootProgramme: goal?.rootProgramme })
                }
                className="px-2.5 py-1 rounded-md text-[11px] flex items-center gap-1"
                style={on ? primaryBtn : { ...field, ...muted }}
              >
                <Icon name={icon} size={12} /> {l}
              </button>
            )
          })}
        </div>
        <p className="text-[10px]" style={muted}>
          L'objectif est fixé une fois pour toutes les feuilles. Vous choisirez
          ensuite librement les feuilles à configurer, sans verrouillage.
        </p>
      </div>
      <div className="flex justify-end flex-shrink-0">
        <button
          type="button"
          onClick={onNext}
          className="px-3 py-1.5 rounded text-xs"
          style={primaryBtn}
        >
          Fixer l'objectif et choisir les feuilles →
        </button>
      </div>
    </div>
  )
}

// ==================== ÉCRAN RÉCAPITULATIF & ENVOI GROUPÉ ====================

function PlanSummary({
  plan,
  onClose,
  onBack,
  store,
}: {
  plan: ImportPlan
  onClose: () => void
  onBack: () => void
  store: Store
}) {
  const [running, setRunning] = useState(false)
  const [logs, setLogs] = useState<Log[] | null>(null)
  const [progress, setProgress] = useState({ done: 0, total: 0 })

  const totalRows = useMemo(
    () =>
      plan.sheets.reduce(
        (a, s) => a + (s.enabled ? countRows(plan.wb, s.sheetIndex) : 0),
        0,
      ),
    [plan],
  )

  const start = async () => {
    setRunning(true)
    setLogs(null)
    setProgress({ done: 0, total: totalRows })
    try {
      const out = await runImportBatch(plan, store, () =>
        setProgress((p) => ({ ...p, done: Math.min(p.done + 1, p.total) })),
      )
      setLogs(out)
    } catch (e) {
      setLogs([{ label: "Import", created: 0, existing: 0, errors: [msg(e)] }])
    } finally {
      setRunning(false)
    }
  }

  const pct = progress.total
    ? Math.min(100, Math.round((progress.done / progress.total) * 100))
    : 0
  const targetLabel =
    plan.goal.target === "beneficiaires"
      ? "Bénéficiaires"
      : plan.goal.target === "valeurs"
        ? "Valeurs"
        : "Mixte"

  return (
    <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
      <div className="rounded-lg p-3 space-y-1" style={card}>
        <p className="text-xs font-semibold mb-1">Récapitulatif de l'import</p>
        <p className="text-[11px]" style={muted}>
          Objectif : <b style={{ color: "var(--foreground)" }}>{targetLabel}</b>
          {plan.goal.rootProgramme && (
            <> · programme racine #{plan.goal.rootProgramme}</>
          )}
          {" · "}
          {plan.sheets.length} feuille(s)
        </p>
        {plan.sheets.map((s) => {
          const parts = [
            s.benef.enabled && "bénéficiaires",
            s.values.enabled && "valeurs",
          ]
            .filter(Boolean)
            .join(" + ")
          return (
            <p key={s.sheetIndex} className="text-[11px]" style={muted}>
              <span style={{ color: "var(--foreground)" }}>
                « {s.sheetName} »
              </span>{" "}
              ← {countRows(plan.wb, s.sheetIndex)} ligne(s)
              {parts ? ` · ${parts}` : ""}
              {s.values.newAttrs.length > 0 &&
                ` · ${s.values.newAttrs.length} attribut(s) à créer`}
            </p>
          )
        })}
        <p className="text-[10px] pt-1" style={muted}>
          Les feuilles sont traitées dans l'ordre du plan, avec des index
          partagés : une entité créée par une feuille est réutilisée par les
          suivantes. Les partiels sont écrits par bénéficiaire × attribut. Aucun
          nouvel endpoint : mêmes appels que l'import classique.
        </p>
      </div>

      {(running || logs) && (
        <div className="rounded-lg p-3" style={card}>
          <div className="flex items-center gap-2">
            <div
              className="flex-1 h-1.5 rounded-full overflow-hidden"
              style={{ background: "var(--secondary)" }}
            >
              <div
                className="h-full transition-all"
                style={{
                  width: `${logs ? 100 : pct}%`,
                  background: "var(--primary)",
                }}
              />
            </div>
            <span className="text-[11px] font-mono" style={muted}>
              {logs ? "Terminé" : `${progress.done}/${progress.total}`}
            </span>
          </div>
        </div>
      )}

      {logs?.map((l, i) => (
        <div key={`${l.label}-${i}`} className="rounded-lg p-3" style={card}>
          <p className="text-xs">
            <span className="font-semibold">{l.label}</span>
            <span className="ml-2" style={{ color: "#34d399" }}>
              {l.created} créé(s)
            </span>
            <span className="ml-2" style={muted}>
              {l.existing} existant(s)
            </span>
            {l.skipped ? (
              <span className="ml-2" style={muted}>
                {l.skipped} ignorée(s) (sans identité)
              </span>
            ) : null}
            {l.errors.length > 0 && (
              <span className="ml-2" style={{ color: "#f87171" }}>
                {l.errors.length} erreur(s)
              </span>
            )}
          </p>
          {l.errors.length > 0 && (
            <ul
              className="mt-1 max-h-48 overflow-y-auto text-[11px] space-y-0.5"
              style={{ color: "#f87171" }}
            >
              {l.errors.slice(0, 100).map((e, j) => (
                <li key={j}>{e}</li>
              ))}
              {l.errors.length > 100 && (
                <li>… {l.errors.length - 100} autre(s)</li>
              )}
            </ul>
          )}
        </div>
      ))}

      <div className="flex items-center gap-2 pt-1">
        <div className="flex-1" />
        {logs ? (
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded text-xs"
            style={primaryBtn}
          >
            Terminer
          </button>
        ) : (
          <>
            <button
              onClick={onBack}
              disabled={running}
              className="px-3 py-1.5 rounded text-xs disabled:opacity-50"
              style={ghostBtn}
            >
              ← Retour
            </button>
            <button
              onClick={start}
              disabled={running || totalRows === 0}
              className="px-3 py-1.5 rounded text-xs disabled:opacity-50"
              style={primaryBtn}
            >
              {running ? "Import en cours…" : "Envoyer tout au backend"}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// ==================== MODAL PRINCIPAL ====================

const SCREENS = ["Objectif", "Feuilles", "Récapitulatif"] as const

export default function ExcelImportModal({
  wb,
  initialTarget,
  onClose,
}: {
  wb: ExcelWorkbook
  initialTarget?: string
  onClose: () => void
}) {
  const store = useEntityStore()
  const { rel } = store
  const sheetNames = useMemo(() => wb.sheets.map((s) => s.name), [wb])

  const [screen, setScreen] = useState(0)
  const [goal, setGoal] = useState<ImportGoal | null>(() => {
    if (
      initialTarget === "beneficiaires" ||
      initialTarget === "valeurs" ||
      initialTarget === "mixte"
    ) {
      return { target: initialTarget }
    }
    return null
  })
  const [openSheet, setOpenSheet] = useState<number | null>(null)

  const [configs, setConfigs] = useState<Record<number, SheetConfig>>(() =>
    Object.fromEntries(
      wb.sheets.map((s, i) => [
        i,
        {
          sheetIndex: i,
          sheetName: s.name,
          enabled: false,
          ctx: { ...EMPTY_CTX },
          benef: {
            enabled: false,
            match: "nom",
            cols: {},
            identCol: blank(),
            zoneCols: {},
            niveau: "",
            createZones: false,
            autoCode: true,
            groupement: "",
            localisation: "",
            groupementCol: blank(),
          },
          values: {
            enabled: false,
            activite: "",
            existingAttrs: {},
            newAttrs: [],
            multi: true,
            autoLinkGroupement: false,
          },
        } satisfies SheetConfig,
      ]),
    ),
  )

  const patchSheet = (i: number, p: Partial<SheetConfig>) =>
    setConfigs((c) => ({ ...c, [i]: { ...c[i], ...p } }))

  const options = useMemo(() => {
    const o = {} as Record<string, Opt[]>
    REF_KEYS.forEach((k) => {
      o[k] = toOpts(k, store.data[k] as Row[])
    })
    return o
  }, [store.data])

  const plan: ImportPlan | null = useMemo(() => {
    if (!goal) return null
    const sheets = Object.values(configs)
      .filter((c) => c.enabled && (c.benef.enabled || c.values.enabled))
      .sort((a, b) => a.sheetIndex - b.sheetIndex)
    if (!sheets.length) return null
    return { wb, goal, sheets }
  }, [goal, configs, wb])

  return (
    <Modal title="Import Excel" onClose={onClose} size="full">
      {/* Stepper 3 écrans */}
      <div
        className="flex items-center gap-2 flex-shrink-0 mb-3 overflow-x-auto"
        role="tablist"
      >
        {SCREENS.map((s, i) => (
          <div
            key={s}
            className="flex items-center gap-2 flex-shrink-0"
            role="tab"
            aria-selected={i === screen}
          >
            <span
              className="w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-semibold"
              style={
                i <= screen
                  ? primaryBtn
                  : { background: "var(--secondary)", ...muted }
              }
            >
              {i < screen ? "✓" : i + 1}
            </span>
            <span
              className="text-xs"
              style={{
                color:
                  i === screen
                    ? "var(--foreground)"
                    : "var(--muted-foreground)",
              }}
            >
              {s}
            </span>
            {i < SCREENS.length - 1 && (
              <span
                className="w-8 h-px"
                style={{ background: "var(--border)" }}
              />
            )}
          </div>
        ))}
      </div>

      {/* Corps */}
      <div className="flex-1 min-h-0 flex flex-col">
        {screen === 0 && (
          <GoalScreen
            wb={wb}
            goal={goal}
            setGoal={setGoal}
            onNext={() => {
              if (!goal) setGoal({ target: "mixte" })
              setScreen(1)
            }}
          />
        )}

        {screen === 1 && goal && (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
            <CardGrid
              wb={wb}
              configs={configs}
              openSheet={openSheet}
              setOpenSheet={setOpenSheet}
              patchSheet={patchSheet}
              goal={goal}
              options={options}
              rel={rel}
              store={store}
            />
          </div>
        )}

        {screen === 2 && plan && (
          <PlanSummary
            plan={plan}
            store={store}
            onBack={() => setScreen(1)}
            onClose={onClose}
          />
        )}
        {screen === 2 && !plan && (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-xs" style={muted}>
              Aucune feuille configurée. Revenez à l'écran précédent.
            </p>
          </div>
        )}
      </div>

      {/* Pied global (écrans 0 et 1) */}
      <div
        className="flex items-center gap-2 flex-shrink-0 mt-3 pt-2 border-t"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="flex-1" />
        {screen === 0 && (
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded text-xs"
            style={ghostBtn}
          >
            Annuler
          </button>
        )}
        {screen === 1 && (
          <>
            <button
              onClick={() => setScreen(0)}
              className="px-3 py-1.5 rounded text-xs"
              style={ghostBtn}
            >
              ← Objectif
            </button>
            <button
              onClick={() => setScreen(2)}
              disabled={!plan}
              className="px-3 py-1.5 rounded text-xs disabled:opacity-50"
              style={primaryBtn}
            >
              Récapitulatif →
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
