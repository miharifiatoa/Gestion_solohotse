import { useEffect, useMemo, useState } from "react"
import { useEntityStore } from "../../context/EntityStore"
import { exportCsv } from "../../utils/data"
import type { EntityKey } from "../../config/entities"
import type { Row } from "../../services/referenceService"
import {
  PRESETS, SUBJECTS, aggregate, buildModel, limitTop,
  type Bucket, type ChartType, type Filter, type Preset, type Subject,
} from "../../utils/analyticsModel"
import { BarChart, Donut, Heatmap, LineChart, PivotTable, ThreeBars, Treemap } from "./ChartKit"

const card = { background: "var(--card)", border: "1px solid var(--border)" }
const field = { background: "var(--secondary)", border: "1px solid var(--border)", color: "var(--foreground)" }
const muted = { color: "var(--muted-foreground)" }
const primary = { background: "var(--primary)", color: "var(--primary-foreground)" }

const CHARTS: { key: ChartType; label: string }[] = [
  { key: "bar", label: "Barres" }, { key: "pie", label: "Anneau" }, { key: "heatmap", label: "Heatmap" },
  { key: "treemap", label: "Treemap" }, { key: "line", label: "Lignes" }, { key: "bar3d", label: "3D" },
  { key: "table", label: "Tableau croisé" },
]

interface Props {
  /** Listes déjà filtrées par le périmètre (ex. `scoped` de MonEspacePage). Mémoïsées par l'appelant. */
  activites?: Row[]
  groupements?: Row[]
  beneficiaires?: Row[]
}

