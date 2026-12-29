import { useEffect, useState } from "react"
import { useApp } from "../../context/AppContext"
import { getErrorMessage } from "../../services/api"
import { mediaAdmin } from "../../services/mediaAdminService"
import { mediaApi, type Media } from "../../services/referenceService"
import {
  type MediaSerieDto,
  type MediaSerieWriteRequest,
} from "../../services/mediaSerieService"
import { useToast } from "../Toast"
import {
  Icon,
  Modal,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "../mediatheque/ui"
import { EmptyState, Pill, SearchInput, card } from "../adminUi"
import { FormModal } from "./FormModal"
import { fieldGlass, panelGlass, rowBorder } from "./shared"
import { fmtDate } from "../../utils/formatters"
import { SAISON_TONE } from "../../utils/toneMaps"

/* ═══════════════════════════════════════════════════════════════════
   SÉRIES — Formulaire + liste + timeline
   ═══════════════════════════════════════════════════════════════════ */

function SerieFormModal({
  initial,
  onClose,
  onSaved,
}: {
  initial: MediaSerieDto | null
  onClose: () => void
  onSaved: () => void
}) {
  const { createSerie, updateSerie, createSerieFromMedia } = useApp()
  const { toast } = useToast()

  const [mode, setMode] = useState<"blank" | "from-media">("blank")
  const [sourceMedia, setSourceMedia] = useState<Media | null>(null)
  const [mediaSearch, setMediaSearch] = useState("")
  const [mediaResults, setMediaResults] = useState<Media[]>([])
  const [searching, setSearching] = useState(false)
  const [loadingGps, setLoadingGps] = useState(false)
  const [sourceGps, setSourceGps] = useState<{
    lat: number
    lon: number
  } | null>(null)

  const [form, setForm] = useState({
    titre: initial?.titre ?? "",
    description: initial?.description ?? "",
    latitude: initial?.latitude != null ? String(initial.latitude) : "",
    longitude: initial?.longitude != null ? String(initial.longitude) : "",
    rayonM: String(initial?.rayonM ?? 50),
    azimutDeg: initial?.azimutDeg != null ? String(initial.azimutDeg) : "",
    autoRattachement: initial?.autoRattachement ?? true,
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const searchMedias = async (q: string) => {
    setSearching(true)
    try {
      const res = await mediaApi.search({
        q: q || undefined,
        typeMedia: "PHOTO",
        statut: "PRET",
        page: 0,
        size: 20,
      })
      setMediaResults(res.content ?? [])
    } catch {
      setMediaResults([])
    } finally {
      setSearching(false)
    }
  }

  useEffect(() => {
    if (mode === "from-media" && !initial) searchMedias(mediaSearch)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  const selectSourceMedia = async (m: Media) => {
    setSourceMedia(m)
    setLoadingGps(true)
    setSourceGps(null)
    setErr(null)
    try {
      const full = await mediaAdmin.get(m.idMedia)
      const lat = (full as any).gpsLatitude ?? null
      const lon = (full as any).gpsLongitude ?? null
      if (lat != null && lon != null) {
        setSourceGps({ lat: Number(lat), lon: Number(lon) })
        setForm((f) => ({
          ...f,
          latitude: String(lat),
          longitude: String(lon),
          titre: f.titre || full.titre || "",
          description: f.description || full.description || "",
        }))
      } else {
        setForm((f) => ({
          ...f,
          titre: f.titre || full.titre || "",
          description: f.description || full.description || "",
        }))
        setErr(
          "Ce média n'a pas de coordonnées GPS. Saisissez-les manuellement ci-dessous.",
        )
      }
    } catch (e) {
      setErr(getErrorMessage(e) || "Impossible de charger le média.")
    } finally {
      setLoadingGps(false)
    }
  }

  const save = async () => {
    if (!form.titre.trim()) {
      setErr("Le titre est obligatoire.")
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const payload: MediaSerieWriteRequest = {
        titre: form.titre.trim(),
        description: form.description.trim() || undefined,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
        rayonM: form.rayonM ? Number(form.rayonM) : 50,
        azimutDeg: form.azimutDeg ? Number(form.azimutDeg) : null,
        autoRattachement: form.autoRattachement,
      }
      if (initial) await updateSerie(initial.idSerie, payload)
      else if (mode === "from-media" && sourceMedia)
        await createSerieFromMedia(sourceMedia.idMedia, payload)
      else {
        if (!payload.latitude || !payload.longitude) {
          setErr(
            "La latitude et la longitude sont obligatoires pour une série vierge.",
          )
          setBusy(false)
          return
        }
        await createSerie(payload)
      }
      onSaved()
      onClose()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur")
    } finally {
      setBusy(false)
    }
  }

  const isEdit = !!initial
  const isFromMedia = mode === "from-media" && !isEdit

  return (
    <FormModal
      title={
        isEdit ? `Modifier la série #${initial.idSerie}` : "Nouvelle série"
      }
      size="lg"
      err={err}
      busy={busy}
      saveLabel={isEdit ? "Enregistrer" : "Créer"}
      onClose={onClose}
      onSave={save}
    >
      {!isEdit && (
        <div className="mb-4 flex gap-1.5 p-1 rounded-md" style={panelGlass}>
          <button
            onClick={() => setMode("blank")}
            className="flex-1 px-3 py-2 rounded text-xs font-medium"
            style={
              mode === "blank"
                ? primaryBtn
                : { color: "var(--muted-foreground)" }
            }
          >
            <Icon name="plus" size={12} /> Série vierge
          </button>
          <button
            onClick={() => setMode("from-media")}
            className="flex-1 px-3 py-2 rounded text-xs font-medium"
            style={
              mode === "from-media"
                ? primaryBtn
                : { color: "var(--muted-foreground)" }
            }
          >
            <Icon name="image" size={12} /> Depuis une image
          </button>
        </div>
      )}

      {isFromMedia && (
        <div className="mb-4 p-3 rounded-lg" style={panelGlass}>
          <p
            className="text-[11px] uppercase tracking-wider mb-2"
            style={{ ...muted, fontFamily: "var(--font-mono)" }}
          >
            1 · Image de référence
          </p>
          {sourceMedia ? (
            <div
              className="flex items-center gap-3 p-2 rounded"
              style={{
                background: "color-mix(in srgb, var(--card) 60%, transparent)",
              }}
            >
              <div
                className="w-12 h-12 rounded flex items-center justify-center flex-shrink-0"
                style={{
                  background:
                    "color-mix(in srgb, var(--secondary) 60%, transparent)",
                }}
              >
                <Icon name="image" size={20} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {sourceMedia.titre ?? "Sans titre"}
                </p>
                <p
                  className="text-[10px]"
                  style={{ ...muted, fontFamily: "var(--font-mono)" }}
                >
                  #{sourceMedia.idMedia}
                  {sourceGps &&
                    ` · GPS: ${sourceGps.lat.toFixed(5)}, ${sourceGps.lon.toFixed(5)}`}
                  {!sourceGps && !loadingGps && " · GPS non disponible"}
                </p>
              </div>
              <button
                onClick={() => {
                  setSourceMedia(null)
                  setSourceGps(null)
                }}
                className="text-xs px-2 py-1 rounded"
                style={ghostBtn}
              >
                Changer
              </button>
            </div>
          ) : (
            <>
              <SearchInput
                value={mediaSearch}
                onChange={(v) => {
                  setMediaSearch(v)
                  searchMedias(v)
                }}
                placeholder="Rechercher un média (titre, auteur…)"
                className="w-full mb-2"
              />
              {searching ? (
                <p className="text-xs py-2" style={muted}>
                  Recherche…
                </p>
              ) : mediaResults.length === 0 ? (
                <p className="text-xs py-2" style={muted}>
                  Aucun média trouvé.
                </p>
              ) : (
                <ul className="space-y-1 max-h-48 overflow-y-auto">
                  {mediaResults.slice(0, 12).map((m) => (
                    <li key={m.idMedia}>
                      <button
                        onClick={() => selectSourceMedia(m)}
                        className="w-full text-left px-2 py-1.5 rounded text-xs flex items-center gap-2 transition-colors hover:brightness-110"
                        style={{
                          background:
                            "color-mix(in srgb, var(--card) 60%, transparent)",
                        }}
                      >
                        <Icon name="image" size={14} />
                        <span className="flex-1 truncate">
                          {m.titre ?? "Sans titre"}
                        </span>
                        <span
                          className="text-[10px]"
                          style={{ ...muted, fontFamily: "var(--font-mono)" }}
                        >
                          #{m.idMedia}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {loadingGps && (
            <p className="text-xs mt-2" style={muted}>
              Lecture des coordonnées GPS…
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs mb-1.5" style={muted}>
            Titre *
          </label>
          <input
            value={form.titre}
            onChange={(e) => setForm({ ...form, titre: e.target.value })}
            className={inputCls}
            style={inputStyle}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs mb-1.5" style={muted}>
            Description
          </label>
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className={`${inputCls} resize-none`}
            style={inputStyle}
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Latitude{" "}
            {!isEdit && mode === "from-media" && "(auto depuis l'image)"}
          </label>
          <input
            type="number"
            step="0.000001"
            value={form.latitude}
            onChange={(e) => setForm({ ...form, latitude: e.target.value })}
            disabled={isFromMedia && loadingGps}
            readOnly={isFromMedia && !!sourceGps}
            className={`${inputCls} ${
              isFromMedia && sourceGps ? "opacity-60" : ""
            }`}
            style={inputStyle}
            placeholder="-25.176"
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Longitude{" "}
            {!isEdit && mode === "from-media" && "(auto depuis l'image)"}
          </label>
          <input
            type="number"
            step="0.000001"
            value={form.longitude}
            onChange={(e) => setForm({ ...form, longitude: e.target.value })}
            disabled={isFromMedia && loadingGps}
            readOnly={isFromMedia && !!sourceGps}
            className={`${inputCls} ${
              isFromMedia && sourceGps ? "opacity-60" : ""
            }`}
            style={inputStyle}
            placeholder="46.089"
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Rayon (m)
          </label>
          <input
            type="number"
            min={1}
            value={form.rayonM}
            onChange={(e) => setForm({ ...form, rayonM: e.target.value })}
            className={inputCls}
            style={inputStyle}
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Azimut (°)
          </label>
          <input
            type="number"
            min={0}
            max={360}
            value={form.azimutDeg}
            onChange={(e) => setForm({ ...form, azimutDeg: e.target.value })}
            className={inputCls}
            style={inputStyle}
          />
        </div>
        <div className="sm:col-span-2 flex items-center gap-2">
          <input
            type="checkbox"
            id="autorat"
            checked={form.autoRattachement}
            onChange={(e) =>
              setForm({ ...form, autoRattachement: e.target.checked })
            }
          />
          <label htmlFor="autorat" className="text-sm">
            Rattachement automatique (GPS) des photos dans le rayon
          </label>
        </div>
      </div>
    </FormModal>
  )
}

export function SeriesTab() {
  const { toast } = useToast()
  const {
    series,
    seriesLoading,
    refreshSeries,
    deleteSerie,
    getSerieItems,
    addSerieItem,
    removeSerieItem,
  } = useApp()
  const [editing, setEditing] = useState<{
    serie: MediaSerieDto | null
  } | null>(null)
  const [viewing, setViewing] = useState<MediaSerieDto | null>(null)
  const [items, setItems] =
    useState<Record<number, Awaited<ReturnType<typeof getSerieItems>> | null>>(
      {},
    )
  const [newMedia, setNewMedia] = useState({
    idMedia: "",
    datePrise: "",
    commentaire: "",
  })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    refreshSeries().catch(() => {})
  }, [refreshSeries])

  const loadItems = async (idSerie: number) => {
    try {
      const data = await getSerieItems(idSerie)
      setItems((prev) => ({ ...prev, [idSerie]: data }))
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    }
  }

  const doDelete = async (s: MediaSerieDto) => {
    if (
      !window.confirm(`Supprimer la série « ${s.titre} » et tous ses items ?`)
    )
      return
    try {
      await deleteSerie(s.idSerie)
      toast("Série supprimée.", "success")
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    }
  }

  const doAddItem = async (s: MediaSerieDto) => {
    if (!newMedia.idMedia.trim()) {
      toast("ID média requis", "error")
      return
    }
    setBusy(true)
    try {
      await addSerieItem(s.idSerie, {
        idMedia: Number(newMedia.idMedia),
        datePrise: newMedia.datePrise || null,
        commentaire: newMedia.commentaire || undefined,
      })
      toast("Média ajouté à la série.", "success")
      setNewMedia({ idMedia: "", datePrise: "", commentaire: "" })
      await loadItems(s.idSerie)
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(false)
    }
  }

  const doRemoveItem = async (idSerie: number, idMedia: number) => {
    if (!window.confirm("Retirer ce média de la série ?")) return
    try {
      await removeSerieItem(idSerie, idMedia)
      await loadItems(idSerie)
      toast("Média retiré.", "success")
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
            Séries évolutives
          </h2>
          <Pill tone="primary">{series.length}</Pill>
        </div>
        <button
          onClick={() => setEditing({ serie: null })}
          className="px-4 py-2.5 rounded text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110"
          style={primaryBtn}
        >
          <Icon name="plus" size={15} /> Nouvelle série
        </button>
      </div>

      {seriesLoading ? (
        <EmptyState icon="chart">Chargement…</EmptyState>
      ) : series.length === 0 ? (
        <EmptyState icon="chart">
          Aucune série. Créez-en une pour suivre un même lieu dans le temps.
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {series.map((s) => (
            <div key={s.idSerie} className="p-4 rounded-lg" style={card}>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3
                      className="text-base font-medium"
                      style={{ fontFamily: "var(--font-serif)" }}
                    >
                      {s.titre}
                    </h3>
                    <Pill tone="primary">#{s.idSerie}</Pill>
                    {s.autoRattachement && <Pill tone="success">auto GPS</Pill>}
                  </div>
                  {s.description && (
                    <p className="text-xs mt-1" style={muted}>
                      {s.description}
                    </p>
                  )}
                  <p className="text-xs mt-1" style={muted}>
                    {s.latitude != null && s.longitude != null
                      ? `${s.latitude.toFixed(5)}, ${s.longitude.toFixed(5)} (±${s.rayonM} m)`
                      : "Sans coordonnées GPS"}
                    {s.azimutDeg != null ? ` · azimut ${s.azimutDeg}°` : ""}
                  </p>
                  <p
                    className="text-xs mt-0.5"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    {s.nbItems} item(s)
                    {s.debut && s.fin
                      ? ` · ${fmtDate(s.debut)} → ${fmtDate(s.fin)}`
                      : ""}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => {
                      setViewing(s)
                      loadItems(s.idSerie)
                    }}
                    className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5"
                    style={ghostBtn}
                  >
                    <Icon name="eye" size={13} /> Timeline
                  </button>
                  <button
                    onClick={() => setEditing({ serie: s })}
                    className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5"
                    style={ghostBtn}
                  >
                    <Icon name="edit" size={13} /> Éditer
                  </button>
                  <button
                    onClick={() => doDelete(s)}
                    className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5"
                    style={{ ...ghostBtn, color: "#f87171" }}
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>

              <div
                className="mt-3 pt-3 grid grid-cols-1 sm:grid-cols-[100px_150px_1fr_auto] gap-2"
                style={{ borderTop: rowBorder }}
              >
                <input
                  placeholder="ID média"
                  value={newMedia.idMedia}
                  onChange={(e) =>
                    setNewMedia({ ...newMedia, idMedia: e.target.value })
                  }
                  className={inputCls}
                  style={fieldGlass}
                />
                <input
                  type="datetime-local"
                  value={newMedia.datePrise}
                  onChange={(e) =>
                    setNewMedia({ ...newMedia, datePrise: e.target.value })
                  }
                  className={inputCls}
                  style={fieldGlass}
                />
                <input
                  placeholder="Commentaire"
                  value={newMedia.commentaire}
                  onChange={(e) =>
                    setNewMedia({ ...newMedia, commentaire: e.target.value })
                  }
                  className={inputCls}
                  style={fieldGlass}
                />
                <button
                  onClick={() => doAddItem(s)}
                  disabled={busy}
                  className="px-3 py-2 rounded text-xs disabled:opacity-50"
                  style={primaryBtn}
                >
                  <Icon name="plus" size={12} /> Ajouter
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <SerieFormModal
          initial={editing.serie}
          onClose={() => setEditing(null)}
          onSaved={() => refreshSeries()}
        />
      )}

      {viewing && (
        <Modal
          title={`Timeline · ${viewing.titre}`}
          size="lg"
          onClose={() => setViewing(null)}
          footer={
            <button
              onClick={() => setViewing(null)}
              className="px-4 py-2 rounded text-sm"
              style={ghostBtn}
            >
              Fermer
            </button>
          }
        >
          {!items[viewing.idSerie] ? (
            <EmptyState icon="log">Chargement…</EmptyState>
          ) : items[viewing.idSerie]!.length === 0 ? (
            <EmptyState icon="log">Aucun média dans cette série.</EmptyState>
          ) : (
            <ol
              className="relative border-l-2 ml-3 space-y-4"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--border) 60%, transparent)",
              }}
            >
              {items[viewing.idSerie]!.map((it) => (
                <li key={it.idItem} className="ml-4">
                  <span
                    className="absolute -left-2 w-4 h-4 rounded-full"
                    style={{
                      background: "var(--primary)",
                      border:
                        "2px solid color-mix(in srgb, var(--card) 60%, transparent)",
                    }}
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <Pill tone={SAISON_TONE[it.saison] ?? "muted"}>
                      {it.saisonLibelle}
                    </Pill>
                    <span
                      className="text-xs"
                      style={{ ...muted, fontFamily: "var(--font-mono)" }}
                    >
                      {it.annee} · {fmtDate(it.datePrise)}
                    </span>
                    {it.estReference && <Pill tone="warning">référence</Pill>}
                    <Pill tone={it.origine === "AUTO" ? "success" : "muted"}>
                      {it.origine}
                    </Pill>
                    <button
                      onClick={() => doRemoveItem(viewing.idSerie, it.idMedia)}
                      className="ml-auto text-xs px-2 py-1 rounded"
                      style={{ ...ghostBtn, color: "#f87171" }}
                    >
                      <Icon name="trash" size={11} />
                    </button>
                  </div>
                  <p className="text-sm mt-1">
                    Média #{it.idMedia} — {it.mediaTitre ?? "sans titre"}
                  </p>
                  {it.commentaire && (
                    <p className="text-xs mt-1" style={muted}>
                      {it.commentaire}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </Modal>
      )}
    </div>
  )
}
