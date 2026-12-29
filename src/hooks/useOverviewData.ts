import { useCallback, useEffect, useState } from "react"
import { endpoints, type Row } from "../services/referenceService"
import { getErrorMessage } from "../services/api"

export function useOverviewData(enabled: boolean) {
  const [programmes, setProgrammes] = useState<Row[]>([])
  const [activites, setActivites] = useState<Row[]>([])
  const [groupements, setGroupements] = useState<Row[]>([])
  const [beneficiaires, setBeneficiaires] = useState<Row[]>([])
  const [localisations, setLocalisations] = useState<Row[]>([])
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!enabled) return
    setLoading(true)
    const errors: string[] = []
    const safe = (p: Promise<Row[]>) =>
      p.catch((e) => {
        errors.push(getErrorMessage(e))
        return [] as Row[]
      })

    const [p, a, g, b, l] = await Promise.all([
      safe(endpoints.programmes.list()),
      safe(endpoints.activites.list()),
      safe(endpoints.groupements.list()),
      safe(endpoints.beneficiaires.list()),
      safe(endpoints.localisations.list()),
    ])
    setProgrammes(p)
    setActivites(a)
    setGroupements(g)
    setBeneficiaires(b)
    setLocalisations(l)
    setError(
      errors.length
        ? `Certaines données n'ont pas pu être chargées : ${errors[0]}`
        : null,
    )
    setLoading(false)
  }, [enabled])

  useEffect(() => {
    reload()
  }, [reload])

  return {
    programmes,
    activites,
    groupements,
    beneficiaires,
    localisations,
    loading,
    error,
    reload,
  }
}
