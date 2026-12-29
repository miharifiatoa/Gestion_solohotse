import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"
import { Icon, ghostBtn, muted, primaryBtn } from "../mediatheque/ui"
import { Pill } from "../adminUi"
import { MediaCell } from "./MediaCell"
import { webPrice } from "../../hooks/useStorefront"
import type { Media } from "../../services/referenceService"
import type { MediaTaxonDto } from "../../services/mediaTaxonService"
import { resolveMediaSrc } from "../../services/mediaService"
import { fixLocalHost } from "../../utils/mediaHelpers"

/* ═══════════════════════════════════════════════════════════════════
   Styles — cohérents avec le reste de l'admin
   ═══════════════════════════════════════════════════════════════════ */

const groupCard: CSSProperties = {
  background: "color-mix(in srgb, var(--card) 60%, transparent)",
  backdropFilter: "blur(10px)",
  WebkitBackdropFilter: "blur(10px)",
  border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
}

const mono = { fontFamily: "var(--font-mono)" } as const

/* ═══════════════════════════════════════════════════════════════════
   Types
   ═══════════════════════════════════════════════════════════════════ */

export type GroupBy = "categorie" | "nature" | "serie" | "statut"

interface GroupedViewProps {
  medias: Media[]
  /** Classification par média : { [idMedia]: { idCategorie, idNature } } */
  classifMap: Record<number, {
    idCategorie: number | null
    idNature: number | null
  }>
  /** Taxons disponibles */
  categories: MediaTaxonDto[]
  natures: MediaTaxonDto[]
  /** Séries disponibles (peut être vide) */
  series?: { idSerie: number; titre: string; nbItems?: number }[]
  /** Association média → séries auxquelles il appartient */
  serieIdsByMedia?: Record<number, number[]>
  /** Tarifs propres par média */
  prixMap: Record<number, {
    prixBase: number
    devise: string
    enVente: boolean
  } | null>
  /** Callbacks d'action */
  onClasser: (m: Media) => void
  onGrouper: (m: Media) => void
  onPrix: (m: Media) => void
  onSelect?: (m: Media) => void
  selected?: Set<number>
  onDetails?: (m: Media) => void
  onToggleSelect?: (id: number) => void
}

interface Group {
  key: string // identifiant unique du groupe
  label: string // libellé affiché
  tone: "primary" | "warning" | "success" | "danger" | "muted"
  medias: Media[]
}

/* ═══════════════════════════════════════════════════════════════════
   Composant principal
   ═══════════════════════════════════════════════════════════════════ */

