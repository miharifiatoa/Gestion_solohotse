import { endpoints } from "../../services/referenceService"
import { rowId } from "../../config/resources"
import { ghostBtn, inputStyle, muted } from "../mediatheque/ui"
import { Pill } from "../adminUi"
import type { Kind } from "../../utils/attributKind"
import { AttrNameInput } from "./EavInputs"
import { ATTRIBUT_TYPES, requireRemove, requireUpdate, type Attribut, type Line } from "./eavTypes"

export function AttributeManager({
  allAttrs,
  titres,
  series,
  lines,
  stat,
  busy,
  run,
}: {
  allAttrs: Attribut[]
  titres: Attribut[]
  series: Attribut[]
  lines: Line[]
  stat: (aid: number, rows: Line[]) => { filled: number; taux: number }
  busy: boolean
  run: (fn: () => Promise<unknown>) => void
}) {
  return (
    <div className="p-3 space-y-1.5">
      {allAttrs.map((a) => {
        const aid = rowId(a, "idAttribut")
        const s = stat(aid, lines)
        const kind = titres.includes(a)
          ? "TITRE"
          : series.includes(a)
            ? "SÉRIE"
            : "VALEUR"
        const kindPill: Kind =
          kind === "TITRE" ? "TITRE" : kind === "SÉRIE" ? "SERIE" : "VALEUR"
        const pillTone =
          kind === "TITRE" ? "warning" : kind === "SÉRIE" ? "primary" : "muted"
        return (
          <div
            key={aid}
            className="p-2 rounded space-y-1.5"
            style={{
              background: "var(--secondary)",
              border: "1px solid var(--border)",
            }}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <AttrNameInput
                disabled={busy}
                value={String(a.nomAttribut ?? "")}
                onCommit={(v) =>
                  run(async () => {
                    await requireUpdate(endpoints.attributs, "attributs")(aid, {
                      nomAttribut: v,
                    })
                  })
                }
              />
              <select
                disabled={busy}
                value={a.typeDonnee}
                onChange={(e) =>
                  run(async () => {
                    await requireUpdate(endpoints.attributs, "attributs")(aid, {
                      nomAttribut: a.nomAttribut,
                      typeDonnee: e.target.value,
                    })
                  })
                }
                className="px-2 py-1 rounded text-xs outline-none min-w-[120px]"
                style={inputStyle}
              >
                {ATTRIBUT_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <select
                disabled={busy}
                value={a.portee ?? "BENEFICIAIRE"}
                onChange={(e) =>
                  run(async () => {
                    await requireUpdate(endpoints.attributs, "attributs")(aid, {
                      nomAttribut: a.nomAttribut,
                      portee: e.target.value,
                    })
                  })
                }
                className="px-2 py-1 rounded text-xs outline-none min-w-[130px]"
                style={inputStyle}
              >
                <option value="BENEFICIAIRE">Bénéficiaire</option>
                <option value="GROUPEMENT">Groupement (commun)</option>
                <option value="LOCALISATION">Localisation</option>
                <option value="ACTIVITE">Activité</option>
              </select>
              <label className="flex items-center gap-1 text-xs" style={muted}>
                <input
                  type="checkbox"
                  checked={a.requis === true}
                  onChange={(e) =>
                    run(async () => {
                      await requireUpdate(endpoints.attributs, "attributs")(aid, {
                        nomAttribut: a.nomAttribut,
                        requis: e.target.checked,
                      })
                    })
                  }
                />{" "}
                Requis
              </label>
              <Pill tone={pillTone}>{kind}</Pill>
              <span className="text-[10px] ml-auto" style={muted}>
                {s.filled}/{lines.length} ({s.taux}%)
              </span>
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    !window.confirm(
                      `Supprimer « ${a.nomAttribut} » et toutes ses valeurs ?`,
                    )
                  )
                    return
                  run(async () => {
                    await requireRemove(endpoints.attributs, "attributs")(aid)
                  })
                }}
                className="text-red-400 text-xs px-1.5 py-0.5 rounded"
                style={ghostBtn}
              >
                ✕
              </button>
            </div>
            <div
              className="flex flex-wrap items-center gap-1.5 text-[10px]"
              style={muted}
            >
              <Pill>{String(a.typeDonnee)}</Pill>
              {a.typeTitre && a.typeTitre !== "TEXTE" && (
                <Pill tone="primary">
                  {String(a.typeTitre)}
                  {a.titreDate ? ` (${a.titreDate})` : ""}
                </Pill>
              )}
              {a.portee === "GROUPEMENT" && (
                <Pill tone="primary">Valeur commune par groupement</Pill>
              )}
              {a.portee === "LOCALISATION" && (
                <Pill tone="success">Par localisation</Pill>
              )}
              {a.portee === "ACTIVITE" && (
                <Pill tone="warning">Par activité</Pill>
              )}
              {a.format && <Pill>Format: {String(a.format)}</Pill>}
              {a.options && <Pill>Options: {String(a.options)}</Pill>}
              {(a.valeurMin != null || a.valeurMax != null) && (
                <Pill>
                  Bornes: {a.valeurMin ?? "—"} → {a.valeurMax ?? "—"}
                </Pill>
              )}
              <div
                className="w-16 h-1 rounded-full overflow-hidden"
                style={{ background: "var(--card)" }}
              >
                <div
                  className="h-full"
                  style={{
                    width: `${s.taux}%`,
                    background: "var(--primary)",
                  }}
                />
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
