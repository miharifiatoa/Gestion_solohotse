import type { Api, Row } from "../services/referenceService"
import { endpoints } from "../services/referenceService"

export type FieldType = "text" | "number" | "date" | "datetime-local" | "textarea" | "select" | "email" | "tel" | "checkbox"
export interface FieldDef {
  key: string
  label: string
  type?: FieldType
  required?: boolean
  options?: string[]
  suggestions?: string[]
  placeholder?: string
  asString?: boolean
}

export interface ColumnDef {
  header: string
  value: (r: Row) => string
  // si présent, la colonne devient un badge cliquable
  to?: string
  getId?: (r: Row) => number | null
}

export interface ResourceDef {
  key: string
  label: string
  singular: string
  idKey: string
  api: Api
  fields: FieldDef[]
  columns: ColumnDef[]
  parent?: { of: string; field: string; label: string; required: boolean }
  multi?: { field: string; of: string; label: string; required: boolean }
  parentLabel?: (parent: Row) => string
  adaptField?: { key: string; resolve: (parent?: Row) => Partial<FieldDef> }
  validate?: (body: Row, parent?: Row) => string | null
}

// --- Utils ---
export function rowId(r: Row, idKey?: string): number {
  if (idKey && r[idKey] != null) return Number(r[idKey])
  const k = Object.keys(r).find(
    (k) => /^id[A-Z]/.test(k) && typeof r[k] === "number",
  )
  return k ? Number(r[k]) : NaN
}
export function display(o?: Row | null): string {
  if (!o) return "—"
  const k = Object.keys(o).find(
    (k) => typeof o[k] === "string" && !/^id/i.test(k),
  )
  return k ? String(o[k]) : `#${rowId(o)}`
}
export const listOf = (r: Row, key: string): Row[] =>
  Array.isArray(r[key])
    ? r[key].filter((x: unknown) => x && typeof x === "object")
    : []

export const txt = (key: string) => (r: Row) =>
  r[key] == null || r[key] === "" ? "—" : String(r[key])
export const rel = (parentField: string, childDisplay: string) => (r: Row) => {
  const obj = r[parentField] as Row | undefined
  if (!obj) return "—"
  return String(obj[childDisplay] ?? display(obj))
}

export function fmtDateTime(v: unknown): string {
  if (!v) return "—"
  const d = new Date(String(v))
  return isNaN(d.getTime())
    ? String(v)
    : d.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })
}

// --- EAV Types ---
export const ATTRIBUT_TYPES = [
  "String",
  "Number",
  "Integer",
  "Double",
  "Boolean",
  "Date",
  "DateTime",
  "Choix",
  "Texte",
  "Titre",
  "Requis",
]
const isNumberType = (t?: string) =>
  ["number", "integer", "double", "decimal"].includes((t ?? "").toLowerCase())
export function valueField(type?: string): Partial<FieldDef> {
  if (isNumberType(type))
    return { type: "number", asString: true, placeholder: "Nombre" }
  const t = (type ?? "").toLowerCase()
  switch (t) {
    case "date":
      return { type: "date", asString: true }
    case "datetime":
      return { type: "datetime-local", asString: true }
    case "boolean":
      return { type: "select", options: ["true", "false"] }
    case "choix":
      return { type: "select", options: [] }
    default:
      return { type: "text" }
  }
}
export function validateValue(
  type: string | undefined,
  raw: string,
): string | null {
  const v = raw.trim()
  if (!v) return "Valeur obligatoire"
  const t = (type ?? "").toLowerCase()
  if (isNumberType(type))
    return Number.isFinite(Number(v.replace(",", ".")))
      ? null
      : "Doit être un nombre."
  switch (t) {
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v).getTime())
        ? null
        : "Date invalide AAAA-MM-JJ."
    case "datetime":
      return !isNaN(new Date(v).getTime()) ? null : "Date/heure invalide."
    case "boolean":
      return ["true", "false"].includes(v.toLowerCase())
        ? null
        : "true ou false."
    case "choix":
      return null // options validated separately
    default:
      return null
  }
}

export function getPath(o: Row, path: string): any {
  return path
    .split(".")
    .reduce((acc: any, k) => (acc == null ? undefined : acc[k]), o)
}

