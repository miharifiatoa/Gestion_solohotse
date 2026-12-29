import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { mediaApi } from "../services/referenceService"
import { resolveMediaSrc } from "../services/mediaService"
import { fixLocalHost } from "../utils/mediaHelpers"

/**
 * Fond d'application en diaporama : une seule source de vérité partagée par
 * toutes les pages ET toutes les modales (arrière-plan du Modal, backdrop des
 * écrans, etc.).
 *
 * - Charge une sélection de photos (APERCU puis MINIATURE, tolerant 403/réseau).
 * - Fait tourner l'image courante toutes les BG_INTERVAL ms (fondu enchaîné).
 * - Écarte automatiquement les URLs qui échouent (accès refusé, supprimé…).
 */

const BG_INTERVAL = 9000
const BG_MAX_IMAGES = 30

interface BgState {
  /** image courante (à afficher en avant-plan du fondu) */
  current: string | null
  /** image précédente (affichée pendant le fondu) */
  prev: string | null
  /** toutes les URLs disponibles (pour les modales qui veulent un fond différent) */
  gallery: string[]
}

const BgContext = createContext<BgState>({
  current: null,
  prev: null,
  gallery: [],
})

export const useAppBackground = () => useContext(BgContext)

export function BackgroundProvider({ children }: { children: ReactNode }) {
  const [slots, setSlots] = useState<{ prev: string | null; cur: string | null }>({
    prev: null,
    cur: null,
  })
  const [gallery, setGallery] = useState<string[]>([])
  const pos = useRef(-1)
  const bad = useRef(new Set<string>())
  const galleryRef = useRef<string[]>([])
  galleryRef.current = gallery

  /* ── Chargement des médias (une seule fois par session d'app) ── */
  useEffect(() => {
    let cancelled = false
      ; (async () => {
        let items: any[] = []
        try {
          const res = await mediaApi.search({
            typeMedia: "PHOTO",
            statut: "PRET",
            page: 0,
            size: 60,
          } as any)
          items = res?.content ?? []
        } catch {
          try {
            const res = await mediaApi.search({ page: 0, size: 60 } as any)
            items = res?.content ?? []
          } catch (e) {
            console.warn("Fond : chargement des médias impossible", e)
          }
        }
        if (cancelled || items.length === 0) return

        const map: Record<string, string> = {}
        await Promise.all(
          items.slice(0, BG_MAX_IMAGES * 2).map(async (m: any) => {
            const id = String(m.idMedia ?? m.id ?? "")
            if (!id || map[id]) return
            if (m.url || m.urlWeb) {
              map[id] = fixLocalHost(m.url || m.urlWeb)
              return
            }
            const key: any = /^\d+$/.test(id) ? Number(id) : id
            for (const variant of ["APERCU", "MINIATURE"] as const) {
              try {
                const u = (await resolveMediaSrc(key, variant)) as string
                if (u) {
                  map[id] = fixLocalHost(u)
                  return
                }
              } catch {
                /* variante suivante */
              }
            }
          }),
        )
        if (cancelled) return
        setGallery(Object.values(map).filter(Boolean).slice(0, BG_MAX_IMAGES))
      })()
    return () => {
      cancelled = true
    }
  }, [])

  /* ── Affiche l'image suivante (préchargée) ── */
  const advance = function step(tries = 0): void {
    const pool = galleryRef.current.filter((u) => !bad.current.has(u))
    if (pool.length === 0) return
    pos.current = (pos.current + 1) % pool.length
    const url = pool[pos.current]
    const img = new Image()
    img.onload = () =>
      setSlots((s) =>
        s.cur === url
          ? s
          : { prev: s.cur, cur: url },
      )
    img.onerror = () => {
      bad.current.add(url)
      if (tries < 3) step(tries + 1)
    }
    img.src = url
  }

  useEffect(() => {
    if (gallery.length > 0 && !slots.cur) advance()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gallery.length])

  useEffect(() => {
    if (gallery.length <= 1) return
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    const it = setInterval(() => {
      if (!document.hidden) advance()
    }, BG_INTERVAL)
    return () => clearInterval(it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gallery.length])

  const value = useMemo<BgState>(
    () => ({ current: slots.cur, prev: slots.prev, gallery }),
    [slots, gallery],
  )

  return <BgContext.Provider value={value}>{children}</BgContext.Provider>
}

/** Calque image en cover + voile de lisibilité, réutilisable. */
export function bgLayerStyle(url: string | null) {
  return {
    position: "absolute" as const,
    inset: 0,
    backgroundImage: url ? `url("${url}")` : undefined,
    backgroundSize: "cover" as const,
    backgroundPosition: "center" as const,
    backgroundRepeat: "no-repeat" as const,
  }
}
