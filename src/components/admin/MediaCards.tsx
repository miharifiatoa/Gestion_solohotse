import { useEffect, useRef, useState, type ReactNode } from "react"
import { getErrorMessage } from "../../services/api"
import {
  tarifApi,
  type Licence,
  type Row,
} from "../../services/commerceService"
import { type Media } from "../../services/referenceService"
import { useLicences } from "../../hooks/useLicences"
import { useMediaImage } from "../../hooks/useMediaImage"
import { fmtDate, fmtVal } from "../../utils/formatters"
import { Icon, ghostBtn, muted, primaryBtn } from "../mediatheque/ui"
import { ErrBox, fieldGlass, mono, panelGlass } from "./shared"

/* ═══════════════════════════════════════════════════════════════════
   Styles locaux — transparence 60 % (glassmorphism)
   ═══════════════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════════════
   MEDIA TARIF INSIGHTS — Simulation + historique
   ═══════════════════════════════════════════════════════════════════ */

export function MediaTarifInsights({ idMedia }: { idMedia: number }) {
  const { licences } = useLicences(true)
  const [licence, setLicence] = useState("WEB")
  const [prix, setPrix] = useState<Row | null>(null)
  const [histo, setHisto] = useState<Row[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const simuler = async () => {
    setBusy(true)
    setErr(null)
    try {
      setPrix(await tarifApi.prix(idMedia, licence))
    } catch (e) {
      setPrix(null)
      setErr(getErrorMessage(e) || "Prix indisponible (média non vendable ?)")
    } finally {
      setBusy(false)
    }
  }
  const chargerHisto = async () => {
    setBusy(true)
    setErr(null)
    try {
      setHisto(await tarifApi.historique(idMedia))
    } catch (e) {
      setErr(
        getErrorMessage(e) ||
          "Historique inaccessible (permission TARIF_READ requise ?)",
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="p-3 rounded-lg space-y-3" style={panelGlass}>
      <p
        className="text-xs font-semibold uppercase tracking-wider"
        style={muted}
      >
        Simulation & historique
      </p>
      {err && <ErrBox msg={err} />}
      <div className="flex gap-2">
        <select
          value={licence}
          onChange={(e) => setLicence(e.target.value)}
          className="flex-1 px-2 py-1.5 rounded text-xs outline-none"
          style={fieldGlass}
        >
          {(licences.length
            ? licences
            : [{ code: "WEB", libelle: "Usage web" } as Licence]
          ).map((l) => (
            <option key={l.code} value={l.code}>
              {l.code} — {l.libelle}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={simuler}
          className="text-xs px-3 py-1.5 rounded"
          style={primaryBtn}
        >
          Calculer
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={chargerHisto}
          className="text-xs px-3 py-1.5 rounded"
          style={ghostBtn}
        >
          Historique
        </button>
      </div>
      {prix && (
        <div className="text-xs space-y-0.5" style={mono}>
          {Object.entries(prix).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <span style={muted}>{k}</span>
              <span style={{ color: "var(--primary)" }}>{fmtVal(v)}</span>
            </div>
          ))}
        </div>
      )}
      {histo &&
        (histo.length === 0 ? (
          <p className="text-xs" style={muted}>
            Aucun changement de prix enregistré.
          </p>
        ) : (
          <ul className="text-xs space-y-1 max-h-40 overflow-y-auto">
            {histo.map((h, i) => (
              <li
                key={i}
                className="p-2 rounded"
                style={{
                  background:
                    "color-mix(in srgb, var(--card) 60%, transparent)",
                  ...mono,
                }}
              >
                {Object.entries(h)
                  .filter(([, v]) => v != null && typeof v !== "object")
                  .map(([k, v]) => (
                    <span key={k} className="mr-3">
                      <span style={muted}>{k}:</span>{" "}
                      {/(creeLe|date)/i.test(k)
                        ? fmtDate(String(v))
                        : String(v)}
                    </span>
                  ))}
              </li>
            ))}
          </ul>
        ))}
    </div>
  )
}

/* ═══════════ Carte média avec l'image en arrière-plan ═══════════ */

export function MediaBgCard({
  media,
  selected,
  onToggleSelect,
  header,
  footer,
  children, // pills statut / type… // boutons d'action // titre, prix, badges…
}: {
  media: Media
  selected?: boolean
  onToggleSelect?: () => void
  header?: ReactNode
  footer?: ReactNode
  children?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  // Ne charge l'image que lorsque la carte entre dans le viewport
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

  const url = useMediaImage(media.idMedia, visible)

  return (
    <div
      ref={ref}
      id={
        `media-${media.idMedia}` // compatible avec le scroll de navigateTo()
      }
      className="relative rounded-lg overflow-hidden flex flex-col justify-between min-h-[220px] p-3 text-white"
      style={{
        backgroundColor: "color-mix(in srgb, var(--card) 60%, transparent)",
        backgroundImage: url ? `url("${url}")` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        border: selected
          ? "2px solid var(--primary)"
          : "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
      }}
    >
      {/* Voile dégradé pour la lisibilité */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background: url
            ? "linear-gradient(to top, rgba(0,0,0,.85) 0%, rgba(0,0,0,.4) 55%, rgba(0,0,0,.3) 100%)"
            : "transparent",
        }}
      />

      <div className="relative flex items-start justify-between gap-2">
        <input
          type="checkbox"
          checked={!!selected}
          onChange={onToggleSelect}
          aria-label={`Sélectionner ${media.idMedia}`}
        />
        <div className="flex flex-wrap gap-1 justify-end">{header}</div>
      </div>

      <div className="relative mt-8 space-y-2">
        {children}
        {footer && (
          <div
            className="flex flex-wrap gap-1 rounded-md p-1"
            style={{
              background: "rgba(0,0,0,.4)",
              backdropFilter: "blur(6px)",
              WebkitBackdropFilter: "blur(6px)",
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

/* ═══════════ Miniature d'aperçu (chargement différé) ═══════════ */

export function MediaThumb({ media, size = 56 }: { media: Media; size?: number }) {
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

  const url = useMediaImage(media.idMedia, visible)

  return (
    <div
      ref={ref}
      className="rounded-md overflow-hidden flex items-center justify-center flex-shrink-0"
      style={{
        width: size,
        height: size,
        background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
        border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
        color: "var(--muted-foreground)",
      }}
    >
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover"
        />
      ) : (
        <Icon name="image" size={Math.round(size / 3)} />
      )}
    </div>
  )
}

