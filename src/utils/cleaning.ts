export type Kind = "vide" | "cin" | "code" | "nom" | "tel" | "email" | "date" | "nombre" | "texte"

const CIN_RE = /(?<!\d)(\d{12})(?!\d)/
const LETTER = /[A-Za-zÀ-ÿ]/

const strip = (s: unknown) =>
  String(s ?? "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim()
export const onlyDigits = (s: string) => s.replace(/\D/g, "")
/** Comparaison tolérante : sans accents, casse, tirets, points. */
export const normZ = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

/** CIN : 12 chiffres (séparés ou non), ou 12 chiffres précédés d'un numéro d'ordre. */
export function extractCin(raw: unknown): string {
  const s = strip(raw)
  if (!s) return ""
  if (/^[\d\s.\-/]+$/.test(s) && onlyDigits(s).length === 12)
    return onlyDigits(s)
  return s.match(CIN_RE)?.[1] ?? ""
}

export function kindOf(raw: unknown): Kind {
  const s = strip(raw)
  if (!s) return "vide"
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) return "email"
  const d = onlyDigits(s)
  if (/^[\d\s.+\-/]+$/.test(s) && /^(?:261|0)3\d{8}$/.test(d)) return "tel"
  if (extractCin(s) && !LETTER.test(s.replace(CIN_RE, ""))) return "cin"
  if (
    /^\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}$/.test(s) ||
    /^\d{4}-\d{2}-\d{2}/.test(s)
  )
    return "date"
  if (/^-?\d+(?:[.,]\d+)?$/.test(s.replace(/\s/g, ""))) return "nombre"
  if (
    /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.\- ]*$/.test(s) &&
    (s.match(/[A-Za-zÀ-ÿ]/g)?.length ?? 0) >= 2
  )
    return "nom"
  if (/\d/.test(s) && (LETTER.test(s) || /[/_\-.]/.test(s))) return "code"
  return "texte"
}

/* ── Nettoyages ── */
export const cleanLabel = (s: unknown) => strip(s)
export const cleanCode = (s: unknown) => strip(s).replace(/\s+/g, "")
export function cleanName(s: unknown): string {
  return (
    strip(s)
      .replace(CIN_RE, "")
      .replace(/^\s*\d+\s*[.\-)]\s*/, "") // numéro d'ordre : « 12 - RAKOTO »
      .replace(/[\d_]+/g, " ") // chiffres parasites
      .replace(/\s*[,;:]+\s*$/g, "")
      .replace(/\s+/g, " ")
      .trim()
  )
}
export function cleanPhone(s: unknown): string {
  const d = onlyDigits(strip(s))
  if (!d) return ""
  return d.startsWith("261") ? `0${d.slice(3)}` : d
}
export function cleanEmail(s: unknown): string {
  const v = strip(s).toLowerCase()
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? v : ""
}

