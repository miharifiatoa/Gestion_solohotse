import { ATTRIBUT_TYPES, rowId } from "../../config/resources"
import type { Row } from "../../services/referenceService"
import type { ExcelWorkbook } from "../../services/excelService"
import { pick } from "../../utils/data"
import { Icon, ghostBtn, muted } from "../mediatheque/ui"
import { inferType, matchHeader } from "../../utils/cleaning"
import {
  cellVal,
  headersOf,
  rowsOf,
  selSheets,
  toOpts,
  type InlineName,
  type Opt,
} from "../../utils/excelImport"
import { ColSelect } from "./SrcPicker"
import { ColumnTreatment } from "./ColumnTreatment"
import { OptionCard } from "./OptionCard"
import { card, field } from "./styles"
import type {
  ExistingAttrMap,
  NewAttrSpec,
  SheetConfig,
  Store,
  ValuesConfig,
} from "./types"

// ==================== SECTION VALEURS ====================

export function ValuesSection({
  cfg,
  wb,
  sheetNames,
  patch,
  options,
  rel,
  store,
}: {
  cfg: SheetConfig
  wb: ExcelWorkbook
  sheetNames: string[]
  patch: (p: Partial<SheetConfig>) => void
  options: Record<string, Opt[]>
  rel: Store["rel"]
  store: Store
}) {
  const v = cfg.values
  const headers = headersOf(wb, cfg.sheetIndex)
  const patchV = (p: Partial<ValuesConfig>) => patch({ values: { ...v, ...p } })

  const actOpts = toOpts("activites", store.data.activites as Row[])
  const detailAct = (o: Opt) => {
    const a = (store.data.activites as Row[]).find(
      (x) => rowId(x, "idActivite") === o.id,
    )
    const p = a ? rel.programmeOfActivite(a) : undefined
    return p ? String(pick(p, "nomProgramme") ?? "") : ""
  }

  const attrRows: Row[] = v.activite
    ? rel.attributsOfActivite(Number(v.activite))
    : []
  const attrName = (id: number) => {
    const a = (store.data.attributs as Row[]).find(
      (x) => rowId(x, "idAttribut") === id,
    )
    return a ? `${a.nomAttribut} (${a.typeDonnee ?? "String"})` : `#${id}`
  }

  const canCreateAct =
    !!v.activiteCreate?.programmeId && !!v.activiteCreate?.name.ref

  const benefCols = new Set(
    [
      ...Object.values(cfg.benef.cols).map((s) => s.col),
      cfg.benef.identCol.col,
      cfg.benef.groupementCol?.col ?? "",
      ...Object.values(cfg.benef.zoneCols).map((s) => s.col),
    ].filter(Boolean),
  )

  /** Un attribut prend automatiquement la colonne de même nom (exact, puis proche). */
  const autoMap = (
    actId: number,
    keep: Record<string, ExistingAttrMap> = {},
  ) => {
    const out = { ...keep }
    const taken = new Set([
      ...benefCols,
      ...Object.values(out)
        .map((m) => m.col)
        .filter(Boolean),
    ])
    ;(rel.attributsOfActivite(actId) as Row[]).forEach((a) => {
      const id = String(rowId(a, "idAttribut"))
      if (out[id]?.col) return
      const col = matchHeader(String(a.nomAttribut ?? ""), headers, taken)
      if (col) {
        taken.add(col)
        out[id] = { col, partiel: false }
      }
    })
    return out
  }

  const mappedCols = new Set(
    [
      ...benefCols,
      ...Object.values(v.existingAttrs).map((m) => m.col),
      ...v.newAttrs.map(
        (s) => s.col || (s.name.source === "column" ? s.name.ref : ""),
      ),
    ].filter(Boolean),
  )
  const restant = headers.filter((h) => !mappedCols.has(h))
  const sampleCol = (h: string) =>
    rowsOf(wb, cfg.sheetIndex)
      .slice(0, 300)
      .map((r) => cellVal(r, h))

  return (
    <div className="rounded-lg p-2 space-y-2" style={card}>
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={v.enabled}
          onChange={(e) => patchV({ enabled: e.target.checked })}
        />
        <span className="flex items-center gap-1 text-xs font-semibold">
          <Icon name="tag" size={12} /> Valeurs (attributs & bénéficiaires)
        </span>
      </div>

      {v.enabled && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-3">
            <OptionCard
              label="Activité (existante)"
              options={actOpts}
              value={v.activite}
              onChange={(id) =>
                patchV({
                  activite: id,
                  activiteCreate: id ? undefined : v.activiteCreate,
                  existingAttrs: id ? autoMap(Number(id)) : {}, // mappage automatique
                })
              }
              detailOf={detailAct}
              placeholder="— Choisir une activité —"
            />
            <div className="min-w-0">
              <span
                className="text-[10px] uppercase tracking-wider block mb-0.5"
                style={muted}
              >
                Ou créer une activité
              </span>
              <div className="space-y-1">
                <select
                  value={v.activiteCreate?.name.source ?? "manual"}
                  onChange={(e) =>
                    patchV({
                      activiteCreate: {
                        programmeId: v.activiteCreate?.programmeId ?? "",
                        name: {
                          source: e.target.value as InlineName["source"],
                          ref: v.activiteCreate?.name.ref ?? "",
                        },
                      },
                    })
                  }
                  className="w-full px-1.5 py-1 rounded text-[11px] outline-none"
                  style={field}
                >
                  <option value="manual">Saisie manuelle</option>
                  <option value="column">Nom de colonne</option>
                  <option value="sheet">Nom de feuille</option>
                </select>
                {v.activiteCreate?.name.source === "column" ? (
                  <ColSelect
                    headers={headers}
                    sheetNames={sheetNames}
                    value={v.activiteCreate.name.ref}
                    onChange={(ref) =>
                      patchV({
                        activiteCreate: {
                          ...v.activiteCreate!,
                          name: { ...v.activiteCreate!.name, ref },
                        },
                      })
                    }
                  />
                ) : v.activiteCreate?.name.source === "sheet" ? (
                  <ColSelect
                    headers={[]}
                    sheetNames={sheetNames}
                    value={v.activiteCreate.name.ref}
                    onChange={(ref) =>
                      patchV({
                        activiteCreate: {
                          ...v.activiteCreate!,
                          name: { ...v.activiteCreate!.name, ref },
                        },
                      })
                    }
                  />
                ) : (
                  <input
                    value={v.activiteCreate?.name.ref ?? ""}
                    onChange={(e) =>
                      patchV({
                        activiteCreate: {
                          programmeId: v.activiteCreate?.programmeId ?? "",
                          name: { source: "manual", ref: e.target.value },
                        },
                      })
                    }
                    placeholder="Nom de l'activité"
                    className="w-full px-1.5 py-1 rounded text-[11px] outline-none"
                    style={field}
                  />
                )}
                <OptionCard
                  label="Programme parent * (obligatoire, store)"
                  options={options.programmes ?? []}
                  value={v.activiteCreate?.programmeId ?? ""}
                  onChange={(id) =>
                    patchV({
                      activiteCreate: {
                        programmeId: id,
                        name: v.activiteCreate?.name ?? {
                          source: "manual",
                          ref: "",
                        },
                      },
                    })
                  }
                  placeholder="— Choisir un programme —"
                  allowClear={false}
                />
                {!canCreateAct && (
                  <p className="text-[10px]" style={{ color: "#fbbf24" }}>
                    Renseignez le nom et le programme parent pour créer
                    l'activité.
                  </p>
                )}
              </div>
            </div>
          </div>

          {v.activite && attrRows.length > 0 && (
            <div>
              <span
                className="text-[10px] uppercase tracking-wider block mb-1"
                style={muted}
              >
                Attributs existants → colonne (partiel par benef × attribut)
              </span>
              <button
                type="button"
                className="text-[10px] px-2 py-0.5 rounded mb-1"
                style={ghostBtn}
                onClick={() =>
                  patchV({
                    existingAttrs: autoMap(Number(v.activite), v.existingAttrs),
                  })
                }
              >
                Mapper automatiquement les noms identiques
              </button>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2">
                {attrRows.map((a) => {
                  const id = rowId(a, "idAttribut")
                  const cur = v.existingAttrs[String(id)] ?? {
                    col: "",
                    partiel: false,
                  }
                  return (
                    <div key={id} className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span
                          className="text-[11px] truncate flex-1"
                          title={attrName(id)}
                        >
                          {attrName(id)}
                        </span>
                        <label
                          className="flex items-center gap-1 text-[10px]"
                          style={muted}
                          title="Marquer les valeurs comme partielles"
                        >
                          <input
                            type="checkbox"
                            checked={cur.partiel}
                            onChange={(e) =>
                              patchV({
                                existingAttrs: {
                                  ...v.existingAttrs,
                                  [String(id)]: {
                                    ...cur,
                                    partiel: e.target.checked,
                                  },
                                },
                              })
                            }
                          />
                          partiel
                        </label>
                      </div>
                      <ColSelect
                        headers={headers}
                        value={cur.col}
                        onChange={(col) =>
                          patchV({
                            existingAttrs: {
                              ...v.existingAttrs,
                              [String(id)]: { ...cur, col },
                            },
                          })
                        }
                        placeholder="— Ignorer —"
                      />
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {!cfg.benef.enabled && (
            <div
              className="rounded p-2"
              style={{
                background: "var(--secondary)",
                border: "1px solid var(--border)",
              }}
            >
              <ColumnTreatment
                label="Identifier le bénéficiaire : colonne Nom / Code / CIN"
                required
                headers={headers}
                sheets={selSheets(wb, cfg.sheetIndex)}
                sheetNames={sheetNames}
                src={cfg.benef.identCol}
                onChange={(p) =>
                  patch({
                    benef: {
                      ...cfg.benef,
                      identCol: { ...cfg.benef.identCol, ...p },
                    },
                  })
                }
              />
              <p className="text-[10px]" style={muted}>
                Le bénéficiaire est cherché par CIN, puis par code, puis par
                nom. Pour des colonnes séparées, activez la section
                Bénéficiaires.
              </p>
            </div>
          )}

          <label className="flex items-center gap-1 text-[11px]" style={muted}>
            <input
              type="checkbox"
              checked={v.multi}
              onChange={(e) => patchV({ multi: e.target.checked })}
            />
            Une ligne = une valeur (plusieurs articles ou distributions par
            bénéficiaire)
          </label>

          <label className="flex items-center gap-1 text-[11px]" style={muted}>
            <input
              type="checkbox"
              checked={v.autoLinkGroupement}
              onChange={(e) => patchV({ autoLinkGroupement: e.target.checked })}
            />
            Rattacher auto le groupement du bénéficiaire à l'activité si absent
            (données témoins)
          </label>

          {restant.length > 0 && (
            <button
              type="button"
              className="text-[10px] px-2 py-0.5 rounded"
              style={ghostBtn}
              onClick={() =>
                patchV({
                  newAttrs: [
                    ...v.newAttrs,
                    ...restant.map(
                      (h): NewAttrSpec => ({
                        name: { source: "manual", ref: h },
                        col: h,
                        typeDonnee: inferType(sampleCol(h), ATTRIBUT_TYPES),
                        partiel: false,
                      }),
                    ),
                  ],
                })
              }
            >
              Ajouter les {restant.length} colonne(s) restante(s) comme nouveaux
              attributs
            </button>
          )}

          <div>
            <div className="flex items-center gap-2 mb-1">
              <span
                className="text-[10px] uppercase tracking-wider"
                style={muted}
              >
                Nouveaux attributs ({v.newAttrs.length})
              </span>
              <button
                type="button"
                className="text-[10px] px-1.5 rounded"
                style={ghostBtn}
                onClick={() =>
                  patchV({
                    newAttrs: [
                      ...v.newAttrs,
                      {
                        name: { source: "manual", ref: "" },
                        typeDonnee: "String",
                        partiel: false,
                      },
                    ],
                  })
                }
              >
                + Ajouter
              </button>
            </div>
            {v.newAttrs.length === 0 ? (
              <p className="text-[10px]" style={muted}>
                Aucun. Ajoutez un attribut (nom via feuille, colonne ou manuel).
              </p>
            ) : (
              <div className="space-y-1.5">
                {v.newAttrs.map((spec, idx) => {
                  const setSpec = (p: Partial<NewAttrSpec>) => {
                    const arr = [...v.newAttrs]
                    arr[idx] = { ...arr[idx], ...p }
                    patchV({ newAttrs: arr })
                  }
                  return (
                    <div
                      key={idx}
                      className="space-y-2 p-2 rounded"
                      style={{
                        background: "var(--secondary)",
                        border: "1px solid var(--border)",
                      }}
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={spec.name.source}
                          onChange={(e) =>
                            setSpec({
                              name: {
                                source: e.target.value as InlineName["source"],
                                ref: spec.name.ref,
                              },
                            })
                          }
                          className="px-1.5 py-1 rounded text-[11px] outline-none"
                          style={field}
                        >
                          <option value="manual">Manuel</option>
                          <option value="column">Colonne</option>
                          <option value="sheet">Feuille</option>
                        </select>
                        {spec.name.source === "manual" ? (
                          <input
                            value={spec.name.ref}
                            onChange={(e) =>
                              setSpec({
                                name: { source: "manual", ref: e.target.value },
                              })
                            }
                            placeholder="Nom de l'attribut"
                            className="px-1.5 py-1 rounded text-[11px] outline-none"
                            style={field}
                          />
                        ) : (
                          <ColSelect
                            headers={
                              spec.name.source === "column" ? headers : []
                            }
                            sheetNames={sheetNames}
                            value={spec.name.ref}
                            onChange={(ref) =>
                              setSpec({
                                name: { source: spec.name.source, ref },
                              })
                            }
                          />
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={spec.typeDonnee}
                          onChange={(e) =>
                            setSpec({ typeDonnee: e.target.value })
                          }
                          className="px-1.5 py-1 rounded text-[11px] outline-none"
                          style={field}
                        >
                          {ATTRIBUT_TYPES.map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                        <label
                          className="flex items-center gap-1 text-[10px]"
                          style={muted}
                        >
                          <input
                            type="checkbox"
                            checked={spec.partiel}
                            onChange={(e) =>
                              setSpec({ partiel: e.target.checked })
                            }
                          />
                          partiel
                        </label>
                        {spec.name.source !== "column" && (
                          <ColSelect
                            headers={headers}
                            sheetNames={[]}
                            value={spec.col ?? ""}
                            placeholder="— Colonne des valeurs —"
                            onChange={(col) => setSpec({ col })}
                          />
                        )}
                        <button
                          type="button"
                          className="justify-self-end text-[10px] px-1.5 rounded"
                          style={ghostBtn}
                          onClick={() =>
                            patchV({
                              newAttrs: v.newAttrs.filter((_, j) => j !== idx),
                            })
                          }
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <p className="text-[10px]" style={muted}>
            Une valeur est créée par bénéficiaire × attribut. « partiel » est
            écrit dans la description de la valeur. Les attributs/activités
            créés sont réutilisables par les autres feuilles.
          </p>
        </>
      )}
    </div>
  )
}

