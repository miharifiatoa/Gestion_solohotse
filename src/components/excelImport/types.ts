import { useEntityStore } from "../../context/EntityStore"
import type { ExcelWorkbook } from "../../services/excelService"
import type { Ctx, InlineName, Src } from "../../utils/excelImport"

export type Store = ReturnType<typeof useEntityStore>

export interface Log {
  label: string
  created: number
  existing: number
  skipped?: number
  errors: string[]
}
export type GoalTarget = "beneficiaires" | "valeurs" | "mixte"

export interface ImportGoal {
  target: GoalTarget
  rootProgramme?: string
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

