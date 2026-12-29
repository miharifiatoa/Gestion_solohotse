import { useMemo, useState } from "react"
import { useEntityStore } from "../context/EntityStore"
import { display, rowId, validateValue, valueField } from "../config/resources"
import { getErrorMessage } from "../services/api"
import { endpoints } from "../services/referenceService"
import { Icon, ghostBtn, inputStyle, muted, primaryBtn } from "./mediatheque/ui"
import { ErrorBanner, Pill, card } from "./adminUi"
import type { Row } from "../services/referenceService"

const TYPES = [
  "String",
  "Number",
  "Integer",
  "Boolean",
  "Date",
  "DateTime",
  "Choix",
  "Texte",
]

interface Props {
  activite: Row
  canEdit: boolean
  onChange: () => void
}

export default function ActiviteAttributsList({
  activite,
  canEdit,
  onChange,
}: Props) {
  const store = useEntityStore()
  const { rel } = store
  const idActivite = rowId(activite, "idActivite")

  const attrs = useMemo(
    () =>
      (rel.attributsOfActivite(idActivite) as Row[]).filter(
        (a) => String(a.portee ?? "BENEFICIAIRE") === "BENEFICIAIRE",
      ),
    [rel, idActivite],
  )

  const benefs = useMemo(() => rel.benefsOfActivite(activite), [rel, activite])

  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState({
    nomAttribut: "",
    typeDonnee: "String",
    requis: false,
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const startEdit = (a: Row) => {
    setEditing(rowId(a, "idAttribut"))
    setDraft({
      nomAttribut: String(a.nomAttribut ?? ""),
      typeDonnee: String(a.typeDonnee ?? "String"),
      requis: a.requis === true,
    })
    setErr(null)
  }

  const saveEdit = async (aid: number) => {
    const err = !draft.nomAttribut.trim() ? "Nom obligatoire" : null
    if (err) return setErr(err)
    setBusy(true)
    setErr(null)
    try {
      await endpoints.attributs.update!(aid, {
        nomAttribut: draft.nomAttribut.trim(),
        typeDonnee: draft.typeDonnee,
        requis: draft.requis,
      })
      setEditing(null)
      await onChange()
    } catch (e) {
      setErr(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (aid: number, name: string) => {
    if (!window.confirm(`Supprimer « ${name} » et toutes ses valeurs ?`)) return
    setBusy(true)
    setErr(null)
    try {
      await endpoints.attributs.remove!(aid)
      await onChange()
    } catch (e) {
      setErr(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const stats = (aid: number) => {
    const filled = benefs.filter((b) =>
      rel
        .valeursOfBeneficiaire(rowId(b, "idBeneficiaire"))
        .some((v) => rowId(v.attribut, "idAttribut") === aid),
    ).length
    return {
      filled,
      total: benefs.length,
      pct: benefs.length ? Math.round((filled / benefs.length) * 100) : 0,
    }
  }

  if (attrs.length === 0) {
    return (
      <p className="text-sm" style={muted}>
        Aucun attribut défini pour cette activité.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      {err && <ErrorBanner>{err}</ErrorBanner>}

      {attrs.map((a) => {
        const aid = rowId(a, "idAttribut")
        const s = stats(aid)
        const isEditing = editing === aid

        return (
          <div key={aid} className="rounded-lg p-3 space-y-2" style={card}>
            {isEditing ? (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={draft.nomAttribut}
                    onChange={(e) =>
                      setDraft({ ...draft, nomAttribut: e.target.value })
                    }
                    placeholder="Nom"
                    className="px-2 py-1 rounded text-sm outline-none"
                    style={inputStyle}
                  />
                  <select
                    value={draft.typeDonnee}
                    onChange={(e) =>
                      setDraft({ ...draft, typeDonnee: e.target.value })
                    }
                    className="px-2 py-1 rounded text-sm outline-none"
                    style={inputStyle}
                  >
                    {TYPES.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <label
                    className="flex items-center gap-2 text-xs"
                    style={muted}
                  >
                    <input
                      type="checkbox"
                      checked={draft.requis}
                      onChange={(e) =>
                        setDraft({ ...draft, requis: e.target.checked })
                      }
                    />
                    Requis
                  </label>
                </div>
                <div className="flex justify-end gap-1.5">
                  <button
                    onClick={() => setEditing(null)}
                    className="px-2 py-1 rounded text-xs"
                    style={ghostBtn}
                  >
                    Annuler
                  </button>
                  <button
                    onClick={() => saveEdit(aid)}
                    disabled={busy}
                    className="px-2 py-1 rounded text-xs"
                    style={primaryBtn}
                  >
                    {busy ? "…" : "Enregistrer"}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => store.open("attributs", aid)}
                    className="text-sm font-semibold hover:underline flex-1 min-w-0 truncate text-left"
                  >
                    {String(a.nomAttribut ?? "—")}
                    {a.requis === true && (
                      <span className="text-red-400 ml-0.5">*</span>
                    )}
                  </button>
                  <Pill>{String(a.typeDonnee ?? "String")}</Pill>
                  {a.requis === true && <Pill tone="danger">requis</Pill>}
                  <span className="text-[11px]" style={muted}>
                    {s.filled}/{s.total}
                  </span>
                  <div
                    className="w-16 h-1 rounded-full overflow-hidden"
                    style={{ background: "var(--secondary)" }}
                  >
                    <div
                      className="h-full"
                      style={{
                        width: `${s.pct}%`,
                        background:
                          s.pct >= 80
                            ? "#34d399"
                            : s.pct >= 40
                              ? "#fbbf24"
                              : "#f87171",
                      }}
                    />
                  </div>
                  {canEdit && (
                    <>
                      <button
                        onClick={() => startEdit(a)}
                        className="p-1 rounded"
                        style={ghostBtn}
                        title="Modifier"
                      >
                        <Icon name="edit" size={12} />
                      </button>
                      <button
                        onClick={() => remove(aid, String(a.nomAttribut))}
                        disabled={busy}
                        className="p-1 rounded text-red-400"
                        title="Supprimer"
                      >
                        <Icon name="trash" size={12} />
                      </button>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {(() => {
                    const vals = store.data.valeurs.filter(
                      (v) => rowId(v.attribut, "idAttribut") === aid,
                    )
                    if (vals.length === 0)
                      return (
                        <span className="text-[11px] italic" style={muted}>
                          Aucune valeur
                        </span>
                      )
                    return (
                      <>
                        {vals.slice(0, 5).map((v) => (
                          <span
                            key={rowId(v, "idValeur")}
                            className="text-[10px] px-1.5 py-0.5 rounded-full"
                            style={{
                              background: "var(--secondary)",
                              border: "1px solid var(--border)",
                            }}
                          >
                            {String(v.valeur ?? "—")}
                          </span>
                        ))}
                        {vals.length > 5 && (
                          <span className="text-[10px]" style={muted}>
                            +{vals.length - 5}
                          </span>
                        )}
                      </>
                    )
                  })()}
                </div>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
