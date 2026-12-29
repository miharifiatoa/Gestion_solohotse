import { useEffect, useState } from "react"
import { tarifApi, type Licence } from "../services/commerceService"

let cache: Licence[] | null = null

export function useLicences(actifsSeulement = true) {
  const [licences, setLicences] = useState<Licence[]>(cache ?? [])
  const [loading, setLoading] = useState(!cache)

  useEffect(() => {
    if (cache) return
    tarifApi
      .licences()
      .then((l) => {
        cache = l
        setLicences(l)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  return {
    licences: actifsSeulement ? licences.filter((l) => l.actif) : licences,
    loading,
  }
}
