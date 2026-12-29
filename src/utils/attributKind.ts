import { rowId } from "../config/resources"
import { idOf } from "./relations"
import type { Row } from "../services/referenceService"

export type Kind = "TITRE" | "SERIE" | "VALEUR"

const NUM = /^(number|integer|decimal|double|entier|nombre)$/i

/** Explicit exclusion patterns — these are NEVER series, always VALEUR */
const VALEUR_PATTERNS = [
  /date/i, // Date de Distribution, Date de Saisie…
  /q?a?unt/i, // Quantité, Qauntité (any spelling)
  /nombre/i, // Nombre
  /montant/i, // Montant
  /prix/i, // Prix
  /^observation/i, // Observation
  /^commentaire/i, // Commentaire
  /^note/i, // Note
  /^remarque/i, // Remarque
  /^d[ée]tail/i, // Détail
  /^unit[ée]/i, // Unités
  /^num[ée]ro/i, // Numéro
  /^r[ée]f[ée]rence/i, // Référence
]

/** Explicit series patterns by name */
const SERIE_PATTERNS = [
  /^article/i, // Article
  /vari[ée]t[ée]/i, // Variété
  /^semence/i, // Semence
  /^intrant/i, // Intrant
  /^produit/i, // Produit
  /^type\s+de\s+semence/i,
]

/** Titre patterns by name */
const TITRE_PATTERNS = [
  /^p[ée]riode$/i,
  /^cat[ée]gorie/i,
  /^secteur/i,
  /^campagne/i,
  /^saison/i,
  /^ann[ée]e/i,
  /^type\s+d['']activit[ée]/i,
]

/** Id du bénéficiaire d'une valeur : objet, ou champ à plat. NaN si absent. */
export function benefIdOf(v: Row): number {
  const o = idOf(v.beneficiaire, "idBeneficiaire")
  if (o && !Number.isNaN(o)) return o
  const flat = Number(v.idBeneficiaire ?? v.beneficiaireId)
  return Number.isFinite(flat) && flat > 0 ? flat : NaN
}

export function attrIdOf(v: Row): number {
  const o = idOf(v.attribut, "idAttribut")
  if (o && !Number.isNaN(o)) return o
  const flat = Number(v.idAttribut ?? v.attributId)
  return Number.isFinite(flat) && flat > 0 ? flat : NaN
}

export function kindOf(a: Row, vals: Row[]): Kind {
  const t = String(a.typeDonnee ?? "")
    .trim()
    .toLowerCase()
  const nom = String(a.nomAttribut ?? "").toLowerCase()

  /* 1. Explicit typeDonnee markers */
  if (t === "titre") return "TITRE"
  if (t === "serie" || t === "série" || t === "choix") return "SERIE"

  /* 2. Explicit exclusions → VALEUR (checked BEFORE generic series logic) */
  if (VALEUR_PATTERNS.some((re) => re.test(nom))) return "VALEUR"

  /* 3. Explicit series by name */
  if (SERIE_PATTERNS.some((re) => re.test(nom))) {
    const withBenef = vals.filter((v) => !Number.isNaN(benefIdOf(v)))
    const distinct = new Set(
      withBenef.map((v) => String(v.valeur ?? "").trim()).filter(Boolean),
    )
    return distinct.size >= 2 && distinct.size <= 20 ? "SERIE" : "VALEUR"
  }

  /* 4. Explicit titre by name */
  if (TITRE_PATTERNS.some((re) => re.test(nom))) return "TITRE"

  /* 5. No values yet → VALEUR (à saisir) */
  if (vals.length === 0) return "VALEUR"

  const withBenef = vals.filter((v) => !Number.isNaN(benefIdOf(v)))

  /* 6. All values have no beneficiary → TITRE (valeurs communes) */
  if (withBenef.length === 0) return "TITRE"

  /* 7. Single distinct value shared by multiple → TITRE */
  const distinct = new Set(
    withBenef.map((v) => String(v.valeur ?? "").trim()).filter(Boolean),
  )
  if (distinct.size === 1 && withBenef.length > 1) return "TITRE"

  /* 8. Numeric type → VALEUR */
  if (NUM.test(t)) return "VALEUR"

  /* 9. Generic series: 2-20 distinct short values, low cardinality per beneficiary */
  if (distinct.size >= 2 && distinct.size <= 20) {
    const allShort = Array.from(distinct).every((v) => v.length <= 30)
    if (allShort && distinct.size <= withBenef.length / 2) return "SERIE"
  }

  /* 10. Default → VALEUR */
  return "VALEUR"
}

/** Classe tous les attributs en un seul passage. */
export function classify(attrs: Row[], valeurs: Row[]) {
  const byAttr = new Map<number, Row[]>()
  valeurs.forEach((v) => {
    const id = attrIdOf(v)
    if (!Number.isNaN(id)) {
      const l = byAttr.get(id)
      if (l) l.push(v)
      else byAttr.set(id, [v])
    }
  })
  const out = {
    titres: [] as Row[],
    series: [] as Row[],
    valeurs: [] as Row[],
    byAttr,
  }
  attrs.forEach((a) => {
    const k = kindOf(a, byAttr.get(rowId(a, "idAttribut")) ?? [])
    ;(k === "TITRE"
      ? out.titres
      : k === "SERIE"
        ? out.series
        : out.valeurs
    ).push(a)
  })
  return out
}
