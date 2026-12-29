// @vitest-environment jsdom
import { act, type ReactElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { MediaTaxonDto } from "../services/mediaTaxonService"
import type { MediaSerieDto } from "../services/mediaSerieService"
import { useSeriesState, useTaxonsState } from "./useTaxonsSeriesState"

const taxonMocks = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))
const serieMocks = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  items: vi.fn(),
  addItem: vi.fn(),
  removeItem: vi.fn(),
  createFromMedia: vi.fn(),
}))
vi.mock("../services/mediaTaxonService", () => ({
  mediaTaxonService: taxonMocks,
}))
vi.mock("../services/mediaSerieService", () => ({
  mediaSerieService: serieMocks,
}))

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let latestTaxons: ReturnType<typeof useTaxonsState>
let latestSeries: ReturnType<typeof useSeriesState>

function CaptureTaxons() {
  latestTaxons = useTaxonsState()
  return null
}
function CaptureSeries() {
  latestSeries = useSeriesState()
  return null
}

let container: HTMLDivElement
let root: Root | undefined

async function render(node: ReactElement) {
  if (!root) {
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  }
  await act(async () => {
    root?.render(node)
  })
}

const taxon = (idTaxon: number, axe: string) =>
  ({ idTaxon, axe }) as unknown as MediaTaxonDto
const serie = (idSerie: number, nbItems = 0) =>
  ({ idSerie, nbItems }) as unknown as MediaSerieDto

beforeEach(() => {
  Object.values(taxonMocks).forEach((m) => m.mockReset())
  Object.values(serieMocks).forEach((m) => m.mockReset())
})

afterEach(async () => {
  if (root) {
    const r = root
    root = undefined
    await act(async () => r.unmount())
    container.remove()
  }
})

describe("useTaxonsState", () => {
  it("refresh charge les deux axes", async () => {
    taxonMocks.list.mockImplementation(async (axe: string) =>
      axe === "CATEGORIE" ? [taxon(1, "CATEGORIE")] : [taxon(2, "NATURE")],
    )
    await render(<CaptureTaxons />)
    await act(async () => {
      await latestTaxons.refreshTaxons()
    })
    expect(taxonMocks.list).toHaveBeenCalledWith("CATEGORIE")
    expect(taxonMocks.list).toHaveBeenCalledWith("NATURE")
    expect(latestTaxons.categories.map((t) => t.idTaxon)).toEqual([1])
    expect(latestTaxons.natures.map((t) => t.idTaxon)).toEqual([2])
    expect(latestTaxons.taxonsLoading).toBe(false)
  })

  it("create/update/delete répartissent selon l'axe", async () => {
    taxonMocks.create.mockImplementation(async (req: { axe: string }) =>
      taxon(9, req.axe),
    )
    await render(<CaptureTaxons />)
    await act(async () => {
      await latestTaxons.createTaxon({ axe: "CATEGORIE" } as never)
      await latestTaxons.createTaxon({ axe: "NATURE" } as never)
    })
    expect(latestTaxons.categories.map((t) => t.idTaxon)).toEqual([9])
    expect(latestTaxons.natures.map((t) => t.idTaxon)).toEqual([9])

    taxonMocks.update.mockImplementation(async (_id: number, req: { axe: string }) =>
      taxon(9, req.axe),
    )
    // Renommage simulé côté service : l'objet retourné remplace l'ancien.
    taxonMocks.update.mockResolvedValueOnce(taxon(9, "CATEGORIE"))
    await act(async () => {
      await latestTaxons.updateTaxon(9, { axe: "CATEGORIE" } as never)
    })
    expect(latestTaxons.categories).toHaveLength(1)

    taxonMocks.remove.mockResolvedValue(undefined)
    await act(async () => {
      await latestTaxons.deleteTaxon(9)
    })
    expect(latestTaxons.categories).toEqual([])
    expect(latestTaxons.natures).toEqual([])
  })
})

describe("useSeriesState", () => {
  it("refresh, create, update, delete maintiennent la liste", async () => {
    serieMocks.list.mockResolvedValue([serie(1, 2)])
    serieMocks.create.mockResolvedValue(serie(2, 0))
    serieMocks.update.mockResolvedValue(serie(1, 5))
    serieMocks.remove.mockResolvedValue(undefined)
    await render(<CaptureSeries />)
    await act(async () => {
      await latestSeries.refreshSeries()
    })
    expect(latestSeries.series.map((s) => s.idSerie)).toEqual([1])
    expect(latestSeries.seriesLoading).toBe(false)

    await act(async () => {
      await latestSeries.createSerie({} as never)
    })
    expect(latestSeries.series.map((s) => s.idSerie)).toEqual([1, 2])

    await act(async () => {
      await latestSeries.updateSerie(1, {} as never)
    })
    expect(latestSeries.series[0].nbItems).toBe(5)

    await act(async () => {
      await latestSeries.deleteSerie(2)
    })
    expect(latestSeries.series.map((s) => s.idSerie)).toEqual([1])
  })

  it("add/removeSerieItem ajustent nbItems (avec plancher 0)", async () => {
    serieMocks.list.mockResolvedValue([serie(1, 2), serie(2, 0)])
    serieMocks.addItem.mockResolvedValue({ idMedia: 7 })
    serieMocks.removeItem.mockResolvedValue(undefined)
    await render(<CaptureSeries />)
    await act(async () => {
      await latestSeries.refreshSeries()
      await latestSeries.addSerieItem(1, {} as never)
    })
    expect(latestSeries.series[0].nbItems).toBe(3)
    expect(latestSeries.series[1].nbItems).toBe(0)

    await act(async () => {
      await latestSeries.removeSerieItem(1, 7)
      await latestSeries.removeSerieItem(2, 7)
    })
    expect(latestSeries.series[0].nbItems).toBe(2)
    expect(latestSeries.series[1].nbItems).toBe(0)
  })

  it("getSerieItems délègue au service", async () => {
    serieMocks.items.mockResolvedValue([{ idMedia: 3 }])
    await render(<CaptureSeries />)
    let items: unknown
    await act(async () => {
      items = await latestSeries.getSerieItems(4)
    })
    expect(serieMocks.items).toHaveBeenCalledWith(4)
    expect(items).toEqual([{ idMedia: 3 }])
  })
})
