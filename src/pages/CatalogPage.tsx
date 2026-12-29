import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
  type SyntheticEvent,
} from "react"
import { useApp, type Photo } from "../context/AppContext"
import { useToast } from "../components/Toast"
import Lightbox from "../components/Lightbox"
import { mediaApi, type Media } from "../services/referenceService"
import { resolveMediaSrc } from "../services/mediaService"
import { panierApi } from "../services/commerceService"
import { fmtAmount, webPrice } from "../hooks/useStorefront"
import {
  mediaSerieService,
  type MediaSerieDto,
  type MediaSerieItemDto,
} from "../services/mediaSerieService"
import {
  mediaClassificationService,
  type MediaClassificationDto,
} from "../services/mediaClassificationService"
import { fixLocalHost } from "../utils/mediaHelpers"

/* ═══════════════════════════ Constantes ═══════════════════════════ */
const PAGE_SIZE = 24
const SERVER_PAGE = 100
const MAX_SERVER_PAGES = 10
const BG_INTERVAL = 9000
const BG_MAX_IMAGES = 30
const SRC_CONCURRENCY = 6

/* Diaporama des vignettes de la barre d'outils */
const CHIP_INTERVAL = 6000
const CHIP_SLOTS = 3

/* Mosaïque : bornes du ratio largeur/hauteur d'une carte (évite les bandes trop étroites ou trop larges) */
const RATIO_MIN = 0.5
const RATIO_MAX = 2
const COL_GAP = 20 // px (gap-5)
const SKELETON_RATIOS = [0.75, 1.33, 0.8, 1.2, 0.67, 1.5, 0.9, 1.1]

const FOCUS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
const BTN_PRIMARY = `bg-[#0c0c0e] text-white font-medium hover:bg-[#1c1c1f] transition disabled:opacity-50 disabled:cursor-not-allowed ${FOCUS}`
const BTN_OUTLINE = `border border-[#0c0c0e] text-[#0c0c0e] hover:bg-[#0c0c0e]/5 transition disabled:opacity-50 disabled:cursor-not-allowed ${FOCUS}`
const FIELD = `rounded-md border border-[#e5e5e5] bg-white text-[#0c0c0e] text-sm outline-none ${FOCUS}`

const SORTS = [
  { label: "Plus récents", value: "recent" },
  { label: "Plus anciens", value: "oldest" },
  { label: "Prix croissant", value: "price-asc" },
  { label: "Prix décroissant", value: "price-desc" },
  { label: "Titre A → Z", value: "title" },
] as const
type SortValue = typeof SORTS[number]["value"]

const LICENCES = [
  { code: "WEB", label: "Web" },
  { code: "PRESSE", label: "Presse" },
  { code: "IMPRESSION", label: "Impression" },
  { code: "COMMERCIAL", label: "Commercial" },
  { code: "EXCLUSIVE", label: "Exclusive" },
]

type Info = {
  cat: string | null
  nat: string | null
  lang: string | null
  tags: string[]
}
type Slots = { a: string | null; b: string | null; front: "a" | "b" }

/* ═══════════════════════════ Utilitaires ═══════════════════════════ */

const hasToken = () => {
  try {
    return !!localStorage.getItem("token")
  } catch {
    return false
  }
}
const readParam = (k: string, d: string) => {
  try {
    return new URLSearchParams(window.location.search).get(k) ?? d
  } catch {
    return d
  }
}

/** En vente = un prix affichable existe (prix Web calculé ou prix de base) */
const isForSale = (m: Media) => (webPrice(m) ?? m.prix) != null

const formatPrice = (m: Media) => {
  const p = webPrice(m)
  return p == null ? "—" : fmtAmount(p, m.devise)
}

const formatDate = (s?: string | null) => {
  if (!s) return ""
  const d = new Date(s)
  return Number.isNaN(d.getTime())
    ? s.slice(0, 10)
    : d.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
}

const langLabel = (l: string) => {
  try {
    return new Intl.DisplayNames(["fr"], { type: "language" }).of(l) ?? l
  } catch {
    return l
  }
}

/** Ratio largeur/hauteur annoncé par le serveur (variantes générées, sinon original) ; null si inconnu */
function metaRatio(m: Media): number | null {
  const a = m as any
  const files: any[] = a.fichiers ?? []
  const withDims = (f: any) => f && f.largeur > 0 && f.hauteur > 0
  const pick =
    ["APERCU", "MINIATURE", "WEB", "ORIGINAL"]
      .map((v) => files.find((f) => f.variante === v && withDims(f)))
      .find(Boolean) ?? files.find(withDims)
  const w = pick?.largeur ?? a.largeur ?? a.metadonnees?.largeur
  const h = pick?.hauteur ?? a.hauteur ?? a.metadonnees?.hauteur
  return w > 0 && h > 0 ? w / h : null
}

const clampRatio = (r: number) => Math.min(RATIO_MAX, Math.max(RATIO_MIN, r))

/** Nombre de colonnes de la mosaïque selon la largeur réelle du conteneur */
function useColumnCount(ref: RefObject<HTMLElement | null>) {
  const [n, setN] = useState(3)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const calc = () => {
      const w = el.clientWidth
      setN(w < 560 ? 1 : w < 900 ? 2 : w < 1200 ? 3 : 4)
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return n
}

function toPhoto(m: Media, src: string, info?: Info): Photo {
  const id = String(m.idMedia)
  return {
    id,
    title: m.titre ?? `Media #${id}`,
    photographer: m.nomAuteur ?? "SOLOHOTSE",
    photographerId: "solohotse",
    price: webPrice(m) ?? 0,
    category: info?.cat ?? m.liens?.[0]?.role ?? "—",
    keywords: info?.tags ?? [],
    rating: 4,
    reviewCount: 0,
    sales: 0,
    unsplashId: src,
    description: m.description ?? "",
    status: "approved",
    uploadedAt: m.creeLe,
  }
}

function facet(
  list: Media[],
  get: (m: Media) => string | null | undefined | (string | null | undefined)[],
) {
  const map = new Map<string, number>()
  list.forEach((m) => {
    const v = get(m)
    ;(Array.isArray(v) ? v : [v]).forEach((x) => {
      if (x) map.set(x, (map.get(x) ?? 0) + 1)
    })
  })
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))
    .map(([value, count]) => ({ value, count }))
}

