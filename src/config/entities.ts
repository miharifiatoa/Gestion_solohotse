export type EntityKey = "programmes" | "activites" | "attributs" | "valeurs" | "groupements" | "beneficiaires" | "personnes" | "localisations" | "niveaux"

export const ENTITY_KEYS: EntityKey[] = [
  "programmes",
  "activites",
  "attributs",
  "valeurs",
  "groupements",
  "beneficiaires",
  "personnes",
  "localisations",
  "niveaux",
]

export const ID_KEY: Record<EntityKey, string> = {
  programmes: "idProgramme",
  activites: "idActivite",
  attributs: "idAttribut",
  valeurs: "idValeur",
  groupements: "idGroupement",
  beneficiaires: "idBeneficiaire",
  personnes: "idPersonne",
  localisations: "idLocalisation",
  niveaux: "idNiveau",
}

export const ENTITY_LABEL: Record<EntityKey, string> = {
  programmes: "Programme",
  activites: "Activité",
  attributs: "Attribut",
  valeurs: "Valeur",
  groupements: "Groupement",
  beneficiaires: "Bénéficiaire",
  personnes: "Personne",
  localisations: "Localisation",
  niveaux: "Niveau",
}

// Onglets de « Gestion des données » : attribut, valeur et personne s'ouvrent depuis les modales
export const MANAGE_KEYS: EntityKey[] = [
  "programmes",
  "activites",
  "groupements",
  "beneficiaires",
  "localisations",
  "niveaux",
]
