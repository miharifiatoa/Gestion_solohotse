import { useCallback, useEffect, useState } from "react"
import { mediaApi, type Media } from "../services/referenceService"

export function usePretsMedias(size = 200) {
  const [medias, setMedias] = useState<Media[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      const res = await mediaApi.search({
        statut: "PRET",
        page: 0,
        size,
      } as any)
      setMedias(res.content ?? [])
    } catch (e: any) {
      setErr(e?.message ?? "Chargement impossible")
    } finally {
      setLoading(false)
    }
  }, [size])

  useEffect(() => {
    void reload()
  }, [reload])

  return { medias, loading, err, reload }
}
