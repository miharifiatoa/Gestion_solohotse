import { rowId, display } from "../config/resources"
import type { Row } from "../services/referenceService"
import type { Relations } from "./relations"
import type { ExcelRow } from "../services/excelService"
import { chainOf, levelsOf } from "./zones"
import { benefIdOf, attrIdOf, kindOf } from "./attributKind"

/* ═══════════════════════════════════════════════════════════════════
   Import Excel → saisie successive
   ═══════════════════════════════════════════════════════════════════ */

export type MatchMode = "auto" | "existing" | "create"

/** Feuille de résolution des identités (zones, groupement, bénéficiaire). */
export interface ResolutionContext {
  data: Data
  rel: Relations
  find: (type: EntityKey, id: number | null | undefined) => Row | undefined
  /** groupements de l'activité courante */
  groups: Row[]
}

export type Data = Record<EntityKey, Row[]>
export type EntityKey =
  | "programmes"
  | "activites"
  | "attributs"
  | "valeurs"
  | "groupements"
  | "beneficiaires"
  | "personnes"
  | "localisations"
  | "niveaux"

/* ─────────────── Normalisation ─────────────── */

export const norm = (s: unknown): string =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

/** Libellé affichable d'un bénéficiaire. */
export const benefLabel = (b: Row) =>
  String(
    b.personne?.nomComplet ??
    b.codeIdentificationBeneficiaire ??
    display(b),
  )

const benefCode = (b: Row) =>
  String(b.codeIdentificationBeneficiaire ?? "").trim()

/* ─────────────── Zones ─────────────── */

export interface LevelInfo {
  id: number
  name: string
  ordre: number
}

/** Niveaux (province, district, …) triés du plus haut au plus bas. */
export const levelsFrom = (data: Data): LevelInfo[] => levelsOf(data.niveaux)

/** Colonnes Excel candidates pour chaque niveau. */
export function suggestZoneColumns(
  headers: string[],
  levels: LevelInfo[],
): Record<number, string> {
  const out: Record<number, string> = {}
  levels.forEach((l) => {
    const n = norm(l.name)
    if (!n) return
    const hit =
      headers.find((h) => norm(h) === n) ??
      headers.find((h) => norm(h).includes(n))
    if (hit) out[l.id] = hit
  })
  return out
}

export interface ZoneMatch {
  loc: Row | null
  /** valeur Excel qui a servi à la résolution */
  from?: string
  /** true si la résolution est incomplète (niveau absent ou non trouvé) */
  missing: boolean
}

/**
 * Résout un chemin de zones (du niveau le plus haut au plus bas) en localisation.
 * Chaque niveau utilise la valeur de sa colonne, sinon celle de la colonne la plus
 * précise qui le contient (chemin « Province > District » → dernier segment).
 */
export function resolveZonePath(
  row: ExcelRow,
  levelCols: Record<number, string>,
  levels: LevelInfo[],
  data: Data,
  mode: MatchMode,
): ZoneMatch {
  let parentId: number | null = null
  let current: Row | null = null
  let from: string | undefined
  let missing = false

  for (const l of levels) {
    const col = levelCols[l.id]
    if (!col) {
      /* niveau non mappé : on continue avec le parent courant */
      if (current) missing = true
      continue
    }
    const raw = row.data[col]?.formatted ?? ""
    const value = String(raw).trim()
    if (!value) {
      if (current) missing = true
      continue
    }
    const parts = value
      .split(/[>|/,\u2192]+/)
      .map((p) => p.trim())
      .filter(Boolean)
    const segment = parts[parts.length - 1] ?? value
    const target = norm(segment)

    const locsAtLevel = data.localisations.filter(
      (l) => rowId(l.niveau ?? {}, "idNiveau") === l.id,
    )
    const byName = (name: string) => locsAtLevel.find((l) => norm(l.nomLocalisation) === name)
    const ident = (loc: Row) => {
      const pid = rowId(loc.localisationParent ?? loc.parent ?? {}, "idLocalisation")
      return pid === (parentId ?? NaN)
    }

    let loc = parentId == null ? byName(target) : locsAtLevel.find((l) => ident(l) && norm(l.nomLocalisation) === target)

    if (!loc && mode !== "existing") {
      const same = locsAtLevel.find((l) => norm(l.nomLocalisation) === target)
      /* un homonyme existe ailleurs : on ne le rattache pas au mauvais parent */
      if (same && parentId != null) {
        loc = same
      }
    }

    if (loc) {
      current = loc
      from = segment
      parentId = rowId(loc, "idLocalisation")
    } else {
      missing = true
    }
  }
  return { loc: current, from, missing }
}

/* ─────────────── Bénéficiaires ─────────────── */

export interface BenefMatch {
  benef: Row | null
  /** valeurs détectées par colonne */
  byColumn: Record<string, string>
  missing: boolean
}

export interface BenefLookup {
  byGroup: Map<number, Row[]>
  all: Row[]
}

export function buildBenefLookup(data: Data): BenefLookup {
  const byGroup = new Map<number, Row[]>()
  data.beneficiaires.forEach((b) => {
    const gid = rowId(b.groupement ?? {}, "idGroupement")
    if (Number.isNaN(gid)) return
    const l = byGroup.get(gid)
    if (l) l.push(b)
    else byGroup.set(gid, [b])
  })
  return { byGroup, all: data.beneficiaires }
}

const FIELD_OF_HEADER: [RegExp, string][] = [
  [/code/, "code"],
  [/cin/, "cin"],
  [/mail/, "email"],
  [/tel|phone|contact/, "telephone"],
  [/nom|name|benef/, "nom"],
]

