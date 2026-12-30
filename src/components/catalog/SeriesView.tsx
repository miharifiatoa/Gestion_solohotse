import { useEffect, useMemo, useState } from "react"
import {
  mediaSerieService,
  type MediaSerieDto,
  type MediaSerieItemDto,
} from "../../services/mediaSerieService"
import { BTN_PRIMARY, FOCUS, formatDate } from "../../utils/catalogMedia"

/* ═══════════════════════════ Séries ═══════════════════════════ */
interface SeriesViewProps {
  series: MediaSerieDto[]
  srcs: Record<number, string>
  loadSrc: (id: number) => Promise<void>
  known: Set<number>
  onOpenMedia: (id: number) => void
  onFilter: (idSerie: number) => void
}

export function SeriesView({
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

