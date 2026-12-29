import { useMemo, useRef, useState, type KeyboardEvent } from "react"
import { rowId, validateValue } from "../config/resources"
import { endpoints } from "../services/referenceService"
import { getErrorMessage } from "../services/api"
import { exportCsv } from "../utils/data"
import { Icon, ghostBtn, muted, primaryBtn } from "./mediatheque/ui"
import { ErrorBanner, Pill, SearchInput, field } from "./adminUi"
import {
  ColumnFilterButton,
  isActiveFilter,
  type ColFilter,
} from "./ColumnFilter"
import { benefIdOf } from "../utils/attributKind"
import {
  chunked,
  requireRemove,
  requireUpdate,
  type CellEdit,
  type Line,
  type Props,
  type SortKey,
} from "./eav/eavTypes"
import { useEavTable } from "./eav/useEavTable"
import { ValueInput } from "./eav/EavInputs"
import { EavTableView } from "./eav/EavTableView"
import { BulkPanel } from "./eav/BulkPanel"

export default function EavEditor({
  activite,
  canEdit,
  onChange,
  onOpen,
  only,
}: Props) {
  const tableRef = useRef<HTMLDivElement>(null)

  const [search, setSearch] = useState("")
  const [group, setGroup] = useState("")
  const [status, setStatus] =
    useState<"all" | "missing" | "complete" | "emptyAttrs">("all")
  const [hidden, setHidden] = useState<Set<number>>(new Set())
  const [showCols, setShowCols] = useState(false)
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: "name",
    dir: 1,
  })
  const [pageSize, setPageSize] = useState(50)
  const [page, setPage] = useState(0)
  const [bulk, setBulk] = useState({ open: false, aid: "", value: "" })
  const [serieFilter, setSerieFilter] = useState<{
    aid: number
    value: string
  } | null>(null)
  const [filters, setFilters] = useState<Record<string, ColFilter>>({})
  const [edit, setEdit] = useState<CellEdit | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const t = useEavTable({
    activite,
    only,
    canEdit,
    search,
    group,
    status,
    hidden,
    sort,
    pageSize,
    page,
    filters,
    serieFilter,
  })

  const {
    idActivite,
    allAttrs,
    titres,
    series,
    attrs,
    byAttr,
    zoneCols,
    lines,
    legacy,
    legacyAttrs,
    valsOf,
    visibleVals,
    vAttrs,
    sAttrs,
    list,
    pages,
    cur,
    pageRows,
    editableCells,
    statFor,
    totalCells,
    filledCells,
    cellText,
  } = t

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      await onChange()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const groups = useMemo(
    () => Array.from(new Set(lines.map((l: Line) => l.group))).sort(),
    [lines],
  )
  const nbFilters = Object.values(filters).filter(isActiveFilter).length
  const hasToolbar =
    search || group || status !== "all" || nbFilters > 0 || serieFilter != null

  const valuesOf = (key: string) => {
    const m = new Map<string, number>()
    lines.forEach((l: Line) => {
      const v = cellText(l, key)
      m.set(v, (m.get(v) ?? 0) + 1)
    })
    return m
  }

  const filterBtn = (key: string) => (
    <ColumnFilterButton
      values={() => valuesOf(key)}
      filter={filters[key]}
      sort={sort.key === key ? sort.dir : 0}
      onSort={(d) => {
        setSort({ key: key as SortKey, dir: d })
        setPage(0)
      }}
      onChange={(f) => {
        setFilters((s) => ({ ...s, [key]: f }))
        setPage(0)
      }}
    />
  )

  const focusCell = (aidx: number, bidx: number) => {
    /* aidx couvre séries (lecture seule) + valeurs : les séries ne sont pas éditables */
    const attr = [...sAttrs, ...vAttrs][aidx]
    const cell = editableCells.find(
      (c: { aidx: number; bidx: number }) =>
        c.aidx === aidx - sAttrs.length && c.bidx === bidx,
    )
    if (!cell || !attr) return
    setEdit({
      aid: cell.aid,
      bid: cell.bid,
      type: attr.typeDonnee,
      text: "",
    })
    setTimeout(() => {
      const input = tableRef.current?.querySelector(
        `[data-cell="${cell.aid}|${cell.bid}"]`,
      ) as HTMLInputElement
      input?.focus()
    }, 0)
  }

  const handleKeyNav = (e: KeyboardEvent, aidx: number, bidx: number) => {
    if (!editableCells.length) return
    if (e.key === "Tab") {
      e.preventDefault()
      const idx = editableCells.findIndex(
        (c: { aidx: number; bidx: number }) =>
          c.aidx === aidx - sAttrs.length && c.bidx === bidx,
      )
      if (idx === -1) return
      const next = e.shiftKey
        ? idx === 0
          ? editableCells.length - 1
          : idx - 1
        : idx === editableCells.length - 1
          ? 0
          : idx + 1
      focusCell(editableCells[next].aidx + sAttrs.length, editableCells[next].bidx)
    } else if (e.key === "Enter") {
      e.preventDefault()
      saveCell()
    } else if (e.key === "Escape") {
      e.preventDefault()
      setEdit(null)
    }
  }

  const toggleSort = (key: SortKey) => {
    setSort((s) =>
      s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 },
    )
    setPage(0)
  }
  const arrow = (key: SortKey) =>
    sort.key === key ? (sort.dir === 1 ? "▲" : "▼") : "↕"

  const saveCell = () => {
    if (!edit) return
    /* Sécurité : on ne sauvegarde jamais une cellule série */
    if (series.some((a) => rowId(a, "idAttribut") === edit.aid))
      return setEdit(null)
    const v = edit.text.trim()
    if (!v) {
      if (!edit.vid) return setEdit(null)
      if (!window.confirm("Valeur vide : supprimer cette valeur ?")) return
      return run(async () => {
        if (edit.vid) await requireRemove(endpoints.valeurs, "valeurs")(edit.vid)
        setEdit(null)
      })
    }
    const err = validateValue(edit.type, v)
    if (err) return setError(err)
    const body = {
      valeur: v,
      description: "partiel",
      beneficiaire: { idBeneficiaire: edit.bid },
    }
    return run(async () => {
      if (edit.vid)
        await requireUpdate(endpoints.valeurs, "valeurs")(edit.vid, body)
      else await endpoints.valeurs.create(edit.aid, body)
      setEdit(null)
    })
  }

  const assign = (mode: "restants" | "filtres" | "tous") => {
    const attr = attrs.find((a) => String(rowId(a, "idAttribut")) === bulk.aid)
    if (!attr) return setError("Choisissez un attribut.")
    const v = bulk.value.trim()
    if (!v) return setError("Saisissez une valeur à attribuer.")
    const err = validateValue(attr.typeDonnee, v)
    if (err) return setError(err)
    const aid = rowId(attr, "idAttribut")
    const target =
      mode === "restants"
        ? lines.filter((l: Line) => valsOf(aid, l.bid).length === 0)
        : mode === "filtres"
          ? list
          : lines
    if (target.length === 0) return setError("Aucun bénéficiaire concerné.")
    const overwrite =
      mode !== "restants" && target.some((l: Line) => valsOf(aid, l.bid).length > 0)
    if (
      !window.confirm(
        `Attribuer « ${v} » à ${target.length} bénéficiaire(s)${overwrite ? " (écrase les valeurs existantes)" : ""
        } ?`,
      )
    )
      return
    return run(async () => {
      await chunked(target, 5, async (l: Line) => {
        const body = {
          valeur: v,
          description: "partiel",
          beneficiaire: { idBeneficiaire: l.bid },
        }
        const ex = valsOf(aid, l.bid)[0]
        if (ex && mode !== "restants")
          await requireUpdate(endpoints.valeurs, "valeurs")(
            rowId(ex, "idValeur"),
            body,
          )
        else if (!ex) await endpoints.valeurs.create(aid, body)
      })
      setBulk((b) => ({ ...b, value: "" }))
    })
  }

  const migrateLegacy = (aid: number, name: string) => {
    const old = legacy.get(aid) ?? []
    if (!old.length) return
    if (
      !window.confirm(
        `Convertir les ${old.length} valeur(s) commune(s) de « ${name} » en valeurs par bénéficiaire ?`,
      )
    )
      return
    const firstVal = String(old[0].valeur)
    return run(async () => {
      for (const v of old)
        await requireRemove(endpoints.valeurs, "valeurs")(rowId(v, "idValeur"))
      await chunked(lines, 5, (l: Line) =>
        endpoints.valeurs.create(aid, {
          valeur: firstVal,
          description: "partiel",
          beneficiaire: { idBeneficiaire: l.bid },
        }),
      )
    })
  }

  const exportTable = () =>
    exportCsv(
      [
        [
          "#",
          "Groupement",
          "Nom",
          "Code",
          ...zoneCols.map((z) => z.name),
          ...sAttrs.map((a) => String(a.nomAttribut)),
          ...vAttrs.map((a) => String(a.nomAttribut)),
        ],
        ...list.map((l: Line, i: number) =>
          [
            String(cur * pageSize + i + 1),
            l.group,
            l.code,
            ...zoneCols.map((z) => l.zones[z.id] ?? ""),
            ...sAttrs.map((a) =>
              visibleVals(rowId(a, "idAttribut"), l.bid)
                .map((v) => String(v.valeur ?? ""))
                .join(" | "),
            ),
            ...vAttrs.map((a) =>
              visibleVals(rowId(a, "idAttribut"), l.bid)
                .map((v) => String(v.valeur ?? ""))
                .join(" | "),
            ),
          ].map(String),
        ),
      ],
      `valeurs-${String(activite.nomActivite ?? idActivite)}.csv`,
    )

  const bulkAttr = attrs.find(
    (a) => String(rowId(a, "idAttribut")) === bulk.aid,
  )

  return (
    <div
      className="rounded-lg space-y-2"
      style={{
        background: "var(--secondary)",
        border: "1px solid var(--border)",
      }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap px-3 pt-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold flex-shrink-0"
            style={{
              background: "rgba(232,201,126,0.15)",
              color: "var(--primary)",
              fontFamily: "var(--font-mono)",
            }}
          >
            EAV
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight truncate">
              Tableau des données
            </p>
            <p className="text-[10px] leading-tight truncate" style={muted}>
              {titres.length} titre(s) · {series.length} série(s) ·{" "}
              {attrs.length} colonne(s) · {lines.length} bénéficiaire(s)
              {list.length !== lines.length && ` (${list.length} filtrés)`}
              {" · "}
              {filledCells}/{totalCells} cellules
              {(() => {
                const req = attrs.filter((a) => a.requis === true)
                if (!req.length) return null
                const f = req.reduce(
                  (s, a) => s + statFor(rowId(a, "idAttribut"), list).filled,
                  0,
                )
                return ` · requis ${f}/${list.length * req.length}`
              })()}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={exportTable}
            disabled={list.length === 0}
            className="px-2 py-1 rounded text-[11px] disabled:opacity-50"
            style={ghostBtn}
          >
            <Icon name="report" size={12} /> Exporter CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="px-3">
          <ErrorBanner>{error}</ErrorBanner>
        </div>
      )}

      {legacyAttrs.length > 0 && (
        <div className="mx-3 space-y-1">
          {legacyAttrs.map((a) => {
            const aid = rowId(a, "idAttribut")
            return (
              <div
                key={aid}
                className="p-2 rounded flex items-center justify-between gap-2"
                style={{
                  background: "rgba(251,191,36,0.1)",
                  border: "1px solid rgba(251,191,36,0.3)",
                }}
              >
                <p className="text-[11px]">
                  « {String(a.nomAttribut)} » : {legacy.get(aid)!.length}{" "}
                  ancienne(s) valeur(s) commune(s).
                </p>
                {canEdit && (
                  <button
                    disabled={busy}
                    onClick={() => migrateLegacy(aid, String(a.nomAttribut))}
                    className="text-[10px] px-2 py-1 rounded"
                    style={{ background: "#fbbf24", color: "#0c0c0e" }}
                  >
                    Migrer
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {titres.length > 0 && (
        <div
          className="mx-3 p-3 rounded-lg space-y-1"
          style={{
            background: "rgba(99,102,241,0.08)",
            border: "1px solid rgba(99,102,241,0.3)",
          }}
        >
          <p
            className="text-[10px] uppercase tracking-wider font-semibold"
            style={{ color: "#6366f1" }}
          >
            Titres de l'activité (communs)
          </p>
          <div className="flex flex-wrap gap-3">
            {titres.map((a) => {
              const aid = rowId(a, "idAttribut")
              const vals = byAttr.get(aid) ?? []
              const unique = Array.from(
                new Set(vals.map((v) => String(v.valeur ?? "").trim())),
              ).filter(Boolean)
              return (
                <div
                  key={aid}
                  className="flex items-center gap-1.5 text-[11px]"
                >
                  <span style={muted}>{String(a.nomAttribut)} :</span>
                  {unique.length === 0 ? (
                    <em style={{ color: "var(--muted-foreground)" }}>—</em>
                  ) : unique.length === 1 ? (
                    <strong style={{ color: "var(--foreground)" }}>
                      {unique[0]}
                    </strong>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {unique.slice(0, 5).map((v) => (
                        <Pill key={v} tone="primary">
                          {v}
                        </Pill>
                      ))}
                      {unique.length > 5 && (
                        <span className="text-[10px]" style={muted}>
                          +{unique.length - 5}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {series.length > 0 && (
        <div
          className="mx-3 p-3 rounded-lg space-y-2"
          style={{
            background: "rgba(245,158,11,0.08)",
            border: "1px solid rgba(245,158,11,0.3)",
          }}
        >
          <p
            className="text-[10px] uppercase tracking-wider font-semibold"
            style={{ color: "#f59e0b" }}
          >
            Séries (filtres)
          </p>
          {series.map((a) => {
            const aid = rowId(a, "idAttribut")
            const vals = (byAttr.get(aid) ?? []).filter(
              (v) => !Number.isNaN(benefIdOf(v)),
            )
            const counts = new Map<string, number>()
            vals.forEach((v) => {
              const k = String(v.valeur ?? "").trim()
              if (k) counts.set(k, (counts.get(k) ?? 0) + 1)
            })
            const sorted = Array.from(counts.entries()).sort(
              (a, b) => b[1] - a[1],
            )
            return (
              <div key={aid} className="flex flex-wrap items-center gap-1">
                <span className="text-[11px]" style={muted}>
                  {String(a.nomAttribut)} :
                </span>
                {sorted.map(([val, n]) => {
                  const isActive =
                    serieFilter?.aid === aid && serieFilter.value === val
                  return (
                    <button
                      key={val}
                      onClick={() => {
                        setSerieFilter(isActive ? null : { aid, value: val })
                        setPage(0)
                      }}
                      className="px-2 py-0.5 rounded-full text-[10px] transition hover:brightness-110"
                      style={{
                        background: isActive ? "#f59e0b" : "var(--secondary)",
                        color: isActive ? "white" : "var(--foreground)",
                        border:
                          "1px solid " +
                          (isActive ? "#f59e0b" : "var(--border)"),
                      }}
                    >
                      {val} ({n})
                    </button>
                  )
                })}
              </div>
            )
          })}
          {serieFilter && (
            <button
              onClick={() => setSerieFilter(null)}
              className="text-[10px] px-2 py-0.5 rounded"
              style={ghostBtn}
            >
              Effacer le filtre
            </button>
          )}
        </div>
      )}

      {canEdit && attrs.length > 0 && lines.length > 0 && (
        <div className="flex items-center gap-1.5 px-3">
          <button
            onClick={() => setBulk((b) => ({ ...b, open: !b.open }))}
            className="px-2 py-1 rounded text-[11px]"
            style={bulk.open ? primaryBtn : ghostBtn}
          >
            <Icon name={bulk.open ? "x" : "plus"} size={12} />{" "}
            {bulk.open ? "Masquer l'attribution" : "Attribution en masse"}
          </button>
          {attrs.length > 1 && (
            <button
              onClick={() => setShowCols((s) => !s)}
              className="px-2 py-1 rounded text-[11px]"
              style={ghostBtn}
            >
              Colonnes ({vAttrs.length}/{attrs.length})
            </button>
          )}
        </div>
      )}

      {canEdit && (
        <BulkPanel
          open={bulk.open}
          bulk={bulk}
          setBulk={(b: { aid: string; value: string; open: boolean }) => setBulk(b)}
          attrs={attrs}
          bulkAttr={bulkAttr}
          lines={lines}
          list={list}
          valsOf={valsOf}
          busy={busy}
          onAssign={assign}
        />
      )}

      {attrs.length > 0 && lines.length > 0 && hasToolbar && (
        <div className="flex flex-wrap items-center gap-1.5 px-3">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(0)
            }}
            placeholder="Rechercher nom, code, groupement, zones…"
            className="w-52"
          />
          <select
            value={group}
            onChange={(e) => {
              setGroup(e.target.value)
              setPage(0)
            }}
            className="px-2 py-1 rounded text-xs outline-none max-w-[170px]"
            style={field}
          >
            <option value="">Tous les groupements</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as typeof status)
              setPage(0)
            }}
            className="px-2 py-1 rounded text-xs outline-none"
            style={field}
          >
            <option value="all">Tous</option>
            <option value="missing">Valeurs manquantes</option>
            <option value="emptyAttrs">Attributs sans valeur</option>
            <option value="complete">Complets</option>
          </select>
          {nbFilters > 0 && (
            <button
              onClick={() => {
                setFilters({})
                setPage(0)
              }}
              className="px-2 py-1 rounded text-[11px]"
              style={ghostBtn}
            >
              Effacer {nbFilters} filtre(s)
            </button>
          )}
          {serieFilter && (
            <button
              onClick={() => {
                setSerieFilter(null)
                setPage(0)
              }}
              className="px-2 py-1 rounded text-[11px]"
              style={ghostBtn}
            >
              Série : {serieFilter.value} ✕
            </button>
          )}
          <span className="text-[10px] ml-auto" style={muted}>
            {list.length} ligne(s)
          </span>
        </div>
      )}

      {showCols && attrs.length > 1 && (
        <div className="flex flex-wrap gap-1 px-3">
          {attrs.map((a) => {
            const aid = rowId(a, "idAttribut")
            const off = hidden.has(aid)
            return (
              <button
                key={aid}
                onClick={() =>
                  setHidden((s) => {
                    const n = new Set(s)
                    if (n.has(aid)) n.delete(aid)
                    else n.add(aid)
                    return n
                  })
                }
                style={off ? ghostBtn : primaryBtn}
                className="text-[10px] px-2 py-0.5 rounded-full"
              >
                {String(a.nomAttribut)}
              </button>
            )
          })}
        </div>
      )}

      <div ref={tableRef}>
        <EavTableView
          zoneCols={zoneCols}
          vAttrs={vAttrs}
          sAttrs={sAttrs}
          serieFilter={serieFilter}
          setSerieFilter={(f) => {
            setSerieFilter(f)
            setPage(0)
          }}
          list={list}
          pageRows={pageRows}
          cur={cur}
          pageSize={pageSize}
          setPageSize={setPageSize}
          pages={pages}
          setPage={setPage}
          canEdit={canEdit}
          only={only}
          allAttrs={allAttrs}
          lines={lines}
          toggleSort={toggleSort}
          arrow={arrow}
          filterBtn={filterBtn}
          sort={sort}
          onOpen={onOpen}
          busy={busy}
          run={run}
          edit={edit}
          setEdit={setEdit}
          saveCell={saveCell}
          focusCell={focusCell}
          handleKeyNav={handleKeyNav}
          valsOf={valsOf}
          visibleVals={visibleVals}
          statFor={statFor}
          tableRef={tableRef}
        />
      </div>
    </div>
  )
}

export { ValueInput }
export type { CellEdit, Line, SortKey }