const Heart = ({ filled, size = 14 }: { filled: boolean; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
  </svg>
)

const CartIcon = ({ size = 16 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="9" cy="21" r="1" />
    <circle cx="20" cy="21" r="1" />
    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
  </svg>
)

/* ═══════════════════════════ Carte média (grille : mosaïque au ratio réel / liste : ligne) ═══════════════════════════ */

interface CardProps {
  media: Media
  src: string
  info: Info
  list: boolean
  /** ratio largeur/hauteur de l'image, déjà borné */
  ratio: number
  onMeasure: (id: number, ratio: number) => void
  inCart: boolean
  owned: boolean
  adding: boolean
  isFav: boolean
  onQuick: () => void
  onDetail: () => void
  onFav: () => void
  onAdd: () => void
  onBuy: () => void
}

function MediaCard({
  media,
  src,
  info,
  list,
  ratio,
  onMeasure,
  inCart,
  owned,
  adding,
  isFav,
  onQuick,
  onDetail,
  onFav,
  onAdd,
  onBuy,
}: CardProps) {
  const title = media.titre ?? "Sans titre"
  const forSale = isForSale(media)
  const stop = (fn: () => void) => (e: MouseEvent) => {
    e.stopPropagation()
    fn()
  }
  const canBuy = forSale && !owned && !adding

  const gps =
    media.gpsLatitude != null && media.gpsLongitude != null
      ? `${media.gpsLatitude.toFixed(2)}°, ${media.gpsLongitude.toFixed(2)}°`
      : null

  /** Mesure l'image réellement affichée (orientation EXIF comprise) */
  const measure = (e: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth: w, naturalHeight: h } = e.currentTarget
    if (w > 0 && h > 0) onMeasure(media.idMedia, w / h)
  }

  /* ───────── Mode liste : la vignette suit aussi le ratio réel ───────── */
  if (list) {
    const thumbRatio = Math.min(1.6, Math.max(0.75, ratio))
    return (
      <article className="group flex flex-col overflow-hidden border border-[#e5e5e5] bg-white/85 shadow-sm backdrop-blur-sm sm:flex-row">
        <button
          type="button"
          onClick={onQuick}
          aria-label={`Aperçu de ${title}`}
          className={`relative block w-full shrink-0 overflow-hidden bg-[#0c0c0e] sm:w-72 sm:self-start ${FOCUS}`}
          style={{ aspectRatio: `${thumbRatio}` }}
        >
          {src ? (
            <img
              src={src}
              alt={title}
              loading="lazy"
              onLoad={measure}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="absolute inset-0 animate-pulse bg-[#1c1c1f]" />
          )}
          <span
            className={`absolute left-3 top-3 rounded px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
              forSale ? "bg-white text-[#0c0c0e]" : "bg-black/60 text-white/70"
            }`}
          >
            {forSale ? formatPrice(media) : "Hors vente"}
          </span>
        </button>

        <div className="flex flex-1 flex-col justify-between gap-3 p-4 text-[#0c0c0e]">
          <div className="min-w-0">
            {(info.cat || info.nat) && (
              <p className="mb-1 text-[10px] uppercase tracking-[0.15em] text-[#71717a]">
                {[info.cat, info.nat].filter(Boolean).join(" · ")}
              </p>
            )}
            <button
              type="button"
              onClick={onDetail}
              title={title}
              className={`block max-w-full truncate text-left font-serif text-lg leading-tight hover:opacity-70 ${FOCUS}`}
            >
              {title}
            </button>
            <p className="mt-1 truncate text-[12px] text-[#71717a]">
              {media.nomAuteur ?? "—"}
              {media.creeLe && ` · ${formatDate(media.creeLe)}`}
              {gps && ` · 📍 ${gps}`}
            </p>
            {media.description && (
              <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-[#3f3f46]">
                {media.description}
              </p>
            )}
            {info.tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {info.tags.slice(0, 5).map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-[#e5e5e5] bg-[#f5f5f5] px-2 py-0.5 text-[10px] text-[#3f3f46]"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onAdd}
              disabled={adding || owned || !forSale}
              className={`rounded-md px-4 py-2 text-[12px] ${
                inCart && !owned ? BTN_OUTLINE : BTN_PRIMARY
              }`}
            >
              {owned
                ? "Acquis"
                : inCart
                  ? "Dans le panier"
                  : adding
                    ? "Ajout…"
                    : "Ajouter"}
            </button>
            {canBuy && (
              <button
                type="button"
                onClick={onBuy}
                className={`rounded-md px-4 py-2 text-[12px] ${BTN_OUTLINE}`}
              >
                Acheter
              </button>
            )}
            <div className="ml-auto flex gap-1.5">
              <button
                type="button"
                aria-label={
                  isFav ? "Retirer des favoris" : "Ajouter aux favoris"
                }
                aria-pressed={isFav}
                onClick={onFav}
                className={`flex h-8 w-8 items-center justify-center rounded-full border border-[#e5e5e5] hover:bg-[#f5f5f5] ${FOCUS} ${
                  isFav ? "text-[#0c0c0e]" : "text-[#71717a]"
                }`}
              >
                <Heart filled={isFav} />
              </button>
              <button
                type="button"
                aria-label="Ouvrir la fiche"
                onClick={onDetail}
                className={`flex h-8 w-8 items-center justify-center rounded-full border border-[#e5e5e5] text-[#71717a] hover:bg-[#f5f5f5] ${FOCUS}`}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M7 17 17 7M8 7h9v9" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </article>
    )
  }

  /* ───────── Mode grille : la carte prend le ratio réel de son image ───────── */
  const compact = ratio > 1.5 // carte très large (donc basse) : on allège le bas de carte
  const cartLabel = owned
    ? "Déjà acquis"
    : inCart
      ? "Dans le panier"
      : adding
        ? "Ajout…"
        : "Ajouter au panier"

  return (
    <article
      className="group relative w-full overflow-hidden bg-[#0c0c0e] shadow-lg ring-1 ring-black/5 transition-shadow hover:shadow-xl"
      style={{ aspectRatio: `${ratio}` }}
    >
      <button
        type="button"
        onClick={onQuick}
        aria-label={`Aperçu de ${title}`}
        className={`absolute inset-0 block h-full w-full ${FOCUS}`}
      >
        {src ? (
          <img
            src={src}
            alt={title}
            loading="lazy"
            onLoad={measure}
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="h-full w-full animate-pulse bg-[#1c1c1f]" />
        )}
      </button>

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(to top, rgba(0,0,0,.88) 0%, rgba(0,0,0,.35) 42%, transparent 100%)",
        }}
      />

      {/* Prix / badge */}
      <div className="absolute left-3 top-3 flex items-center gap-2">
        <span
          className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
            forSale ? "bg-white text-[#0c0c0e]" : "bg-black/60 text-white/70"
          }`}
        >
          {forSale ? formatPrice(media) : "Hors vente"}
        </span>
        {owned && (
          <span className="rounded bg-white/90 px-2 py-0.5 text-[10px] font-medium text-[#0c0c0e]">
            Acquis
          </span>
        )}
      </div>

      {/* Actions flottantes haut-droite */}
      <div className="absolute right-3 top-3 flex gap-1.5 opacity-100 transition-opacity md:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
        <button
          type="button"
          aria-label={isFav ? "Retirer des favoris" : "Ajouter aux favoris"}
          aria-pressed={isFav}
          onClick={stop(onFav)}
          className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition ${FOCUS} ${
            isFav
              ? "bg-white text-[#0c0c0e]"
              : "bg-black/40 text-white hover:bg-black/60"
          }`}
        >
          <Heart filled={isFav} />
        </button>
        <button
          type="button"
          aria-label="Ouvrir la fiche"
          onClick={stop(onDetail)}
          className={`flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/60 ${FOCUS}`}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M7 17 17 7M8 7h9v9" />
          </svg>
        </button>
      </div>

      {/* Bas de carte : textes à gauche, bouton panier à droite (même ligne) */}
      <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-4 text-white">
        <div className="min-w-0 flex-1">
          {!compact && (info.cat || info.nat) && (
            <p className="mb-1 truncate text-[10px] uppercase tracking-[0.15em] text-white/70">
              {[info.cat, info.nat].filter(Boolean).join(" · ")}
            </p>
          )}
          <button
            type="button"
            onClick={onDetail}
            title={title}
            className={`block max-w-full truncate text-left font-serif text-[17px] leading-tight text-white transition-opacity hover:opacity-80 ${FOCUS}`}
          >
            {title}
          </button>
          <p className="mt-1 truncate text-[11px] text-white/70">
            {media.nomAuteur ?? "—"}
            {media.creeLe && ` · ${formatDate(media.creeLe)}`}
            {gps && !compact && ` · 📍 ${gps}`}
          </p>
          {!compact && info.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {info.tags.slice(0, 3).map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-white/20 bg-black/30 px-2 py-0.5 text-[10px] text-white/80 backdrop-blur-sm"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={stop(onAdd)}
          disabled={adding || owned || !forSale}
          aria-label={cartLabel}
          title={cartLabel}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition disabled:opacity-50 ${FOCUS} ${
            owned || !forSale
              ? "border-white/20 bg-white/10 text-white/50"
              : inCart
                ? "border-white/70 bg-white/15 text-white hover:bg-white/25"
                : "border-white bg-white text-[#0c0c0e] hover:bg-white/90"
          }`}
        >
          {adding ? (
            <svg
              className="animate-spin"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M21 12a9 9 0 1 1-6.22-8.56" />
            </svg>
          ) : (
            <CartIcon />
          )}
        </button>
      </div>
    </article>
  )
}

/* ═══════════════════════════ Aperçu rapide ═══════════════════════════ */
interface QuickProps {
  media: Media
  src: string
  info: Info
  position: string
  inCart: boolean
  owned: boolean
  isFav: boolean
  adding: boolean
  licence: string
  onLicence: (v: string) => void
  hasPrev: boolean
  hasNext: boolean
  onPrev: () => void
  onNext: () => void
  onClose: () => void
  onAdd: () => void
  onBuy: () => void
  onFav: () => void
  onFullscreen: () => void
  onTag: (t: string) => void
}

/** Carte OpenStreetMap centrée sur le point GPS du média (aucune clé API requise). */
function GpsMap({
  lat,
  lon,
}: {
  lat: number
  lon: number
}) {
  const d = 0.008 // delta d'affichage ~±0.4 km autour du point
  const bbox = `${lon - d}%2C${lat - d}%2C${lon + d}%2C${lat + d}`
  /* Hauteur du cadre visible de la carte. Le conteneur EST ce cadre :
   l'iframe s'étend au-dessus via une marge négative et déborde en dessous
   (la fenêtre est coupée par overflow-hidden, pas par la hauteur de l'iframe). */
  const MAP_H = "200px"
  return (
    <div
      className="mt-4 overflow-hidden rounded-lg border border-[#e5e5e5]"
      style={{ height: MAP_H, position: "relative", flexShrink: 0 }}
    >
      <iframe
        title="Position de la photo"
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lon}`}
        style={{
          height: "calc(100% + 36px)", /* la barre est superposée en bas, l'iframe passe dessous */
          width: "100%",
          display: "block",
          border: "none",
        }}
        loading="lazy"
      />
      <a
        href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}`}
        target="_blank"
        rel="noreferrer"
        className="block bg-white px-3 py-2 text-[11px] text-[#71717a] underline-offset-2 hover:underline"
        style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}
      >
        📍 {lat.toFixed(4)}, {lon.toFixed(4)} — agrandir la carte
      </a>
    </div>
  )
}

function QuickView(p: QuickProps) {
  const { media, src, info } = p
  const title = media.titre ?? "Sans titre"
  const forSale = isForSale(media)

 
  
  const [classif, setClassif] = useState<MediaClassificationDto | null>(null)
  useEffect(() => {
    let cancelled = false
    mediaClassificationService
      .get(media.idMedia)
      .then((c) => {
        if (!cancelled) setClassif(c)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [media.idMedia])

  /* Infos techniques (fichiers, appareil, dimensions) issues du média lui-même */
  const tech = useMemo(() => {
    const best =
      media.fichiers?.find((f) => f.variante === "WEB") ??
      media.fichiers?.find((f) => f.variante === "APERCU") ??
      media.fichiers?.find((f) => f.variante === "MINIATURE") ??
      media.fichiers?.[0]
    return {
      appareil: media.appareil ?? null,
      datePrise: media.datePrise ?? null,
      dims: best?.largeur && best?.hauteur ? `${best.largeur} × ${best.hauteur} px` : null,
      taille: best?.tailleOctets ? `${(Number(best.tailleOctets) / 1024).toFixed(1)} Ko` : null,
      mime: best?.mimeType ?? null,
    }
  }, [media])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") p.onClose()
      else if (e.key === "ArrowLeft" && p.hasPrev) p.onPrev()
      else if (e.key === "ArrowRight" && p.hasNext) p.onNext()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  /* C'est <main id="main-scroll"> qui défile, pas le body */
  useEffect(() => {
    const el = document.getElementById("main-scroll") ?? document.body
    const prev = el.style.overflow
    el.style.overflow = "hidden"
    return () => {
      el.style.overflow = prev
    }
  }, [])

  const meta = [
    info.cat,
    info.nat,
    info.lang ? langLabel(info.lang) : null,
  ].filter(Boolean) as string[]

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Aperçu : ${title}`}
    >
      <div
        className="absolute inset-0 bg-black/85 backdrop-blur-sm"
        onClick={p.onClose}
      />
      <div className="relative grid max-h-[94vh] w-full max-w-6xl grid-cols-1 overflow-hidden bg-white shadow-2xl lg:grid-cols-[3fr_2fr]">
        <div className="relative flex min-h-[260px] items-center justify-center bg-[#0c0c0e] lg:min-h-[520px]">
          {src ? (
            <img
              src={src}
              alt={title}
              className="max-h-[60vh] w-full object-contain lg:max-h-[94vh]"
            />
          ) : (
            <div className="h-40 w-40 animate-pulse bg-[#1c1c1f]" />
          )}
          {p.hasPrev && (
            <button
              onClick={p.onPrev}
              aria-label="Photo précédente"
              className={`absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm hover:bg-black/80 ${FOCUS}`}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
          )}
          {p.hasNext && (
            <button
              onClick={p.onNext}
              aria-label="Photo suivante"
              className={`absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm hover:bg-black/80 ${FOCUS}`}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          )}
          <button
            onClick={p.onFullscreen}
            disabled={!src}
            aria-label="Plein écran"
            className={`absolute bottom-3 left-3 rounded-md bg-black/60 px-3 py-1.5 text-[12px] text-white backdrop-blur-sm hover:bg-black/80 disabled:opacity-50 ${FOCUS}`}
          >
            Plein écran
          </button>
          <span className="absolute bottom-3 right-3 rounded-md bg-black/60 px-2 py-1 font-mono text-[11px] tabular-nums text-white">
            {p.position}
          </span>
        </div>

        <div className="flex max-h-[94vh] flex-col overflow-y-auto p-6 text-[#0c0c0e] md:p-8">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              {meta.length > 0 && (
                <p className="mb-2 text-[12px] uppercase tracking-[0.15em] text-[#71717a]">
                  {meta.join(" · ")}
                </p>
              )}
              <h2 className="font-serif text-2xl leading-tight md:text-3xl">
                {title}
              </h2>
            </div>
            <button
              autoFocus
              onClick={p.onClose}
              aria-label="Fermer"
              className={`h-9 w-9 shrink-0 rounded-md border border-[#e5e5e5] bg-white text-[#0c0c0e] hover:border-[#0c0c0e] ${FOCUS}`}
            >
              ✕
            </button>
          </div>

          <p className="mt-2 text-sm text-[#71717a]">
            {media.nomAuteur ?? "—"}
            {media.creeLe ? ` · ${formatDate(media.creeLe)}` : ""}
          </p>

          <p className="mt-5 text-[14px] leading-[1.75] text-[#3f3f46]">
            {media.description || "Aucune description pour cette photo."}
          </p>

          {/* Carte de localisation (remplace les coordonnées GPS brutes) */}
          {media.gpsLatitude != null && media.gpsLongitude != null && (
            <GpsMap lat={media.gpsLatitude} lon={media.gpsLongitude} />
          )}

          {/* Classification (ancien bouton « Détails techniques ») */}
          {classif && (classif.categorieLibelle || classif.natureLibelle || (classif.motsCles?.length ?? 0) > 0) && (
            <div className="mt-3 rounded-lg border border-[#e5e5e5] px-3 py-2">
              <p className="text-[10px] uppercase tracking-[0.15em] text-[#71717a] mb-2">
                Classification
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                {classif.categorieLibelle && (
                  <span className="rounded-full border border-[#e5e5e5] bg-[#f5f5f5] px-2.5 py-1">
                    {classif.categorieLibelle}
                  </span>
                )}
                {classif.natureLibelle && (
                  <span className="rounded-full border border-[#e5e5e5] bg-[#f5f5f5] px-2.5 py-1">
                    {classif.natureLibelle}
                  </span>
                )}
                {(classif.motsCles ?? []).slice(0, 12).map((t) => (
                  <button
                    key={t}
                    onClick={() => p.onTag(t)}
                    className={`rounded-full border border-[#e5e5e5] bg-white px-2.5 py-1 text-[#3f3f46] hover:border-[#0c0c0e] ${FOCUS}`}
                  >
                    #{t}
                  </button>
                ))}
              </div>
            </div>
          )}


          <div className="mt-3 rounded-lg border border-[#e5e5e5] px-3 py-2">
            <p className="text-[10px] uppercase tracking-[0.15em] text-[#71717a] mb-2">
              Détails techniques
            </p>
            <table className="w-full text-[12px]">
              <tbody>
                {(
                  [
                    ["Appareil", tech.appareil],
                    ["Prise de vue", tech.datePrise ? formatDate(tech.datePrise) : null],
                    ["Dimensions", tech.dims],
                    ["Taille", tech.taille],
                    ["Format", tech.mime],
                  ] as const
                ).map(([k, v]) =>
                  v ? (
                    <tr key={k}>
                      <td className="py-1 pr-3 text-[#71717a] w-2/5">{k}</td>
                      <td className="py-1 font-mono text-[#0c0c0e]">{v}</td>
                    </tr>
                  ) : null,
                )}
              </tbody>
            </table>
          </div>

          {info.tags.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {info.tags.map((t) => (
                <button
                  key={t}
                  onClick={() => p.onTag(t)}
                  className={`rounded-full border border-[#e5e5e5] bg-[#f5f5f5] px-2.5 py-1 text-[12px] text-[#3f3f46] hover:border-[#0c0c0e] ${FOCUS}`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          <div className="mt-auto space-y-4 border-t border-[#e5e5e5] pt-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.15em] text-[#71717a]">
                  Prix (licence Web)
                </p>
                <p className="font-serif text-3xl tabular-nums text-[#0c0c0e]">
                  {forSale ? formatPrice(media) : "—"}
                </p>
              </div>
              <label className="text-[12px] text-[#71717a]">
                Licence
                <select
                  value={p.licence}
                  onChange={(e) => p.onLicence(e.target.value)}
                  disabled={p.inCart || p.owned}
                  className={`${FIELD} mt-1 block px-3 py-2`}
                >
                  {LICENCES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-[12px] text-[#71717a]">
              Le prix définitif selon la licence est calculé au panier.
            </p>

            <div className="flex gap-2">
              <button
                onClick={p.onAdd}
                disabled={p.adding || p.owned || !forSale}
                className={`flex-1 rounded-md py-3 text-sm font-medium ${
                  p.owned || !forSale
                    ? "bg-[#e5e5e5] text-[#71717a]"
                    : p.inCart
                      ? BTN_OUTLINE
                      : BTN_PRIMARY
                }`}
              >
                {p.owned
                  ? "Déjà acquis"
                  : p.inCart
                    ? "Voir le panier"
                    : p.adding
                      ? "Ajout…"
                      : "Ajouter au panier"}
              </button>
              {forSale && !p.owned && (
                <button
                  onClick={p.onBuy}
                  disabled={p.adding}
                  className={`rounded-md px-4 py-3 text-sm font-medium ${
                    p.inCart ? BTN_PRIMARY : BTN_OUTLINE
                  }`}
                >
                  Acheter maintenant
                </button>
              )}
              <button
                onClick={p.onFav}
                aria-pressed={p.isFav}
                aria-label={
                  p.isFav ? "Retirer des favoris" : "Ajouter aux favoris"
                }
                className={`flex h-11 w-11 items-center justify-center rounded-md border border-[#e5e5e5] hover:bg-[#f5f5f5] ${FOCUS} ${
                  p.isFav ? "text-[#0c0c0e]" : "text-[#71717a]"
                }`}
              >
                <Heart filled={p.isFav} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════ Séries ═══════════════════════════ */
interface SeriesViewProps {
  series: MediaSerieDto[]
  srcs: Record<number, string>
  loadSrc: (id: number) => Promise<void>
  known: Set<number>
  onOpenMedia: (id: number) => void
  onFilter: (idSerie: number) => void
}

function SeriesView({
  series,
  srcs,
  loadSrc,
  known,
  onOpenMedia,
  onFilter,
}: SeriesViewProps) {
  const [open, setOpen] = useState<MediaSerieDto | null>(null)
  const [items, setItems] = useState<MediaSerieItemDto[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    series.forEach((s) => {
      if (s.idMediaReference) loadSrc(s.idMediaReference)
    })
  }, [series, loadSrc])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setBusy(true)
    mediaSerieService
      .items(open.idSerie)
      .then((it) => {
        if (cancelled) return
        const sorted = [...it].sort((a, b) =>
          a.datePrise.localeCompare(b.datePrise),
        )
        setItems(sorted)
        sorted.forEach((i) => loadSrc(i.idMedia))
      })
      .catch(() => {
        if (!cancelled) setItems([])
      })
      .finally(() => {
        if (!cancelled) setBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, loadSrc])

  const years = useMemo(() => {
    const map = new Map<number, MediaSerieItemDto[]>()
    items.forEach((i) => map.set(i.annee, [...(map.get(i.annee) ?? []), i]))
    return [...map.entries()].sort((a, b) => a[0] - b[0])
  }, [items])

  if (!open) {
    return (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {series.map((s) => {
          const cover = s.idMediaReference ? srcs[s.idMediaReference] : ""
          return (
            <button
              key={s.idSerie}
              onClick={() => setOpen(s)}
              className={`group overflow-hidden border border-[#e5e5e5] bg-white/80 text-left backdrop-blur-sm transition hover:border-[#0c0c0e] ${FOCUS}`}
            >
              <div className="aspect-[16/9] overflow-hidden bg-[#f5f5f5]">
                {cover ? (
                  <img
                    src={cover}
                    alt=""
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="h-full w-full bg-[#f5f5f5]" />
                )}
              </div>
              <div className="p-4">
                <p className="font-serif text-lg text-[#0c0c0e]">{s.titre}</p>
                {s.description && (
                  <p className="mt-1 line-clamp-2 text-[13px] text-[#71717a]">
                    {s.description}
                  </p>
                )}
                <p className="mt-3 font-mono text-[11px] text-[#a1a1aa]">
                  {s.nbItems} photo{s.nbItems !== 1 ? "s" : ""}
                  {s.debut
                    ? ` · ${s.debut.slice(0, 4)}${
                        s.fin && s.fin.slice(0, 4) !== s.debut.slice(0, 4)
                          ? `–${s.fin.slice(0, 4)}`
                          : ""
                      }`
                    : ""}
                </p>
              </div>
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className="border border-[#e5e5e5] bg-white/85 p-5 backdrop-blur-sm md:p-8">
      <button
        onClick={() => {
          setOpen(null)
          setItems([])
        }}
        className={`mb-5 text-[13px] text-[#71717a] hover:text-[#0c0c0e] ${FOCUS}`}
      >
        ← Toutes les séries
      </button>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="font-serif text-3xl text-[#0c0c0e]">{open.titre}</h2>
          {open.description && (
            <p className="mt-2 text-sm leading-relaxed text-[#3f3f46]">
              {open.description}
            </p>
          )}
        </div>
        <button
          onClick={() => onFilter(open.idSerie)}
          className={`rounded-md px-4 py-2.5 text-[13px] ${BTN_PRIMARY}`}
        >
          Voir dans la galerie
        </button>
      </div>

      {busy ? (
        <p className="text-sm text-[#71717a]">Chargement de la chronologie…</p>
      ) : years.length === 0 ? (
        <p className="text-sm text-[#71717a]">
          Cette série ne contient pas encore de photo.
        </p>
      ) : (
        years.map(([year, list]) => (
          <section key={year} className="mb-8 last:mb-0">
            <h3 className="mb-3 border-b border-[#e5e5e5] pb-2 font-serif text-xl text-[#0c0c0e]">
              {year}
            </h3>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {list.map((i) => {
                const canOpen = known.has(i.idMedia)
                return (
                  <figure
                    key={i.idItem}
                    className="overflow-hidden border border-[#e5e5e5] bg-white"
                  >
                    <button
                      disabled={!canOpen}
                      onClick={() => onOpenMedia(i.idMedia)}
                      className={`block aspect-[4/3] w-full overflow-hidden bg-[#f5f5f5] ${
                        canOpen ? "cursor-pointer" : "cursor-default"
                      } ${FOCUS}`}
                    >
                      {srcs[i.idMedia] ? (
                        <img
                          src={srcs[i.idMedia]}
                          alt={i.mediaTitre ?? ""}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full animate-pulse bg-[#f5f5f5]" />
                      )}
                    </button>
                    <figcaption className="p-3 text-[12px]">
                      <p className="truncate text-[#0c0c0e]">
                        {i.mediaTitre ?? `Media #${i.idMedia}`}
                      </p>
                      <p className="mt-0.5 text-[#71717a]">
                        {i.saisonLibelle} · {formatDate(i.datePrise)}
                        {i.estReference && (
                          <span className="ml-2 text-[#0c0c0e]">Référence</span>
                        )}
                      </p>
                    </figcaption>
                  </figure>
                )
              })}
            </div>
          </section>
        ))
      )}
    </div>
  )
}

/* ═══════════════════════════ Page ═══════════════════════════ */
export default function CatalogPage() {
  const {
    setPage,
    setSelectedPhoto,
    user,
    addToCart,
    refreshCart,
    cart,
    cartTotal,
    cartDevise,
    orders,
    favorites,
    toggleFavorite,
    pageQuery: search,
    setPageQuery: setSearch,
  } = useApp()
  const { toast } = useToast()

  /* Données */
  const [medias, setMedias] = useState<Media[]>([])
  const [srcs, setSrcs] = useState<Record<number, string>>({})
  const [cls, setCls] = useState<Record<string, MediaClassificationDto>>({})
  const [series, setSeries] = useState<MediaSerieDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  /* Ratios mesurés sur les images réellement chargées (id → largeur/hauteur) */
  const [measured, setMeasured] = useState<Record<number, number>>({})

  /* Filtres */
  const [view, setView] = useState<"galerie" | "series">("galerie")
  const [layoutMode, setLayoutMode] = useState<"grid" | "list">("grid")
  const [sort, setSort] = useState<SortValue>(() => {
    const v = readParam("sort", "recent")
    return SORTS.some((s) => s.value === v) ? v as SortValue : "recent"
  })
  const [onlyForSale, setOnlyForSale] = useState(true)
  const [category, setCategory] = useState(() => readParam("cat", "Tous"))
  const [nature, setNature] = useState(() => readParam("nat", ""))
  const [langue, setLangue] = useState("")
  const [tag, setTag] = useState("")
  const [serieId, setSerieId] = useState<number | null>(null)
  const [serieIds, setSerieIds] = useState<Set<number> | null>(null)
  const [favOnly, setFavOnly] = useState(() => readParam("fav", "") === "1")
  const [pmin, setPmin] = useState("")
  const [pmax, setPmax] = useState("")
  const [advOpen, setAdvOpen] = useState(false)
  const [visible, setVisible] = useState(PAGE_SIZE)

  /* Interactions */
  const [qvId, setQvId] = useState<number | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [licence, setLicence] = useState("WEB")
  const [addingId, setAddingId] = useState<number | null>(null)

  /* Fond : deux calques en fondu enchaîné */
  const [slots, setSlots] = useState<Slots>({ a: null, b: null, front: "a" })
  const bgPos = useRef(-1)
  const bgBad = useRef(new Set<string>())

  /* Diaporama des vignettes de la barre d'outils */
  const [chipStart, setChipStart] = useState(0)

  const alive = useRef(true)
  const srcReq = useRef(new Set<number>())
  const srcQueue = useRef<Array<() => Promise<void>>>([])
  const srcActive = useRef(0)
  const clsReq = useRef(new Set<number>())
  const searchRef = useRef<HTMLInputElement | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)

  /* Ratio utilisé pour répartir les cartes : figé à la première apparition pour éviter les sauts de colonne */
  const layoutRatios = useRef(new Map<number, number>())

  const colCount = useColumnCount(gridRef)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    const q = readParam("q", "")
    if (q) setSearch(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ── Résolution d'URL signée : APERCU puis MINIATURE, 6 requêtes en parallèle au maximum ── */
  const pump = useCallback(() => {
    while (srcActive.current < SRC_CONCURRENCY && srcQueue.current.length > 0) {
      const job = srcQueue.current.shift()!
      srcActive.current++
      job().finally(() => {
        srcActive.current--
        pump()
      })
    }
  }, [])

  const loadSrc = useCallback(
    (
      id: number,
      variantes: string[] = ["APERCU", "MINIATURE"],
    ): Promise<void> => {
      if (srcReq.current.has(id)) return Promise.resolve()
      srcReq.current.add(id)
      return new Promise<void>((resolve) => {
        srcQueue.current.push(async () => {
          let ok = false
          for (const v of variantes) {
            try {
              const u = (await resolveMediaSrc(id, v as any)) as string
              if (u) {
                if (alive.current)
                  setSrcs((p) => ({ ...p, [id]: fixLocalHost(u) }))
                ok = true
                break
              }
            } catch {
              /* variante suivante */
            }
          }
          if (!ok) srcReq.current.delete(id) // un nouvel appel pourra réessayer
          resolve()
        })
        pump()
      })
    },
    [pump],
  )

  /* Chargement paginé */
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    ;(async () => {
      try {
        const all: Media[] = []
        for (let p = 0; p < MAX_SERVER_PAGES; p++) {
          const res = await mediaApi.search({
            typeMedia: "PHOTO",
            statut: "PRET",
            page: p,
            size: SERVER_PAGE,
          })
          if (cancelled) return
          const items: Media[] = res.content ?? []
          all.push(...items)
          setMedias([...all])
          if (p === 0) setLoading(false)
          items.forEach((m) => {
            const order = ["APERCU", "MINIATURE"].filter((v) =>
              m.fichiers?.some((f) => f.variante === v),
            )
            loadSrc(m.idMedia, order.length ? order : undefined)
          })
          if (items.length < SERVER_PAGE) break
        }
      } catch (e: any) {
        if (cancelled) return
        setError(
          e?.message ?? "Chargement impossible. Vérifiez votre connexion.",
        )
        setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [reload, loadSrc])

  /* Classification */
  useEffect(() => {
    const missing = medias
      .map((m) => m.idMedia)
      .filter((id) => !clsReq.current.has(id))
    if (!missing.length) return
    missing.forEach((id) => clsReq.current.add(id))
    ;(async () => {
      for (let i = 0; i < missing.length; i += 50) {
        try {
          const r = await mediaClassificationService.getMany(
            missing.slice(i, i + 50),
          )
          if (alive.current) setCls((p) => ({ ...p, ...r }))
        } catch {
          /* visiteur : repli */
        }
      }
    })()
  }, [medias])

  /* Séries */
  useEffect(() => {
    mediaSerieService
      .list()
      .then((s) => {
        if (alive.current) setSeries(s)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (serieId == null) {
      setSerieIds(null)
      return
    }
    let cancelled = false
    mediaSerieService
      .items(serieId)
      .then((it) => {
        if (!cancelled) setSerieIds(new Set(it.map((x) => x.idMedia)))
      })
      .catch(() => {
        if (!cancelled) {
          setSerieIds(new Set())
          toast("Série indisponible.", "error")
        }
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serieId])

  const info = useCallback(
    (m: Media): Info => {
      const c = cls[String(m.idMedia)]
      return {
        cat: c?.categorieLibelle ?? m.liens?.[0]?.role ?? null,
        nat: c?.natureLibelle ?? null,
        lang: c?.langue ?? null,
        tags: c?.motsCles ?? [],
      }
    },
    [cls],
  )

  const forSaleList = useMemo(() => medias.filter(isForSale), [medias])
  const baseList = onlyForSale ? forSaleList : medias

  const catFacet = useMemo(
    () => facet(baseList, (m) => info(m).cat),
    [baseList, info],
  )
  const natFacet = useMemo(
    () => facet(baseList, (m) => info(m).nat),
    [baseList, info],
  )
  const langFacet = useMemo(
    () => facet(baseList, (m) => info(m).lang),
    [baseList, info],
  )
  const tagFacet = useMemo(
    () => facet(baseList, (m) => info(m).tags),
    [baseList, info],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const lo = pmin !== "" ? Number(pmin) : null
    const hi = pmax !== "" ? Number(pmax) : null
    let list = baseList.filter((m) => {
      const i = info(m)
      if (category !== "Tous" && i.cat !== category) return false
      if (nature && i.nat !== nature) return false
      if (langue && i.lang !== langue) return false
      if (tag && !i.tags.includes(tag)) return false
      if (serieId != null && serieIds && !serieIds.has(m.idMedia)) return false
      if (favOnly && !favorites.includes(String(m.idMedia))) return false
      if (lo != null && (webPrice(m) ?? 0) < lo) return false
      if (hi != null && (webPrice(m) ?? 0) > hi) return false
      if (q) {
        const hay = [m.titre, m.description, m.nomAuteur, i.cat, ...i.tags]
          .join(" ")
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    list = [...list]
    switch (sort) {
      case "recent":
        list.sort((a, b) => (b.creeLe ?? "").localeCompare(a.creeLe ?? ""))
        break
      case "oldest":
        list.sort((a, b) => (a.creeLe ?? "").localeCompare(b.creeLe ?? ""))
        break
      case "price-asc":
        list.sort((a, b) => (webPrice(a) ?? 0) - (webPrice(b) ?? 0))
        break
      case "price-desc":
        list.sort((a, b) => (webPrice(b) ?? 0) - (webPrice(a) ?? 0))
        break
      case "title":
        list.sort((a, b) => (a.titre ?? "").localeCompare(b.titre ?? "", "fr"))
        break
    }
    return list
  }, [
    baseList,
    info,
    search,
    category,
    nature,
    langue,
    tag,
    serieId,
    serieIds,
    favOnly,
    favorites,
    pmin,
    pmax,
    sort,
  ])

  useEffect(() => {
    setVisible(PAGE_SIZE)
  }, [
    search,
    category,
    nature,
    langue,
    tag,
    serieId,
    favOnly,
    pmin,
    pmax,
    sort,
    onlyForSale,
  ])

  /* Filtres actifs */
  const serieTitle = series.find((s) => s.idSerie === serieId)?.titre ?? "Série"
  const chips = [
    search && { k: "q", label: `« ${search} »`, clear: () => setSearch("") },
    category !== "Tous" && {
      k: "cat",
      label: category,
      clear: () => setCategory("Tous"),
    },
    nature && { k: "nat", label: nature, clear: () => setNature("") },
    langue && {
      k: "lang",
      label: langLabel(langue),
      clear: () => setLangue(""),
    },
    tag && { k: "tag", label: `#${tag}`, clear: () => setTag("") },
    serieId != null && {
      k: "serie",
      label: serieTitle,
      clear: () => setSerieId(null),
    },
    favOnly && { k: "fav", label: "Favoris", clear: () => setFavOnly(false) },
    (pmin !== "" || pmax !== "") && {
      k: "prix",
      label: `Prix ${pmin || "0"} – ${pmax || "∞"}`,
      clear: () => {
        setPmin("")
        setPmax("")
      },
    },
  ].filter(Boolean) as { k: string; label: string; clear: () => void }[]

  const advCount = [
    nature,
    langue,
    tag,
    serieId != null,
    favOnly,
    pmin !== "" || pmax !== "",
  ].filter(Boolean).length
  const resetAll = () => {
    setSearch("")
    setCategory("Tous")
    setNature("")
    setLangue("")
    setTag("")
    setSerieId(null)
    setFavOnly(false)
    setPmin("")
    setPmax("")
  }

  /* URL partageable */
  useEffect(() => {
    try {
      const url = new URL(window.location.href)
      const put = (k: string, v: string, d: string) =>
        v && v !== d ? url.searchParams.set(k, v) : url.searchParams.delete(k)
      put("q", search, "")
      put("cat", category, "Tous")
      put("nat", nature, "")
      put("sort", sort, "recent")
      put("fav", favOnly ? "1" : "", "")
      window.history.replaceState(window.history.state, "", url.toString())
    } catch {
      /* noop */
    }
  }, [search, category, nature, sort, favOnly])

  useEffect(
    () => () => {
      try {
        const url = new URL(window.location.href)
        ;["q", "cat", "nat", "sort", "fav"].forEach((k) =>
          url.searchParams.delete(k),
        )
        window.history.replaceState(window.history.state, "", url.toString())
      } catch {
        /* noop */
      }
    },
    [],
  )

  /* Raccourci « / » */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) &&
        qvId == null
      ) {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [qvId])

  /* ═══════════ Fond dynamique ═══════════ */
  const gallery = useMemo(
    () =>
      medias
        .slice(0, BG_MAX_IMAGES)
        .map((m) => srcs[m.idMedia])
        .filter(Boolean) as string[],
    [medias, srcs],
  )
  const galleryRef = useRef<string[]>([])
  galleryRef.current = gallery

  /** Précharge l'image suivante puis l'affiche dans le calque caché ; une URL refusée est écartée */
  const advanceBg = useCallback(function step(tries = 0): void {
    const pool = galleryRef.current.filter((u) => !bgBad.current.has(u))
    if (pool.length === 0) return
    bgPos.current = (bgPos.current + 1) % pool.length
    const url = pool[bgPos.current]
    const img = new Image()
    img.onload = () =>
      setSlots((s) =>
        s[s.front] === url
          ? s
          : s.front === "a"
            ? { ...s, b: url, front: "b" as const }
            : { ...s, a: url, front: "a" as const },
      )
    img.onerror = () => {
      bgBad.current.add(url)
      if (tries < 3) step(tries + 1)
    }
    img.src = url
  }, [])

  useEffect(() => {
    if (gallery.length > 0 && slots.a === null && slots.b === null) advanceBg()
  }, [gallery.length, slots.a, slots.b, advanceBg])

  const multiBg = gallery.length > 1
  useEffect(() => {
    if (!multiBg) return
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    const it = setInterval(() => {
      if (!document.hidden) advanceBg()
    }, BG_INTERVAL)
    return () => clearInterval(it)
  }, [multiBg, advanceBg])

  /* ═══════════ Diaporama des vignettes de la barre d'outils ═══════════ */
  useEffect(() => {
    if (gallery.length <= CHIP_SLOTS) return
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    const it = setInterval(() => {
      if (document.hidden) return
      setChipStart((s) => (s + 1) % gallery.length)
    }, CHIP_INTERVAL)
    return () => clearInterval(it)
  }, [gallery.length])

  const chipImages = useMemo(() => {
    if (gallery.length === 0) return [] as string[]
    return Array.from(
      { length: Math.min(CHIP_SLOTS, gallery.length) },
      (_, i) => gallery[(chipStart + i) % gallery.length],
    )
  }, [gallery, chipStart])

  /* ═══════════ Mosaïque : ratio réel de chaque image ═══════════ */

  /** Mesure reçue d'une image chargée (ignore les variations négligeables pour éviter des rendus inutiles) */
  const onMeasure = useCallback((id: number, r: number) => {
    setMeasured((p) =>
      p[id] !== undefined && Math.abs(p[id] - r) < 0.01 ? p : { ...p, [id]: r },
    )
  }, [])

  /** Priorité : mesure sur l'image affichée > dimensions du serveur > carré */
  const ratioFor = useCallback(
    (m: Media) => clampRatio(measured[m.idMedia] ?? metaRatio(m) ?? 1),
    [measured],
  )

  const shown = useMemo(() => filtered.slice(0, visible), [filtered, visible])

  /** Répartition en colonnes : chaque carte va dans la colonne la plus courte (ordre de lecture gauche → droite) */
  const columns = useMemo(() => {
    const n = Math.max(1, colCount)
    const cols: Media[][] = Array.from({ length: n }, () => [])
    const heights = new Array<number>(n).fill(0)
    shown.forEach((m) => {
      let r = layoutRatios.current.get(m.idMedia)
      if (r === undefined) {
        r = clampRatio(measured[m.idMedia] ?? metaRatio(m) ?? 1)
        layoutRatios.current.set(m.idMedia, r) // figé : une mesure tardive ne déplace plus la carte
      }
      let k = 0
      for (let i = 1; i < n; i++) if (heights[i] < heights[k] - 1e-6) k = i
      cols[k].push(m)
      heights[k] += 1 / r + 0.04
    })
    return cols
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, colCount])

  /* ═══════════ Panier ═══════════ */
  const inCartIds = useMemo(() => new Set(cart.map((i) => i.photo.id)), [cart])
  const isOwned = (m: Media) => orders.includes(String(m.idMedia))

  /** Ajoute au panier serveur (connecté) ou local (visiteur). Lève une erreur en cas d'échec. */
  const addCore = async (m: Media, lic: string) => {
    const photo = toPhoto(m, srcs[m.idMedia] ?? "", info(m))
    if (user && hasToken()) {
      await panierApi.ajouter(m.idMedia, lic)
      await refreshCart()
    } else {
      await addToCart(photo, lic)
    }
  }

  const handleAdd = async (m: Media, lic = "WEB") => {
    const id = String(m.idMedia)
    if (!isForSale(m)) {
      toast("Ce média n'est pas encore en vente.", "error")
      return
    }
    if (isOwned(m)) {
      toast("Vous avez déjà acquis ce média.")
      return
    }
    if (inCartIds.has(id)) {
      setPage("cart")
      return
    }
    setAddingId(m.idMedia)
    try {
      await addCore(m, lic)
      toast(`« ${m.titre ?? "Photo"} » ajouté au panier.`)
    } catch (err: any) {
      toast(`Échec : ${err?.message ?? "erreur"}`, "error")
    } finally {
      setAddingId(null)
    }
  }

  /** Achat direct : ajoute (si besoin) puis ouvre la page de paiement */
  const handleBuyNow = async (m: Media, lic = "WEB") => {
    const id = String(m.idMedia)
    if (!isForSale(m)) {
      toast("Ce média n'est pas encore en vente.", "error")
      return
    }
    if (isOwned(m)) {
      toast("Vous avez déjà acquis ce média.")
      return
    }
    if (inCartIds.has(id)) {
      setQvId(null)
      setPage("checkout")
      return
    }
    setAddingId(m.idMedia)
    try {
      await addCore(m, lic)
      setQvId(null)
      setPage("checkout")
    } catch (err: any) {
      toast(`Échec : ${err?.message ?? "erreur"}`, "error")
    } finally {
      setAddingId(null)
    }
  }

  const handleFav = (m: Media) => {
    const id = String(m.idMedia)
    const was = favorites.includes(id)
    toggleFavorite(id)
    toast(
      was ? "Retiré des favoris." : "Ajouté aux favoris.",
      was ? "info" : "success",
    )
  }

  const openDetail = (m: Media) => {
    setSelectedPhoto(toPhoto(m, srcs[m.idMedia] ?? "", info(m)))
    setPage("detail")
  }

  const openQuick = (id: number) => {
    setQvId(id)
    setLicence("WEB")
  }


  const qvMedia =
    qvId != null ? (medias.find((m) => m.idMedia === qvId) ?? null) : null
  const qvIdx = qvMedia
    ? filtered.findIndex((m) => m.idMedia === qvMedia.idMedia)
    : -1

  const known = useMemo(() => new Set(medias.map((m) => m.idMedia)), [medias])

  const renderCard = (m: Media) => (
    <MediaCard
      key={m.idMedia}
      media={m}
      src={srcs[m.idMedia] ?? ""}
      info={info(m)}
      list={layoutMode === "list"}
      ratio={ratioFor(m)}
      onMeasure={onMeasure}
      inCart={inCartIds.has(String(m.idMedia))}
      owned={isOwned(m)}
      adding={addingId === m.idMedia}
      isFav={favorites.includes(String(m.idMedia))}
      onQuick={() => openQuick(m.idMedia)}
      onDetail={() => openDetail(m)}
      onFav={() => handleFav(m)}
      onAdd={() => handleAdd(m)}
      onBuy={() => handleBuyNow(m)}
    />
  )

  return (
    <div className="relative min-h-screen w-full font-sans text-[#0c0c0e]">
      <style>{`
        @keyframes cat-rise { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
        .cat-rise { animation: cat-rise 0.6s cubic-bezier(0.16,1,0.3,1) both; }
        .cat-chips { scrollbar-width: none; }
        .cat-chips::-webkit-scrollbar { display: none; }
        @keyframes cat-chip-in { from { opacity: 0; transform: translateY(4px) scale(0.96) } to { opacity: 1; transform: none } }
        .cat-chip { animation: cat-chip-in 500ms ease-out both; }
        /* Mosaïque : cartes à angles droits */
        .cat-mosaic article { border-radius: 0 !important; }
        .cat-mosaic article img { border-radius: 0 !important; }
        @media (prefers-reduced-motion: reduce) {
          .cat-rise, .cat-chip { animation: none; }
          article img { transition: none !important; transform: none !important; }
        }
      `}</style>

      {/* ═══════════ FOND : diaporama (fondu enchaîné) + voile léger ═══════════ */}
      <div
        aria-hidden
        className="fixed inset-0 z-0 overflow-hidden"
        style={{ background: "#fafaf9" }}
      >
        {(["a", "b"] as const).map((k) =>
          slots[k] ? (
            <img
              key={k}
              src={slots[k]!}
              alt=""
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
              style={{
                opacity: slots.front === k ? 1 : 0,
                transition: "opacity 1600ms ease-in-out",
                willChange: "opacity",
              }}
            />
          ) : null,
        )}
        {slots.a === null && slots.b === null && (
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse at center, #f5f5f4 0%, #fafaf9 70%)",
            }}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, rgba(250,250,249,0.10) 0%, rgba(250,250,249,0.18) 40%, rgba(250,250,249,0.50) 100%)",
          }}
        />
      </div>

      {/* ═══════════ CONTENU ═══════════ */}
      <div className="relative z-[1]">
        {/* ── Barre d'outils ── */}
        <div className="sticky top-0 z-20 w-full pt-2 md:pt-3">
          <div className="mx-auto max-w-7xl px-5 md:px-8">
            <div className="w-full border-b border-[#e5e5e5]/70 bg-[#fafaf9]/60 backdrop-blur">
              <div className="relative">
                {/* Vignettes décoratives en diaporama */}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 left-0 z-0 hidden items-center overflow-hidden pl-1 xl:flex"
                >
                  <div
                    className="relative h-full"
                    style={{ width: "calc(40px + 2 * 24px)" }}
                  >
                    {chipImages.map((u, i) => (
                      <img
                        key={`${chipStart}-${i}-${u}`}
                        src={u}
                        alt=""
                        loading="lazy"
                        className="cat-chip absolute top-1/2 w-[40px] -translate-y-1/2 rounded-md border border-white/30 object-cover opacity-70 shadow-md"
                        style={{
                          left: `${i * 24}px`,
                          height: "78%",
                          zIndex: i + 1,
                          transform: `translateY(-50%) rotate(${(i - 1) * 4}deg)`,
                          animationDelay: `${i * 60}ms`,
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div className="relative z-10 space-y-2 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="hidden w-[120px] shrink-0 xl:block" />

                    <div
                      role="tablist"
                      aria-label="Affichage"
                      className="inline-flex shrink-0 rounded-md border border-[#e5e5e5] bg-white/90 p-0.5 text-[12px]"
                    >
                      {(["galerie", "series"] as const)
                        .filter((v) => v === "galerie" || series.length > 0)
                        .map((v) => (
                          <button
                            key={v}
                            role="tab"
                            aria-selected={view === v}
                            onClick={() => setView(v)}
                            className={`rounded px-3 py-1.5 transition ${FOCUS} ${
                              view === v
                                ? "bg-[#0c0c0e] text-white"
                                : "text-[#71717a] hover:text-[#0c0c0e]"
                            }`}
                          >
                            {v === "galerie"
                              ? "Galerie"
                              : `Séries (${series.length})`}
                          </button>
                        ))}
                    </div>

                    {view === "galerie" && (
                      <>
                        <div className="relative flex-1 min-w-[140px] md:hidden">
                          <svg
                            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#a1a1aa]"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          >
                            <circle cx="11" cy="11" r="8" />
                            <path d="m21 21-4.35-4.35" />
                          </svg>
                          <input
                            ref={searchRef}
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher…"
                            aria-label="Rechercher"
                            className={`${FIELD} w-full py-1.5 pl-8 pr-2.5 text-[13px]`}
                          />
                        </div>
                        <div className="hidden flex-1 md:block" />

                        <select
                          value={sort}
                          onChange={(e) => setSort(e.target.value as SortValue)}
                          aria-label="Trier"
                          className={`${FIELD} px-3 py-1.5 text-[12px] !w-auto`}
                        >
                          {SORTS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>

                        <div
                          className="inline-flex shrink-0 rounded-md border border-[#e5e5e5] bg-white/90 p-0.5 text-[12px]"
                          role="group"
                          aria-label="Disposition"
                        >
                          {(["grid", "list"] as const).map((l) => (
                            <button
                              key={l}
                              aria-pressed={layoutMode === l}
                              aria-label={l === "grid" ? "Mosaïque" : "Liste"}
                              onClick={() => setLayoutMode(l)}
                              className={`rounded px-2 py-1 transition ${FOCUS} ${
                                layoutMode === l
                                  ? "bg-[#0c0c0e] text-white"
                                  : "text-[#71717a] hover:text-[#0c0c0e]"
                              }`}
                            >
                              {l === "grid" ? (
                                <svg
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                >
                                  <rect x="3" y="3" width="7" height="7" />
                                  <rect x="14" y="3" width="7" height="7" />
                                  <rect x="3" y="14" width="7" height="7" />
                                  <rect x="14" y="14" width="7" height="7" />
                                </svg>
                              ) : (
                                <svg
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                >
                                  <line x1="3" y1="6" x2="21" y2="6" />
                                  <line x1="3" y1="12" x2="21" y2="12" />
                                  <line x1="3" y1="18" x2="21" y2="18" />
                                </svg>
                              )}
                            </button>
                          ))}
                        </div>

                        <button
                          onClick={() => setAdvOpen((o) => !o)}
                          aria-expanded={advOpen}
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-[12px] transition ${FOCUS} ${
                            advOpen
                              ? "border-[#0c0c0e] bg-[#0c0c0e]/5 text-[#0c0c0e]"
                              : "border-[#e5e5e5] bg-white/90 text-[#0c0c0e] hover:border-[#0c0c0e]/40"
                          }`}
                        >
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                          </svg>
                          <span className="hidden sm:inline">Filtres</span>
                          {advCount > 0 && (
                            <span className="rounded-full bg-[#0c0c0e] px-1.5 text-[10px] leading-tight text-white">
                              {advCount}
                            </span>
                          )}
                        </button>
                      </>
                    )}
                  </div>

                  {view === "galerie" && catFacet.length > 0 && (
                    <div
                      className="cat-chips -mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5"
                      role="tablist"
                      aria-label="Catégories"
                    >
                      {[
                        { value: "Tous", count: baseList.length },
                        ...catFacet,
                      ].map((c) => {
                        const active = category === c.value
                        return (
                          <button
                            key={c.value}
                            role="tab"
                            aria-selected={active}
                            onClick={() => setCategory(c.value)}
                            className={`shrink-0 rounded-full border px-3 py-1 text-[12px] transition ${FOCUS} ${
                              active
                                ? "border-[#0c0c0e] bg-[#0c0c0e] text-white"
                                : "border-[#e5e5e5] bg-white/90 text-[#71717a] hover:border-[#0c0c0e]/30 hover:text-[#0c0c0e]"
                            }`}
                          >
                            {c.value}
                            <span className="ml-1 font-mono text-[10px] opacity-60">
                              {c.count}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {view === "galerie" && advOpen && (
                    <div className="grid gap-2 border-t border-[#e5e5e5] pt-2 sm:grid-cols-2 lg:grid-cols-5">
                      <label className="text-[11px] text-[#71717a]">
                        Nature
                        <select
                          value={nature}
                          onChange={(e) => setNature(e.target.value)}
                          className={`${FIELD} mt-0.5 w-full px-2 py-1 text-[12px]`}
                        >
                          <option value="">Toutes</option>
                          {natFacet.map((n) => (
                            <option key={n.value} value={n.value}>
                              {n.value} ({n.count})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[11px] text-[#71717a]">
                        Langue
                        <select
                          value={langue}
                          onChange={(e) => setLangue(e.target.value)}
                          className={`${FIELD} mt-0.5 w-full px-2 py-1 text-[12px]`}
                        >
                          <option value="">Toutes</option>
                          {langFacet.map((l) => (
                            <option key={l.value} value={l.value}>
                              {langLabel(l.value)} ({l.count})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[11px] text-[#71717a]">
                        Série
                        <select
                          value={serieId ?? ""}
                          onChange={(e) =>
                            setSerieId(
                              e.target.value ? Number(e.target.value) : null,
                            )
                          }
                          className={`${FIELD} mt-0.5 w-full px-2 py-1 text-[12px]`}
                        >
                          <option value="">Toutes</option>
                          {series.map((s) => (
                            <option key={s.idSerie} value={s.idSerie}>
                              {s.titre}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="text-[11px] text-[#71717a]">
                        Prix
                        <div className="mt-0.5 flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={pmin}
                            onChange={(e) => setPmin(e.target.value)}
                            placeholder="Min"
                            aria-label="Prix minimum"
                            className={`${FIELD} w-full px-2 py-1 text-[12px]`}
                          />
                          <input
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={pmax}
                            onChange={(e) => setPmax(e.target.value)}
                            placeholder="Max"
                            aria-label="Prix maximum"
                            className={`${FIELD} w-full px-2 py-1 text-[12px]`}
                          />
                        </div>
                      </div>
                      <div className="flex flex-col justify-end gap-1 text-[12px] text-[#3f3f46]">
                        <label className="inline-flex cursor-pointer select-none items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={onlyForSale}
                            onChange={(e) => setOnlyForSale(e.target.checked)}
                            className="h-3.5 w-3.5 accent-[#0c0c0e]"
                          />
                          En vente uniquement
                        </label>
                        <label className="inline-flex cursor-pointer select-none items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={favOnly}
                            onChange={(e) => setFavOnly(e.target.checked)}
                            className="h-3.5 w-3.5 accent-[#0c0c0e]"
                          />
                          Mes favoris ({favorites.length})
                        </label>
                      </div>

                      {tagFacet.length > 0 && (
                        <div className="col-span-full flex flex-wrap gap-1">
                          {tagFacet.slice(0, 14).map((t) => (
                            <button
                              key={t.value}
                              aria-pressed={tag === t.value}
                              onClick={() =>
                                setTag(tag === t.value ? "" : t.value)
                              }
                              className={`rounded-full border px-2 py-0.5 text-[11px] transition ${FOCUS} ${
                                tag === t.value
                                  ? "border-[#0c0c0e] bg-[#0c0c0e]/10 text-[#0c0c0e]"
                                  : "border-[#e5e5e5] bg-white/90 text-[#71717a] hover:text-[#0c0c0e]"
                              }`}
                            >
                              #{t.value}
                              <span className="ml-1 font-mono opacity-60">
                                {t.count}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {view === "galerie" && chips.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 border-t border-[#e5e5e5] pt-2">
                      {chips.map((c) => (
                        <button
                          key={c.k}
                          onClick={c.clear}
                          aria-label={`Retirer le filtre ${c.label}`}
                          className={`inline-flex items-center gap-1 rounded-full border border-[#0c0c0e]/30 bg-[#0c0c0e]/5 px-2 py-0.5 text-[11px] text-[#0c0c0e] ${FOCUS}`}
                        >
                          <span className="truncate max-w-[140px]">
                            {c.label}
                          </span>
                          <span aria-hidden>✕</span>
                        </button>
                      ))}
                      <button
                        onClick={resetAll}
                        className={`text-[11px] text-[#71717a] underline-offset-2 hover:text-[#0c0c0e] hover:underline ${FOCUS}`}
                      >
                        Tout effacer
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Contenu */}
        <main
          ref={gridRef}
          className="mx-auto max-w-7xl scroll-mt-16 px-5 pb-28 pt-8 md:px-8"
        >
          {view === "series" ? (
            <SeriesView
              series={series}
              srcs={srcs}
              loadSrc={loadSrc}
              known={known}
              onOpenMedia={(id) => openQuick(id)}
              onFilter={(id) => {
                setSerieId(id)
                setView("galerie")
                setAdvOpen(true)
              }}
            />
          ) : (
            <>
              <p
                className="mb-6 inline-block rounded bg-white/60 px-2 py-1 font-mono text-xs text-[#52525b]"
                aria-live="polite"
              >
                {loading
                  ? "Chargement…"
                  : `${filtered.length} photo${
                      filtered.length !== 1 ? "s" : ""
                    }`}
              </p>

              {error && (
                <div
                  className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-red-200 bg-red-50/90 p-4"
                  role="alert"
                >
                  <p className="text-sm text-red-700">{error}</p>
                  <button
                    onClick={() => setReload((n) => n + 1)}
                    className={`rounded-md px-4 py-2 text-[13px] ${BTN_PRIMARY}`}
                  >
                    Réessayer
                  </button>
                </div>
              )}

              {loading ? (
                /* Squelettes à hauteurs variées, pour annoncer la mosaïque */
                <div
                  className="cat-mosaic flex items-start"
                  style={{ gap: COL_GAP }}
                >
                  {Array.from({ length: colCount }, (_, c) => (
                    <div
                      key={c}
                      className="flex min-w-0 flex-1 flex-col"
                      style={{ gap: COL_GAP }}
                    >
                      {SKELETON_RATIOS.filter((_, i) => i % colCount === c).map(
                        (r, i) => (
                          <div
                            key={i}
                            className="animate-pulse bg-[#1c1c1f]"
                            style={{ aspectRatio: `${r}` }}
                          />
                        ),
                      )}
                    </div>
                  ))}
                </div>
              ) : filtered.length === 0 && !error ? (
                <div className="border border-[#e5e5e5] bg-white/85 px-6 py-16 text-center">
                  <p className="font-serif text-2xl text-[#0c0c0e]">
                    Aucune photo ne correspond
                  </p>
                  <p className="mt-2 text-sm text-[#71717a]">
                    Modifiez la recherche ou retirez un filtre pour voir plus
                    d'images.
                  </p>
                  <button
                    onClick={resetAll}
                    className={`mt-6 rounded-md px-5 py-2.5 text-[13px] ${BTN_PRIMARY}`}
                  >
                    Réinitialiser les filtres
                  </button>
                </div>
              ) : (
                <>
                  {layoutMode === "grid" ? (
                    <div
                      className="cat-mosaic flex items-start"
                      style={{ gap: COL_GAP }}
                    >
                      {columns.map((col, ci) => (
                        <div
                          key={ci}
                          className="flex min-w-0 flex-1 flex-col"
                          style={{ gap: COL_GAP }}
                        >
                          {col.map(renderCard)}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-5">
                      {shown.map(renderCard)}
                    </div>
                  )}

                  {visible < filtered.length && (
                    <div className="mt-10 flex flex-col items-center gap-2">
                      <button
                        onClick={() => setVisible((v) => v + PAGE_SIZE)}
                        className={`rounded-md px-8 py-3 text-[13px] ${BTN_PRIMARY}`}
                      >
                        Afficher plus de photos
                      </button>
                      <span className="rounded bg-white/60 px-2 py-0.5 font-mono text-xs tabular-nums text-[#52525b]">
                        {shown.length} / {filtered.length}
                      </span>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>

      {/* Panier flottant */}
      {cart.length > 0 && qvId == null && (
        <button
          onClick={() => setPage("cart")}
          className={`fixed bottom-5 right-5 z-30 inline-flex items-center gap-3 rounded-full px-5 py-3 text-[13px] shadow-xl ${BTN_PRIMARY}`}
        >
          <span>Voir le panier</span>
          <span className="rounded-full bg-white/20 px-2 py-0.5 font-mono text-[11px] tabular-nums">
            {cart.length}
          </span>
          <span className="font-mono text-[12px] tabular-nums">
            {Number(cartTotal).toLocaleString("fr-FR")} {cartDevise}
          </span>
        </button>
      )}

      {/* Aperçu rapide */}
      {qvMedia && (
        <QuickView
          media={qvMedia}
          src={srcs[qvMedia.idMedia] ?? ""}
          info={info(qvMedia)}
          position={qvIdx >= 0 ? `${qvIdx + 1} / ${filtered.length}` : ""}
          inCart={inCartIds.has(String(qvMedia.idMedia))}
          owned={isOwned(qvMedia)}
          isFav={favorites.includes(String(qvMedia.idMedia))}
          adding={addingId === qvMedia.idMedia}
          licence={licence}
          onLicence={setLicence}
          hasPrev={qvIdx > 0}
          hasNext={qvIdx >= 0 && qvIdx < filtered.length - 1}
          onPrev={() => setQvId(filtered[qvIdx - 1].idMedia)}
          onNext={() => setQvId(filtered[qvIdx + 1].idMedia)}
          onClose={() => setQvId(null)}
          onAdd={() => handleAdd(qvMedia, licence)}
          onBuy={() => handleBuyNow(qvMedia, licence)}
          onFav={() => handleFav(qvMedia)}
          onFullscreen={() => setFullscreen(true)}
          onTag={(t) => {
            setTag(t)
            setQvId(null)
            setView("galerie")
            setAdvOpen(true)
          }}
        />
      )}



      {fullscreen && qvMedia && srcs[qvMedia.idMedia] && (
        <Lightbox
          photo={toPhoto(qvMedia, srcs[qvMedia.idMedia], info(qvMedia))}
          onClose={() => setFullscreen(false)}
        />
      )}
    </div>
  )
}
