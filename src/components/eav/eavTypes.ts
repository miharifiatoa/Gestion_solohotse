import type { Row } from "../../services/referenceService"
import type { EntityKey } from "../../config/entities"

export const ATTRIBUT_TYPES = [
  "String",
  "Number",
  "Integer",
  "Boolean",
  "Date",
  "DateTime",
  "Choix",
  "Texte",
  "Titre",
  "Serie",
] as const

export type TypeDonnee = (typeof ATTRIBUT_TYPES)[number]

export type Portee = "BENEFICIAIRE" | "GROUPEMENT" | "LOCALISATION" | "ACTIVITE"

export interface Attribut extends Row {
  idAttribut?: number
  nomAttribut?: string
  typeDonnee?: TypeDonnee | string
  portee?: Portee | string
  requis?: boolean
  typeTitre?: string
  titreDate?: string
  format?: string
  options?: string
  valeurMin?: number | string | null
  valeurMax?: number | string | null
}

export interface Valeur extends Row {
  idValeur?: number
  valeur?: unknown
  description?: string
  dateSaisie?: string
}

export type Props = {
  activite: Row
  canEdit: boolean
  onChange: () => void | Promise<void>
  onOpen?: (type: EntityKey, id: number) => void
  only?: number
}

export type SortKey = "name" | "group" | `a:${number}` | `s:${number}` | `z:${number}`

export interface Line {
  b: Row
  bid: number
  name: string
  code: string
  group: string
  zones: Record<number, string>
}

export interface CellEdit {
  aid: number
  bid: number
  vid?: number
  type?: string
  text: string
}

export const thStyle = {
  background: "var(--secondary)",
  borderBottom: "1px solid var(--border)",
}

export const tdStyle = { borderBottom: "1px solid var(--border)" }

export async function chunked<T>(
  items: T[],
  n: number,
  fn: (x: T) => Promise<unknown>,
) {
  for (let i = 0; i < items.length; i += n)
    await Promise.all(items.slice(i, i + n).map(fn))
}

export function requireUpdate(
  api: { update?: (id: number, body: Record<string, unknown>) => Promise<unknown> },
  label: string,
): (id: number, body: Record<string, unknown>) => Promise<unknown> {
  if (!api.update) throw new Error(`Mise à jour non disponible (${label}).`)
  return api.update.bind(api)
}

export function requireRemove(
  api: { remove?: (id: number) => Promise<unknown> },
  label: string,
): (id: number) => Promise<unknown> {
  if (!api.remove) throw new Error(`Suppression non disponible (${label}).`)
  return api.remove.bind(api)
}
