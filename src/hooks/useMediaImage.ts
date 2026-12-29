import { useEffect, useState } from "react"
import { resolveMediaSrc } from "../services/mediaService"
import { fixLocalHost } from "../utils/mediaHelpers"

/* ═══════════ Image de fond d'un média (cache + chargement différé) ═══════════ */

// Cache module partagé par tous les écrans admin (lot 4) : une seule résolution
// signée par média, même quand plusieurs vues l'affichent. Les échecs (null)
// sont aussi mis en cache pour ne pas marteler le service à chaque rendu.
const imgCache = new Map<number, string | null>()

/**
 * URL miniature d'un média, résolue seulement quand `enabled` (ex. carte
 * visible à l'écran). Essaie MINIATURE puis WEB ; null en attendant ou en
 * échec après résolution.
 */
export function useMediaImage(idMedia: number, enabled: boolean) {
  const [url, setUrl] = useState<string | null>(imgCache.get(idMedia) ?? null)

  useEffect(() => {
    if (imgCache.has(idMedia)) {
      setUrl(imgCache.get(idMedia) ?? null)
      return
    }
    if (!enabled) return
    let cancelled = false
    ;(async () => {
      let found: string | null = null
      for (const variant of ["MINIATURE", "WEB"] as const) {
        try {
          const u = await resolveMediaSrc(idMedia, variant)
          if (u) {
            found = fixLocalHost(u)
            break
          }
        } catch {
          /* variante suivante */
        }
      }
      imgCache.set(idMedia, found)
      if (!cancelled) setUrl(found)
    })()
    return () => {
      cancelled = true
    }
  }, [idMedia, enabled])

  return url
}
