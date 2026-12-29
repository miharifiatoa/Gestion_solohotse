import { useMemo, useState, type ReactNode, useRef } from "react"
import { DEFS, display, rowId, type ResourceDef } from "../config/resources"
import type { EntityKey } from "../config/entities"
import { useEntityStore } from "../context/EntityStore"
import { parentLocId, parentNiveauId } from "../utils/relations"
import type { Row } from "../services/referenceService"
import EntityForm from "./EntityForm"
import excelService, { type ExcelWorkbook } from "../services/excelService"
import ExcelImportModal from "./ExcelImportModal"
import { Icon, Modal, ghostBtn, muted, primaryBtn } from "./mediatheque/ui"
import { EmptyState, IconButton, SearchInput, card } from "./adminUi"

type Node = { row: Row; id: number; children: Node[] }

export default function ResourcePanel({
  def,
  canEdit,
}: {
  def: ResourceDef
  canEdit: boolean
}) {
  const store = useEntityStore()
  const key = def.key as EntityKey
  const rows = store.data[key]
  const parentDef = def.parent ? DEFS[def.parent.of] : undefined
  const treeKind =
    key === "localisations" ? "loc" : key === "niveaux" ? "niv" : null

  const [query, setQuery] = useState("")
  const [viewMode, setViewMode] = useState<"arbre" | "niveau">("arbre")
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [form, setForm] = useState<{ presetParentId?: number } | null>(null)
  const [showExcel, setShowExcel] = useState(false)
  const [excelWb, setExcelWb] = useState<ExcelWorkbook | null>(null)
  const [excelLoading, setExcelLoading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const q = query.toLowerCase()
  const matches = (r: Row) => !q || JSON.stringify(r).toLowerCase().includes(q)
  const toggle = (
    set: Set<string>,
    setter: (s: Set<string>) => void,
    k: string,
  ) => {
    const n = new Set(set)
    if (n.has(k)) n.delete(k)
    else n.add(k)
    setter(n)
  }

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setExcelLoading(true)
    try {
      const wb = await excelService.parseExcelFile(file)
      setExcelWb(wb)
      setShowExcel(true)
    } catch (err) {
      alert("Erreur Excel: " + err)
    } finally {
      setExcelLoading(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const rowView = (
    row: Row,
    depth = 0,
    tog?: { open: boolean; count: number; onToggle: () => void },
  ): ReactNode => {
    const id = rowId(row, def.idKey)
    const chips = def.columns
      .slice(1)
      .map((c) => c.value(row))
      .filter((v) => v && v !== "—" && !v.startsWith("0 "))
    return (
      <div
        key={id}
        className="flex items-center gap-2"
        style={{ marginLeft: depth * 22 }}
      >
        {tog ? (
          <button
            onClick={tog.onToggle}
            className="w-7 h-7 rounded text-xs flex-shrink-0 inline-flex items-center justify-center"
            style={ghostBtn}
            aria-label={tog.open ? "Replier" : "Déplier"}
          >
            <Icon name={tog.open ? "chevL" : "chevR"} size={12} />
          </button>
        ) : (
          <span className="w-7 flex-shrink-0" />
        )}
        <button
          onClick={() => store.openRoot(key, id)}
          className="flex-1 min-w-0 flex items-center gap-3 px-4 py-2.5 rounded-lg text-left hover:brightness-110 transition-all"
          style={card}
        >
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium truncate">
              {def.columns[0]?.value(row) || display(row)}
            </span>
            {chips.length > 0 && (
              <span className="flex flex-wrap gap-1 mt-1">
                {chips.map((c, i) => (
                  <span
                    key={i}
                    className="text-[11px] px-2 py-0.5 rounded-full truncate max-w-[260px]"
                    style={{ background: "var(--secondary)", ...muted }}
                  >
                    {c}
                  </span>
                ))}
              </span>
            )}
          </span>
          <span
            className="text-xs inline-flex items-center gap-1"
            style={{ ...muted, fontFamily: "var(--font-mono)" }}
          >
            #{id} <Icon name="chevR" size={12} />
          </span>
        </button>
      </div>
    )
  }

  const tree = useMemo<Node[]>(() => {
    if (!treeKind) return []
    const parentOf = treeKind === "loc" ? parentLocId : parentNiveauId
    const nodes = new Map<number, Node>()
    rows.forEach((r) =>
      nodes.set(rowId(r, def.idKey), {
        row: r,
        id: rowId(r, def.idKey),
        children: [],
      }),
    )
    const roots: Node[] = []
    nodes.forEach((n) => {
      const p = parentOf(n.row)
      const parent = p !== n.id ? nodes.get(p) : undefined
      if (parent) parent.children.push(n)
      else roots.push(n)
    })
    const sort = (list: Node[]) => {
      list.sort((a, b) =>
        treeKind === "niv"
          ? Number(a.row.ordre) - Number(b.row.ordre)
          : display(a.row).localeCompare(display(b.row)),
      )
      list.forEach((n) => sort(n.children))
    }
    sort(roots)
    return roots
  }, [rows, treeKind, def.idKey])

  const nodeMatches = (n: Node): boolean =>
    matches(n.row) || n.children.some(nodeMatches)
  const renderNode = (n: Node, depth: number): ReactNode => {
    if (q && !nodeMatches(n)) return null
    const open = expanded.has(String(n.id)) || !!q
    return (
      <div key={n.id} className="space-y-1.5">
        {rowView(
          n.row,
          depth,
          n.children.length
            ? {
                open,
                count: n.children.length,
                onToggle: () => toggle(expanded, setExpanded, String(n.id)),
              }
            : undefined,
        )}
        {open && n.children.map((c) => renderNode(c, depth + 1))}
      </div>
    )
  }

  const groups = useMemo(() => {
    const byNiveau = key === "localisations" && viewMode === "niveau"
    const parentList = byNiveau
      ? store.data.niveaux
      : def.parent && def.parent.of !== key
        ? store.data[(def.parent.of as EntityKey)]
        : []
    if (!parentList.length) return []
    const parentKeyId = byNiveau ? "idNiveau" : parentDef?.idKey
    const field = byNiveau ? "niveau" : def.parent!.field
    const map = new Map<number, { parent: Row | null; children: Row[] }>()
    parentList.forEach((p) =>
      map.set(rowId(p, parentKeyId), { parent: p, children: [] }),
    )
    const orphans: Row[] = []
    rows.forEach((r) => {
      const pid =
        r[field] && typeof r[field] === "object"
          ? rowId(r[field], parentKeyId)
          : NaN
      const g = map.get(pid)
      if (g) g.children.push(r)
      else orphans.push(r)
    })
    const list = Array.from(map.values()).filter((g) => g.children.length > 0)
    list.sort((a, b) =>
      byNiveau
        ? Number(a.parent?.ordre) - Number(b.parent?.ordre)
        : display(a.parent).localeCompare(display(b.parent)),
    )
    if (orphans.length) list.push({ parent: null, children: orphans })
    return list
  }, [rows, store.data, def, key, viewMode, parentDef])

  const useGroups =
    (!!def.parent && def.parent.of !== key && !treeKind) ||
    (key === "localisations" && viewMode === "niveau")
  const useTree = !!treeKind && !useGroups
  const filteredFlat = rows.filter(matches)
  const parentName = (p: Row | null) =>
    p ? (def.parentLabel?.(p) ?? display(p)) : "Sans parent"
  const parentType: EntityKey | undefined =
    key === "localisations" && viewMode === "niveau"
      ? "niveaux"
      : def.parent?.of as EntityKey | undefined

  return (
    <div className="space-y-4">
      {/* En-tête : titre + compteur + actions, hiérarchie claire */}
      <div className="flex flex-wrap items-center gap-2">
        <h2
          className="text-xl mr-1 inline-flex items-baseline gap-2"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          {def.label}
          <span
            className="text-sm"
            style={{ ...muted, fontFamily: "var(--font-mono)" }}
          >
            ({rows.length})
          </span>
        </h2>
        <div className="flex-1" />
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={`Rechercher ${def.singular}…`}
          className="w-60"
        />
        {key === "localisations" && (
          <div
            className="flex rounded overflow-hidden"
            style={{ border: "1px solid var(--border)" }}
          >
            {(["arbre", "niveau"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setViewMode(m)}
                className="px-3 py-2 text-xs"
                style={
                  viewMode === m
                    ? primaryBtn
                    : { background: "var(--secondary)", ...muted }
                }
              >
                {m === "arbre" ? "Arbre" : "Par niveau"}
              </button>
            ))}
          </div>
        )}
        {useTree && (
          <>
            <button
              onClick={() =>
                setExpanded(
                  new Set(rows.map((r) => String(rowId(r, def.idKey)))),
                )
              }
              className="px-3 py-2 rounded text-xs"
              style={ghostBtn}
            >
              Déplier
            </button>
            <button
              onClick={() => setExpanded(new Set())}
              className="px-3 py-2 rounded text-xs"
              style={ghostBtn}
            >
              Replier
            </button>
          </>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleExcelFile}
          className="hidden"
        />
        {/* Import Excel = action secondaire (ghost), Nouveau = action primaire */}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={excelLoading}
          className="px-3 py-2 rounded text-xs inline-flex items-center gap-1.5"
          style={ghostBtn}
        >
          {excelLoading ? "…" : <Icon name="upload" size={14} />} Import Excel
        </button>
        {canEdit && (
          <button
            onClick={() => setForm({})}
            className="px-4 py-2 rounded text-sm inline-flex items-center gap-1.5 hover:brightness-110"
            style={primaryBtn}
          >
            <Icon name="plus" size={15} /> Nouveau
          </button>
        )}
      </div>

      {rows.length === 0 && (
        <EmptyState icon="folder">
          Aucun {def.singular}. Utilisez <b>Import Excel</b> ou <b>Nouveau</b>.
        </EmptyState>
      )}

      {useGroups ? (
        <div className="space-y-3">
          {groups.map((g) => {
            const pid = g.parent
              ? rowId(
                  g.parent,
                  g.parent && parentType ? DEFS[parentType].idKey : undefined,
                )
              : -1
            const gk = `g-${pid}`
            const children = g.children.filter(matches)
            if (q && children.length === 0) return null
            const open = !collapsed.has(gk) || !!q
            return (
              <div key={gk} className="rounded-xl overflow-hidden" style={card}>
                <div
                  className="flex items-center gap-2 px-4 py-2.5"
                  style={{ background: "var(--secondary)" }}
                >
                  <button
                    onClick={() => toggle(collapsed, setCollapsed, gk)}
                    className="flex items-center gap-3 flex-1 text-left"
                  >
                    <span
                      className="w-6 h-6 rounded text-xs flex items-center justify-center"
                      style={{ ...ghostBtn, background: "var(--card)" }}
                    >
                      <Icon name={open ? "chevL" : "chevR"} size={12} />
                    </span>
                    <span className="text-sm font-medium truncate">
                      {parentName(g.parent)}
                    </span>
                    <span
                      className="text-xs px-2 py-0.5 rounded-full"
                      style={{
                        border: "1px solid var(--border)",
                        color: "var(--primary)",
                        fontFamily: "var(--font-mono)",
                      }}
                    >
                      {children.length}
                    </span>
                  </button>
                  {g.parent && parentType && (
                    <button
                      onClick={() => store.openRoot(parentType, pid)}
                      className="text-xs px-3 py-1 rounded inline-flex items-center gap-1"
                      style={ghostBtn}
                    >
                      Ouvrir <Icon name="chevR" size={12} />
                    </button>
                  )}
                </div>
                {open && (
                  <div
                    className="p-3 space-y-1.5"
                    style={{ background: "var(--background)" }}
                  >
                    {children.map((r) => rowView(r))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ) : useTree ? (
        <div className="space-y-1.5">{tree.map((n) => renderNode(n, 0))}</div>
      ) : (
        <div className="space-y-1.5">{filteredFlat.map((r) => rowView(r))}</div>
      )}

      {form && (
        <Modal
          title={`Nouveau ${def.singular}`}
          size="md"
          onClose={() => setForm(null)}
        >
          <EntityForm
            def={def}
            presetParentId={form.presetParentId}
            onDone={() => setForm(null)}
            onCancel={() => setForm(null)}
          />
        </Modal>
      )}

      {showExcel && excelWb && (
        <ExcelImportModal
          wb={excelWb}
          initialTarget={key}
          onClose={() => {
            setShowExcel(false)
            setExcelWb(null)
          }}
        />
      )}
    </div>
  )
}
