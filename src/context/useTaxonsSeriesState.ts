import { useCallback, useState } from "react"
import { getErrorMessage } from "../services/api"
import {
  mediaTaxonService,
  type MediaTaxonDto,
  type MediaTaxonWriteRequest,
} from "../services/mediaTaxonService"
import {
  mediaSerieService,
  type MediaSerieDto,
  type MediaSerieItemWriteRequest,
  type MediaSerieWriteRequest,
} from "../services/mediaSerieService"

/**
 * Domaines taxons et séries, extraits d'`AppContext` au lot 5 (code
 * déplacé tel quel) : chaque hook possède son état et ses opérations,
 * les mises à jour optimistes locales suivant les réponses du service.
 * Les délégations de classification, sans état, restent dans
 * `AppContext`.
 */
export function useTaxonsState() {
  const [categories, setCategories] = useState<MediaTaxonDto[]>([])
  const [natures, setNatures] = useState<MediaTaxonDto[]>([])
  const [taxonsLoading, setTaxonsLoading] = useState(false)

  const refreshTaxons = useCallback(async () => {
    setTaxonsLoading(true)
    try {
      const [cats, nats] = await Promise.all([
        mediaTaxonService.list("CATEGORIE"),
        mediaTaxonService.list("NATURE"),
      ])
      setCategories(cats)
      setNatures(nats)
    } catch (e) {
      console.warn("Taxons indisponibles :", getErrorMessage(e))
    } finally {
      setTaxonsLoading(false)
    }
  }, [])

  const createTaxon = useCallback(async (req: MediaTaxonWriteRequest) => {
    const t = await mediaTaxonService.create(req)
    if (t.axe === "CATEGORIE") setCategories((prev) => [...prev, t])
    else setNatures((prev) => [...prev, t])
    return t
  }, [])

  const updateTaxon = useCallback(
    async (id: number, req: MediaTaxonWriteRequest) => {
      const t = await mediaTaxonService.update(id, req)
      if (t.axe === "CATEGORIE")
        setCategories((prev) => prev.map((x) => (x.idTaxon === id ? t : x)))
      else setNatures((prev) => prev.map((x) => (x.idTaxon === id ? t : x)))
      return t
    },
    [],
  )

  const deleteTaxon = useCallback(async (id: number) => {
    await mediaTaxonService.remove(id)
    setCategories((prev) => prev.filter((x) => x.idTaxon !== id))
    setNatures((prev) => prev.filter((x) => x.idTaxon !== id))
  }, [])

  return {
    categories,
    natures,
    taxonsLoading,
    refreshTaxons,
    createTaxon,
    updateTaxon,
    deleteTaxon,
  }
}

export function useSeriesState() {
  const [series, setSeries] = useState<MediaSerieDto[]>([])
  const [seriesLoading, setSeriesLoading] = useState(false)

  const refreshSeries = useCallback(async () => {
    setSeriesLoading(true)
    try {
      setSeries(await mediaSerieService.list())
    } catch (e) {
      console.warn("Séries indisponibles :", getErrorMessage(e))
    } finally {
      setSeriesLoading(false)
    }
  }, [])

  const createSerie = useCallback(async (req: MediaSerieWriteRequest) => {
    const s = await mediaSerieService.create(req)
    setSeries((prev) => [...prev, s])
    return s
  }, [])

  const updateSerie = useCallback(
    async (id: number, req: MediaSerieWriteRequest) => {
      const s = await mediaSerieService.update(id, req)
      setSeries((prev) => prev.map((x) => (x.idSerie === id ? s : x)))
      return s
    },
    [],
  )

  const deleteSerie = useCallback(async (id: number) => {
    await mediaSerieService.remove(id)
    setSeries((prev) => prev.filter((x) => x.idSerie !== id))
  }, [])

  const createSerieFromMedia = useCallback(
    async (idMedia: number, req?: Partial<MediaSerieWriteRequest>) => {
      const s = await mediaSerieService.createFromMedia(idMedia, req)
      setSeries((prev) => [...prev, s])
      return s
    },
    [],
  )

  const getSerieItems = useCallback(
    async (idSerie: number) => mediaSerieService.items(idSerie),
    [],
  )

  const addSerieItem = useCallback(
    async (idSerie: number, req: MediaSerieItemWriteRequest) => {
      const item = await mediaSerieService.addItem(idSerie, req)
      setSeries((prev) =>
        prev.map((x) =>
          x.idSerie === idSerie ? { ...x, nbItems: (x.nbItems ?? 0) + 1 } : x,
        ),
      )
      return item
    },
    [],
  )

  const removeSerieItem = useCallback(
    async (idSerie: number, idMedia: number) => {
      await mediaSerieService.removeItem(idSerie, idMedia)
      setSeries((prev) =>
        prev.map((x) =>
          x.idSerie === idSerie
            ? { ...x, nbItems: Math.max(0, (x.nbItems ?? 1) - 1) }
            : x,
        ),
      )
    },
    [],
  )

  return {
    series,
    seriesLoading,
    refreshSeries,
    createSerie,
    updateSerie,
    deleteSerie,
    getSerieItems,
    addSerieItem,
    removeSerieItem,
    createSerieFromMedia,
  }
}

