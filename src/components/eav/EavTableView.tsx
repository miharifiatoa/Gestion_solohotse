import type { KeyboardEvent, ReactNode, RefObject } from "react"
import { fmtDateTime, rowId } from "../../config/resources"
import { endpoints } from "../../services/referenceService"
import type { Attribut, Valeur } from "./eavTypes"
import type { EntityKey } from "../../config/entities"
import { Icon, ghostBtn, muted, primaryBtn } from "../mediatheque/ui"
import { Pill, card, field } from "../adminUi"
import { ValueInput } from "./EavInputs"
import { tdStyle, thStyle, requireRemove, type CellEdit, type Line, type SortKey } from "./eavTypes"

export interface EavTableProps {
  zoneCols: { id: number; name: string }[]
  vAttrs: Attribut[]
  sAttrs: Attribut[]
  serieFilter: { aid: number; value: string } | null
  setSerieFilter: (f: { aid: number; value: string } | null) => void
  list: Line[]
  pageRows: Line[]
  cur: number
  pageSize: number
  setPageSize: (n: number) => void
  pages: number
  setPage: (n: number) => void
  canEdit: boolean
  only?: number
  allAttrs: Attribut[]
  lines: Line[]
  toggleSort: (key: SortKey) => void
  arrow: (key: SortKey) => string
  filterBtn: (key: string) => ReactNode
  sort: { key: SortKey; dir: 1 | -1 }
  onOpen?: (type: EntityKey, id: number) => void
  busy: boolean
  run: (fn: () => Promise<unknown>) => void
  edit: CellEdit | null
  setEdit: (e: CellEdit | null) => void
  saveCell: () => void
  focusCell: (aidx: number, bidx: number) => void
  handleKeyNav: (e: KeyboardEvent, aidx: number, bidx: number) => void
  valsOf: (aid: number, bid: number) => Valeur[]
  visibleVals: (aid: number, bid: number) => Valeur[]
  statFor: (aid: number, rows: Line[]) => { filled: number; taux: number }
  tableRef: RefObject<HTMLDivElement | null>
}

