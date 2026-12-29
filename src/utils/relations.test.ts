import { describe, expect, it } from "vitest"
import { ID_KEY } from "../config/entities"
import type { Row } from "../services/referenceService"
import {
  buildRelations,
  getLocDescendants,
  groupIdsOf,
  idOf,
  levelsOf,
  locParentField,
  parentLocId,
  parentNiveauId,
  type Data,
  type Finder,
} from "./relations"

const emptyData = (): Data => ({
  programmes: [],
  activites: [],
  attributs: [],
  valeurs: [],
  groupements: [],
  beneficiaires: [],
  personnes: [],
  localisations: [],
  niveaux: [],
})

describe("relations — extraction d'identifiants", () => {
  it("idOf lit un objet imbriqué, un nombre, ou NaN", () => {
    expect(idOf({ idProgramme: 5 }, "idProgramme")).toBe(5)
    expect(idOf(7, "idProgramme")).toBe(7)
    expect(Number.isNaN(idOf(null, "idProgramme"))).toBe(true)
    expect(Number.isNaN(idOf("5", "idProgramme"))).toBe(true)
    expect(Number.isNaN(idOf({}, "idProgramme"))).toBe(true)
  })

  it("parentNiveauId gère l'objet imbriqué et l'id plat", () => {
    expect(parentNiveauId({ niveauParent: { idNiveau: 3 } })).toBe(3)
    expect(parentNiveauId({ idNiveauParent: "4" })).toBe(4)
    expect(Number.isNaN(parentNiveauId({}))).toBe(true)
  })

  it("parentLocId cherche localisationParent puis parent", () => {
    expect(parentLocId({ localisationParent: { idLocalisation: 2 } })).toBe(2)
    expect(parentLocId({ parent: { idLocalisation: 9 } })).toBe(9)
  })

  it("locParentField détecte le champ réellement présent", () => {
    expect(locParentField([{ parent: {} }])).toBe("parent")
    expect(locParentField([{ localisationParent: {} }])).toBe(
      "localisationParent",
    )
    expect(locParentField([{}])).toBe("localisationParent")
  })

  it("groupIdsOf collecte les groupements d'une activité", () => {
    const ids = groupIdsOf({
      groupements: [{ idGroupement: 1 }, { idGroupement: 2 }],
    })
    expect(ids).toEqual(new Set([1, 2]))
    expect(groupIdsOf({})).toEqual(new Set())
  })
})

describe("relations — hiérarchies", () => {
  it("levelsOf trie les niveaux par ordre croissant", () => {
    expect(
      levelsOf([
        { idNiveau: 2, nomNiveau: "District", ordre: 2 },
        { idNiveau: 1, nomNiveau: "Région", ordre: 1 },
      ]),
    ).toEqual([
      { id: 1, name: "Région" },
      { id: 2, name: "District" },
    ])
  })

  it("getLocDescendants collecte toute la descendance d'une racine", () => {
    const localisations: Row[] = [
      { idLocalisation: 1 },
      { idLocalisation: 2, localisationParent: { idLocalisation: 1 } },
      { idLocalisation: 3, parent: { idLocalisation: 2 } },
      { idLocalisation: 4, localisationParent: { idLocalisation: 99 } },
    ]
    expect(getLocDescendants({ localisations }, [1])).toEqual(
      new Set([1, 2, 3]),
    )
    expect(getLocDescendants({ localisations }, [])).toEqual(new Set())
  })
})

describe("relations — buildRelations", () => {
  const data: Data = {
    ...emptyData(),
    programmes: [{ idProgramme: 10, nomProgramme: "Programme A" }],
    activites: [
      {
        idActivite: 20,
        programme: { idProgramme: 10 },
        groupements: [{ idGroupement: 30 }, { idGroupement: 31 }],
      },
    ],
    groupements: [{ idGroupement: 30 }, { idGroupement: 31 }],
    beneficiaires: [
      { idBeneficiaire: 40, groupement: { idGroupement: 30 } },
      { idBeneficiaire: 41, groupement: { idGroupement: 31 } },
    ],
    attributs: [{ idAttribut: 50, activite: { idActivite: 20 } }],
    valeurs: [
      {
        idValeur: 60,
        attribut: { idAttribut: 50 },
        beneficiaire: { idBeneficiaire: 40 },
      },
    ],
  }
  const find: Finder = (type, id) =>
    id == null
      ? undefined
      : data[type].find((r) => Number(r[ID_KEY[type]]) === id)
  const rel = buildRelations(data, find)
  const idsOf = (rows: Row[], key: string) => rows.map((r) => r[key])

  it("retrouve activités et groupements d'un programme", () => {
    expect(idsOf(rel.activitesOfProgramme(10), "idActivite")).toEqual([20])
    expect(idsOf(rel.groupementsOfProgramme(10), "idGroupement")).toEqual([
      30, 31,
    ])
  })

  it("retrouve les bénéficiaires d'une activité ou d'un groupement", () => {
    const activite = data.activites[0]
    expect(idsOf(rel.benefsOfActivite(activite), "idBeneficiaire")).toEqual([
      40, 41,
    ])
    expect(idsOf(rel.benefsOfGroupement(31), "idBeneficiaire")).toEqual([41])
    expect(rel.activitesOfGroupement(30)).toHaveLength(1)
  })

  it("retrouve attributs et valeurs, et le programme d'une activité", () => {
    expect(idsOf(rel.attributsOfActivite(20), "idAttribut")).toEqual([50])
    expect(idsOf(rel.valeursOfAttribut(50), "idValeur")).toEqual([60])
    expect(idsOf(rel.valeursOfBeneficiaire(40), "idValeur")).toEqual([60])
    expect(rel.programmeOfActivite(data.activites[0])?.idProgramme).toBe(10)
  })
})
