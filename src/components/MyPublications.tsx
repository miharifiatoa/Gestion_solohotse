import { useEffect, useMemo, useState } from "react"
import api, { getErrorMessage } from "../services/api"
import { resolveMediaSrc } from "../services/mediaService"
import type { Media } from "../services/referenceService"
import { useApp } from "../context/AppContext"

const STATUTS: Record<string, { label: string; hint: string; color: string }> = {
  EN_ATTENTE: {
    label: "En attente",
    hint: "Envoyée, en file de traitement.",
    color: "var(--muted-foreground)",
  },
  EN_TRAITEMENT: {
    label: "Traitement",
    hint: "Analyse en cours (antivirus, métadonnées).",
    color: "var(--muted-foreground)",
  },
  PRET: {
    label: "Publiée",
    hint: "Visible dans la vitrine.",
    color: "var(--primary)",
  },
  ECHEC: {
    label: "Échec",
    hint: "Le traitement a échoué : renvoyez le fichier.",
    color: "#e05555",
  },
  REJETE: {
    label: "Rejetée",
    hint: "Refusée par la modération.",
    color: "#e05555",
  },
}
const ENCOURS = ["EN_ATTENTE", "EN_TRAITEMENT"]

function Thumb({ id }: { id: number }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let off = false
    resolveMediaSrc(id, "MINIATURE")
      .catch(() => resolveMediaSrc(id, "WEB"))
      .then((u) => {
        if (!off) setSrc(u)
      })
      .catch(() => {})
    return () => {
      off = true
    }
  }, [id])
  return (
    <div
      className="w-20 h-14 rounded overflow-hidden shrink-0"
      style={{ background: "var(--secondary)" }}
    >
      {src && <img src={src} alt="" className="w-full h-full object-cover" />}
    </div>
  )
}

export default function MyPublications() {
  const { setPage } = useApp()
  const [items, setItems] = useState<Media[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filtre, setFiltre] = useState<string>("")

  const load = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const { data } = await api.get("/api/media/mine", {
        params: { page: 0, size: 100 },
      })
      setItems(Array.isArray(data) ? data : (data?.content ?? []))
      setError(null)
    } catch (e) {
      setError(getErrorMessage(e) || "Impossible de charger vos publications")
    } finally {
      if (!silent) setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  // Rafraîchissement automatique tant qu'un média est en cours de traitement
  const enCours = items.some((m) => ENCOURS.includes(m.statut))
  useEffect(() => {
    if (!enCours) return
    const t = setInterval(() => load(true), 5000)
    return () => clearInterval(t)
  }, [enCours])

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    items.forEach((m) => {
      c[m.statut] = (c[m.statut] ?? 0) + 1
    })
    return c
  }, [items])

  const shown = filtre ? items.filter((m) => m.statut === filtre) : items

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
          Mes publications{" "}
          <span
            className="text-base"
            style={{
              color: "var(--muted-foreground)",
              fontFamily: "var(--font-mono)",
            }}
          >
            ({items.length})
          </span>
        </h2>
        <button
          onClick={() => setPage("upload")}
          className="px-4 py-2 rounded text-sm"
          style={{
            background: "var(--primary)",
            color: "var(--primary-foreground)",
          }}
        >
          + Publier une photo
        </button>
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        <button
          onClick={() => setFiltre("")}
          className="text-xs px-3 py-1 rounded-full"
          style={{
            border: "1px solid var(--border)",
            color: filtre === "" ? "var(--primary)" : "var(--muted-foreground)",
          }}
        >
          Toutes
        </button>
        {Object.entries(STATUTS).map(([k, s]) => (
          <button
            key={k}
            onClick={() => setFiltre(k)}
            className="text-xs px-3 py-1 rounded-full"
            style={{
              border: "1px solid var(--border)",
              color:
                filtre === k ? "var(--primary)" : "var(--muted-foreground)",
            }}
          >
            {s.label} {counts[k] ? `(${counts[k]})` : ""}
          </button>
        ))}
        {enCours && (
          <span
            className="text-xs self-center"
            style={{ color: "var(--muted-foreground)" }}
          >
            ↻ mise à jour automatique…
          </span>
        )}
      </div>

      {error && (
        <p className="text-sm mb-4" style={{ color: "#f87171" }}>
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
          Chargement…
        </p>
      ) : shown.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
          {items.length === 0
            ? "Vous n'avez encore rien publié."
            : "Aucune publication dans ce statut."}
        </p>
      ) : (
        <div className="space-y-3">
          {shown.map((m) => {
            const s = STATUTS[m.statut] ?? {
              label: m.statut,
              hint: "",
              color: "var(--muted-foreground)",
            }
            return (
              <div
                key={m.idMedia}
                className="flex items-center gap-4 p-4 rounded-lg"
                style={{
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                }}
              >
                <Thumb id={m.idMedia} />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">
                    {m.titre || "Sans titre"}
                  </p>
                  <p
                    className="text-xs"
                    style={{ color: "var(--muted-foreground)" }}
                  >
                    {new Date(m.creeLe).toLocaleDateString("fr-FR")}
                    {m.prix != null
                      ? ` · ${Number(m.prix).toFixed(2)} ${m.devise ?? "€"}`
                      : " · prix non fixé"}
                  </p>
                  <p
                    className="text-xs mt-0.5"
                    style={{ color: "var(--muted-foreground)" }}
                  >
                    {s.hint}
                  </p>
                </div>
                <span
                  className="text-xs px-2 py-1 rounded"
                  style={{
                    fontFamily: "var(--font-mono)",
                    border: "1px solid var(--border)",
                    color: s.color,
                  }}
                >
                  {s.label}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
