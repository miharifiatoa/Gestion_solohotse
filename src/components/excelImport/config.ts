import { type EntityKey } from "../../config/entities"
import type { FieldSpec } from "../../utils/excelImport"

// ==================== TYPES & CONFIG ====================

export type TargetKey = "programmes" | "localisations" | "groupements" | "activites" | "beneficiaires"
export type CreatableKey = "programmes" | "localisations" | "groupements"

export interface TargetSpec {
  key: TargetKey
  label: string
  icon: string
  fields: FieldSpec[]
}
export const REF_KEYS: EntityKey[] = [
  "niveaux",
  "localisations",
  "groupements",
  "programmes",
  "activites",
]
export const REMOTE = new Set<EntityKey>([
  "programmes",
  "activites",
  "localisations",
  "groupements",
])
export const NEEDS_PARENT = new Set<EntityKey>(["localisations", "groupements"])
export const PARENT_HINT: Partial<Record<EntityKey, string>> = {
  localisations: "indiquez le niveau (valeur fixe ou colonne)",
  groupements: "renseignez sa localisation",
}

export const ICONS: Record<TargetKey, string> = {
  programmes: "folder",
  localisations: "globe",
  groupements: "users",
  activites: "log",
  beneficiaires: "users",
}

export const TARGETS: TargetSpec[] = [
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

