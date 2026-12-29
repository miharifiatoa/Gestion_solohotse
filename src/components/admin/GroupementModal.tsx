import { useEffect, useMemo, useState } from "react"
import { useApp } from "../../context/AppContext"
import { useToast } from "../Toast"
import { mediaAdmin } from "../../services/mediaAdminService"
import { mediaClassificationService } from "../../services/mediaClassificationService"
import { getErrorMessage } from "../../services/api"
import {
  Icon,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "../mediatheque/ui"
import { Pill } from "../adminUi"
import { FormModal } from "./FormModal"

interface GroupementModalProps {
  mediaId: number
  mediaTitre?: string
  onClose: () => void
  onSaved: () => void
}

type Tab = "series" | "taxons"

export function GroupementModal({
  mediaId,
  mediaTitre,
  onClose,
  onSaved,
}: GroupementModalProps) {
  const {
    series,
    refreshSeries,
    getSerieItems,
    addSerieItem,
    removeSerieItem,
    categories,
    natures,
    refreshTaxons,
  } = useApp()
  const { toast } = useToast()

  const [tab, setTab] = useState<Tab>("series")
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  /* Séries */
  const [currentSeries, setCurrentSeries] = useState<number[]>([])
  const [selectedSerie, setSelectedSerie] = useState("")
  const [datePrise, setDatePrise] = useState("")
  const [commentaire, setCommentaire] = useState("")

  /* Classification du média */
  const [currentCls, setCurrentCls] = useState<{
    idCategorie: number | null
    categorieLibelle: string | null
    idNature: number | null
    natureLibelle: string | null
  }>({
    idCategorie: null,
    categorieLibelle: null,
    idNature: null,
    natureLibelle: null,
  })

  useEffect(() => {
    ;(async () => {
      try {
        // Séries
        const seriesOfMedia = await mediaAdmin.getSeriesForMedia(mediaId)
        setCurrentSeries(seriesOfMedia.map((s: any) => s.idSerie ?? s.idItem))

        // Classification
        const cls = await mediaClassificationService.get(mediaId)
        if (cls) {
          setCurrentCls({
            idCategorie: cls.idCategorie ?? null,
            categorieLibelle: cls.categorieLibelle ?? null,
            idNature: cls.idNature ?? null,
            natureLibelle: cls.natureLibelle ?? null,
          })
        }
      } catch (e: any) {
        if (e?.response?.status !== 404) {
          setErr(getErrorMessage(e) || "Impossible de charger les données.")
        }
      } finally {
        setLoading(false)
      }
    })()
    refreshSeries().catch(() => {})
    refreshTaxons().catch(() => {})
  }, [mediaId, refreshSeries, refreshTaxons])

  /* ═══════════════ SÉRIES ═══════════════ */

  const addToSerie = async () => {
    if (!selectedSerie) {
      toast("Sélectionnez une série", "error")
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await addSerieItem(Number(selectedSerie), {
        idMedia: mediaId,
        datePrise: datePrise || null,
        commentaire: commentaire || undefined,
      })
      toast(`Média ajouté à la série #${selectedSerie}.`, "success")
      setCurrentSeries((prev) => [...prev, Number(selectedSerie)])
      setSelectedSerie("")
      setDatePrise("")
      setCommentaire("")
      onSaved()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur d'ajout.")
    } finally {
      setBusy(false)
    }
  }

  const removeFromSerie = async (idSerie: number) => {
    if (!window.confirm(`Retirer ce média de la série #${idSerie} ?`)) return
    setBusy(true)
    setErr(null)
    try {
      await removeSerieItem(idSerie, mediaId)
      toast(`Média retiré de la série #${idSerie}.`, "success")
      setCurrentSeries((prev) => prev.filter((s) => s !== idSerie))
      onSaved()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur de retrait.")
    } finally {
      setBusy(false)
    }
  }

  const seriesActives = series.filter((s) => !currentSeries.includes(s.idSerie))

  /* ═══════════════ TAXONS ═══════════════ */

  /** Rattacher le média à une catégorie */
  const setCategorie = async (idCategorie: number | null) => {
    setBusy(true)
    setErr(null)
    try {
      const cat =
        idCategorie != null
          ? categories.find((c) => c.idTaxon === idCategorie)
          : null
      await mediaClassificationService.upsert(mediaId, {
        idCategorie,
        categorieLibelle: cat?.libelle ?? null,
        idNature: currentCls.idNature,
        natureLibelle: currentCls.natureLibelle,
        langue: null,
        motsCles: [],
        idMedia: 0,
      })
      setCurrentCls((c) => ({
        ...c,
        idCategorie,
        categorieLibelle: cat?.libelle ?? null,
      }))
      toast(
        cat
          ? `Rattaché à la catégorie « ${cat.libelle} ».`
          : "Catégorie retirée.",
        "success",
      )
      onSaved()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur.")
    } finally {
      setBusy(false)
    }
  }

  /** Rattacher le média à une nature */
  const setNature = async (idNature: number | null) => {
    setBusy(true)
    setErr(null)
    try {
      const nat =
        idNature != null ? natures.find((n) => n.idTaxon === idNature) : null
      await mediaClassificationService.upsert(mediaId, {
        idCategorie: currentCls.idCategorie,
        categorieLibelle: currentCls.categorieLibelle,
        idNature,
        natureLibelle: nat?.libelle ?? null,
        langue: null,
        motsCles: [],
        idMedia: 0,
      })
      setCurrentCls((c) => ({
        ...c,
        idNature,
        natureLibelle: nat?.libelle ?? null,
      }))
      toast(
        nat ? `Rattaché à la nature « ${nat.libelle} ».` : "Nature retirée.",
        "success",
      )
      onSaved()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur.")
    } finally {
      setBusy(false)
    }
  }

  /* Groupes disponibles (catégories + natures) */
  const groupes = useMemo(() => {
    return [
      ...categories
        .filter((c) => c.actif)
        .map((c) => ({
          ...c,
          axe: "CATEGORIE" as const,
          tone: "primary" as const,
        })),
      ...natures
        .filter((n) => n.actif)
        .map((n) => ({
          ...n,
          axe: "NATURE" as const,
          tone: "warning" as const,
        })),
    ]
  }, [categories, natures])

  return (
    <FormModal
      title={`Grouper · #${mediaId}${mediaTitre ? ` — ${mediaTitre}` : ""}`}
      size="md"
      err={err}
      busy={busy}
      onClose={onClose}
      footer={
        <button
          onClick={onClose}
          className="px-4 py-2 rounded text-sm"
          style={ghostBtn}
        >
          Fermer
        </button>
      }
    >
      {loading ? (
        <p className="text-sm py-6 text-center" style={muted}>
          Chargement…
        </p>
      ) : (
        <div className="space-y-4">
          {/* Onglets Séries / Taxons */}
          <div
            className="flex gap-1.5 p-1 rounded-md"
            style={{
              background:
                "color-mix(in srgb, var(--secondary) 60%, transparent)",
            }}
          >
            <button
              onClick={() => setTab("series")}
              className="flex-1 px-3 py-2 rounded text-xs font-medium"
              style={
                tab === "series"
                  ? primaryBtn
                  : { color: "var(--muted-foreground)" }
              }
            >
              <Icon name="chart" size={12} /> Séries ({currentSeries.length})
            </button>
            <button
              onClick={() => setTab("taxons")}
              className="flex-1 px-3 py-2 rounded text-xs font-medium"
              style={
                tab === "taxons"
                  ? primaryBtn
                  : { color: "var(--muted-foreground)" }
              }
            >
              <Icon name="tag" size={12} /> Taxons
            </button>
          </div>

          {/* ═══════════ Onglet SÉRIES ═══════════ */}
          {tab === "series" && (
            <>
              <div>
                <label className="block text-xs mb-2" style={muted}>
                  Séries actuelles ({currentSeries.length})
                </label>
                {currentSeries.length === 0 ? (
                  <p className="text-xs py-2" style={muted}>
                    Ce média n'appartient à aucune série.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {currentSeries.map((idSerie) => {
                      const serie = series.find((s) => s.idSerie === idSerie)
                      return (
                        <li
                          key={idSerie}
                          className="flex items-center gap-2 p-2 rounded text-xs"
                          style={{
                            background:
                              "color-mix(in srgb, var(--card) 60%, transparent)",
                          }}
                        >
                          <Icon name="chart" size={13} />
                          <span className="flex-1 truncate">
                            {serie?.titre ?? `Série #${idSerie}`}
                          </span>
                          <Pill tone="primary">#{idSerie}</Pill>
                          <button
                            onClick={() => void removeFromSerie(idSerie)}
                            disabled={busy}
                            className="text-xs px-2 py-1 rounded disabled:opacity-50"
                            style={{ ...ghostBtn, color: "#f87171" }}
                          >
                            <Icon name="trash" size={11} />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>

              <div
                className="pt-3"
                style={{
                  borderTop:
                    "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
                }}
              >
                <label className="block text-xs mb-2" style={muted}>
                  Ajouter à une série
                </label>
                <div className="space-y-2">
                  <select
                    value={selectedSerie}
                    onChange={(e) => setSelectedSerie(e.target.value)}
                    className={inputCls}
                    style={inputStyle}
                  >
                    <option value="">— Choisir une série —</option>
                    {seriesActives.map((s) => (
                      <option key={s.idSerie} value={s.idSerie}>
                        {s.titre} (#{s.idSerie}, {s.nbItems} items)
                      </option>
                    ))}
                  </select>
                  <input
                    type="datetime-local"
                    value={datePrise}
                    onChange={(e) => setDatePrise(e.target.value)}
                    className={inputCls}
                    style={inputStyle}
                  />
                  <input
                    value={commentaire}
                    onChange={(e) => setCommentaire(e.target.value)}
                    placeholder="Commentaire (optionnel)"
                    className={inputCls}
                    style={inputStyle}
                  />
                  <button
                    onClick={() => void addToSerie()}
                    disabled={busy || !selectedSerie}
                    className="w-full px-3 py-2 rounded text-xs disabled:opacity-50"
                    style={primaryBtn}
                  >
                    <Icon name="plus" size={12} /> Ajouter à la série
                  </button>
                </div>
              </div>
            </>
          )}

          {/* ═══════════ Onglet TAXONS ═══════════ */}
          {tab === "taxons" && (
            <>
              {/* Classification actuelle */}
              <div
                className="p-3 rounded-lg space-y-2"
                style={{
                  background:
                    "color-mix(in srgb, var(--secondary) 60%, transparent)",
                }}
              >
                <p
                  className="text-[11px] uppercase tracking-wider"
                  style={{ ...muted, fontFamily: "var(--font-mono)" }}
                >
                  Classification actuelle
                </p>
                <div className="flex flex-wrap gap-2">
                  {currentCls.categorieLibelle && (
                    <Pill tone="primary">{currentCls.categorieLibelle}</Pill>
                  )}
                  {currentCls.natureLibelle && (
                    <Pill tone="warning">{currentCls.natureLibelle}</Pill>
                  )}
                  {!currentCls.categorieLibelle &&
                    !currentCls.natureLibelle && (
                      <span className="text-xs" style={muted}>
                        Non classé
                      </span>
                    )}
                </div>
              </div>

              {/* Catégorie */}
              <div>
                <label className="block text-xs mb-2" style={muted}>
                  Catégorie (rattache ce média au groupe)
                </label>
                <select
                  value={currentCls.idCategorie ?? ""}
                  onChange={(e) =>
                    void setCategorie(
                      e.target.value ? Number(e.target.value) : null,
                    )
                  }
                  disabled={busy}
                  className={inputCls}
                  style={inputStyle}
                >
                  <option value="">— Aucune —</option>
                  {categories
                    .filter((c) => c.actif)
                    .map((c) => (
                      <option key={c.idTaxon} value={c.idTaxon}>
                        {c.libelle} ({c.code})
                      </option>
                    ))}
                </select>
              </div>

              {/* Nature */}
              <div>
                <label className="block text-xs mb-2" style={muted}>
                  Nature (rattache ce média au groupe)
                </label>
                <select
                  value={currentCls.idNature ?? ""}
                  onChange={(e) =>
                    void setNature(
                      e.target.value ? Number(e.target.value) : null,
                    )
                  }
                  disabled={busy}
                  className={inputCls}
                  style={inputStyle}
                >
                  <option value="">— Aucune —</option>
                  {natures
                    .filter((n) => n.actif)
                    .map((n) => (
                      <option key={n.idTaxon} value={n.idTaxon}>
                        {n.libelle} ({n.code})
                      </option>
                    ))}
                </select>
              </div>

              {/* Note */}
              <p className="text-[10px] pt-2" style={muted}>
                <Icon name="alert" size={11} /> Rattacher un média à une
                catégorie ou une nature le fait apparaître dans les filtres
                correspondants du catalogue public.
              </p>
            </>
          )}
        </div>
      )}
    </FormModal>
  )
}
