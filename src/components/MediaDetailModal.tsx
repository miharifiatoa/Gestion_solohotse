import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react"
import { getErrorMessage } from "../services/api"
import { mediaAdmin } from "../services/mediaAdminService"
import { mediaClassificationService } from "../services/mediaClassificationService"
import {
  mediaSerieService,
  type MediaSerieItemDto,
} from "../services/mediaSerieService"
import type { Media } from "../services/referenceService"
import { useToast } from "./Toast"
import {
  Icon,
  Modal,
  ghostBtn,
  inputStyle,
  muted,
  primaryBtn,
} from "./mediatheque/ui"
import {
  ClassificationBadges,
  ErrorBanner,
  Pill,
  card,
  type ClassificationLite,
  type Tone,
} from "./adminUi"
import { fmtMoney } from "../services/deviseService"
import { fmtDate } from "../utils/formatters"

/* ═══════════════════════════════════════════════════════════════════
   Types & styles
   ═══════════════════════════════════════════════════════════════════ */

type Tab = "apercu" | "metadonnees" | "historique"

const STATUT_TONE: Record<string, Tone> = {
  EN_ATTENTE: "warning",
  EN_ATTENTE_VALIDATION: "warning",
  EN_TRAITEMENT: "primary",
  PRET: "success",
  ECHEC: "danger",
  REJETE: "danger",
}

const TH: CSSProperties = {
  background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
  backdropFilter: "blur(8px)",
}

const ROW_BORDER =
  "1px solid color-mix(in srgb, var(--border) 60%, transparent)"

/* ═══════════════════════════════════════════════════════════════════
   Composant principal
   ═══════════════════════════════════════════════════════════════════ */

