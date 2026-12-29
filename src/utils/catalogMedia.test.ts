import { afterEach, describe, expect, it, vi } from "vitest"
import type { Media } from "../services/referenceService"
import {
  catalogToPhoto,
  clampRatio,
  facet,
  formatDate,
  formatPrice,
  hasToken,
  isForSale,
  langLabel,
  metaRatio,
  readParam,
} from "./catalogMedia"

function makeMedia(overrides: Partial<Media> = {}): Media {
  return {
    idCategorie: 1,
    idNature: 2,
    idMedia: 42,
    typeMedia: "PHOTO",
    statut: "PRET",
    estPublic: true,
    contientPersonne: false,
    contientMineur: false,
    consentement: false,
    creeLe: "2024-01-15T10:00:00Z",
    fichiers: [],
    liens: [],
    ...overrides,
  }
}

describe("catalogMedia — contexte navigateur", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("hasToken lit le jeton en localStorage et tolère son absence", () => {
    expect(hasToken()).toBe(false) // environnement Node : pas de localStorage
    vi.stubGlobal("localStorage", { getItem: () => "jeton" })
    expect(hasToken()).toBe(true)
    vi.stubGlobal("localStorage", { getItem: () => null })
    expect(hasToken()).toBe(false)
  })

  it("readParam lit window.location.search avec valeur par défaut", () => {
    vi.stubGlobal("window", { location: { search: "?q=velo&page=2" } })
    expect(readParam("q", "")).toBe("velo")
    expect(readParam("page", "1")).toBe("2")
    expect(readParam("absent", "defaut")).toBe("defaut")
  })
})

describe("catalogMedia — prix et dates", () => {
  it("isForSale suit la priorité prixWeb > prix > prixBase", () => {
    expect(isForSale(makeMedia({ prixWebAffiche: 100 }))).toBe(true)
    expect(isForSale(makeMedia({ prix: 50 }))).toBe(true)
    expect(isForSale(makeMedia({ prixBaseAffiche: 30 }))).toBe(true)
    expect(isForSale(makeMedia({ prix: null }))).toBe(false)
    expect(isForSale(makeMedia())).toBe(false)
  })

  it("formatPrice affiche un tiret sans prix, sinon le montant formaté", () => {
    expect(formatPrice(makeMedia())).toBe("—")
    expect(formatPrice(makeMedia({ prixWebAffiche: 10, devise: "EUR" }))).toContain(
      "€",
    )
  })

  it("formatDate formate en français et laisse l'illisible tronqué", () => {
    expect(formatDate()).toBe("")
    expect(formatDate(null)).toBe("")
    expect(formatDate("2024-01-15")).toContain("2024")
    expect(formatDate("n/a")).toBe("n/a")
    expect(formatDate("2024-01-15T10:00:00Z")).toContain("15")
  })

  it("langLabel nomme les langues en français, sinon rend le code", () => {
    expect(langLabel("fr")).toContain("fran")
    expect(langLabel("123")).toBe("123")
  })
})

describe("catalogMedia — metaRatio / clampRatio", () => {
  it("privilégie APERCU, puis MINIATURE, WEB, ORIGINAL", () => {
    const m = makeMedia({
      fichiers: [
        { variante: "WEB", largeur: 100, hauteur: 100 },
        { variante: "APERCU", largeur: 200, hauteur: 100 },
      ] as Media["fichiers"],
    })
    expect(metaRatio(m)).toBe(2)
  })

  it("ignore les variantes sans dimensions exploitables", () => {
    const m = makeMedia({
      fichiers: [
        { variante: "APERCU", largeur: 0, hauteur: 100 },
        { variante: "MINIATURE", largeur: 100, hauteur: 100 },
      ] as Media["fichiers"],
    })
    expect(metaRatio(m)).toBe(1)
  })

  it("retombe sur les dimensions directes puis les metadonnees", () => {
    expect(metaRatio(makeMedia({ largeur: 300, hauteur: 100 }))).toBe(3)
    const avecMetadonnees = {
      ...makeMedia(),
      metadonnees: { largeur: 100, hauteur: 50 },
    } as unknown as Media
    expect(metaRatio(avecMetadonnees)).toBe(2)
    expect(metaRatio(makeMedia())).toBeNull()
  })

  it("clampRatio borne le ratio aux limites de la mosaïque", () => {
    expect(clampRatio(0.1)).toBe(0.5)
    expect(clampRatio(5)).toBe(2)
    expect(clampRatio(1.2)).toBe(1.2)
  })
})

describe("catalogMedia — catalogToPhoto", () => {
  it("mappe Media vers Photo avec les repli historiques du catalogue", () => {
    const photo = catalogToPhoto(
      makeMedia({
        titre: "Vélo",
        nomAuteur: "Naina",
        prix: 20,
        prixWebAffiche: 15,
        description: "Un vélo",
        liens: [{ role: "Bénéficiaire" }],
      }),
      "https://cdn.example.test/velo.jpg",
      { cat: "Mobilité", nat: null, lang: null, tags: ["vélo", "route"] },
    )
    expect(photo).toMatchObject({
      id: "42",
      title: "Vélo",
      photographer: "Naina",
      photographerId: "solohotse",
      price: 15,
      category: "Mobilité",
      keywords: ["vélo", "route"],
      unsplashId: "https://cdn.example.test/velo.jpg",
      description: "Un vélo",
      status: "approved",
      uploadedAt: "2024-01-15T10:00:00Z",
    })
    expect(photo.devise).toBeUndefined()
  })

  it("applique les valeurs par défaut sans infos ni auteur", () => {
    const photo = catalogToPhoto(makeMedia(), "src.jpg")
    expect(photo.title).toBe("Media #42")
    expect(photo.photographer).toBe("SOLOHOTSE")
    expect(photo.price).toBe(0)
    expect(photo.category).toBe("—")
    expect(photo.keywords).toEqual([])
    expect(photo.description).toBe("")
  })

  it("prend le rôle du premier lien comme catégorie à défaut d'info", () => {
    const photo = catalogToPhoto(
      makeMedia({ liens: [{ role: "Zone" }] }),
      "src.jpg",
    )
    expect(photo.category).toBe("Zone")
  })
})

describe("catalogMedia — facet", () => {
  it("compte les valeurs simples et tableaux, tri décroissant puis alphabétique", () => {
    const list = [
      makeMedia({ idMedia: 1, titre: "B" }),
      makeMedia({ idMedia: 2, titre: "A" }),
      makeMedia({ idMedia: 3, titre: "B" }),
      makeMedia({ idMedia: 4, titre: null }),
    ]
    expect(facet(list, (m) => m.titre)).toEqual([
      { value: "B", count: 2 },
      { value: "A", count: 1 },
    ])
    expect(
      facet(list, (m) => (m.idMedia % 2 ? ["x", "y"] : ["x"])),
    ).toEqual([
      { value: "x", count: 4 },
      { value: "y", count: 2 },
    ])
    expect(facet([], (m) => m.titre)).toEqual([])
  })
})
