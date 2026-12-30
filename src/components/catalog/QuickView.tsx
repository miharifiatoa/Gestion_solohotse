import { useEffect, useMemo, useState } from "react"
import {
  mediaClassificationService,
  type MediaClassificationDto,
} from "../../services/mediaClassificationService"
import type { Media } from "../../services/referenceService"
import {
  BTN_OUTLINE,
  BTN_PRIMARY,
  FIELD,
  FOCUS,
  formatDate,
  formatPrice,
  isForSale,
  langLabel,
  type Info,
} from "../../utils/catalogMedia"
import { GpsMap } from "./GpsMap"
import { Heart } from "./icons"

const LICENCES = [
  { code: "WEB", label: "Web" },
  { code: "PRESSE", label: "Presse" },
  { code: "IMPRESSION", label: "Impression" },
  { code: "COMMERCIAL", label: "Commercial" },
  { code: "EXCLUSIVE", label: "Exclusive" },
]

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

export function QuickView(p: QuickProps) {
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

