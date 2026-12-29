import type { MouseEvent, SyntheticEvent } from "react"
import type { Media } from "../../services/referenceService"
import {
  BTN_OUTLINE,
  BTN_PRIMARY,
  FOCUS,
  formatDate,
  formatPrice,
  isForSale,
  type Info,
} from "../../utils/catalogMedia"
import { CartIcon, Heart } from "./icons"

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

export function MediaCard({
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

/** Carte OpenStreetMap centrée sur le point GPS du média (aucune clé API requise). */