export default function MediaDetailModal({
  idMedia,
  onClose,
}: {
  idMedia: number
  onClose: () => void
}) {
  const { toast } = useToast()

  const [media, setMedia] = useState<Media | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [classif, setClassif] = useState<ClassificationLite | null>(null)
  const [seriesOfMedia, setSeriesOfMedia] = useState<MediaSerieItemDto[]>([])
  const [historiquePrix, setHistoriquePrix] = useState<any[]>([])

  const [tab, setTab] = useState<Tab>("apercu")
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  /* ── Chargement principal ── */
  const reload = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      const m = await mediaAdmin.get(idMedia)
      setMedia(m)

      const f =
        m.fichiers?.find((x) => x.variante === "WEB") ??
        m.fichiers?.find((x) => x.variante === "MINIATURE") ??
        m.fichiers?.[0]
      if (f) {
        mediaAdmin
          .signedUrl(idMedia, f.variante as any)
          .then(setSrc)
          .catch(() => setSrc(null))
      }
    } catch (e) {
      setErr(getErrorMessage(e) || "Média introuvable")
    } finally {
      setLoading(false)
    }
  }, [idMedia])

  useEffect(() => {
    void reload()
  }, [reload])

  /* ── Classification ── */
  useEffect(() => {
    mediaClassificationService
      .get(idMedia)
      .then(
        (c) =>
          c &&
          setClassif({
            categorieLibelle: c.categorieLibelle,
            natureLibelle: c.natureLibelle,
            langue: c.langue,
            motsCles: c.motsCles,
          }),
      )
      .catch(() => {})
  }, [idMedia])

  /* ── Séries auxquelles le média appartient ── */
  useEffect(() => {
    mediaSerieService
      .ofMedia(idMedia)
      .then(setSeriesOfMedia)
      .catch(() => setSeriesOfMedia([]))
  }, [idMedia])

  /* ── Historique des prix ── */
  useEffect(() => {
    if (tab !== "historique") return
    ;(mediaAdmin as any)
      .getTarifHistorique?.(idMedia)
      .then((h: any[]) => setHistoriquePrix(h ?? []))
      .catch(() => setHistoriquePrix([]))
  }, [idMedia, tab])

  /* ── Métadonnées dérivées ── */
  const meta = useMemo(() => {
    if (!media) return null
    return {
      gps:
        media.gpsLatitude != null && media.gpsLongitude != null
          ? `${media.gpsLatitude.toFixed(6)}, ${media.gpsLongitude.toFixed(6)}`
          : null,
      appareil: media.appareil ?? null,
      datePrise: media.datePrise ?? null,
      dimensions:
        media.largeur != null && media.hauteur != null
          ? `${media.largeur} × ${media.hauteur} px`
          : null,
      nombrePages: media.nombrePages ?? null,
    }
  }, [media])

  /* ═══════════════════════════════════════════════════════════════
     Rendu
     ═══════════════════════════════════════════════════════════════ */

  return (
    <Modal
      title={
        media
          ? `Média #${media.idMedia} — ${media.titre ?? "Sans titre"}`
          : `Média #${idMedia}`
      }
      size="lg"
      onClose={onClose}
      footer={
        <>
          <button
            onClick={() => void reload()}
            disabled={loading}
            className="px-3 py-2 rounded text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
            style={ghostBtn}
          >
            <Icon name="refresh" size={13} /> Recharger
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded text-sm"
            style={primaryBtn}
          >
            Fermer
          </button>
        </>
      }
    >
      {err && (
        <div className="mb-3">
          <ErrorBanner>{err}</ErrorBanner>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <div
            className="aspect-[16/9] rounded animate-pulse"
            style={{ background: "var(--secondary)" }}
          />
          <div
            className="h-4 rounded animate-pulse"
            style={{ background: "var(--secondary)", width: "60%" }}
          />
        </div>
      ) : !media ? (
        <p className="text-sm text-center py-8" style={muted}>
          Média introuvable.
        </p>
      ) : (
        <div className="space-y-4">
          {/* Image */}
          {src ? (
            <img
              src={src}
              alt={media.titre ?? ""}
              className="w-full rounded-lg max-h-[380px] object-contain"
              style={{ background: "var(--secondary)" }}
            />
          ) : (
            <div
              className="aspect-[16/9] rounded flex items-center justify-center"
              style={{ background: "var(--secondary)" }}
            >
              <Icon name="image" size={40} />
            </div>
          )}

          {/* Badges */}
          <div className="flex flex-wrap gap-2">
            <Pill tone={STATUT_TONE[media.statut] ?? "muted"}>
              {media.statut}
            </Pill>
            <Pill>{media.typeMedia}</Pill>
            <Pill tone={media.estPublic ? "success" : "muted"}>
              {media.estPublic ? "public" : "privé"}
            </Pill>
            {media.contientPersonne && <Pill tone="warning">personne</Pill>}
            {media.contientMineur && <Pill tone="warning">mineur</Pill>}
            {media.consentement && <Pill tone="success">consentement</Pill>}
          </div>

          {/* Titre + auteur */}
          <div>
            <h3
              className="text-lg font-medium"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {media.titre || "Sans titre"}
            </h3>
            <p
              className="text-xs mt-1"
              style={{ ...muted, fontFamily: "var(--font-mono)" }}
            >
              #{media.idMedia}
              {media.nomAuteur && ` · ${media.nomAuteur}`}
              {media.creeLe && ` · créé le ${fmtDate(media.creeLe)}`}
            </p>
          </div>

          {/* Onglets */}
          <div
            className="flex gap-1 border-b"
            style={{
              borderColor: "color-mix(in srgb, var(--border) 60%, transparent)",
            }}
          >
            {([
              { key: "apercu", label: "Aperçu", icon: "eye" },
              { key: "metadonnees", label: "Métadonnées", icon: "info" },
              { key: "historique", label: "Historique", icon: "log" },
            ] as const).map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className="px-3 py-2 text-xs inline-flex items-center gap-1.5"
                style={
                  tab === t.key
                    ? {
                        color: "var(--foreground)",
                        borderBottom: "2px solid var(--primary)",
                        marginBottom: -1,
                      }
                    : { color: "var(--muted-foreground)" }
                }
              >
                <Icon name={t.icon as any} size={13} /> {t.label}
              </button>
            ))}
          </div>

          {/* ═══ Onglet Aperçu ═══ */}
          {tab === "apercu" && (
            <div className="space-y-3">
              {media.description && (
                <div className="p-3 rounded" style={card}>
                  <p
                    className="text-[10px] uppercase tracking-wider mb-1"
                    style={muted}
                  >
                    Description
                  </p>
                  <p className="text-sm leading-relaxed whitespace-pre-line">
                    {media.description}
                  </p>
                </div>
              )}

              {classif && (
                <div className="p-3 rounded" style={card}>
                  <p
                    className="text-[10px] uppercase tracking-wider mb-2"
                    style={muted}
                  >
                    Classification
                  </p>
                  <ClassificationBadges
                    classification={classif}
                    maxMotsCles={20}
                  />
                </div>
              )}

              {seriesOfMedia.length > 0 && (
                <div className="p-3 rounded" style={card}>
                  <p
                    className="text-[10px] uppercase tracking-wider mb-2"
                    style={muted}
                  >
                    Appartient aux séries
                  </p>
                  <ul className="text-xs space-y-1">
                    {seriesOfMedia.map((it) => (
                      <li
                        key={it.idItem}
                        className="flex justify-between gap-2"
                        style={muted}
                      >
                        <span>
                          Série #{it.idSerie} · {it.saisonLibelle}
                        </span>
                        <span style={{ fontFamily: "var(--font-mono)" }}>
                          {it.datePrise.slice(0, 10)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded" style={card}>
                  <p
                    className="text-[10px] uppercase tracking-wider"
                    style={muted}
                  >
                    Prix de base
                  </p>
                  <p
                    className="text-lg mt-1"
                    style={{
                      fontFamily: "var(--font-mono)",
                      color: "var(--primary)",
                    }}
                  >
                    {media.prix != null
                      ? fmtMoney(media.prix, media.devise)
                      : "Non vendable"}
                  </p>
                </div>
                <div className="p-3 rounded" style={card}>
                  <p
                    className="text-[10px] uppercase tracking-wider"
                    style={muted}
                  >
                    Fichiers
                  </p>
                  <p
                    className="text-lg mt-1"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {media.fichiers?.length ?? 0}
                  </p>
                </div>
              </div>

              {media.texteExtrait && (
                <details className="p-3 rounded" style={card}>
                  <summary
                    className="text-xs uppercase tracking-wider cursor-pointer"
                    style={muted}
                  >
                    Texte extrait ({media.texteExtrait.length} caractères)
                  </summary>
                  <pre
                    className="text-xs mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap"
                    style={inputStyle}
                  >
                    {media.texteExtrait}
                  </pre>
                </details>
              )}
            </div>
          )}

          {/* ═══ Onglet Métadonnées ═══ */}
          {tab === "metadonnees" && (
            <div className="space-y-3">
              {/* EXIF */}
              <div className="p-3 rounded" style={card}>
                <p
                  className="text-[10px] uppercase tracking-wider mb-2"
                  style={muted}
                >
                  Métadonnées EXIF
                </p>
                <table className="w-full text-xs">
                  <tbody>
                    {[
                      ["Appareil", meta?.appareil],
                      [
                        "Date de prise",
                        meta?.datePrise ? fmtDate(meta.datePrise) : null,
                      ],
                      ["Dimensions", meta?.dimensions],
                      ["GPS", meta?.gps],
                      ["Nombre de pages", meta?.nombrePages],
                      ["Langue", classif?.langue],
                    ].map(([label, val]) => (
                      <tr key={String(label)} style={{ borderTop: ROW_BORDER }}>
                        <td
                          className="py-1.5 pr-3"
                          style={{ ...muted, width: "40%" }}
                        >
                          {label}
                        </td>
                        <td
                          className="py-1.5"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {val != null ? (
                            String(val)
                          ) : (
                            <span style={muted}>—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Fichiers */}
              <div className="p-3 rounded" style={card}>
                <p
                  className="text-[10px] uppercase tracking-wider mb-2"
                  style={muted}
                >
                  Fichiers ({media.fichiers?.length ?? 0})
                </p>
                <table className="w-full text-xs">
                  <thead>
                    <tr style={TH}>
                      <th className="text-left py-1.5 pr-3" style={muted}>
                        Variante
                      </th>
                      <th className="text-left py-1.5 pr-3" style={muted}>
                        MIME
                      </th>
                      <th className="text-right py-1.5 pr-3" style={muted}>
                        Taille
                      </th>
                      <th className="text-right py-1.5" style={muted}>
                        Dimensions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(media.fichiers ?? []).map((f) => (
                      <tr key={f.idFichier} style={{ borderTop: ROW_BORDER }}>
                        <td
                          className="py-1.5 pr-3"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {f.variante}
                        </td>
                        <td className="py-1.5 pr-3 text-xs" style={muted}>
                          {f.mimeType}
                        </td>
                        <td
                          className="py-1.5 pr-3 text-right"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {f.tailleOctets != null
                            ? `${(Number(f.tailleOctets) / 1024).toFixed(1)} Ko`
                            : "—"}
                        </td>
                        <td
                          className="py-1.5 text-right"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {f.largeur != null && f.hauteur != null
                            ? `${f.largeur}×${f.hauteur}`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Liens métier */}
              {(media.liens?.length ?? 0) > 0 && (
                <div className="p-3 rounded" style={card}>
                  <p
                    className="text-[10px] uppercase tracking-wider mb-2"
                    style={muted}
                  >
                    Liens métier
                  </p>
                  <ul className="text-xs space-y-1">
                    {media.liens!.map((l) => (
                      <li
                        key={l.idLien}
                        className="flex justify-between gap-2"
                        style={muted}
                      >
                        <span>{l.role ?? "—"}</span>
                        <span style={{ fontFamily: "var(--font-mono)" }}>
                          {l.legende ?? `#${l.idLien}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* ═══ Onglet Historique ═══ */}
          {tab === "historique" && (
            <div className="space-y-3">
              {historiquePrix.length === 0 ? (
                <p className="text-sm py-6 text-center" style={muted}>
                  Aucun changement de prix enregistré.
                </p>
              ) : (
                <ul className="space-y-2">
                  {historiquePrix.map((h, i) => (
                    <li key={i} className="p-2 rounded text-xs" style={card}>
                      <div className="flex justify-between gap-2">
                        <span style={{ fontFamily: "var(--font-mono)" }}>
                          {h.prixBase != null
                            ? fmtMoney(h.prixBase, h.devise)
                            : "—"}
                        </span>
                        <span style={muted}>{fmtDate(h.creeLe)}</span>
                      </div>
                      {h.commentaire && (
                        <p className="mt-1" style={muted}>
                          {h.commentaire}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