export function EavTableView(props: EavTableProps) {
  const {
    zoneCols,
    vAttrs,
    sAttrs,
    serieFilter,
    setSerieFilter,
    list,
    pageRows,
    cur,
    pageSize,
    setPageSize,
    pages,
    setPage,
    canEdit,
    only,
    allAttrs,
    lines,
    toggleSort,
    arrow,
    filterBtn,
    onOpen,
    busy,
    run,
    edit,
    setEdit,
    saveCell,
    focusCell,
    handleKeyNav,
    valsOf,
    visibleVals,
    statFor,
  } = props

  if (allAttrs.length === 0) {
    return (
      <p
        className="text-[11px] italic px-2 py-2 rounded text-center mx-3"
        style={{ ...muted, border: "1px dashed var(--border)" }}
      >
        Aucun attribut pour cette activité
        {canEdit && only == null ? " : ajoutez-en un ci-dessous." : "."}
      </p>
    )
  }

  if (lines.length === 0) {
    return (
      <p
        className="text-[11px] italic px-2 py-2 rounded text-center mx-3"
        style={{ ...muted, border: "1px dashed var(--border)" }}
      >
        Aucun bénéficiaire dans les groupements de cette activité.
      </p>
    )
  }

  return (
    <>
      <div
        className="mx-3 rounded overflow-auto max-h-[min(75vh,800px)]"
        style={card}
      >
        <table className="w-full text-[11px] border-separate border-spacing-0">
          <thead>
            <tr>
              <th
                className="sticky top-0 left-0 z-30 p-1.5 text-center w-10"
                style={thStyle}
              >
                #
              </th>
              {zoneCols.map((z) => (
                <th
                  key={z.id}
                  className="p-1.5 text-left font-medium min-w-[120px]"
                  style={{ ...thStyle, background: "var(--card)" }}
                >
                  <div className="flex items-center gap-1">
                    <span className="truncate" title={z.name}>
                      {z.name}
                    </span>
                    {filterBtn(`z:${z.id}`)}
                  </div>
                </th>
              ))}
              <th
                className="sticky top-0 left-10 z-30 p-1.5 text-left font-medium min-w-[140px]"
                style={thStyle}
              >
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => toggleSort("group")}
                    className="hover:opacity-80"
                  >
                    Groupement
                  </button>
                  {filterBtn("group")}
                </div>
              </th>
              <th
                className="sticky top-0 left-[150px] z-30 p-1.5 text-left font-medium min-w-[200px]"
                style={thStyle}
              >
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => toggleSort("name")}
                    className="hover:opacity-80"
                  >
                    Bénéficiaire
                  </button>
                  {filterBtn("name")}
                </div>
              </th>
              {/* 4. COLONNES SÉRIES (alignées avec les valeurs, lecture seule) */}
              {sAttrs.map((a, sidx) => {
                const aid = rowId(a, "idAttribut")
                const { filled, taux } = statFor(aid, list)
                const counts = new Map<string, number>()
                pageRows.forEach((l) => {
                  valsOf(aid, l.bid).forEach((v) => {
                    const k = String(v.valeur ?? "").trim()
                    if (k) counts.set(k, (counts.get(k) ?? 0) + 1)
                  })
                })
                const sorted = Array.from(counts.entries()).sort(
                  (x, y) => y[1] - x[1],
                )
                return (
                  <th
                    key={`s:${aid}`}
                    className="group sticky top-0 z-10 p-1.5 text-left align-top min-w-[140px]"
                    style={{ ...thStyle, background: "rgba(245,158,11,0.08)" }}
                  >
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() =>
                          onOpen?.("attributs" as EntityKey, aid)
                        }
                        className="font-medium hover:underline truncate max-w-[110px]"
                        title={String(a.nomAttribut)}
                      >
                        {String(a.nomAttribut)}
                        {a.requis === true && (
                          <span className="text-red-400" title="Requis">
                            *
                          </span>
                        )}
                      </button>
                      <button
                        onClick={() => toggleSort(`s:${aid}`)}
                        className="text-[9px] opacity-60 hover:opacity-100"
                      >
                        {arrow(`s:${aid}`)}
                      </button>
                      <span className="text-[9px] opacity-60 font-mono">
                        S{sidx + 1}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mt-1">
                      {sorted.length === 0 && (
                        <span className="text-[10px] italic" style={muted}>
                          —
                        </span>
                      )}
                      {sorted.map(([val, n]) => {
                        const isActive =
                          serieFilter?.aid === aid && serieFilter.value === val
                        return (
                          <button
                            key={val}
                            onClick={() =>
                              setSerieFilter(isActive ? null : { aid, value: val })
                            }
                            className="px-1.5 py-0.5 rounded-full text-[10px] transition hover:brightness-110"
                            style={{
                              background: isActive
                                ? "#f59e0b"
                                : "var(--secondary)",
                              color: isActive ? "white" : "var(--foreground)",
                              border:
                                "1px solid " +
                                (isActive ? "#f59e0b" : "var(--border)"),
                            }}
                            title={`Filtrer : ${val}`}
                          >
                            {val} ({n})
                          </button>
                        )
                      })}
                    </div>
                    <div
                      className="flex items-center gap-1 mt-0.5 font-normal"
                      style={muted}
                    >
                      <Pill tone="primary">Série</Pill>
                      <span className="text-[10px]">
                        {filled}/{list.length}
                      </span>
                      <div
                        className="w-10 h-1 rounded-full overflow-hidden"
                        style={{ background: "var(--card)" }}
                      >
                        <div
                          className="h-full"
                          style={{
                            width: `${taux}%`,
                            background: "#f59e0b",
                          }}
                        />
                      </div>
                    </div>
                  </th>
                )
              })}
              {/* 5. COLONNES VALEURS (attributs éditables) */}
              {vAttrs.map((a, vidx) => {
                const aid = rowId(a, "idAttribut")
                const { filled, taux } = statFor(aid, list)
                return (
                  <th
                    key={aid}
                    className="group sticky top-0 z-10 p-1.5 text-left align-top min-w-[140px]"
                    style={thStyle}
                  >
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() =>
                          onOpen?.("attributs" as EntityKey, aid)
                        }
                        className="font-medium hover:underline truncate max-w-[110px]"
                        title={String(a.nomAttribut)}
                      >
                        {String(a.nomAttribut)}
                        {a.requis === true && (
                          <span className="text-red-400" title="Requis">
                            *
                          </span>
                        )}
                      </button>
                      <button
                        onClick={() => toggleSort(`a:${aid}`)}
                        className="text-[9px] opacity-60 hover:opacity-100"
                      >
                        {arrow(`a:${aid}`)}
                      </button>
                      {filterBtn(`a:${aid}`)}
                      <span className="text-[9px] opacity-60 font-mono">
                        C{vidx + 1}
                      </span>
                      {canEdit && (
                        <button
                          disabled={busy}
                          title="Supprimer l'attribut"
                          onClick={() => {
                            if (
                              !window.confirm(
                                `Supprimer « ${a.nomAttribut} » et toutes ses valeurs ?`,
                              )
                            )
                              return
                            run(() =>
                              requireRemove(endpoints.attributs, "attributs")(aid),
                            )
                          }}
                          className="ml-auto text-red-400 opacity-0 group-hover:opacity-100"
                        >
                          <Icon name="trash" size={11} />
                        </button>
                      )}
                    </div>
                    <div
                      className="flex items-center gap-1 mt-0.5 font-normal"
                      style={muted}
                    >
                      <Pill>{String(a.typeDonnee ?? "String")}</Pill>
                      <span className="text-[10px]">
                        {filled}/{list.length}
                      </span>
                      <div
                        className="w-10 h-1 rounded-full overflow-hidden"
                        style={{ background: "var(--card)" }}
                      >
                        <div
                          className="h-full"
                          style={{
                            width: `${taux}%`,
                            background: "var(--primary)",
                          }}
                        />
                      </div>
                    </div>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((l, ri) => (
              <tr key={l.bid} className="hover:bg-[var(--secondary)]/40">
                <td
                  className="sticky left-0 z-[5] p-1.5 text-center text-[10px] font-mono"
                  style={{
                    ...tdStyle,
                    background: "var(--card)",
                    ...muted,
                  }}
                >
                  {cur * pageSize + ri + 1}
                </td>
                {zoneCols.map((z) => (
                  <td
                    key={z.id}
                    className="p-1.5 max-w-[170px] truncate"
                    style={{
                      ...tdStyle,
                      ...muted,
                      background: "var(--card)",
                    }}
                    title={l.zones[z.id]}
                  >
                    {l.zones[z.id] ?? "—"}
                  </td>
                ))}
                <td
                  className="sticky left-10 z-[5] p-1.5 max-w-[170px] truncate"
                  style={{
                    ...tdStyle,
                    ...muted,
                    background: "var(--card)",
                  }}
                  title={l.group}
                >
                  {l.group}
                </td>
                <td
                  className="sticky left-[150px] z-[5] p-1.5"
                  style={{ ...tdStyle, background: "var(--card)" }}
                >
                  <button
                    onClick={() =>
                      onOpen?.("beneficiaires" as EntityKey, l.bid)
                    }
                    className="text-left hover:underline font-medium truncate max-w-[200px] block"
                    title={l.name}
                  >
                    {l.name}
                  </button>
                  {l.code && (
                    <span className="text-[10px]" style={muted}>
                      {l.code}
                    </span>
                  )}
                </td>
                {/* 5. CELLULES SÉRIES (lecture seule, alignées) */}
                {sAttrs.map((a) => {
                  const aid = rowId(a, "idAttribut")
                  const vals = visibleVals(aid, l.bid)
                  if (vals.length === 0)
                    return (
                      <td
                        key={`s:${aid}`}
                        className="p-1.5 align-middle"
                        style={{ ...tdStyle, background: "rgba(245,158,11,0.05)" }}
                      >
                        <span className="text-red-400/70">—</span>
                      </td>
                    )
                  const many = vals.length > 1
                  return (
                    <td
                      key={`s:${aid}`}
                      className="p-1.5 align-middle"
                      style={{ ...tdStyle, background: "rgba(245,158,11,0.05)" }}
                      title={
                        many
                          ? `${vals.length} valeur(s) — réduites par le filtre série`
                          : String(vals[0].valeur ?? "")
                      }
                    >
                      <div className="flex flex-col gap-0.5">
                        {vals.map((vv, i) => (
                          <span
                            key={rowId(vv, "idValeur") ?? i}
                            className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-medium truncate max-w-[130px]"
                            style={{
                              background:
                                serieFilter?.aid === aid &&
                                String(vv.valeur ?? "").trim() ===
                                  serieFilter.value
                                  ? "#f59e0b"
                                  : "rgba(245,158,11,0.18)",
                              color:
                                serieFilter?.aid === aid &&
                                String(vv.valeur ?? "").trim() ===
                                  serieFilter.value
                                  ? "white"
                                  : "var(--foreground)",
                            }}
                            title={`${String(vv.valeur)}${vv.dateSaisie ? ` — ${fmtDateTime(vv.dateSaisie)}` : ""}`}
                          >
                            {String(vv.valeur)}
                          </span>
                        ))}
                      </div>
                    </td>
                  )
                })}
                {/* 6. CELLULES VALEURS */}
                {vAttrs.map((a, vidx) => {
                  const aidx = sAttrs.length + vidx
                  const aid = rowId(a, "idAttribut")
                  const vals = visibleVals(aid, l.bid)
                  const editing = edit?.aid === aid && edit.bid === l.bid
                  const rowNum = cur * pageSize + ri + 1
                  const colNum = aidx + 1
                  return (
                    <td
                      key={aid}
                      className="p-1.5 align-middle"
                      style={tdStyle}
                      title={`L${rowNum} · C${colNum}`}
                    >
                      {editing ? (
                        <div className="flex items-center gap-1">
                          <ValueInput
                            type={a.typeDonnee}
                            value={edit.text}
                            autoFocus
                            className="w-28"
                            onChange={(t) => edit && setEdit({ ...edit, text: t })}
                            onEnter={saveCell}
                            onEsc={() => setEdit(null)}
                          />
                          <button
                            onClick={saveCell}
                            disabled={busy}
                            className="text-[11px] px-1.5 py-0.5 rounded"
                            style={primaryBtn}
                          >
                            OK
                          </button>
                          <button
                            onClick={() => setEdit(null)}
                            className="text-[11px] px-1.5 py-0.5 rounded"
                            style={ghostBtn}
                          >
                            ×
                          </button>
                        </div>
                      ) : vals.length > 0 ? (
                        <div className="group/cell flex flex-col gap-0.5">
                          {vals.map((vv: Valeur, i: number) => (
                            <div
                              key={rowId(vv, "idValeur") ?? i}
                              className="flex items-center gap-1"
                            >
                              <span
                                className="truncate max-w-[130px] font-medium text-[11px]"
                                title={`${String(vv.valeur)}${vv.dateSaisie
                                    ? ` — ${fmtDateTime(vv.dateSaisie)}`
                                    : ""
                                  }`}
                              >
                                {String(vv.valeur)}
                              </span>
                              {canEdit && (
                                <span className="ml-auto flex gap-0.5 opacity-0 group-hover/cell:opacity-100">
                                  <button
                                    onClick={() =>
                                      setEdit({
                                        aid,
                                        bid: l.bid,
                                        vid: rowId(vv, "idValeur"),
                                        type: a.typeDonnee,
                                        text: String(vv.valeur),
                                      })
                                    }
                                    className="text-[10px] px-1 rounded"
                                    style={ghostBtn}
                                    title="Modifier"
                                  >
                                    <Icon name="edit" size={10} />
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (
                                        !window.confirm(
                                          `Supprimer « ${vv.valeur} » de ${l.name} ?`,
                                        )
                                      )
                                        return
                                      run(() =>
                                        requireRemove(endpoints.valeurs, "valeurs")(
                                          rowId(vv, "idValeur"),
                                        ),
                                      )
                                    }}
                                    className="text-[10px] px-1 rounded text-red-400"
                                    title="Supprimer"
                                  >
                                    <Icon name="trash" size={10} />
                                  </button>
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : canEdit ? (
                        <button
                          onClick={() =>
                            focusCell(
                              aidx,
                              pageRows.findIndex((r) => r.bid === l.bid),
                            )
                          }
                          onKeyDown={(e) =>
                            handleKeyNav(
                              e,
                              aidx,
                              pageRows.findIndex((r) => r.bid === l.bid),
                            )
                          }
                          data-cell={`${aid}|${l.bid}`}
                          className="w-full text-left text-red-400/70 hover:text-[var(--primary)]"
                          title="Saisir une valeur"
                        >
                          + <span className="opacity-60">—</span>
                        </button>
                      ) : (
                        <span className="text-red-400/70">—</span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
            {pageRows.length === 0 && (
              <tr>
                <td
                  colSpan={3 + zoneCols.length + sAttrs.length + vAttrs.length}
                  className="p-4 text-center italic"
                  style={muted}
                >
                  Aucun résultat pour ces filtres.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2 text-[11px] px-3 pb-2" style={muted}>
        <span>
          {list.length === 0 ? 0 : cur * pageSize + 1}–
          {Math.min(list.length, (cur + 1) * pageSize)} sur {list.length}
        </span>
        <div className="flex-1" />
        <select
          value={pageSize}
          onChange={(e) => {
            setPageSize(Number(e.target.value))
            setPage(0)
          }}
          className="px-1.5 py-0.5 rounded text-[11px] outline-none"
          style={field}
        >
          {[25, 50, 100, 250].map((n) => (
            <option key={n} value={n}>
              {n} / page
            </option>
          ))}
        </select>
        <button
          disabled={cur === 0}
          onClick={() => setPage(cur - 1)}
          className="px-2 py-0.5 rounded disabled:opacity-40"
          style={ghostBtn}
        >
          <Icon name="chevL" size={11} />
        </button>
        <span>
          {cur + 1} / {pages}
        </span>
        <button
          disabled={cur >= pages - 1}
          onClick={() => setPage(cur + 1)}
          className="px-2 py-0.5 rounded disabled:opacity-40"
          style={ghostBtn}
        >
          <Icon name="chevR" size={11} />
        </button>
      </div>
    </>
  )
}
