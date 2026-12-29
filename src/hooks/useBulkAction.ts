import { useCallback } from "react"
import { useToast } from "../components/Toast"

export function useBulkAction<T = number>() {
  const { toast } = useToast()

  return useCallback(
    async (ids: Set<T>, action: (id: T) => Promise<void>, label = "action") => {
      let ok = 0,
        ko = 0
      for (const id of ids) {
        try {
          await action(id)
          ok++
        } catch {
          ko++
        }
      }
      toast(
        `${ok} média(s) ${label}${ko ? `, ${ko} en échec` : ""}.`,
        ko ? "error" : "success",
      )
      return { ok, ko }
    },
    [toast],
  )
}
