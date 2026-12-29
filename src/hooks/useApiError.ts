import { useCallback, useState } from "react"
import { getErrorMessage } from "../services/api"

export function useApiError() {
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState<number | "bulk" | "manual" | null>(null)

  const reset = useCallback(() => {
    setErr(null)
    setBusy(null)
  }, [])

  const handleError = useCallback((e: unknown, fallback = "Erreur") => {
    setErr(getErrorMessage(e) || fallback)
    return err
  }, [])

  return { err, setErr, busy, setBusy, reset, handleError }
}
