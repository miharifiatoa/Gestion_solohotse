import { describe, expect, it } from "vitest"
import type { Media } from "../services/referenceService"
import { toPhoto } from "./useStorefront"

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

// Depuis le lot 5, `toPhoto` est l'unique conversion Media → Photo :
// le catalogue y passe ses infos (catégorie/mots-clés) via `extra`.
// Les anciens écarts volontaires (photographerId constant, devise
// absente côté catalogue) sont abandonnés : aucun écran ne lisait
// ces champs sur le Photo du catalogue.
describe("toPhoto — conversion unique Media → Photo", () => {
  it("convertit avec auteur, prix web affiché, devise du média et extras", () => {
    const photo = toPhoto(
      makeMedia({
        titre: "Vélo",
        nomAuteur: "Naina",
        prix: 20,
        prixWebAffiche: 15,
        devise: "EUR",
        description: "Un vélo",
        liens: [{ role: "Bénéficiaire" }],
      }),
      "https://cdn.example.test/velo.jpg",
      { category: "Mobilité", keywords: ["vélo", "route"] },
    )
    expect(photo).toMatchObject({
      id: "42",
      title: "Vélo",
      photographer: "Naina",
      photographerId: "Naina",
      price: 15,
      devise: "EUR",
      category: "Mobilité",
      keywords: ["vélo", "route"],
      unsplashId: "https://cdn.example.test/velo.jpg",
      description: "Un vélo",
      status: "approved",
      uploadedAt: "2024-01-15T10:00:00Z",
    })
  })

  it("applique les valeurs par défaut sans extras ni auteur", () => {
    const photo = toPhoto(makeMedia(), "src.jpg")
    expect(photo.title).toBe("Media #42")
    expect(photo.photographer).toBe("SOLOHOTSE")
    expect(photo.photographerId).toBe("solohotse")
    expect(photo.devise).toBe("USD")
    expect(photo.price).toBe(0)
    expect(photo.category).toBe("—")
    expect(photo.keywords).toEqual([])
    expect(photo.description).toBe("")
  })

  it("prend le rôle du premier lien comme catégorie à défaut d'extra", () => {
    const photo = toPhoto(makeMedia({ liens: [{ role: "Zone" }] }), "src.jpg")
    expect(photo.category).toBe("Zone")
  })

  it("extra category null retombe sur le rôle du lien (cas info du catalogue)", () => {
    const photo = toPhoto(makeMedia({ liens: [{ role: "Zone" }] }), "src.jpg", {
      category: null,
      keywords: ["x"],
    })
    expect(photo.category).toBe("Zone")
    expect(photo.keywords).toEqual(["x"])
  })

  it("retombe sur prix quand prixWebAffiche est absent", () => {
    const photo = toPhoto(makeMedia({ prix: 20 }), "src.jpg")
    expect(photo.price).toBe(20)
  })
})
