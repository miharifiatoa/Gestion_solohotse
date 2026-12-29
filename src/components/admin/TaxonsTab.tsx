import { useEffect, useState } from "react"
import { useApp } from "../../context/AppContext"
import { getErrorMessage } from "../../services/api"
import {
  type MediaTaxonDto,
  type TaxonAxe,
} from "../../services/mediaTaxonService"
import { useToast } from "../Toast"
import {
  Icon,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "../mediatheque/ui"
import { EmptyState, Pill, card } from "../adminUi"
import { FormModal } from "./FormModal"

/* ═══════════════════════════════════════════════════════════════════
   TAXONS — Formulaire + liste
   ═══════════════════════════════════════════════════════════════════ */

function TaxonFormModal({
  initial,
  axe,
  onClose,
  onSaved,
}: {
  initial: MediaTaxonDto | null
  axe: TaxonAxe
  onClose: () => void
  onSaved: () => void
}) {
  const { createTaxon, updateTaxon } = useApp()
  const [form, setForm] = useState({
    code: initial?.code ?? "",
    libelle: initial?.libelle ?? "",
    description: initial?.description ?? "",
    ordre: String(initial?.ordre ?? 0),
    actif: initial?.actif ?? true,
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!form.code.trim() || !form.libelle.trim()) {
      setErr("Code et libellé obligatoires.")
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const payload = {
        axe,
        code: form.code.trim().toUpperCase(),
        libelle: form.libelle.trim(),
        description: form.description.trim() || undefined,
        ordre: Number(form.ordre) || 0,
        actif: form.actif,
      }
      if (initial) await updateTaxon(initial.idTaxon, payload)
      else await createTaxon(payload)
      onSaved()
      onClose()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur")
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormModal
      title={
        initial
          ? `Modifier ${initial.libelle}`
          : `Nouveau ${axe === "CATEGORIE" ? "catégorie" : "nature"}`
      }
      size="sm"
      err={err}
      busy={busy}
      saveLabel={initial ? "Enregistrer" : "Créer"}
      onClose={onClose}
      onSave={save}
    >
      <div className="space-y-3">
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Code *
          </label>
          <input
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            className={`${inputCls} uppercase`}
            style={inputStyle}
            placeholder="AGRONOMIE"
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Libellé *
          </label>
          <input
            value={form.libelle}
            onChange={(e) => setForm({ ...form, libelle: e.target.value })}
            className={inputCls}
            style={inputStyle}
            placeholder="Agronomie"
          />
        </div>
        <div>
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
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs mb-1.5" style={muted}>
              Ordre
            </label>
            <input
              type="number"
              min={0}
              value={form.ordre}
              onChange={(e) => setForm({ ...form, ordre: e.target.value })}
              className={inputCls}
              style={inputStyle}
            />
          </div>
          <div className="flex items-end">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.actif}
                onChange={(e) => setForm({ ...form, actif: e.target.checked })}
              />
              Actif
            </label>
          </div>
        </div>
      </div>
    </FormModal>
  )
}

export function TaxonsTab() {
  const { toast } = useToast()
  const { categories, natures, taxonsLoading, refreshTaxons, deleteTaxon } =
    useApp()
  const [axe, setAxe] = useState<TaxonAxe>("CATEGORIE")
  const [editing, setEditing] = useState<{
    taxon: MediaTaxonDto | null
  } | null>(null)

  useEffect(() => {
    refreshTaxons().catch(() => {})
  }, [refreshTaxons])

  const list = axe === "CATEGORIE" ? categories : natures

  const doDelete = async (t: MediaTaxonDto) => {
    if (!window.confirm(`Supprimer « ${t.libelle} » ?`)) return
    try {
      await deleteTaxon(t.idTaxon)
      toast("Taxon supprimé.", "success")
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
            Vocabulaire contrôlé
          </h2>
          <Pill tone="primary">{list.length}</Pill>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="flex rounded overflow-hidden"
            style={{
              border:
                "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
            }}
          >
            {(["CATEGORIE", "NATURE"] as TaxonAxe[]).map((a) => (
              <button
                key={a}
                onClick={() => setAxe(a)}
                className="px-3 py-2 text-xs"
                style={
                  axe === a
                    ? primaryBtn
                    : {
                        background:
                          "color-mix(in srgb, var(--secondary) 60%, transparent)",
                        backdropFilter: "blur(6px)",
                        WebkitBackdropFilter: "blur(6px)",
                        ...muted,
                      }
                }
              >
                {a === "CATEGORIE" ? "Catégories" : "Natures"}
              </button>
            ))}
          </div>
          <button
            onClick={() => setEditing({ taxon: null })}
            className="px-4 py-2.5 rounded text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110"
            style={primaryBtn}
          >
            <Icon name="plus" size={15} /> Ajouter
          </button>
        </div>
      </div>

      {taxonsLoading ? (
        <EmptyState icon="tag">Chargement…</EmptyState>
      ) : list.length === 0 ? (
        <EmptyState icon="tag">Aucun taxon. Ajoutez-en un.</EmptyState>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {list.map((t) => (
            <div
              key={t.idTaxon}
              className="p-4 rounded-lg flex flex-col gap-2"
              style={{ ...card, opacity: t.actif ? 1 : 0.55 }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Pill tone="primary">{t.code}</Pill>
                  <p className="text-sm font-medium mt-1 truncate">
                    {t.libelle}
                  </p>
                  <p
                    className="text-[10px]"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    #{t.idTaxon}
                  </p>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => setEditing({ taxon: t })}
                    className="p-1.5 rounded"
                    style={ghostBtn}
                    aria-label="Modifier"
                  >
                    <Icon name="edit" size={13} />
                  </button>
                  <button
                    onClick={() => doDelete(t)}
                    className="p-1.5 rounded"
                    style={{ ...ghostBtn, color: "#f87171" }}
                    aria-label="Supprimer"
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>
              {t.description && (
                <p className="text-xs line-clamp-2" style={muted}>
                  {t.description}
                </p>
              )}
              {!t.actif && <Pill tone="muted">inactif</Pill>}
            </div>
          ))}
        </div>
      )}

      {editing && (
        <TaxonFormModal
          initial={editing.taxon}
          axe={axe}
          onClose={() => setEditing(null)}
          onSaved={() => refreshTaxons()}
        />
      )}
    </div>
  )
}
