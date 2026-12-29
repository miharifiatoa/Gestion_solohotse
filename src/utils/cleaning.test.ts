import { describe, expect, it } from "vitest"
import {
  autoCode,
  cleanEmail,
  cleanName,
  cleanPhone,
  cleanValue,
  detectColumns,
  extractCin,
  inferType,
  kindOf,
  matchHeader,
  matchLevel,
  normZ,
  onlyDigits,
  splitIdentity,
  statOf,
} from "./cleaning"

describe("cleaning — normalisation", () => {
  it("onlyDigits ne garde que les chiffres", () => {
    expect(onlyDigits("+261 34-12")).toBe("2613412")
    expect(onlyDigits("abc")).toBe("")
  })

  it("normZ ignore accents, casse et séparateurs", () => {
    expect(normZ("  Élodie-Dupont_Martin ")).toBe("elodie dupont martin")
    expect(normZ(null)).toBe("")
    expect(normZ(undefined)).toBe("")
  })
})

describe("cleaning — CIN", () => {
  it("extrait un CIN de 12 chiffres, séparés ou non", () => {
    expect(extractCin("123456789012")).toBe("123456789012")
    expect(extractCin("12 3456 7890 12")).toBe("123456789012")
  })

  it("extrait le CIN précédé d'un numéro d'ordre", () => {
    expect(extractCin("3 - 123456789012")).toBe("123456789012")
  })

  it("retourne une chaîne vide sans CIN", () => {
    expect(extractCin("")).toBe("")
    expect(extractCin("Rakoto Jean")).toBe("")
    expect(extractCin("12345")).toBe("")
  })
})

describe("cleaning — kindOf", () => {
  it("classe les valeurs usuelles", () => {
    expect(kindOf("")).toBe("vide")
    expect(kindOf("   ")).toBe("vide")
    expect(kindOf("jean@example.mg")).toBe("email")
    expect(kindOf("034 12 345 67")).toBe("tel")
    expect(kindOf("123456789012")).toBe("cin")
    expect(kindOf("12/03/2024")).toBe("date")
    expect(kindOf("2024-03-12")).toBe("date")
    expect(kindOf("42")).toBe("nombre")
    expect(kindOf("Rakoto Jean")).toBe("nom")
    expect(kindOf("AB-123")).toBe("code")
    expect(kindOf("bonjour !")).toBe("texte")
  })
})

describe("cleaning — nettoyages ciblés", () => {
  it("cleanName retire numéro d'ordre et chiffres parasites", () => {
    expect(cleanName("12 - RAKOTO Jean 123")).toBe("RAKOTO Jean")
  })

  it("cleanPhone ramène le préfixe 261 à 0", () => {
    expect(cleanPhone("+261 34 12 345 67")).toBe("0341234567")
    expect(cleanPhone("")).toBe("")
  })

  it("cleanEmail ne garde que les adresses plausibles, en minuscules", () => {
    expect(cleanEmail("Jean@Example.MG")).toBe("jean@example.mg")
    expect(cleanEmail("pas un email")).toBe("")
  })

  it("cleanValue convertit dates et nombres selon le type", () => {
    expect(cleanValue("12/03/2024", "Date")).toBe("2024-03-12")
    expect(cleanValue("12/03/24", "Date")).toBe("2024-03-12")
    expect(cleanValue("1 234,5", "Number")).toBe("1234.5")
    expect(cleanValue(" abc ", "String")).toBe("abc")
    expect(cleanValue("", "Date")).toBe("")
  })

  it("autoCode est stable pour une même entrée et préfixé par le nom", () => {
    const a = autoCode("Rakoto", "ZoneA")
    expect(a).toBe(autoCode("Rakoto", "ZoneA"))
    expect(a).not.toBe(autoCode("Rakoto", "ZoneB"))
    expect(a).toMatch(/^AUTO-RAKO-[0-9A-Z]+$/)
    expect(autoCode("123", "x")).toMatch(/^AUTO-BEN-[0-9A-Z]+$/)
  })

  it("splitIdentity ventile nom et CIN selon la nature de la cellule", () => {
    expect(splitIdentity("Rakoto Jean")).toEqual({
      nom: "Rakoto Jean",
      cin: "",
      code: "",
      kind: "nom",
    })
    expect(splitIdentity("123456789012")).toEqual({
      nom: "",
      cin: "123456789012",
      code: "123456789012",
      kind: "cin",
    })
  })
})

describe("cleaning — analyse de colonnes", () => {
  it("statOf compte les natures et les valeurs distinctes", () => {
    const st = statOf(["Rakoto Jean", "Naina Soa", ""])
    expect(st.total).toBe(3)
    expect(st.filled).toBe(2)
    expect(st.counts.nom).toBe(2)
    expect(st.distinct).toBe(2)
    expect(st.dominant).toBe("nom")
    expect(st.samples).toEqual(["Rakoto Jean", "Naina Soa"])
  })

  it("detectColumns repère les colonnes nom et CIN d'après les valeurs", () => {
    const cols = detectColumns(["Nom", "CIN"], (h) =>
      h === "Nom"
        ? ["Rakoto Jean", "Naina Soa", "Voary Rana"]
        : ["123456789012", "210987654321", "111122223333"],
    )
    expect(cols.nom).toBe("Nom")
    expect(cols.cin).toBe("CIN")
    expect(cols.tel).toBeUndefined()
  })

  it("inferType déduit le type d'attribut depuis les valeurs", () => {
    expect(inferType(["1", "2.5"], ["String", "Number", "Integer"])).toBe(
      "Number",
    )
    expect(inferType(["12/03/2024"], ["String", "Date"])).toBe("Date")
    expect(inferType(["abc", "def"], ["Integer", "String"])).toBe("String")
  })
})

describe("cleaning — correspondance d'en-têtes", () => {
  it("matchLevel rapproche les synonymes de niveaux", () => {
    expect(matchLevel("Quartier", "Fokontany")).toBe(true)
    expect(matchLevel("Commune", "Commune urbaine")).toBe(true)
    expect(matchLevel("Province", "Quartier")).toBe(false)
  })

  it("matchHeader trouve l'en-tête égal puis le plus proche, hors en-têtes pris", () => {
    const headers = ["Nom", "Bénéficiaire"]
    expect(matchHeader("Bénéficiaire", headers)).toBe("Bénéficiaire")
    expect(matchHeader("Commune", ["Commune urbaine"])).toBe("Commune urbaine")
    expect(matchHeader("Nom", headers, new Set(["Nom"]))).toBe("")
    expect(matchHeader("", headers)).toBe("")
  })
})
