import type { Page } from "../App"
import type { Media } from "../services/referenceService"

/* ═══════════════════════════ Placeholders navbar ═══════════════════════════ */

export const FILTER_PLACEHOLDERS: Partial<Record<Page, string>> = {
  catalog: "Rechercher une photo, un auteur, un mot-clé…",
  activities: "Rechercher un programme, une activité…",
  admin: "Rechercher dans l'administration…",
  profile: "Rechercher dans mes publications…",
  magazine: "Rechercher un magazine…",
}

export function filterPlaceholder(page: Page): string {
  return FILTER_PLACEHOLDERS[page] ?? "Rechercher…"
}

/* ═══════════════════════════ Utilitaires de recherche ═══════════════════════════ */

/** Normalise une chaîne pour la recherche (minuscules, accents retirés). */
export function norm(s: unknown): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

/** Vérifie si un média correspond à la recherche. */
export function matchesSearch(m: Media, q: string, extra?: string[]): boolean {
  const query = norm(q)
  if (!query) return true
  const hay = norm(
    [m.titre, m.description, m.nomAuteur, ...(extra ?? [])]
      .filter(Boolean)
      .join(" "),
  )
  return hay.includes(query)
}

/** Filtre une liste de médias selon un prédicat. */
export function filterMedia(
  list: Media[],
  pred: (m: Media) => boolean,
): Media[] {
  return list.filter(pred)
}

/** Facettes : valeurs distinctes + effectifs, triées par effectif décroissant. */
export function facet<T>(
  list: T[],
  get: (x: T) => string | null | undefined | (string | null | undefined)[],
): { value: string; count: number }[] {
  const map = new Map<string, number>()
  list.forEach((x) => {
    const v = get(x)
    ;(Array.isArray(v) ? v : [v]).forEach((s) => {
      if (s) map.set(s, (map.get(s) ?? 0) + 1)
    })
  })
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))
    .map(([value, count]) => ({ value, count }))
}

/* ═══════════════════════════ Tri ═══════════════════════════ */

export const SORTS = [
  { label: "Plus récents", value: "recent" },
  { label: "Plus anciens", value: "oldest" },
  { label: "Prix croissant", value: "price-asc" },
  { label: "Prix décroissant", value: "price-desc" },
  { label: "Titre A → Z", value: "title" },
] as const

export type SortValue = typeof SORTS[number]["value"]

export function sortMedia(list: Media[], sort: SortValue): Media[] {
  const out = [...list]
  switch (sort) {
    case "recent":
      out.sort((a, b) => (b.creeLe ?? "").localeCompare(a.creeLe ?? ""))
      break
    case "oldest":
      out.sort((a, b) => (a.creeLe ?? "").localeCompare(b.creeLe ?? ""))
      break
    case "price-asc":
      out.sort((a, b) => (a.prix ?? 0) - (b.prix ?? 0))
      break
    case "price-desc":
      out.sort((a, b) => (b.prix ?? 0) - (a.prix ?? 0))
      break
    case "title":
      out.sort((a, b) => (a.titre ?? "").localeCompare(b.titre ?? "", "fr"))
      break
  }
  return out
}

/* ═══════════════════════════ Sérialisation URL ═══════════════════════════ */

export interface UrlFilterState {
  q: string
  cat: string
  nat: string
  sort: SortValue
  fav: boolean
}

export function readUrlFilters(): UrlFilterState {
  try {
    const p = new URLSearchParams(window.location.search)
    const sort = p.get("sort") as SortValue | null
    return {
      q: p.get("q") ?? "",
      cat: p.get("cat") ?? "Tous",
      nat: p.get("nat") ?? "",
      sort: sort && SORTS.some((s) => s.value === sort) ? sort : "recent",
      fav: p.get("fav") === "1",
    }
  } catch {
    return { q: "", cat: "Tous", nat: "", sort: "recent", fav: false }
  }
}

export function writeUrlFilters(state: UrlFilterState): void {
  try {
    const url = new URL(window.location.href)
    const put = (k: string, v: string, d: string) =>
      v && v !== d ? url.searchParams.set(k, v) : url.searchParams.delete(k)
    put("q", state.q, "")
    put("cat", state.cat, "Tous")
    put("nat", state.nat, "")
    put("sort", state.sort, "recent")
    put("fav", state.fav ? "1" : "", "")
    window.history.replaceState(window.history.state, "", url.toString())
  } catch {
    /* noop */
  }
}

export function clearUrlFilters(): void {
  try {
    const url = new URL(window.location.href)
    ;["q", "cat", "nat", "sort", "fav"].forEach((k) =>
      url.searchParams.delete(k),
    )
    window.history.replaceState(window.history.state, "", url.toString())
  } catch {
    /* noop */
  }
}

/* ═══════════════════════════ Labels ═══════════════════════════ */

export function langLabel(l: string): string {
  try {
    return new Intl.DisplayNames(["fr"], { type: "language" }).of(l) ?? l
  } catch {
    return l
  }
}

export function formatDate(s?: string | null): string {
  if (!s) return ""
  const d = new Date(s)
  return Number.isNaN(d.getTime())
    ? s.slice(0, 10)
    : d.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
}
