import { useEffect, useState } from "react"
import { useApp } from "../context/AppContext"
import { useToast } from "../components/Toast"
import Lightbox from "../components/Lightbox"
import { ClassificationBadges } from "../components/adminUi"
import { getErrorMessage } from "../services/api"
import { mediaApi, type Media } from "../services/referenceService"
import { resolveMediaSrc } from "../services/mediaService"
import {
  mediaClassificationService,
  type MediaClassificationDto,
} from "../services/mediaClassificationService"
import { tarifApi, type Licence } from "../services/commerceService"
import {
  estimate,
  extractDevise,
  extractPrice,
  toPhoto,
  useCartActions,
  useLicences,
} from "../hooks/useStorefront"
import { fmtMoney } from "../services/deviseService"
import { fmtDate } from "../utils/formatters"

type PriceInfo = { value: number | null; devise: string; error?: string }
type Related = { media: Media; src: string }

const Stars = ({ value, size = 16 }: { value: number; size?: number }) => (
  <span className="inline-flex gap-0.5">
    {[1, 2, 3, 4, 5].map((s) => (
      <svg
        key={s}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={s <= Math.round(value) ? "var(--primary)" : "none"}
        stroke="var(--primary)"
        strokeWidth="2"
      >
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>
    ))}
  </span>
)