/** Valeur d'attribut selon son type (virgule décimale, dates jj/mm/aaaa → aaaa-mm-jj). */
export function cleanValue(raw: unknown, type: string): string {
  const s = strip(raw)
  if (!s) return ""
  if (/date/i.test(type)) {
    const m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/)
    if (m)
      return `${
        m[3].length === 2 ? `20${m[3]}` : m[3]
      }-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : s
  }
  if (/int|long|double|float|dec|num|nomb/i.test(type))
    return s.replace(/\s/g, "").replace(",", ".")
  return s
}

/** Code stable (même entrée → même code) pour pouvoir relancer l'import sans doublons. */
export function autoCode(nom: string, scope: string): string {
  const s = `${nom}|${scope}`.toLowerCase()
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const slug =
    nom
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z]/g, "")
      .toUpperCase()
      .slice(0, 4) || "BEN"
  return `AUTO-${slug}-${(h >>> 0).toString(36).toUpperCase()}`
}

/** Cellule d'identité : nom, CIN et code extraits d'une même valeur. */
export function splitIdentity(raw: unknown) {
  const s = strip(raw)
  const kind = kindOf(s)
  if (kind === "cin")
    return { nom: "", cin: extractCin(s), code: cleanCode(s), kind }
  if (kind === "code")
    return { nom: "", cin: extractCin(s), code: cleanCode(s), kind }
  if (kind === "nom") return { nom: cleanName(s), cin: "", code: "", kind }
  return { nom: "", cin: "", code: "", kind }
}

/* ── Analyse d'une colonne ── */
export interface ColStat {
  total: number
  filled: number
  counts: Record<Kind, number>
  distinct: number
  samples: string[]
  dominant: Kind
}
export function statOf(values: string[]): ColStat {
  const counts = {
    vide: 0,
    cin: 0,
    code: 0,
    nom: 0,
    tel: 0,
    email: 0,
    date: 0,
    nombre: 0,
    texte: 0,
  } as Record<Kind, number>
  const set = new Set<string>()
  const samples: string[] = []
  values.forEach((v) => {
    const k = kindOf(v)
    counts[k]++
    if (k !== "vide") {
      const s = strip(v)
      set.add(s)
      if (samples.length < 3 && !samples.includes(s)) samples.push(s)
    }
  })
  let dominant: Kind = "vide",
    best = 0
  ;(Object.keys(counts) as Kind[]).forEach((k) => {
    if (k !== "vide" && counts[k] > best) {
      best = counts[k]
      dominant = k
    }
  })
  return {
    total: values.length,
    filled: values.length - counts.vide,
    counts,
    distinct: set.size,
    samples,
    dominant,
  }
}

export function diagnose(
  role: "nom" | "cin" | "code" | "ident",
  st: ColStat,
  zoneNames: Set<string>,
): string[] {
  if (!st.filled) return ["Colonne vide sur les lignes lues."]
  const w: string[] = []
  const sh = (k: Kind) => Math.round((st.counts[k] / st.filled) * 100)
  if (role === "cin" && sh("cin") < 50)
    w.push(`${sh("cin")} % seulement ressemblent à un CIN (12 chiffres).`)
  if (role === "nom" && sh("nom") < 50)
    w.push(`${sh("nom")} % seulement ressemblent à un nom.`)
  if (role === "code" && sh("code") + sh("cin") < 50)
    w.push("Peu de valeurs ressemblent à un code d'identification.")
  if (st.filled > 10 && st.distinct / st.filled < 0.1)
    w.push(
      `${st.distinct} valeur(s) distincte(s) sur ${st.filled} : colonne de zone ou de catégorie ?`,
    )
  if (st.samples.some((s) => zoneNames.has(normZ(s))))
    w.push(
      "Des valeurs correspondent à des zones existantes : mauvaise colonne ?",
    )
  return w
}

/* ── Détection automatique des colonnes ── */
const HINT: Record<string, string[]> = {
  nom: ["nom", "name", "beneficiaire", "menage", "personne"],
  cin: ["cin", "cni", "carte"],
  code: ["code", "identifiant", "matricule"],
}
const hasHint = (h: string, k: string) =>
  HINT[k].some((x) => normZ(h).includes(x))

export function detectColumns(
  headers: string[],
  valuesOf: (h: string) => string[],
) {
  const stats = new Map(headers.map((h) => [h, statOf(valuesOf(h))] as const))
  const share = (h: string, k: Kind) => {
    const s = stats.get(h)!
    return s.filled ? s.counts[k] / s.filled : 0
  }
  const diversity = (h: string) => {
    const s = stats.get(h)!
    return s.filled ? s.distinct / s.filled : 0
  }
  const used = new Set<string>()
  const pick = (score: (h: string) => number) => {
    let best: string | undefined,
      bs = 0
    headers.forEach((h) => {
      if (used.has(h)) return
      const sc = score(h)
      if (sc > bs) {
        bs = sc
        best = h
      }
    })
    if (best) used.add(best)
    return best
  }
  // colonne mixte : plusieurs natures significatives (ex. « Nom/Code ménage »)
  const ident = pick((h) => {
    const mixed = [share(h, "nom"), share(h, "code"), share(h, "cin")].filter(
      (x) => x >= 0.1,
    ).length
    return mixed >= 2 && diversity(h) > 0.2
      ? 1 + (hasHint(h, "nom") || hasHint(h, "code") ? 1 : 0)
      : 0
  })
  const cin = pick((h) =>
    share(h, "cin") >= 0.6 ? share(h, "cin") + (hasHint(h, "cin") ? 1 : 0) : 0,
  )
  const nom = pick((h) =>
    share(h, "nom") >= 0.6 && diversity(h) > 0.3
      ? share(h, "nom") + (hasHint(h, "nom") ? 1 : 0)
      : 0,
  )
  const code = pick((h) =>
    share(h, "code") >= 0.5
      ? share(h, "code") + (hasHint(h, "code") ? 1 : 0)
      : 0,
  )
  const tel = pick((h) => (share(h, "tel") >= 0.5 ? 1 : 0))
  const email = pick((h) => (share(h, "email") >= 0.5 ? 1 : 0))
  return { ident, cin, nom, code, tel, email }
}

/** En-tête de colonne ↔ niveau (« Fokontany » = Quartier). */
const LEVEL_SYN: Record<string, string[]> = {
  quartier: ["fokontany", "quartier", "village"],
  commune: ["commune"],
  district: ["district"],
  region: ["region"],
  province: ["province"],
}
export function matchLevel(niveauName: string, header: string): boolean {
  const n = normZ(niveauName),
    h = normZ(header)
  return (LEVEL_SYN[n] ?? [n]).some((x) => h === x || h.startsWith(`${x} `))
}

/** Colonne d'en-tête égale (ou proche) au nom d'un attribut. */
export function matchHeader(
  name: string,
  headers: string[],
  taken: Set<string> = new Set(),
): string {
  const n = normZ(name)
  if (!n) return ""
  const free = headers.filter((h) => !taken.has(h))
  const ok = (x: string) => x.length >= 4 && n.length >= 4
  return (
    free.find((h) => normZ(h) === n) ??
    free.find((h) => {
      const x = normZ(h)
      return ok(x) && (x.startsWith(n) || n.startsWith(x))
    }) ??
    free.find((h) => {
      const x = normZ(h)
      return ok(x) && (x.includes(n) || n.includes(x))
    }) ??
    ""
  )
}

/** Type d'attribut déduit des données. */
export function inferType(values: string[], types: readonly string[]): string {
  const st = statOf(values)
  const find = (re: RegExp) => types.find((t) => re.test(t))
  if (st.filled && st.counts.nombre / st.filled >= 0.8) {
    const dec = values.some((v) => /[.,]\d/.test(v))
    return (
      (dec ? find(/dec|doub|float|num/i) : find(/int|long|num/i)) ??
      find(/dec|doub|float|num|int/i) ??
      "String"
    )
  }
  if (st.filled && st.counts.date / st.filled >= 0.8)
    return find(/date/i) ?? "String"
  return find(/^string$/i) ?? types[0] ?? "String"
}
