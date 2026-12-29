import { useEffect, useState } from "react"
import { URL_EVENT } from "../utils/nav"

export function useSearchParam(key: string, fallback = ""): string {
  const read = () =>
    new URLSearchParams(window.location.search).get(key) ?? fallback
  const [value, setValue] = useState(read)

  useEffect(() => {
    const on = () => setValue(read())
    window.addEventListener("popstate", on)
    window.addEventListener(URL_EVENT, on)
    on()
    return () => {
      window.removeEventListener("popstate", on)
      window.removeEventListener(URL_EVENT, on)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, fallback])

  return value
}