export function setPath(o: Row, path: string, value: any): void {
  const keys = path.split(".")
  let cur: Row = o
  keys.slice(0, -1).forEach((k) => {
    cur[k] = cur[k] ?? {}
    cur = cur[k]
  })
  cur[keys[keys.length - 1]] = value
}

// Fusion sur un niveau : conserve idPersonne lors d'une modification
export function mergeBody(row: Row, body: Row): Row {
  const out: Row = { ...row }
  for (const [k, v] of Object.entries(body)) {
    out[k] =
      v && typeof v === "object" && !Array.isArray(v)
        ? { ...(row[k] ?? {}), ...v }
        : v
  }
  return out
}

// --- DEFS PRO AVEC NAVIGATION ---
export const DEFS: Record<string, ResourceDef> = {
  programmes: {
    key: "programmes",
    label: "Programmes",
    singular: "programme",
    idKey: "idProgramme",
    api: endpoints.programmes,
    fields: [
      { key: "nomProgramme", label: "Nom du programme", required: true },
      { key: "description", label: "Description", type: "textarea" },
      { key: "collaborateur", label: "Collaborateur" },
      {
        key: "dateDebut",
        label: "Date de début",
        type: "date",
        required: true,
      },
      { key: "duree", label: "Durée (ex: 12 mois)" },
    ],
    columns: [
      { header: "Programme", value: txt("nomProgramme") },
      { header: "Collaborateur", value: txt("collaborateur") },
      { header: "Début", value: txt("dateDebut") },
      {
        header: "Activités",
        value: (r) => `${listOf(r, "activites").length} activité(s)`,
        to: "activites",
        getId: (r) => rowId(r, "idProgramme"),
      },
    ],
  },
  activites: {
    key: "activites",
    label: "Activités",
    singular: "activité",
    idKey: "idActivite",
    api: endpoints.activites,
    fields: [
      { key: "nomActivite", label: "Nom de l'activité", required: true },
      {
        key: "typeActivite",
        label: "Type",
        suggestions: [
          "Ciblage",
          "Distribution",
          "Formation",
          "Sensibilisation",
          "Mission de suivi",
        ],
      },
      { key: "objectifActivite", label: "Objectif", type: "textarea" },
    ],
    columns: [
      { header: "Activité", value: txt("nomActivite") },
      { header: "Type", value: txt("typeActivite") },
      {
        header: "Programme",
        value: rel("programme", "nomProgramme"),
        to: "programmes",
        getId: (r) => rowId(r.programme ?? {}, "idProgramme"),
      },
      {
        header: "Groupements",
        value: (r) => `${listOf(r, "groupements").length} groupement(s)`,
        to: "groupements",
        getId: (r) => null,
      },
      {
        header: "Attributs",
        value: (r) => `${listOf(r, "attributDefinitions").length} attribut(s)`,
        to: "attributs",
        getId: (r) => rowId(r, "idActivite"),
      },
    ],
    parent: {
      of: "programmes",
      field: "programme",
      label: "Programme",
      required: true,
    },
    multi: {
      field: "groupements",
      of: "groupements",
      label: "Groupements",
      required: true,
    },
  },
  attributs: {
    key: "attributs",
    label: "Attributs",
    singular: "attribut",
    idKey: "idAttribut",
    api: endpoints.attributs,
    fields: [
      { key: "nomAttribut", label: "Nom de l'attribut", required: true },
      {
        key: "typeDonnee",
        label: "Type de donnée",
        type: "select",
        options: ATTRIBUT_TYPES,
        required: true,
      },
      {
        key: "portee",
        label: "Portée",
        type: "select",
        options: ["ACTIVITE", "LOCALISATION", "GROUPEMENT", "BENEFICIAIRE"],
        required: true,
      },
      { key: "requis", label: "Requis", type: "checkbox" },
    ],
    columns: [
      { header: "Attribut", value: txt("nomAttribut") },
      { header: "Type", value: txt("typeDonnee") },
      { header: "Portée", value: txt("portee") },
      { header: "Requis", value: txt("requis") },
      {
        header: "Activité",
        value: rel("activite", "nomActivite"),
        to: "activites",
        getId: (r) => rowId(r.activite ?? {}, "idActivite"),
      },
      {
        header: "Programme",
        value: (r) => r.activite?.programme?.nomProgramme ?? "—",
        to: "programmes",
        getId: (r) => rowId(r.activite?.programme ?? {}, "idProgramme"),
      },
      {
        header: "Valeurs",
        value: (r) => `${listOf(r, "valeurs").length} valeur(s)`,
        to: "valeurs",
        getId: (r) => rowId(r, "idAttribut"),
      },
    ],
    parent: {
      of: "activites",
      field: "activite",
      label: "Activité",
      required: true,
    },
    parentLabel: (a) =>
      a.programme?.nomProgramme
        ? `${a.nomActivite ?? display(a)} — ${a.programme.nomProgramme}`
        : String(a.nomActivite ?? display(a)),
  },
  valeurs: {
    key: "valeurs",
    label: "Valeurs",
    singular: "valeur",
    idKey: "idValeur",
    api: endpoints.valeurs,
    fields: [
      { key: "valeur", label: "Valeur", required: true },
      {
        key: "groupement",
        label: "Groupement (optionnel)",
        type: "select",
        options: [],
      },
      {
        key: "localisation",
        label: "Localisation (optionnel)",
        type: "select",
        options: [],
      },
    ],
    adaptField: {
      key: "valeur",
      resolve: (attribut) => valueField(attribut?.typeDonnee),
    },
    validate: (body, attribut) =>
      validateValue(attribut?.typeDonnee, String(body.valeur ?? "")),
    columns: [
      { header: "Valeur", value: txt("valeur") },
      {
        header: "Attribut",
        value: (r) =>
          r.attribut
            ? `${r.attribut.nomAttribut} (${r.attribut.typeDonnee})`
            : "—",
        to: "attributs",
        getId: (r) => rowId(r.attribut ?? {}, "idAttribut"),
      },
      {
        header: "Activité",
        value: (r) =>
          r.attribut?.activite?.nomActivite ?? r.activite?.nomActivite ?? "—",
        to: "activites",
        getId: (r) =>
          rowId(r.attribut?.activite ?? r.activite ?? {}, "idActivite"),
      },
      {
        header: "Bénéficiaire",
        value: (r) =>
          r.beneficiaire
            ? `${r.beneficiaire.personne?.nomComplet ?? r.beneficiaire.codeIdentificationBeneficiaire}`
            : "Général",
        to: "beneficiaires",
        getId: (r) => rowId(r.beneficiaire ?? {}, "idBeneficiaire"),
      },
      {
        header: "Groupement",
        value: (r) => (r.groupement ? display(r.groupement) : "—"),
      },
      {
        header: "Localisation",
        value: (r) => (r.localisation ? display(r.localisation) : "—"),
      },
      { header: "Saisie", value: (r) => fmtDateTime(r.dateSaisie) },
    ],
    parent: {
      of: "attributs",
      field: "attribut",
      label: "Attribut",
      required: true,
    },
    parentLabel: (a) =>
      `${a.nomAttribut ?? display(a)} (${a.typeDonnee ?? "?"})${
        a.activite?.nomActivite ? ` — ${a.activite.nomActivite}` : ""
      }`,
  },
  niveaux: {
    key: "niveaux",
    label: "Niveaux",
    singular: "niveau",
    idKey: "idNiveau",
    api: endpoints.niveaux,
    fields: [
      {
        key: "nomNiveau",
        label: "Nom du niveau (région, district...)",
        required: true,
      },
      { key: "ordre", label: "Ordre", type: "number", required: true },
    ],
    columns: [
      { header: "Niveau", value: txt("nomNiveau") },
      { header: "Ordre", value: txt("ordre") },
      {
        header: "Parent",
        value: rel("niveauParent", "nomNiveau"),
        to: "niveaux",
        getId: (r) => rowId(r.niveauParent ?? {}, "idNiveau"),
      },
      {
        header: "Localisations",
        value: (r) => `${r._locCount ?? 0} loc.`,
        to: "localisations",
        getId: (r) => rowId(r, "idNiveau"),
      },
    ],
    parent: {
      of: "niveaux",
      field: "niveauParent",
      label: "Niveau parent",
      required: false,
    },
  },
  localisations: {
    key: "localisations",
    label: "Localisations",
    singular: "localisation",
    idKey: "idLocalisation",
    api: endpoints.localisations,
    fields: [
      {
        key: "nomLocalisation",
        label: "Nom de la localisation",
        required: true,
      },
    ],
    columns: [
      { header: "Localisation", value: txt("nomLocalisation") },
      {
        header: "Niveau",
        value: rel("niveau", "nomNiveau"),
        to: "niveaux",
        getId: (r) => rowId(r.niveau ?? {}, "idNiveau"),
      },
      {
        header: "Parent",
        value: (r) =>
          r.parent
            ? display(r.parent)
            : r.localisationParent
              ? display(r.localisationParent)
              : "—",
        to: "localisations",
        getId: (r) =>
          rowId(r.parent ?? r.localisationParent ?? {}, "idLocalisation"),
      },
      {
        header: "Groupements",
        value: (r) => `${listOf(r, "groupements").length} grp.`,
        to: "groupements",
        getId: (r) => rowId(r, "idLocalisation"),
      },
    ],
    parent: { of: "niveaux", field: "niveau", label: "Niveau", required: true },
  },
  groupements: {
    key: "groupements",
    label: "Groupements",
    singular: "groupement",
    idKey: "idGroupement",
    api: endpoints.groupements,
    fields: [
      { key: "nomGroupement", label: "Nom du groupement", required: true },
    ],
    columns: [
      { header: "Groupement", value: txt("nomGroupement") },
      {
        header: "Localisation",
        value: rel("localisation", "nomLocalisation"),
        to: "localisations",
        getId: (r) => rowId(r.localisation ?? {}, "idLocalisation"),
      },
      {
        header: "Niveau",
        value: (r) => r.localisation?.niveau?.nomNiveau ?? "—",
        to: "niveaux",
        getId: (r) => rowId(r.localisation?.niveau ?? {}, "idNiveau"),
      },
      {
        header: "Bénéficiaires",
        value: (r) => `${listOf(r, "beneficiaires").length} bén.`,
        to: "beneficiaires",
        getId: (r) => rowId(r, "idGroupement"),
      },
      {
        header: "Activités",
        value: (r) => `${listOf(r, "activites").length} act.`,
        to: "activites",
        getId: (r) => null,
      },
    ],
    parent: {
      of: "localisations",
      field: "localisation",
      label: "Localisation",
      required: true,
    },
  },
  personnes: {
    key: "personnes",
    label: "Personnes",
    singular: "personne",
    idKey: "idPersonne",
    api: endpoints.personnes,
    fields: [
      { key: "nomComplet", label: "Nom complet", required: true },
      { key: "cin", label: "CIN (unique)" },
      { key: "email", label: "Email (unique)" },
      { key: "telephone", label: "Téléphone" },
    ],
    columns: [
      { header: "Nom complet", value: txt("nomComplet") },
      { header: "CIN", value: txt("cin") },
      { header: "Email", value: txt("email") },
      { header: "Contact", value: txt("telephone") },
      {
        header: "Bénéficiaires",
        value: (r) => `${r._benefCount ?? 0} profil(s)`,
        to: "beneficiaires",
        getId: (r) => null,
      },
    ],
  },
  beneficiaires: {
    key: "beneficiaires",
    label: "Bénéficiaires",
    singular: "bénéficiaire",
    idKey: "idBeneficiaire",
    api: endpoints.beneficiaires,
    fields: [
      {
        key: "codeIdentificationBeneficiaire",
        label: "Code d'identification (unique)",
        required: true,
      },
      { key: "personne.nomComplet", label: "Nom complet", required: true },
      { key: "personne.cin", label: "CIN" },
      { key: "personne.telephone", label: "Téléphone", type: "tel" },
      { key: "personne.email", label: "E-mail", type: "email" },
    ],
    columns: [
      { header: "Code", value: txt("codeIdentificationBeneficiaire") },
      { header: "Personne", value: (r) => r.personne?.nomComplet ?? "—" },
      { header: "CIN", value: (r) => r.personne?.cin ?? "—" },
      { header: "Groupement", value: rel("groupement", "nomGroupement") },
    ],
    parent: {
      of: "groupements",
      field: "groupement",
      label: "Groupement",
      required: true,
    },
  },
}
