import { describe, expect, it } from "vitest"
import type { Row } from "../services/referenceService"
import type { Finder } from "./relations"
import {
  chainOf,
  flatId,
  levelsOf,
  nivIdOfLoc,
  zonesOfGroupement,
} from "./zones"

describe("zones — levelsOf", () => {
  it("trie par ordre et complète les valeurs par défaut", () => {
    expect(
      levelsOf([
        { idNiveau: 2, ordre: 2 },
        { idNiveau: 1, nomNiveau: "Région", ordre: 1 },
      ]),
    ).toEqual([
      { id: 1, name: "Région", ordre: 1 },
      { id: 2, name: "Niveau", ordre: 2 },
    ])
    expect(levelsOf([{ idNiveau: 3 }])).toEqual([
      { id: 3, name: "Niveau", ordre: 99 },
    ])
  })
})

describe("zones — flatId / nivIdOfLoc", () => {
  it("préfère l'identifiant imbriqué puis retombe sur l'id plat", () => {
    expect(flatId({ idNiveau: 5 }, "idNiveau")).toBe(5)
    expect(flatId(null, "idNiveau", "7")).toBe(7)
    expect(Number.isNaN(flatId(null, "idNiveau", null))).toBe(true)
  })

  it("nivIdOfLoc lit le niveau d'une localisation", () => {
    expect(nivIdOfLoc({ niveau: { idNiveau: 4 } })).toBe(4)
    expect(nivIdOfLoc({ idNiveau: 6 })).toBe(6)
  })
})

describe("zones — chaîne territoriale", () => {
  const locs: Row[] = [
    { idLocalisation: 1, nomLocalisation: "Région A", niveau: { idNiveau: 1 } },
    {
      idLocalisation: 2,
      nomLocalisation: "District A",
      niveau: { idNiveau: 2 },
      localisationParent: { idLocalisation: 1 },
    },
    {
      idLocalisation: 3,
      nomLocalisation: "Commune A",
      niveau: { idNiveau: 3 },
      localisationParent: { idLocalisation: 2 },
    },
  ]
  const find: Finder = (type, id) =>
    type === "localisations"
      ? locs.find((l) => l.idLocalisation === id)
      : undefined

  it("chainOf remonte de la zone la plus haute à la plus basse", () => {
    const chain = chainOf({ idLocalisation: 3 }, find)
    expect(chain.map((l) => l.nomLocalisation)).toEqual([
      "Région A",
      "District A",
      "Commune A",
    ])
  })

  it("chainOf retourne une chaîne vide sans localisation", () => {
    expect(chainOf(null, find)).toEqual([])
    expect(chainOf(undefined, find)).toEqual([])
  })

  it("chainOf ne boucle pas sur un parent cyclique", () => {
    const selfParent: Row = {
      idLocalisation: 3,
      localisationParent: { idLocalisation: 3 },
    }
    expect(
      chainOf(selfParent, (t, id) =>
        t === "localisations" && id === 3 ? selfParent : find(t, id),
      ),
    ).toHaveLength(1)
  })

  it("zonesOfGroupement associe chaque niveau au nom de sa zone", () => {
    expect(
      zonesOfGroupement({ localisation: { idLocalisation: 3 } }, find),
    ).toEqual({ 1: "Région A", 2: "District A", 3: "Commune A" })
    expect(zonesOfGroupement(undefined, find)).toEqual({})
  })
})
