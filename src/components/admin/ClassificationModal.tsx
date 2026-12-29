import { useEffect, useMemo, useState } from "react"
import { useApp } from "../../context/AppContext"
import { useToast } from "../Toast"
import {
  mediaClassificationService,
  type MediaClassificationDto,
  type MediaClassificationWriteRequest,
} from "../../services/mediaClassificationService"
import { getErrorMessage } from "../../services/api"
import type { MediaTaxonWriteRequest } from "../../services/mediaTaxonService"
import {
  Icon,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
  ghostBtn,
} from "../mediatheque/ui"
import { Pill } from "../adminUi"
import { FormModal } from "./FormModal"

interface ClassificationModalProps {
  mediaId: number
  mediaTitre?: string
  onClose: () => void
  onSaved: () => void
}

export function ClassificationModal({
  mediaId,
  mediaTitre,
  onClose,
  onSaved,
}: ClassificationModalProps) {
  const { categories, natures, refreshTaxons, createTaxon } = useApp()
  const { toast } = useToast()

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const [form, setForm] = useState({
    idCategorie: "" as string,
    idNature: "" as string,
    langue: "FR",
    motsCles: "",
  })

  /* Création rapide d'un taxon */
  const [quickCreate, setQuickCreate] = useState<"categorie" | "nature" | null>(
    null,
  )
  const [quickForm, setQuickForm] = useState({ code: "", libelle: "" })

  useEffect(() => {
    ;(async () => {
      try {
        const existing = await mediaClassificationService.get(mediaId)
        if (existing) {
          setForm({
            idCategorie:
              existing.idCategorie != null ? String(existing.idCategorie) : "",
            idNature:
              existing.idNature != null ? String(existing.idNature) : "",
            langue: existing.langue ?? "FR",
            motsCles: (existing.motsCles ?? []).join(", "),
          })
        }
      } catch (e: any) {
        if (e?.response?.status !== 404) {
          setErr(
            getErrorMessage(e) || "Impossible de charger la classification.",
          )
        }
      } finally {
        setLoading(false)
      }
    })()
  }, [mediaId])

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      const payload: MediaClassificationWriteRequest = {
        idCategorie: form.idCategorie ? Number(form.idCategorie) : null,
        idNature: form.idNature ? Number(form.idNature) : null,
        langue: form.langue.trim().toUpperCase() || null,
        motsCles: form.motsCles
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean),
      }
      await mediaClassificationService.upsert(mediaId, payload)
      toast(`Classification enregistrée pour #${mediaId}.`, "success")
      onSaved()
      onClose()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur d'enregistrement.")
    } finally {
      setBusy(false)
    }
  }

  /* Créer un taxon à la volée */
  const doQuickCreate = async () => {
    if (!quickForm.code.trim() || !quickForm.libelle.trim()) {
      toast("Code et libellé requis", "error")
      return
    }
    setBusy(true)
    try {
      const payload: MediaTaxonWriteRequest = {
        axe: quickCreate === "categorie" ? "CATEGORIE" : "NATURE",
        code: quickForm.code.trim().toUpperCase(),
        libelle: quickForm.libelle.trim(),
        actif: true,
        ordre: 0,
      }
      const created = await createTaxon(payload)
      await refreshTaxons()
      if (quickCreate === "categorie")
        setForm((f) => ({ ...f, idCategorie: String(created.idTaxon) }))
      else setForm((f) => ({ ...f, idNature: String(created.idTaxon) }))
      setQuickCreate(null)
      setQuickForm({ code: "", libelle: "" })
      toast(`Taxon ${payload.code} créé.`, "success")
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(false)
    }
  }

  /* Trouver les libellés des taxons sélectionnés (pour l'aperçu) */
  const selectedCat = useMemo(
    () => categories.find((c) => String(c.idTaxon) === form.idCategorie),
    [categories, form.idCategorie],
  )
  const selectedNat = useMemo(
    () => natures.find((n) => String(n.idTaxon) === form.idNature),
    [natures, form.idNature],
  )

  return (
    <FormModal
      title={`Classer · #${mediaId}${mediaTitre ? ` — ${mediaTitre}` : ""}`}
      size="md"
      err={err}
      busy={busy}
      saveLabel="Enregistrer"
      onClose={onClose}
      onSave={save}
    >
      {loading ? (
        <p className="text-sm py-6 text-center" style={muted}>
          Chargement…
        </p>
      ) : (
        <div className="space-y-4">
          {/* Aperçu de la classification actuelle */}
          {(selectedCat || selectedNat) && (
            <div
              className="flex flex-wrap gap-2 p-2 rounded-lg"
              style={{
                background:
                  "color-mix(in srgb, var(--secondary) 60%, transparent)",
              }}
            >
              {selectedCat && <Pill tone="primary">{selectedCat.libelle}</Pill>}
              {selectedNat && <Pill tone="warning">{selectedNat.libelle}</Pill>}
              {form.langue && <Pill tone="muted">{form.langue}</Pill>}
            </div>
          )}

          {/* Catégorie */}
          <div>
            <label className="block text-xs mb-1.5" style={muted}>
              Catégorie (domaine)
            </label>
            <div className="flex gap-2">
              <select
                value={form.idCategorie}
                onChange={(e) =>
                  setForm({ ...form, idCategorie: e.target.value })
                }
                className={`${inputCls} flex-1`}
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
              <button
                type="button"
                onClick={() => {
                  setQuickCreate("categorie")
                  setQuickForm({ code: "", libelle: "" })
                }}
                className="text-xs px-2 py-1 rounded"
                style={ghostBtn}
                title="Créer une catégorie"
              >
                <Icon name="plus" size={12} />
              </button>
            </div>
          </div>

          {/* Création rapide catégorie */}
          {quickCreate === "categorie" && (
            <div
              className="p-2 rounded-lg space-y-2"
              style={{
                background:
                  "color-mix(in srgb, var(--secondary) 60%, transparent)",
              }}
            >
              <p
                className="text-[11px] uppercase tracking-wider"
                style={{ ...muted, fontFamily: "var(--font-mono)" }}
              >
                Nouvelle catégorie
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={quickForm.code}
                  onChange={(e) =>
                    setQuickForm({ ...quickForm, code: e.target.value })
                  }
                  placeholder="CODE"
                  className={`${inputCls} uppercase`}
                  style={inputStyle}
                />
                <input
                  value={quickForm.libelle}
                  onChange={(e) =>
                    setQuickForm({ ...quickForm, libelle: e.target.value })
                  }
                  placeholder="Libellé"
                  className={inputCls}
                  style={inputStyle}
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={doQuickCreate}
                  disabled={busy}
                  className="text-xs px-3 py-1.5 rounded"
                  style={primaryBtn}
                >
                  Créer
                </button>
                <button
                  onClick={() => setQuickCreate(null)}
                  className="text-xs px-2 py-1.5 rounded"
                  style={ghostBtn}
                >
                  Annuler
                </button>
              </div>
            </div>
          )}

          {/* Nature */}
          <div>
            <label className="block text-xs mb-1.5" style={muted}>
              Nature (type de contenu)
            </label>
            <div className="flex gap-2">
              <select
                value={form.idNature}
                onChange={(e) => setForm({ ...form, idNature: e.target.value })}
                className={`${inputCls} flex-1`}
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
              <button
                type="button"
                onClick={() => {
                  setQuickCreate("nature")
                  setQuickForm({ code: "", libelle: "" })
                }}
                className="text-xs px-2 py-1 rounded"
                style={ghostBtn}
                title="Créer une nature"
              >
                <Icon name="plus" size={12} />
              </button>
            </div>
          </div>

          {/* Création rapide nature */}
          {quickCreate === "nature" && (
            <div
              className="p-2 rounded-lg space-y-2"
              style={{
                background:
                  "color-mix(in srgb, var(--secondary) 60%, transparent)",
              }}
            >
              <p
                className="text-[11px] uppercase tracking-wider"
                style={{ ...muted, fontFamily: "var(--font-mono)" }}
              >
                Nouvelle nature
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={quickForm.code}
                  onChange={(e) =>
                    setQuickForm({ ...quickForm, code: e.target.value })
                  }
                  placeholder="CODE"
                  className={`${inputCls} uppercase`}
                  style={inputStyle}
                />
                <input
                  value={quickForm.libelle}
                  onChange={(e) =>
                    setQuickForm({ ...quickForm, libelle: e.target.value })
                  }
                  placeholder="Libellé"
                  className={inputCls}
                  style={inputStyle}
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={doQuickCreate}
                  disabled={busy}
                  className="text-xs px-3 py-1.5 rounded"
                  style={primaryBtn}
                >
                  Créer
                </button>
                <button
                  onClick={() => setQuickCreate(null)}
                  className="text-xs px-2 py-1.5 rounded"
                  style={ghostBtn}
                >
                  Annuler
                </button>
              </div>
            </div>
          )}

          {/* Langue */}
          <div>
            <label className="block text-xs mb-1.5" style={muted}>
              Langue
            </label>
            <select
              value={form.langue}
              onChange={(e) => setForm({ ...form, langue: e.target.value })}
              className={inputCls}
              style={inputStyle}
            >
              <option value="FR">Français (FR)</option>
              <option value="MG">Malagasy (MG)</option>
              <option value="EN">English (EN)</option>
              <option value="">— Aucune —</option>
            </select>
          </div>

          {/* Mots-clés */}
          <div>
            <label className="block text-xs mb-1.5" style={muted}>
              Mots-clés{" "}
              <span className="text-[10px]">(séparés par des virgules)</span>
            </label>
            <input
              value={form.motsCles}
              onChange={(e) => setForm({ ...form, motsCles: e.target.value })}
              placeholder="Niébé, Agriculture, Androy…"
              className={inputCls}
              style={inputStyle}
            />
          </div>
        </div>
      )}
    </FormModal>
  )
}
