export const URL_EVENT = "sh:urlchange"

/** Modifie un paramètre d'URL et prévient les composants abonnés (useSearchParam). */
export function setQueryParam(
  key: string,
  value: string | null,
  mode: "push" | "replace" = "replace",
) {
  try {
    const url = new URL(window.location.href)
    if (value == null || value === "") url.searchParams.delete(key)
    else url.searchParams.set(key, value)
    if (url.toString() === window.location.href) return
    if (mode === "push")
      window.history.pushState(window.history.state, "", url.toString())
    else window.history.replaceState(window.history.state, "", url.toString())
    window.dispatchEvent(new Event(URL_EVENT))
  } catch {
    /* noop */
  }
}

/** Bloque le défilement du conteneur principal (c'est <main id="main-scroll"> qui défile, pas le body). */
export function lockMainScroll(): () => void {
  const el = document.getElementById("main-scroll") ?? document.body
  const prev = el.style.overflow
  el.style.overflow = "hidden"
  return () => {
    el.style.overflow = prev
  }
}