export function GroupedView({
  medias,
  classifMap,
  categories,
  natures,
  series = [],
  serieIdsByMedia = {},
  prixMap,
  onClasser,
  onGrouper,
  onPrix,
  onSelect,
  selected = new Set(),
  onDetails,
  onToggleSelect,
}: GroupedViewProps) {
  const [groupBy, setGroupBy] = useState<GroupBy>("categorie")
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  /* ── Construction des groupes ── */
  const groups: Group[] = useMemo(() => {
    switch (groupBy) {
      case "categorie":
        return buildTaxonGroups(medias, classifMap, categories, "categorie")
      case "nature":
        return buildTaxonGroups(medias, classifMap, natures, "nature")
      case "serie":
        return buildSerieGroups(medias, series, serieIdsByMedia)
      case "statut":
        return buildStatutGroups(medias)
    }
  }, [
    groupBy,
    medias,
    classifMap,
    categories,
    natures,
    series,
    serieIdsByMedia,
  ])

  /* ── Toggle collapse ── */
  const toggleGroup = (key: string) => {
    setCollapsed((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key)
      else n.add(key)
      return n
    })
  }

  const totalCollapsed = groups.every((g) => collapsed.has(g.key))

  /* ── Rendu ── */
  return (
    <div className="space-y-4">
      {/* Sélecteur « Grouper par » */}
      <div className="flex items-center gap-2 flex-wrap">
        <span
          className="text-xs uppercase tracking-wider"
          style={{ ...muted, fontFamily: "var(--font-mono)" }}
        >
          Grouper par
        </span>
        <div
          className="flex rounded overflow-hidden"
          style={{
            border:
              "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
          }}
        >
          {([
            { key: "categorie", label: "Catégorie", icon: "tag" },
            { key: "nature", label: "Nature", icon: "star" },
            { key: "serie", label: "Série", icon: "chart" },
            { key: "statut", label: "Statut", icon: "checkCircle" },
          ] as const).map((opt) => (
            <button
              key={opt.key}
              onClick={() => setGroupBy(opt.key)}
              className="px-3 py-2 text-xs inline-flex items-center gap-1.5"
              style={
                groupBy === opt.key
                  ? primaryBtn
                  : {
                      background:
                        "color-mix(in srgb, var(--secondary) 60%, transparent)",
                      color: "var(--muted-foreground)",
                    }
              }
            >
              <Icon name={opt.icon} size={12} /> {opt.label}
            </button>
          ))}
        </div>

        <button
          onClick={() =>
            setCollapsed(
              totalCollapsed ? new Set() : new Set(groups.map((g) => g.key)),
            )
          }
          className="text-xs px-3 py-2 rounded inline-flex items-center gap-1.5 ml-auto"
          style={ghostBtn}
        >
          <Icon name={totalCollapsed ? "chevR" : "chevL"} size={12} />
          {totalCollapsed ? "Tout déplier" : "Tout replier"}
        </button>
      </div>

      {/* Groupes */}
      {groups.length === 0 ? (
        <div className="p-6 rounded-lg text-center" style={groupCard}>
          <p className="text-sm" style={muted}>
            Aucun groupe à afficher.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => {
            const isCollapsed = collapsed.has(g.key)
            return (
              <div
                key={g.key}
                className="rounded-lg overflow-hidden"
                style={groupCard}
              >
                {/* En-tête du groupe */}
                <button
                  onClick={() => toggleGroup(g.key)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left transition-colors hover:brightness-110"
                  style={{
                    borderBottom: isCollapsed
                      ? undefined
                      : "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
                  }}
                >
                  <span style={{ color: "var(--muted-foreground)" }}>
                    <Icon name={isCollapsed ? "chevR" : "chevD"} size={14} />
                  </span>
                  <Pill tone={g.tone}>{g.label}</Pill>
                  <span
                    className="text-xs ml-auto"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    {g.medias.length} média(s)
                  </span>
                </button>

                {/* Contenu du groupe */}
                {!isCollapsed && (
                  <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {g.medias.map((m) => (
                      <MediaGroupCard
                        key={m.idMedia}
                        media={m}
                        prix={prixMap[m.idMedia] ?? null}
                        isSelected={selected.has(m.idMedia)}
                        onToggleSelect={onToggleSelect}
                        onSelect={onSelect}
                        onClasser={onClasser}
                        onGrouper={onGrouper}
                        onPrix={onPrix}
                        onDetails={onDetails}
                      />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   Carte média compacte (dans un groupe)
   ═══════════════════════════════════════════════════════════════════ */

/* ── Image de fond (cache + chargement différé) ── */

const imgCache = new Map<number, string | null>()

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

const onImg = "rgba(255,255,255,.75)"
const glassBar = {
  background: "rgba(0,0,0,.4)",
  backdropFilter: "blur(6px)",
  WebkitBackdropFilter: "blur(6px)",
} as const

function MediaGroupCard({
  media,
  prix,
  isSelected,
  onToggleSelect,
  onSelect,
  onDetails,
  onClasser,
  onGrouper,
  onPrix,
}: {
  media: Media
  prix: { prixBase: number; devise: string; enVente: boolean } | null
  isSelected: boolean
  onToggleSelect?: (id: number) => void
  onSelect?: (m: Media) => void
  onDetails?: (m: Media) => void
  onClasser: (m: Media) => void
  onGrouper: (m: Media) => void
  onPrix: (m: Media) => void
}) {
  const prixMedia = webPrice(media)
  const deviseMedia = media.devise ?? "USD"
  const aUnPrix = prix != null || prixMedia != null
  const enVente = prix ? !!prix.enVente : prixMedia != null
  const prixAffiche = prix
    ? `${Number(prix.prixBase).toFixed(2)} ${prix.devise} (propre)`
    : prixMedia != null
      ? `${Number(prixMedia).toFixed(2)} ${deviseMedia} (type)`
      : null

  /* Chargement de l'image uniquement quand la carte est visible */
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true)
      return
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisible(true)
          io.disconnect()
        }
      },
      { rootMargin: "200px" },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const imageUrl = useMediaImage(media.idMedia, visible)

  const openDetails = onDetails ?? onSelect
  const subColor = imageUrl ? onImg : "var(--muted-foreground)"

  return (
    <div
      ref={ref}
      id={`media-${media.idMedia}`}
      className="relative rounded-lg overflow-hidden flex flex-col min-h-[220px] transition-colors hover:brightness-110"
      style={{
        color: imageUrl ? "#fff" : undefined,
        backgroundColor: "color-mix(in srgb, var(--card) 70%, transparent)",
        backgroundImage: imageUrl ? `url("${imageUrl}")` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        border: isSelected
          ? "1px solid var(--primary)"
          : "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
      }}
    >
      {/* Voile pour la lisibilité */}
      {imageUrl && (
        <div
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "linear-gradient(to top, rgba(0,0,0,.88) 0%, rgba(0,0,0,.45) 55%, rgba(0,0,0,.3) 100%)",
          }}
        />
      )}

      {/* Header : checkbox + titre */}
      <div className="relative flex items-start gap-2 p-2">
        {onToggleSelect && (
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect(media.idMedia)}
            aria-label={`Sélectionner ${media.idMedia}`}
            className="mt-0.5"
          />
        )}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">
            {media.titre ?? "Sans titre"}
          </p>
          <p
            className="text-[10px]"
            style={{ color: subColor, fontFamily: "var(--font-mono)" }}
          >
            #{media.idMedia} · {media.nomAuteur ?? "—"}
          </p>
        </div>
      </div>

      {/* Badges de statut */}
      <div className="relative flex flex-wrap gap-1 px-2">
        <Pill
          tone={
            media.statut === "PRET"
              ? "success"
              : media.statut === "EN_ATTENTE_VALIDATION"
                ? "warning"
                : media.statut === "REJETE" || media.statut === "ECHEC"
                  ? "danger"
                  : "muted"
          }
        >
          {media.statut}
        </Pill>
        {media.statut === "PRET" &&
          (!aUnPrix ? (
            <Pill tone="warning">sans prix</Pill>
          ) : enVente ? (
            <Pill tone="success">en vente</Pill>
          ) : (
            <Pill tone="muted">retiré</Pill>
          ))}
      </div>

      {/* Prix */}
      <div className="relative px-2 py-1.5 mt-auto">
        <span
          className="text-xs"
          style={{ ...mono, color: aUnPrix ? "var(--primary)" : onImg }}
        >
          {prixAffiche ?? "—"}
        </span>
      </div>

      {/* Actions */}
      <div
        className="relative m-2 mt-0 flex flex-wrap gap-1 rounded-md p-1"
        style={glassBar}
      >
        {media.statut === "PRET" && (
          <>
            <button
              onClick={() => onClasser(media)}
              className="text-[10px] px-2 py-1 rounded inline-flex items-center gap-1"
              style={ghostBtn}
              title="Classer"
            >
              <Icon name="tag" size={10} /> Classer
            </button>
            <button
              onClick={() => onGrouper(media)}
              className="text-[10px] px-2 py-1 rounded inline-flex items-center gap-1"
              style={ghostBtn}
              title="Grouper"
            >
              <Icon name="library" size={10} /> Grouper
            </button>
            <button
              onClick={() => onPrix(media)}
              className="text-[10px] px-2 py-1 rounded inline-flex items-center gap-1"
              style={primaryBtn}
              title="Fixer le prix"
            >
              <Icon name="edit" size={10} /> Prix
            </button>
          </>
        )}
        {openDetails && (
          <button
            onClick={() => openDetails(media)}
            className="text-[10px] px-2 py-1 rounded inline-flex items-center gap-1 ml-auto"
            style={ghostBtn}
            title="Voir détails"
          >
            <Icon name="eye" size={10} />
          </button>
        )}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   Constructeurs de groupes
   ═══════════════════════════════════════════════════════════════════ */

function buildTaxonGroups(
  medias: Media[],
  classifMap: Record<number, {
    idCategorie: number | null
    idNature: number | null
  }>,
  taxons: MediaTaxonDto[],
  kind: "categorie" | "nature",
): Group[] {
  const buckets = new Map<string, Group>()

  // Créer un bucket pour chaque taxon
  taxons.forEach((t) => {
    buckets.set(String(t.idTaxon), {
      key: `${kind}-${t.idTaxon}`,
      label: t.libelle,
      tone: kind === "categorie" ? "primary" : "warning",
      medias: [],
    })
  })

  // Bucket pour "non classé"
  const nonClasseKey = `${kind}-none`
  buckets.set(nonClasseKey, {
    key: nonClasseKey,
    label: kind === "categorie" ? "Sans catégorie" : "Sans nature",
    tone: "muted",
    medias: [],
  })

  // Répartir les médias
  medias.forEach((m) => {
    const cls = classifMap[m.idMedia]
    const idTaxon = kind === "categorie" ? cls?.idCategorie : cls?.idNature
    const key = idTaxon != null ? String(idTaxon) : nonClasseKey
    const bucket = buckets.get(key)
    if (bucket) bucket.medias.push(m)
  })

  // Ne garder que les groupes non vides, trier : taxons d'abord (ordre alphabétique), "non classé" en dernier
  return Array.from(buckets.values())
    .filter((g) => g.medias.length > 0)
    .sort((a, b) => {
      if (a.tone === "muted" && b.tone !== "muted") return 1
      if (b.tone === "muted" && a.tone !== "muted") return -1
      return a.label.localeCompare(b.label)
    })
}

function buildSerieGroups(
  medias: Media[],
  series: { idSerie: number; titre: string }[],
  serieIdsByMedia: Record<number, number[]>,
): Group[] {
  const buckets = new Map<string, Group>()

  // Un bucket par série
  series.forEach((s) => {
    buckets.set(String(s.idSerie), {
      key: `serie-${s.idSerie}`,
      label: s.titre,
      tone: "primary",
      medias: [],
    })
  })

  // Bucket "hors série"
  const horsSerieKey = "serie-none"
  buckets.set(horsSerieKey, {
    key: horsSerieKey,
    label: "Hors série",
    tone: "muted",
    medias: [],
  })

  // Répartir les médias
  medias.forEach((m) => {
    const ids = serieIdsByMedia[m.idMedia] ?? []
    if (ids.length === 0) {
      buckets.get(horsSerieKey)!.medias.push(m)
    } else {
      ids.forEach((idSerie) => {
        const bucket = buckets.get(String(idSerie))
        if (bucket && !bucket.medias.find((x) => x.idMedia === m.idMedia)) {
          bucket.medias.push(m)
        }
      })
    }
  })

  return Array.from(buckets.values())
    .filter((g) => g.medias.length > 0)
    .sort((a, b) => {
      if (a.tone === "muted" && b.tone !== "muted") return 1
      if (b.tone === "muted" && a.tone !== "muted") return -1
      return a.label.localeCompare(b.label)
    })
}

function buildStatutGroups(medias: Media[]): Group[] {
  const statuts: { key: string; label: string; tone: Group["tone"] }[] = [
    {
      key: "EN_ATTENTE_VALIDATION",
      label: "En attente de validation",
      tone: "warning",
    },
    { key: "EN_TRAITEMENT", label: "En traitement", tone: "primary" },
    { key: "PRET", label: "Prêts", tone: "success" },
    { key: "REJETE", label: "Rejetés", tone: "danger" },
    { key: "ECHEC", label: "Échec", tone: "danger" },
  ]

  const buckets = new Map<string, Group>()
  statuts.forEach((s) => {
    buckets.set(s.key, {
      key: `statut-${s.key}`,
      label: s.label,
      tone: s.tone,
      medias: [],
    })
  })

  medias.forEach((m) => {
    const bucket = buckets.get(m.statut)
    if (bucket) bucket.medias.push(m)
  })

  return Array.from(buckets.values())
    .filter((g) => g.medias.length > 0)
    .sort((a, b) => b.medias.length - a.medias.length)
}
