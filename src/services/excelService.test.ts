import { beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import readExcelFile from "read-excel-file/browser"
import {
  MAX_COLUMNS,
  MAX_FILE_SIZE_BYTES,
  MAX_SHEETS,
  parseExcelFile,
} from "./excelService"

vi.mock("read-excel-file/browser", () => ({ default: vi.fn() }))

type ReadMock = (
  input: File,
  options?: { trim?: boolean },
) => Promise<{ sheet: string; data: unknown[][] }[]>

// La surcharge retenue par `vi.mocked` est celle des feuilles détaillées ;
// on resserre le mock sur la forme réellement consommée par le service.
const mockRead = vi.mocked(readExcelFile) as unknown as Mock<ReadMock>

beforeEach(() => {
  vi.clearAllMocks()
})

const xlsxFile = () => new File([], "test.xlsx")

describe("parseExcelFile (.xlsx via read-excel-file simulé)", () => {
  it("mappe feuilles, en-têtes uniques, dates et cellules vides", async () => {
    mockRead.mockResolvedValue([
      {
        sheet: "Feuille1",
        data: [
          ["Nom", "Nom", "Date"],
          ["Alice", "A2", new Date(2026, 0, 5, 12, 0)],
          [null, "B2", null],
        ],
      },
    ])
    const wb = await parseExcelFile(xlsxFile())
    expect(wb.sheetCount).toBe(1)
    expect(wb.sheets[0].name).toBe("Feuille1")
    expect(wb.sheets[0].headers).toEqual(["Nom", "Nom_2", "Date"])
    expect(wb.sheets[0].rows).toHaveLength(2)
    expect(wb.sheets[0].rows[0].data["Nom"].formatted).toBe("Alice")
    expect(wb.sheets[0].rows[0].data["Date"].formatted).toBe("2026-01-05")
    expect(wb.sheets[0].rows[0].data["Date"].raw).toBeInstanceOf(Date)
    // Cellules null converties en "" (équivalent defval de l'ancien parseur)
    expect(wb.sheets[0].rows[1].data["Nom"].formatted).toBe("")
    expect(wb.sheets[0].stats.emptyCells).toBe(2)
  })

  it("écarte les lignes entièrement vides", async () => {
    mockRead.mockResolvedValue([
      {
        sheet: "S",
        data: [
          ["A"],
          ["1"],
          [null, null],
          ["2"],
        ],
      },
    ])
    const wb = await parseExcelFile(xlsxFile())
    expect(wb.sheets[0].rows.map((r) => r.data["A"].formatted)).toEqual([
      "1",
      "2",
    ])
    expect(wb.sheets[0].rows[1].rowIndex).toBe(1)
  })

  it("feuille vide : en-têtes et lignes vides", async () => {
    mockRead.mockResolvedValue([{ sheet: "Vide", data: [] }])
    const wb = await parseExcelFile(xlsxFile())
    expect(wb.sheets[0].headers).toEqual([])
    expect(wb.sheets[0].rows).toEqual([])
    expect(wb.sheets[0].rowCount).toBe(0)
  })

  it("rejette les fichiers trop volumineux avant tout parsing", async () => {
    const f = new File([], "big.xlsx")
    Object.defineProperty(f, "size", { value: MAX_FILE_SIZE_BYTES + 1 })
    await expect(parseExcelFile(f)).rejects.toThrow(/trop volumineux/)
    expect(mockRead).not.toHaveBeenCalled()
  })

  it("rejette au-delà du nombre maximal de feuilles", async () => {
    mockRead.mockResolvedValue(
      Array.from({ length: MAX_SHEETS + 1 }, (_, i) => ({
        sheet: `S${i}`,
        data: [],
      })),
    )
    await expect(parseExcelFile(xlsxFile())).rejects.toThrow(/feuilles/)
  })

  it("rejette les feuilles trop larges", async () => {
    mockRead.mockResolvedValue([
      {
        sheet: "Large",
        data: [Array.from({ length: MAX_COLUMNS + 1 }, (_, i) => `c${i}`)],
      },
    ])
    await expect(parseExcelFile(xlsxFile())).rejects.toThrow(/trop large/)
  })
})

describe("parseExcelFile (.csv intégré)", () => {
  it("point-virgule et champs entre guillemets", async () => {
    const csv = 'Nom;Note\n"Dupont; et fils";"l1\nl2"\n'
    const wb = await parseExcelFile(new File([csv], "import.csv"))
    expect(wb.sheets).toHaveLength(1)
    expect(wb.sheets[0].name).toBe("import.csv")
    expect(wb.sheets[0].headers).toEqual(["Nom", "Note"])
    expect(wb.sheets[0].rows[0].data["Nom"].formatted).toBe("Dupont; et fils")
    expect(wb.sheets[0].rows[0].data["Note"].formatted).toBe("l1\nl2")
  })

  it("virgule par défaut", async () => {
    const wb = await parseExcelFile(
      new File(["a,b\n1,2\n"], "import.csv"),
    )
    expect(wb.sheets[0].headers).toEqual(["a", "b"])
    expect(wb.sheets[0].rows[0].data["b"].formatted).toBe("2")
  })

  it("décode le Windows-1252 quand le fichier n'est pas de l'UTF-8 valide", async () => {
    // "Nom;Ville\nRené;Toliara\n" encodé en Windows-1252 (é = 0xE9)
    const bytes = new Uint8Array([
      0x4e, 0x6f, 0x6d, 0x3b, 0x56, 0x69, 0x6c, 0x6c, 0x65, 0x0a, 0x52, 0x65,
      0x6e, 0xe9, 0x3b, 0x54, 0x6f, 0x6c, 0x69, 0x61, 0x72, 0x61, 0x0a,
    ])
    const wb = await parseExcelFile(new File([bytes], "import.csv"))
    expect(wb.sheets[0].rows[0].data["Nom"].formatted).toBe("René")
    expect(wb.sheets[0].rows[0].data["Ville"].formatted).toBe("Toliara")
  })

  it("rejette les .xls avec un message explicite", async () => {
    await expect(
      parseExcelFile(new File([], "vieux.xls")),
    ).rejects.toThrow(/Format non pris en charge/)
    expect(mockRead).not.toHaveBeenCalled()
  })
})