export default function AnalyticsDashboard({ activites, groupements, beneficiaires }: Props) {
  const store = useEntityStore()
  const model = useMemo(
    () => buildModel({
      data: store.data as Record<EntityKey, Row[]>, find: store.find,
      activites, groupements, beneficiaires,
    }),
    [store.data, store.find, activites, groupements, beneficiaires],
  )

  const firstSerie = model.dimOptions.find((d) => d.group === "Séries")?.key
  const resolve = (k: string) => (k === "@serie" ? firstSerie ?? "programme" : k)
  const exists = (k: string) => k === "none" || model.dimOptions.some((d) => d.key === k)

  const [presetId, setPresetId] = useState("b-act")
  const [subject, setSubject] = useState<Subject>("beneficiaires")
  const [x, setX] = useState("activite")
  const [c, setC] = useState("none")
  const [chart, setChart] = useState<ChartType>("bar")
  const [filters, setFilters] = useState<Filter[]>([])
  const [topN, setTopN] = useState(20)
  const [sortMode, setSortMode] = useState<"value" | "label">("value")
  const [search, setSearch] = useState("")

  const applyPreset = (p: Preset) => {
    setPresetId(p.id); setSubject(p.subject); setX(resolve(p.x)); setC(resolve(p.c)); setChart(p.chart); setFilters([])
  }
  // Une dimension disparue (changement de périmètre) retombe sur une valeur sûre
  useEffect(() => {
    if (!exists(x)) setX("programme")
    if (!exists(c)) setC("none")
    setFilters((f) => f.filter((fl) => exists(fl.dim)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model])

  const agg = useMemo(() => aggregate(model, subject, x, c, filters), [model, subject, x, c, filters])
  const ranked = useMemo(() => {
    const q = search.trim().toLowerCase()
    return agg.buckets
      .filter((b) => !q || b.label.toLowerCase().includes(q))
      .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, "fr", { numeric: true }))
  }, [agg.buckets, search])
  const shown = useMemo(() => {
    const lim = limitTop(ranked, topN)
    if (sortMode === "value") return lim
    const others = lim.filter((b) => b.key === "__others")
    return [...lim.filter((b) => b.key !== "__others").sort((a, b) => a.label.localeCompare(b.label, "fr", { numeric: true })), ...others]
  }, [ranked, topN, sortMode])

  const opt = (k: string) => model.dimOptions.find((d) => d.key === k)
  const subj = SUBJECTS.find((s) => s.key === subject)!
  const hasColor = c !== "none"
  const sum = ranked.reduce((a, b) => a + b.total, 0)
  const top = ranked[0]

  const open = (b: Bucket) => {
    const entity = opt(x)?.entity
    if (entity && b.id != null) store.openRoot(entity, b.id)
  }
  const common = { buckets: shown, colorKeys: agg.colorKeys, labels: agg.colorLabels, hasColor, onOpen: open }

  const exportData = () =>
    exportCsv(
      [
        [opt(x)?.label ?? x, ...(hasColor ? agg.colorKeys.map((k) => agg.colorLabels.get(k) ?? k) : []), "Total"],
        ...ranked.map((b) => [b.label, ...(hasColor ? agg.colorKeys.map((k) => String(b.groups.get(k) ?? 0)) : []), String(b.total)]),
      ],
      `analyse-${subject}-par-${x.replace(/[^a-z0-9]/gi, "_")}.csv`,
    )

  const groupedOptions = (exclude?: string) => {
    const groups = Array.from(new Set(model.dimOptions.map((d) => d.group)))
    return groups.map((g) => (
      <optgroup key={g} label={g}>
        {model.dimOptions.filter((d) => d.group === g && d.key !== exclude).map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
      </optgroup>
    ))
  }

  return (
    <div className="space-y-4">
      {/* Périmètre analysé */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {SUBJECTS.map((s) => (
          <button key={s.key} onClick={() => setSubject(s.key)} className="px-3 py-2 rounded-lg text-left"
            style={subject === s.key ? { ...card, borderColor: "var(--primary)" } : card}>
            <p className="text-[10px] uppercase tracking-wider" style={muted}>{s.label}</p>
            <p className="text-lg font-mono font-bold" style={{ color: "var(--primary)" }}>
              {model.counts[s.key].toLocaleString("fr-FR")}
            </p>
          </button>
        ))}
      </div>

      {/* Présélections */}
      <div className="p-3 rounded-xl space-y-2" style={card}>
        {PRESETS.map((g) => (
          <div key={g.group} className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-wider w-24" style={muted}>{g.group}</span>
            {g.items.map((p) => {
              const disabled = p.x === "@serie" && !firstSerie
              return (
                <button key={p.id} disabled={disabled} onClick={() => applyPreset(p)}
                  title={disabled ? "Aucun attribut de type série dans le périmètre" : undefined}
                  className="px-2.5 py-1 rounded-full text-[11px] disabled:opacity-40"
                  style={presetId === p.id ? primary : field}>
                  {p.label}
                </button>
              )
            })}
          </div>
        ))}
      </div>

      {/* Contrôles */}
      <div className="p-3 rounded-xl flex flex-wrap gap-3 items-end" style={card}>
        <Sel label="Compter" value={subject} onChange={(v) => { setSubject(v as Subject); setPresetId("") }}
          options={SUBJECTS.map((s) => [s.key, s.label])} />
        <div>
          <p className="text-[10px] uppercase" style={muted}>Axe X (répartition selon)</p>
          <select value={x} onChange={(e) => { setX(e.target.value); setPresetId(""); if (c === e.target.value) setC("none") }}
            className="mt-1 px-2.5 py-1.5 rounded text-sm outline-none w-52" style={field}>
            {groupedOptions()}
          </select>
        </div>
        <div>
          <p className="text-[10px] uppercase" style={muted}>Couleur (2ᵉ dimension)</p>
          <select value={c} onChange={(e) => { setC(e.target.value); setPresetId("") }}
            className="mt-1 px-2.5 py-1.5 rounded text-sm outline-none w-52" style={field}>
            <option value="none">— Aucune —</option>
            {groupedOptions(x)}
          </select>
        </div>
        <div>
          <p className="text-[10px] uppercase" style={muted}>Graphique</p>
          <div className="flex gap-1 mt-1 flex-wrap">
            {CHARTS.map((k) => (
              <button key={k.key} onClick={() => setChart(k.key)} className="px-2.5 py-1.5 rounded text-[11px] font-medium"
                style={chart === k.key ? primary : field}>{k.label}</button>
            ))}
          </div>
        </div>
        <Sel label="Afficher" value={String(topN)} onChange={(v) => setTopN(Number(v))}
          options={[["10", "Top 10"], ["20", "Top 20"], ["30", "Top 30"], ["50", "Top 50"], ["0", "Tout"]]} />
        <Sel label="Tri" value={sortMode} onChange={(v) => setSortMode(v as "value" | "label")}
          options={[["value", "Par valeur"], ["label", "A → Z"]]} />
        <div className="flex-1 min-w-[140px]">
          <p className="text-[10px] uppercase" style={muted}>Chercher</p>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Libellé…"
            className="mt-1 w-full px-3 py-1.5 rounded text-sm outline-none" style={field} />
        </div>
        <button onClick={exportData} disabled={!ranked.length} className="px-3 py-1.5 rounded text-xs disabled:opacity-50" style={field}>
          Exporter CSV
        </button>
      </div>

      {/* Filtres croisés */}
      <div className="p-3 rounded-xl space-y-2" style={card}>
        <div className="flex items-center gap-2">
          <p className="text-[10px] uppercase tracking-wider" style={muted}>Filtres croisés ({filters.length}/3)</p>
          {filters.length < 3 && (
            <button onClick={() => setFilters((f) => [...f, { dim: model.dimOptions[0].key, value: "" }])}
              className="px-2 py-0.5 rounded text-[11px]" style={field}>+ Filtre</button>
          )}
        </div>
        {filters.map((f, i) => {
          const vals = f.dim ? model.valuesOf(f.dim).slice(0, 300) : []
          const set = (p: Partial<Filter>) => setFilters((all) => all.map((x2, j) => (j === i ? { ...x2, ...p } : x2)))
          return (
            <div key={i} className="flex flex-wrap items-center gap-1.5">
              <select value={f.dim} onChange={(e) => set({ dim: e.target.value, value: "" })}
                className="px-2 py-1 rounded text-xs outline-none w-48" style={field}>{groupedOptions()}</select>
              <select value={f.value} onChange={(e) => set({ value: e.target.value })}
                className="px-2 py-1 rounded text-xs outline-none w-56" style={field}>
                <option value="">— Choisir une valeur —</option>
                {vals.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
              </select>
              <button onClick={() => setFilters((all) => all.filter((_, j) => j !== i))}
                className="px-2 py-1 rounded text-[11px]" style={field}>✕</button>
            </div>
          )
        })}
      </div>

      {/* Lecture */}
      <p className="text-[11px] px-1" style={muted}>
        <b style={{ color: "var(--foreground)" }}>{agg.distinct.toLocaleString("fr-FR")}</b> {subj.hint} ·{" "}
        {agg.buckets.length} {(opt(x)?.label ?? x).toLowerCase()}(s)
        {top && <> · premier : <b style={{ color: "var(--foreground)" }}>{top.label}</b> ({top.total}
          {sum ? `, ${((top.total / sum) * 100).toFixed(0)} %` : ""})</>}
        {sum > agg.distinct && " · un élément lié à plusieurs lignes (activités, valeurs de série) est compté dans chacune"}
      </p>

      {/* Graphique */}
      <div className="p-4 rounded-xl" style={card}>
        {ranked.length === 0 ? (
          <p className="p-6 text-sm text-center" style={muted}>Aucune donnée pour cette sélection.</p>
        ) : chart === "bar" ? <BarChart {...common} />
          : chart === "pie" ? <Donut buckets={shown} onOpen={open} />
          : chart === "heatmap" ? <Heatmap {...common} />
          : chart === "treemap" ? <Treemap buckets={shown} onOpen={open} />
          : chart === "line" ? <LineChart {...common} />
          : chart === "bar3d" ? <ThreeBars buckets={shown} colorKeys={agg.colorKeys} labels={agg.colorLabels} hasColor={hasColor} />
          : <PivotTable {...common} />}
      </div>

      {/* Détail */}
      <div className="rounded-xl overflow-hidden" style={card}>
        <div className="p-3 flex items-center justify-between border-b" style={{ borderColor: "var(--border)" }}>
          <p className="text-xs font-semibold">Détail · {opt(x)?.label ?? x} × {subj.label} ({ranked.length})</p>
          <p className="text-[11px]" style={muted}>{sum.toLocaleString("fr-FR")} au total</p>
        </div>
        <div className="divide-y max-h-[360px] overflow-y-auto" style={{ borderColor: "var(--border)" }}>
          {ranked.map((b) => (
            <button key={b.key} onClick={() => open(b)} disabled={b.id == null || !opt(x)?.entity}
              className="w-full px-4 py-2 flex items-center gap-3 text-sm text-left hover:bg-[var(--secondary)]/50 disabled:cursor-default">
              <span className="flex-1 truncate font-medium" title={b.label}>{b.label}</span>
              {hasColor && (
                <span className="hidden md:flex gap-1 flex-wrap max-w-[45%] justify-end">
                  {Array.from(b.groups.entries()).sort((p, q) => q[1] - p[1]).slice(0, 4).map(([k, v]) => (
                    <span key={k} className="text-[10px] px-1.5 py-0.5 rounded-full" style={field}>{agg.colorLabels.get(k) ?? k} : {v}</span>
                  ))}
                </span>
              )}
              <span className="font-mono font-bold" style={{ color: "var(--primary)" }}>{b.total}</span>
              <span className="text-[11px] w-12 text-right" style={muted}>{sum ? ((b.total / sum) * 100).toFixed(1) : "0.0"}%</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function Sel({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: [string, string][]
}) {
  return (
    <div>
      <p className="text-[10px] uppercase" style={muted}>{label}</p>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 px-2.5 py-1.5 rounded text-sm outline-none w-40" style={field}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  )
}