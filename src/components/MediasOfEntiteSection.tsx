import { useEffect, useState } from "react"
import { getErrorMessage } from "../services/api"
import { mediaRelationService } from "../services/mediaRelationService"
import { mediaAdmin } from "../services/mediaAdminService"
import type { Media } from "../services/referenceService"
import { useToast } from "./Toast"
import { Icon, ghostBtn, muted } from "./mediatheque/ui"
import { EmptyState, ErrorBanner, Pagination, Pill, card } from "./adminUi"
import MediaDetailModal from "./MediaDetailModal"
import { fmtMoney } from "../services/deviseService"

type Kind = "programme" | "activite" | "groupement"

const LABELS: Record<Kind, string> = {
  programme: "Programme",
  activite: "Activité",
  groupement: "Groupement",
}

const PAGE_SIZE = 12

type SignedVariante = Parameters<typeof mediaAdmin.signedUrl>[1]

function MediaThumb({ m, onOpen }: { m: Media; onOpen: () => void }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    const f =
      m.fichiers?.find((x) => x.variante === "MINIATURE") ??
      m.fichiers?.find((x) => x.variante === "WEB") ??
      m.fichiers?.[0]
    if (!f) return
    mediaAdmin
      .signedUrl(m.idMedia, f.variante as SignedVariante)
      .then(setSrc)
      .catch(() => setSrc(null))
  }, [m.idMedia, m.fichiers])

  return (
    <button
      onClick={onOpen}
      className="group overflow-hidden rounded-lg text-left transition-colors"
      style={card}
    >
      <div
        className="aspect-[4/3] overflow-hidden"
        style={{ background: "var(--secondary)" }}
      >
        {src ? (
          <img
            src={src}
            alt={m.titre ?? ""}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div
            className="h-full w-full flex items-center justify-center"
            style={muted}
          >
            <Icon name="image" size={24} />
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="text-sm truncate">{m.titre || `Média #${m.idMedia}`}</p>
        <div className="flex items-center gap-2 mt-1">
          <Pill>{m.typeMedia}</Pill>
          {m.prix != null ? (
            <span
              className="text-xs"
              style={{
                fontFamily: "var(--font-mono)",
                color: "var(--primary)",
              }}
            >
              {fmtMoney(m.prix, m.devise)}
            </span>
          ) : (
            <span className="text-xs" style={muted}>
              Non vendable
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

/**
 * Section réutilisable : liste les médias d'une entité (programme / activité / groupement).
 * Couvre les endpoints `/api/{entite}/{id}/medias`.
 */
export default function MediasOfEntiteSection({
  kind,
  id,
  title,
}: {
  kind: Kind
  id: number
  title?: string
}) {
  const { toast } = useToast()
  const [items, setItems] = useState<Media[]>([])
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)

  const reload = async () => {
    setLoading(true)
    setErr(null)
    try {
      const fn =
        kind === "programme"
          ? mediaRelationService.ofProgramme
          : kind === "activite"
            ? mediaRelationService.ofActivite
            : mediaRelationService.ofGroupement
      const res = await fn(id, page, PAGE_SIZE)
      setItems(res.content ?? [])
      setTotal(res.totalElements ?? 0)
      setTotalPages(Math.max(1, res.totalPages ?? 1))
    } catch (e) {
      setErr(getErrorMessage(e) || "Impossible de charger les médias")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void reload() /* eslint-disable-next-line */
  }, [kind, id, page])

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-lg" style={{ fontFamily: "var(--font-serif)" }}>
            {title ?? `Médias du ${LABELS[kind].toLowerCase()}`}
          </h3>
          <p className="text-xs" style={muted}>
            {total} média(s)
          </p>
        </div>
        <button
          onClick={() => void reload()}
          disabled={loading}
          className="px-3 py-2 rounded text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          style={ghostBtn}
        >
          <Icon name="refresh" size={13} /> Actualiser
        </button>
      </div>

      {err && (
        <div className="mb-3">
          <ErrorBanner>{err}</ErrorBanner>
        </div>
      )}

      {loading ? (
        <EmptyState icon="image">Chargement…</EmptyState>
      ) : items.length === 0 ? (
        <EmptyState icon="image">
          Aucun média rattaché à ce {LABELS[kind].toLowerCase()}.
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {items.map((m) => (
              <MediaThumb
                key={m.idMedia}
                m={m}
                onOpen={() => setViewing(m.idMedia)}
              />
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            unit="média"
            onPage={setPage}
          />
        </>
      )}

      {viewing != null && (
        <MediaDetailModal idMedia={viewing} onClose={() => setViewing(null)} />
      )}
    </div>
  )
}