/** Déduit automatiquement à quoi correspond une colonne bénéficiaire. */
export function guessBenefField(header: string): string {
  const h = norm(header)
  for (const [re, f] of FIELD_OF_HEADER) if (re.test(h)) return f
  return ""
}

/**
 * Résout un bénéficiaire : d'abord dans le groupement ciblé, puis globalement.
 * Le filtrage porte sur code / nom / CIN / email / téléphone selon les colonnes choisies.
 */
export function resolveBeneficiary(
  row: ExcelRow,
  cols: string[],
  lookup: BenefLookup,
  groupId: number | null,
): BenefMatch {
  const byColumn: Record<string, string> = {}
  cols.forEach((c) => {
    const v = String(row.data[c]?.formatted ?? "").trim()
    if (v) byColumn[c] = v
  })
  const values = Object.values(byColumn)
  if (values.length === 0) return { benef: null, byColumn, missing: true }

  const pool = (groupId != null && lookup.byGroup.get(groupId)) || lookup.all
  const test = (b: Row) => {
    const code = norm(benefCode(b))
    const nom = norm(b.personne?.nomComplet)
    const cin = norm(b.personne?.cin)
    const email = norm(b.personne?.email)
    const tel = norm(b.personne?.telephone)
    /* toutes les valeurs renseignées doivent correspondre à *un* champ */
    return values.every(
      (v) => {
        const n = norm(v)
        return (
          n === code ||
          v === benefCode(b) ||
          (!!nom && nom.includes(n)) ||
          (!!cin && cin === n) ||
          (!!email && email === n) ||
          (!!tel && tel === n)
        )
      },
    )
  }

  let benef =
    (groupId != null && pool.find(test)) ||
    lookup.all.find(test) ||
    pool.find(test) ||
    lookup.all.find(test) ||
    null
  if (!benef && groupId != null) {
    /* Recherche restreinte au nom (colonnes prioritaires : code, nom) */
    const names = cols
      .filter((c) => ["code", "nom"].includes(guessBenefField(c)))
      .map((c) => norm(byColumn[c]))
      .filter(Boolean)
    if (names.length) {
      benef =
        pool.find((b) =>
          names.some(
            (n) =>
              n === norm(benefCode(b)) ||
              norm(b.personne?.nomComplet).includes(n),
          ),
        ) ?? null
    }
  }
  return { benef, byColumn, missing: !benef }
}

/* ─────────────── Attributs (valeurs / titres / séries) ─────────────── */

export interface AttrTarget {
  aid: number
  header: string
  kind: "VALEUR" | "TITRE" | "SERIE"
  /** niveau de zone visé pour un TITRE de portée LOCALISATION */
  levelId?: number
}

export interface AttrOption {
  aid: number
  name: string
  type: string
  portee: string
  requis: boolean
  kind: "VALEUR" | "TITRE" | "SERIE"
  /** option déjà saisie pour cet attribut (pré-remplissage du filtre) */
  existing: string[]
}

/** Niveaux d'une entité de la hiérarchie. */
export function levelsOfLocRow(loc: Row | null | undefined, find: ResolutionContext["find"]): LevelInfo[] {
  if (!loc) return []
  const niv = loc.niveau
  return niv
    ? [
      {
        id: rowId(niv, "idNiveau"),
        name: String(niv.nomNiveau ?? ""),
        ordre: Number(niv.ordre ?? 99),
      },
    ]
    : []
}

/** Nombre de niveaux max d'un groupement (pour cibler un titre de zone). */
export function chainLevels(loc: Row | null | undefined, find: ResolutionContext["find"]): number {
  return chainOf(loc, find).length
}

/** Options à proposer pour les attributs d'une portée. */
export function attributeOptions(
  attrs: Row[],
  portee: string,
  data: Data,
): AttrOption[] {
  return attrs
    .filter((a) => String(a.portee ?? "BENEFICIAIRE") === portee)
    .map((a) => {
      const aid = rowId(a, "idAttribut")
      const k = kindOf(a, data.valeurs.filter((v) => attrIdOf(v) === aid))
      const existing = Array.from(
        new Set(
          data.valeurs
            .filter((v) => attrIdOf(v) === aid)
            .map((v) => String(v.valeur ?? "").trim()),
        ),
      )
        .filter(Boolean)
        .slice(0, 60)
      return {
        aid,
        name: String(a.nomAttribut ?? display(a)),
        type: String(a.typeDonnee ?? "String"),
        portee: String(a.portee ?? "BENEFICIAIRE"),
        requis: a.requis === true,
        kind: k,
        existing,
      }
    })
}

/* ─────────────── Option « à vérifier » ─────────────── */

/** Cherche dans Excel une colonne pour une option existante (ex. série « A »). */
export function columnsForOption(
  headers: string[],
  option: string,
  selected: string[],
): number {
  const n = norm(option)
  return headers.filter((h) => !selected.includes(h) && norm(h).includes(n)).length
}

/** Option pré-remplie d'une colonne : « Période » → « camp 1 » si l'en-tête contient « camp 1 ». */
export function columnOptionMatch(
  headers: string[],
  matched: Record<string, string>,
  selected: string[],
): Record<string, string> {
  const out: Record<string, string> = {}
  Object.entries(matched).forEach(([h, opt]) => {
    if (selected.includes(h) || !h || !opt) return
    const n = norm(opt)
    if (!n) return
    const hit = headers.find((x) => !selected.includes(x) && norm(x).includes(n))
    if (hit) out[hit] = opt
  })
  return out
}

export { benefIdOf, attrIdOf, kindOf }