export default function PhotoDetailPage() {
  const {
    selectedPhoto,
    setPage,
    setSelectedPhoto,
    reviews,
    addReview,
    user,
    orders,
    favorites,
    toggleFavorite,
    setSelectedPhotographerId,
  } = useApp()
  const { toast } = useToast()
  const { licences, fromApi } = useLicences()
  const { add, addingId, inCart, owned } = useCartActions()

  const [media, setMedia] = useState<Media | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [cls, setCls] = useState<MediaClassificationDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [licence, setLicence] = useState("WEB")
  const [prices, setPrices] = useState<Record<string, PriceInfo>>({})
  const [related, setRelated] = useState<Related[]>([])

  const [reviewText, setReviewText] = useState("")
  const [reviewRating, setReviewRating] = useState(5)
  const [lightboxOpen, setLightboxOpen] = useState(false)

  const idMedia = selectedPhoto ? Number(selectedPhoto.id) : NaN
  const validId = !Number.isNaN(idMedia)

  /* ── 1. Média + image + classification (tolérant aux visiteurs) ── */
  useEffect(() => {
    if (!selectedPhoto?.id) return
    let cancelled = false
    setLoading(true)
    setError(null)
    setMedia(null)
    setCls(null)
    setPrices({})
    setRelated([])
    setSrc(selectedPhoto.unsplashId || null)
    ;(async () => {
      try {
        if (!validId) return
        let m: Media | undefined
        try {
          m = await mediaApi.get(idMedia)
        } catch {
          try {
            const page = await mediaApi.search({ q: "", page: 0, size: 200 })
            m = page.content.find((x) => x.idMedia === idMedia)
          } catch {
            /* visiteur : on garde selectedPhoto */
          }
        }
        if (cancelled) return
        if (!m) {
          if (!selectedPhoto.unsplashId) setError("Média introuvable")
          return
        }
        setMedia(m)

        mediaClassificationService.get(idMedia).then((c) => {
          if (!cancelled) setCls(c)
        })

        const f =
          m.fichiers?.find((x) => x.variante === "WEB") ??
          m.fichiers?.find((x) => x.variante === "MINIATURE") ??
          m.fichiers?.find((x) => x.variante === "ORIGINAL")
        if (f) {
          const url = await resolveMediaSrc(m.idMedia, f.variante as any).catch(
            () => null,
          )
          if (!cancelled && url) setSrc(url)
        }
      } catch (e: any) {
        if (!cancelled && !selectedPhoto.unsplashId)
          setError(e?.message ?? "Erreur de chargement")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPhoto?.id])

  useEffect(() => {
    if (!selectedPhoto) setPage("catalog")
  }, [selectedPhoto, setPage])

  /* ── 2. Prix exact par licence (GET /api/media/{id}/prix?licence=…) ── */
  useEffect(() => {
    if (loading || !validId || !fromApi) return
    let cancelled = false
    const devise = media?.devise ?? "EUR"
    Promise.all(
      licences.map((l) =>
        tarifApi
          .prix(idMedia, l.code)
          .then((row): [string, PriceInfo] => [
            l.code,
            { value: extractPrice(row), devise: extractDevise(row, devise) },
          ])
          .catch((e): [string, PriceInfo] => [
            l.code,
            { value: null, devise, error: getErrorMessage(e) },
          ]),
      ),
    ).then((entries) => {
      if (!cancelled) setPrices(Object.fromEntries(entries))
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, idMedia, licences, fromApi])

  /* ── 3. Médias liés : même catégorie ou même auteur ── */
  useEffect(() => {
    if (loading || !media) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await mediaApi.search({
          typeMedia: "PHOTO",
          statut: "PRET",
          page: 0,
          size: 100,
        })
        const pool = (res.content ?? []).filter(
          (m) => m.idMedia !== media.idMedia && m.prix != null,
        )
        const map = await mediaClassificationService
          .getMany(pool.map((m) => m.idMedia))
          .catch(() => ({}))
        const cat = cls?.categorieLibelle ?? null
        const picked = pool
          .filter(
            (m) =>
              m.nomAuteur === media.nomAuteur ||
              (cat &&
                (map as any)[String(m.idMedia)]?.categorieLibelle === cat),
          )
          .slice(0, 3)
        const out = await Promise.all(
          picked.map(async (m) => {
            const u = await resolveMediaSrc(m.idMedia, "MINIATURE").catch(() =>
              resolveMediaSrc(m.idMedia, "WEB").catch(() => ""),
            )
            return { media: m, src: u || "" }
          }),
        )
        if (!cancelled) setRelated(out)
      } catch {
        /* section facultative */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loading, media, cls?.categorieLibelle])

  if (!selectedPhoto) return null

  /* ── Valeurs dérivées ── */
  const current: Media =
    media ??
    {
      idMedia,
      titre: selectedPhoto.title,
      description: selectedPhoto.description,
      nomAuteur: selectedPhoto.photographer,
      prix: selectedPhoto.price > 0 ? selectedPhoto.price : null,
      devise: "EUR",
      creeLe: selectedPhoto.uploadedAt,
      fichiers: [],
      liens: [],
    } as unknown as Media

  const title = current.titre || "Sans titre"
  const author = current.nomAuteur ?? "—"
  const prixBase = current.prix ?? null
  const devise = current.devise ?? "EUR"
  const forSale = prixBase != null
  const isOwned = owned(current.idMedia)
  const isInCart = inCart(current.idMedia)
  const locked = isOwned || isInCart
  const isFav = favorites.includes(selectedPhoto.id)
  const adding = addingId === current.idMedia
  const tags = cls?.motsCles ?? []

  const priceOf = (l: Licence) => {
    const p = prices[l.code]
    if (p?.value != null) return { v: p.value, devise: p.devise, est: false }
    const e = fromApi ? estimate(prixBase, l) : null
    return e != null ? { v: e, devise, est: true } : null
  }
  const chosen = licences.find((l) => l.code === licence) ?? licences[0]
  const chosenPrice = chosen ? priceOf(chosen) : null
  const notSellable =
    Object.values(prices).length > 0 &&
    Object.values(prices).every((p) => p.value == null && p.error)

  const photoReviews = reviews.filter((r) => r.photoId === selectedPhoto.id)
  const hasPurchased = orders.includes(selectedPhoto.id)

  const submitReview = () => {
    if (!reviewText.trim() || !user) return
    addReview({
      photoId: selectedPhoto.id,
      user: user.name,
      rating: reviewRating,
      comment: reviewText,
      date: new Date().toISOString().slice(0, 10),
    })
    setReviewText("")
    setReviewRating(5)
    toast("Avis publié — merci pour votre retour !")
  }

  const handleAdd = () =>
    add(current, src ?? "", chosen?.code ?? "WEB", {
      category: cls?.categorieLibelle,
      keywords: tags,
    })
  const handleFav = () => {
    toggleFavorite(selectedPhoto.id)
    toast(
      isFav ? "Retiré des favoris." : "Ajouté aux favoris.",
      isFav ? "info" : "success",
    )
  }
  const openAuthor = () => {
    // Pas de page "photographer" dans Page : destination à confirmer (cf. LOT1.md).
    setSelectedPhotographerId(author)
  }
  const openRelated = (r: Related) => {
    setSelectedPhoto(toPhoto(r.media, r.src))
    window.scrollTo(0, 0)
  }

  const ctaLabel = isOwned
    ? "Déjà acquis"
    : isInCart
      ? "Voir le panier"
      : adding
        ? "Ajout…"
        : "Ajouter au panier"

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 md:px-10">
      <button
        onClick={() => setPage("catalog")}
        className="mb-8 flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="m15 18-6-6 6-6" />
        </svg>
        Retour au catalogue
      </button>

      {error && (
        <div
          className="mb-6 rounded-lg border border-border bg-secondary p-3 text-sm"
          style={{ color: "#f87171" }}
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        {/* Image */}
        <div
          className="group relative aspect-[4/3] cursor-zoom-in overflow-hidden rounded-lg bg-secondary"
          onClick={() => src && setLightboxOpen(true)}
        >
          {loading && !src ? (
            <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
              Chargement…
            </div>
          ) : src ? (
            <img
              src={src}
              alt={title}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
              Image indisponible
            </div>
          )}
        </div>

        {/* Infos */}
        <div className="flex flex-col">
          <ClassificationBadges classification={cls} maxMotsCles={0} />
          <h1 className="mb-3 mt-3 font-serif text-3xl leading-tight md:text-4xl">
            {title}
          </h1>
          <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
            {current.description || "Aucune description pour cette photo."}
          </p>

          <button
            onClick={openAuthor}
            className="mb-2 w-fit text-left text-sm hover:underline"
          >
            Par <span className="text-primary">{author}</span>
          </button>
          {current.creeLe && (
            <p className="mb-4 font-mono text-xs text-muted-foreground">
              {current.creeLe.slice(0, 10)}
              {cls?.langue ? ` · ${cls.langue.toUpperCase()}` : ""}
            </p>
          )}

          {tags.length > 0 && (
            <div className="mb-5 flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <span
                  key={t}
                  className="rounded border border-border bg-secondary/60 px-2 py-0.5 text-[12px] text-muted-foreground"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}

          {/* Licences */}
          <fieldset className="mt-2" disabled={locked || !forSale}>
            <legend className="mb-2 text-xs text-muted-foreground">
              Licence
            </legend>
            <div className="grid gap-2">
              {licences.map((l) => {
                const p = priceOf(l)
                const active = chosen?.code === l.code
                return (
                  <label
                    key={l.code}
                    className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${
                      active
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/50"
                    } ${
                      locked || !forSale ? "cursor-not-allowed opacity-60" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="licence"
                      className="mt-1 accent-[var(--primary)]"
                      checked={active}
                      onChange={() => setLicence(l.code)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        {l.libelle}
                      </span>
                      {l.description && (
                        <span className="block text-xs text-muted-foreground">
                          {l.description}
                        </span>
                      )}
                      <span className="block text-[11px] text-muted-foreground">
                        Fichier livré : {l.variante}
                        {l.exclusive ? " · exclusive" : ""}
                      </span>
                    </span>
                    <span className="font-mono text-sm tabular-nums text-primary">
                      {p
                        ? `${p.est ? "≈ " : ""}${fmtMoney(p.v, p.devise)}`
                        : "—"}
                    </span>
                  </label>
                )
              })}
            </div>
            {notSellable && (
              <p className="mt-2 text-xs" style={{ color: "#fbbf24" }}>
                Le serveur ne propose pas de prix pour ce média (non vendable
                ?).
              </p>
            )}
            {!fromApi && (
              <p className="mt-2 text-xs text-muted-foreground">
                Licences indisponibles : le prix sera calculé au panier.
              </p>
            )}
          </fieldset>

          {/* Prix + actions */}
          <div className="mt-auto flex items-center gap-3 border-t border-border pt-5">
            <div className="min-w-[110px]">
              <p className="font-mono text-3xl tabular-nums text-primary">
                {forSale
                  ? chosenPrice
                    ? `${
                        chosenPrice.est ? "≈ " : ""
                      }${fmtMoney(chosenPrice.v, chosenPrice.devise)}`
                    : fmtMoney(prixBase, devise)
                  : "—"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {forSale ? (chosenPrice?.devise ?? devise) : "Hors vente"}
              </p>
            </div>
            <button
              onClick={handleAdd}
              disabled={adding || isOwned || !forSale}
              className="flex-1 rounded-md bg-primary py-3 text-sm font-medium text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
            >
              {ctaLabel}
            </button>
            <button
              onClick={handleFav}
              aria-pressed={isFav}
              title={isFav ? "Retirer des favoris" : "Ajouter aux favoris"}
              className={`flex h-11 w-11 items-center justify-center rounded-md border border-border transition-colors hover:bg-secondary ${
                isFav ? "text-primary" : "text-muted-foreground"
              }`}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill={isFav ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>
          </div>
          {/* ── Détails techniques (repliable) ── */}
          {(current as any).appareil ||
          (current as any).datePrise ||
          (current as any).gpsLatitude ? (
            <details className="mt-6 rounded-lg border border-border bg-card p-4">
              <summary className="cursor-pointer text-sm font-medium">
                Détails techniques
              </summary>
              <table className="mt-3 w-full text-xs">
                <tbody>
                  {[
                    ["Appareil", (current as any).appareil],
                    [
                      "Date de prise",
                      (current as any).datePrise
                        ? fmtDate((current as any).datePrise)
                        : null,
                    ],
                    [
                      "Dimensions",
                      current.largeur && current.hauteur
                        ? `${current.largeur} × ${current.hauteur} px`
                        : null,
                    ],
                    [
                      "GPS",
                      (current as any).gpsLatitude != null
                        ? `${(current as any).gpsLatitude.toFixed(5)}, ${(current as any).gpsLongitude.toFixed(5)}`
                        : null,
                    ],
                    ["Fichiers", current.fichiers?.length ?? 0],
                    ["Langue", cls?.langue],
                  ]
                    .filter(([_, v]) => v != null && v !== "")
                    .map(([label, val]) => (
                      <tr
                        key={String(label)}
                        style={{ borderTop: "1px solid var(--border)" }}
                      >
                        <td className="py-1.5 pr-3 text-muted-foreground">
                          {label}
                        </td>
                        <td className="py-1.5 font-mono">{String(val)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>

              {(current as any).gpsLatitude != null && (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${(current as any).gpsLatitude}&mlon=${(current as any).gpsLongitude}#map=15/${(current as any).gpsLatitude}/${(current as any).gpsLongitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                >
                  Voir sur la carte →
                </a>
              )}
            </details>
          ) : null}
          {chosen && !isOwned && forSale && (
            <p className="mt-2 text-[11px] text-muted-foreground">
              Le prix définitif est figé par le serveur à l'ajout au panier.
            </p>
          )}
        </div>
      </div>

      {/* Médias liés */}
      {related.length > 0 && (
        <div className="mt-14">
          <h2 className="mb-6 font-serif text-2xl">Dans la même veine</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            {related.map((r) => (
              <button
                key={r.media.idMedia}
                onClick={() => openRelated(r)}
                className="group overflow-hidden rounded-lg border border-border bg-card text-left"
              >
                <div className="aspect-[4/3] overflow-hidden bg-secondary">
                  {r.src ? (
                    <img
                      src={r.src}
                      alt={r.media.titre ?? ""}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <div className="flex items-center justify-between p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {r.media.titre ?? "Sans titre"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {r.media.nomAuteur ?? "—"}
                    </p>
                  </div>
                  <span className="font-mono text-sm text-primary">
                    {fmtMoney(r.media.prix, r.media.devise)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Avis */}
      <div className="mt-14">
        <h2 className="mb-6 font-serif text-2xl">
          Avis clients{" "}
          <span className="ml-3 font-mono text-base text-muted-foreground">
            ({photoReviews.length})
          </span>
        </h2>
        {photoReviews.length === 0 && (
          <p className="mb-8 text-sm text-muted-foreground">
            Aucun avis pour le moment.
          </p>
        )}
        <div className="mb-8 space-y-4">
          {photoReviews.map((r, i) => (
            <div
              key={i}
              className="rounded-lg border border-border bg-card p-4"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-medium">
                  {r.user} <Stars value={r.rating} size={12} />
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {r.date}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">{r.comment}</p>
            </div>
          ))}
        </div>
        {user && hasPurchased && (
          <div className="rounded-lg border border-border bg-card p-5">
            <h3 className="mb-4 font-serif text-lg">Laisser un avis</h3>
            <div className="mb-3 flex gap-2">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  onClick={() => setReviewRating(s)}
                  aria-label={`${s} étoile${s > 1 ? "s" : ""}`}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill={s <= reviewRating ? "var(--primary)" : "none"}
                    stroke="var(--primary)"
                    strokeWidth="2"
                  >
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Partagez votre expérience…"
              className="mb-3 w-full resize-none rounded border border-border bg-secondary px-3 py-2.5 text-sm outline-none"
            />
            <button
              onClick={submitReview}
              className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground transition hover:brightness-110"
            >
              Publier l'avis
            </button>
          </div>
        )}
      </div>

      {lightboxOpen && src && (
        <Lightbox
          photo={toPhoto(current, src, {
            category: cls?.categorieLibelle,
            keywords: tags,
          })}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  )
}
