import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { useApp } from "../context/AppContext"
import { EntityStoreProvider, useEntityStore } from "../context/EntityStore"
import EntityModalHost from "../components/EntityModal"
import AnalyticsDashboard from "../components/charts/AnalyticsDashboard"
import { ActeurPerimetreSection } from "../components/acteurs/ActeurPerimetreSection"
import { PerimetreResume } from "../components/acteurs/PerimetreResume"
import {
  EmptyState,
  ErrorBanner,
  Pill,
  SearchInput,
  SectionTitle,
  card,
} from "../components/adminUi"
import { Icon, ghostBtn, muted } from "../components/mediatheque/ui"
import type { IconName } from "../components/mediatheque/config"
import { display, rowId } from "../config/resources"
import {
  acteurAccesService,
  type PerimetreBrut,
} from "../services/acteurAccesService"
import { fmtDate, pick } from "../utils/data"
import { idOf, parentLocId, type Data } from "../utils/relations"
import { useToast } from "../components/Toast"
import type { Row } from "../services/referenceService"

type TabKey = "synthese" | "programmes" | "localisations" | "analytics" | "acces"

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0)
const rateColor = (p: number) =>
  p >= 80 ? "#34d399" : p >= 40 ? "#fbbf24" : "#f87171"
const label = { ...muted, fontFamily: "var(--font-mono)" } as const

interface GroupLeaf {
  id: number
  name: string
  benefs: number
}
interface ZoneNode {
  id: number
  name: string
  niv: string
  groups: GroupLeaf[]
  children: ZoneNode[]
  totalGroups: number
  totalBenefs: number
}
const EMPTY_DATA = (d: Data) =>
  Object.fromEntries(Object.keys(d).map((k) => [k, []])) as unknown as Data

/* ═══════════ Petits composants ═══════════ */

function Bar({
  value,
  total,
  color = "var(--primary)",
}: {
  value: number
  total: number
  color?: string
}) {
  const p = pct(value, total)
  return (
    <div className="flex items-center gap-2 min-w-[90px]">
      <div
        className="flex-1 h-1.5 rounded-full overflow-hidden"
        style={{ background: "var(--secondary)" }}
      >
        <div
          className="h-full transition-all"
          style={{ width: `${p}%`, background: color }}
        />
      </div>
      <span className="text-[10px] w-8 text-right" style={label}>
        {total > 0 ? `${p}%` : "—"}
      </span>
    </div>
  )
}

function Row2({
  onClick,
  children,
}: {
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 p-4 rounded-xl text-left hover:brightness-110 transition-all"
      style={card}
    >
      {children}
      <Icon name="chevR" size={12} />
    </button>
  )
}

function Kpi({
  icon,
  name,
  value,
  onClick,
}: {
  icon: IconName
  name: string
  value: number | string
  onClick?: () => void
}) {
  return (
    <button
      disabled={!onClick}
      onClick={onClick}
      className="px-2.5 py-1.5 rounded-lg text-left min-w-0 hover:brightness-110 transition-all disabled:cursor-default"
      style={card}
    >
      <span
        className="text-[9px] uppercase tracking-wider inline-flex items-center gap-1"
        style={label}
      >
        <Icon name={icon} size={10} /> {name}
      </span>
      <span
        className="block text-sm mt-0.5"
        style={{ fontFamily: "var(--font-mono)", color: "var(--primary)" }}
      >
        {typeof value === "number" ? value.toLocaleString("fr-FR") : value}
      </span>
    </button>
  )
}

/* ═══════════ Arbre zone → groupements ═══════════ */

function ZoneTree({
  node,
  depth,
  openRoot,
}: {
  node: ZoneNode
  depth: number
  openRoot: (k: "localisations" | "groupements", id: number) => void
}) {
  const isRoot = depth === 0
  return (
    <div className="space-y-2">
      {/* En-tête de zone */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={() => openRoot("localisations", node.id)}
          className={`hover:underline text-left truncate ${
            isRoot
              ? "text-base font-semibold"
              : "text-xs font-medium uppercase tracking-wider"
          }`}
          style={{
            color: isRoot ? "var(--foreground)" : "var(--muted-foreground)",
          }}
        >
          {node.name}
        </button>
        <span
          className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded"
          style={{
            ...label,
            background: "var(--secondary)",
          }}
        >
          {node.niv}
        </span>
        <span className="text-[10px] ml-auto" style={label}>
          {node.totalGroups} grp. · {node.totalBenefs.toLocaleString("fr-FR")}{" "}
          bénéf.
        </span>
      </div>

      {/* Groupements directs */}
      {node.groups.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-1.5">
          {node.groups.map((g) => (
            <button
              key={g.id}
              onClick={() => openRoot("groupements", g.id)}
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-left hover:brightness-110 text-[11px]"
              style={card}
            >
              <span style={{ color: "var(--primary)" }}>
                <Icon name="users" size={11} />
              </span>
              <span className="flex-1 truncate">{g.name}</span>
              <span
                className="flex-shrink-0 text-[10px]"
                style={{
                  ...label,
                  color:
                    g.benefs > 0 ? "var(--primary)" : "var(--muted-foreground)",
                }}
              >
                ({g.benefs.toLocaleString("fr-FR")} bénéf.)
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Sous-zones récursives */}
      {node.children.map((c) => (
        <div
          key={c.id}
          className="p-3 rounded-xl"
          style={
            isRoot
              ? { background: "var(--secondary)", border: "1px solid var(--border)" }
              : undefined
          }
        >
          <ZoneTree node={c} depth={depth + 1} openRoot={openRoot} />
        </div>
      ))}
    </div>
  )
}

/* ═══════════ Contenu ═══════════ */

function Content({
  brut,
  reloadBrut,
}: {
  brut: PerimetreBrut | null
  reloadBrut: () => Promise<void>
}) {
  const { user, acces, refreshAcces, hasPermission } = useApp()
  const { toast } = useToast()
  const { data, rel, loading, error, find, openRoot, reload } = useEntityStore()
  const {
    programmes,
    activites,
    attributs,
    valeurs,
    localisations: allLoc,
    groupements,
    beneficiaires,
  } = data
  const localisations = allLoc.filter((l) => !l._contexte)

  const [q, setQ] = useState("")
  const [tab, setTab] = useState<TabKey>("synthese")
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 1024,
  )
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [refreshing, setRefreshing] = useState(false)
  const toggleOpen = (k: string) =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })

  useEffect(() => {
    void refreshAcces().catch(() => {})
  }, [])

  const can = (...p: string[]) => p.some(hasPermission)
  const match = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase())

  /* ── Actualisation COMPLÈTE : droits + périmètre brut + données ── */
  const refreshAll = async () => {
    setRefreshing(true)
    try {
      await refreshAcces()
      await reloadBrut()
      await reload()
      toast("Droits et données actualisés.", "success")
    } catch {
      toast("Actualisation impossible.", "error")
    } finally {
      setRefreshing(false)
    }
  }

  /* ── Cellules remplies : "attribut|bénéficiaire" ── */
  const filledSet = useMemo(() => {
    const s = new Set<string>()
    valeurs.forEach((v) => {
      const a = idOf(v.attribut, "idAttribut"),
        b = idOf(v.beneficiaire, "idBeneficiaire")
      if (a && b) s.add(`${a}|${b}`)
    })
    return s
  }, [valeurs])

  const actStats = useMemo(
    () =>
      activites.map((a) => {
        const id = rowId(a, "idActivite")
        const prog = rel.programmeOfActivite(a)
        const groups = rel.groupementsOfActivite(a)
        const benefs = rel.benefsOfActivite(a)
        const all = rel
          .attributsOfActivite(id)
          .filter(
            (at) => String(at.portee ?? "BENEFICIAIRE") === "BENEFICIAIRE",
          )
          /* ligne = 1 bénéficiaire × 1 attribut de type valeur */
          .filter((at) => {
            const t = String(at.typeDonnee ?? "").toLowerCase()
            return !["titre", "texte"].includes(t)
          })
          .map((at) => {
            const aid = rowId(at, "idAttribut")
            const filled = benefs.filter((b) =>
              filledSet.has(`${aid}|${rowId(b, "idBeneficiaire")}`),
            ).length
            return {
              id: aid,
              name: String(at.nomAttribut ?? "—"),
              type: String(at.typeDonnee ?? "String"),
              filled,
              total: benefs.length,
              requis: at.requis === true,
            }
          })
        const ref = all.some((x) => x.requis)
          ? all.filter((x) => x.requis)
          : all
        return {
          id,
          progId: prog ? rowId(prog, "idProgramme") : -1,
          name: String(pick(a, "nomActivite") ?? display(a)),
          type: pick(a, "typeActivite") as string | undefined,
          program: prog
            ? String(pick(prog, "nomProgramme") ?? display(prog))
            : "—",
          groupIds: groups.map((g) => rowId(g, "idGroupement")) as number[],
          benefIds: benefs.map((b) => rowId(b, "idBeneficiaire")) as number[],
          attrs: all,
          filled: ref.reduce((s, x) => s + x.filled, 0),
          total: ref.reduce((s, x) => s + x.total, 0),
        }
      }),
    [activites, rel, filledSet],
  )

  const progStats = useMemo(
    () =>
      programmes
        .map((row) => {
          const id = rowId(row, "idProgramme")
          const acts = actStats.filter((a) => a.progId === id)
          return {
            id,
            row,
            name: String(pick(row, "nomProgramme") ?? display(row)),
            description: pick(row, "description") as string | undefined,
            collaborateur: pick(row, "collaborateur") as string | undefined,
            period: pick(row, "dateDebut")
              ? fmtDate(pick(row, "dateDebut") as string)
              : "—",
            acts,
            nbBenefs: new Set(acts.flatMap((a) => a.benefIds)).size,
            nbGroups: new Set(acts.flatMap((a) => a.groupIds)).size,
            nbAttrs: acts.reduce((s, a) => s + a.attrs.length, 0),
            filled: acts.reduce((s, a) => s + a.filled, 0),
            total: acts.reduce((s, a) => s + a.total, 0),
          }
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [programmes, actStats],
  )

  /* Zones : arbre hiérarchique zone racine → sous-zones → groupements */
  const zoneRoots = useMemo(() => {
    const inSet = new Set(
      localisations.map((l) => rowId(l, "idLocalisation")),
    )
    const build = (l: Row, seen: Set<number>): ZoneNode | null => {
      const id = rowId(l, "idLocalisation")
      if (Number.isNaN(id) || seen.has(id) || l._contexte) return null
      const s = new Set(seen)
      s.add(id)
      const niv = find("niveaux", idOf(l.niveau, "idNiveau")) ?? l.niveau
      const groups: GroupLeaf[] = rel
        .groupementsOfLoc(id)
        .map((g) => {
          const gid = rowId(g, "idGroupement")
          if (Number.isNaN(gid)) return null
          return {
            id: gid,
            name: String(pick(g, "nomGroupement") ?? display(g)),
            benefs: rel.benefsOfGroupement(gid).length,
          }
        })
        .filter((g): g is GroupLeaf => !!g)
        .sort((a, b) => b.benefs - a.benefs)
      const children = rel
        .childrenLoc(id)
        .map((c: Row) => find("localisations", rowId(c, "idLocalisation")))
        .filter((c): c is Row => !!c)
        .map((c) => build(c, s))
        .filter((n): n is ZoneNode => !!n)
        .sort((a, b) => b.totalBenefs - a.totalBenefs)
      const totalGroups =
        groups.length + children.reduce((acc, c) => acc + c.totalGroups, 0)
      const totalBenefs =
        groups.reduce((acc, g) => acc + g.benefs, 0) +
        children.reduce((acc, c) => acc + c.totalBenefs, 0)
      return {
        id,
        name: String(pick(l, "nomLocalisation") ?? display(l)),
        niv: String(niv?.nomNiveau ?? "Zone"),
        groups,
        children,
        totalGroups,
        totalBenefs,
      }
    }
    const roots: ZoneNode[] = []
    localisations.forEach((l) => {
      const pid = parentLocId(l)
      if (!pid || Number.isNaN(pid) || !inSet.has(pid)) {
        const n = build(l, new Set())
        if (n) roots.push(n)
      }
    })
    return roots.sort((a, b) => b.totalBenefs - a.totalBenefs)
  }, [localisations, groupements, rel, find])

  const shownZoneRoots = useMemo(() => {
    if (!q) return zoneRoots
    const filter = (n: ZoneNode): ZoneNode | null => {
      const kids = n.children
        .map(filter)
        .filter((c): c is ZoneNode => !!c)
      const self = match(n.name)
      const groups = self ? n.groups : n.groups.filter((g) => match(g.name))
      if (self || kids.length || groups.length)
        return { ...n, children: kids, groups }
      return null
    }
    return zoneRoots
      .map(filter)
      .filter((n): n is ZoneNode => !!n)
  }, [zoneRoots, q])

  const totals = useMemo(
    () => ({
      programmes: programmes.length,
      activites: activites.length,
      attributs: attributs.length,
      valeurs: valeurs.length,
      filled: actStats.reduce((s, a) => s + a.filled, 0),
      total: actStats.reduce((s, a) => s + a.total, 0),
      localisations: localisations.length,
      groupements: groupements.length,
      beneficiaires: beneficiaires.length,
    }),
    [
      actStats,
      programmes,
      activites,
      attributs,
      valeurs,
      localisations,
      groupements,
      beneficiaires,
    ],
  )
  const globalRate = pct(totals.filled, totals.total)


  /* ── Périmètre : accordé (accès) → visible (données) ── */
  const isGlobal = !!acces?.global || hasPermission("ALL")
  const perimetreVide =
    !isGlobal &&
    !!brut &&
    [
      brut.programmeIds,
      brut.localisationIds,
      brut.groupementIds,
      brut.niveauIds,
      brut.activiteIds,
    ].every((a) => a.length === 0)
  const scopeRows = brut
    ? [
        {
          name: "Programmes",
          granted: brut.programmeIds.length,
          visible: programmes.length,
          kids: false,
        },
        {
          name: "Activités",
          granted: brut.activiteIds.length,
          visible: activites.length,
          kids: false,
        },
        {
          name: "Zones",
          granted: brut.localisationIds.length + brut.niveauIds.length,
          visible: localisations.length,
          kids: !!(
            brut.enfants.LOCALISATION?.length || brut.enfants.NIVEAU?.length
          ),
        },
        {
          name: "Groupements",
          granted: brut.groupementIds.length,
          visible: groupements.length,
          kids: false,
        },
      ]
    : []

  /* ── Onglets ── */
  const TABS: {
    key: TabKey
    label: string
    icon: IconName
    visible: boolean
    count?: number
  }[] = [
    { key: "synthese", label: "Synthèse", icon: "dashboard", visible: true },
    {
      key: "programmes",
      label: "Programmes & activités",
      icon: "folder",
      visible: can("PROGRAMME_READ", "ACTIVITE_READ"),
      count: programmes.length,
    },
    {
      key: "localisations",
      label: "Zone d'intervention",
      icon: "globe",
      visible: can("LOCALISATION_READ", "GROUPEMENT_READ"),
      count: groupements.length,
    },
    {
      key: "analytics",
      label: "Analytics",
      icon: "chart",
      visible: can("ANALYTICS_READ"),
    },
    { key: "acces", label: "Mes accès", icon: "shield", visible: true },
  ]
  const tabs = TABS.filter((t) => t.visible)
  const active: TabKey = tabs.some((t) => t.key === tab) ? tab : "synthese"
  const searchable = active !== "acces" && active !== "analytics"
  const goTab = (k: TabKey) => {
    setTab(k)
    setQ("")
  }

  const chainProjet: {
    name: string
    value: number
    icon: IconName
    to?: TabKey
  }[] = [
    {
      name: "Programmes",
      value: totals.programmes,
      icon: "folder",
      to: "programmes",
    },
    {
      name: "Activités",
      value: totals.activites,
      icon: "clipboard",
      to: "programmes",
    },
  ]
  const chainTerrain: typeof chainProjet = [
    {
      name: "Zones",
      value: totals.localisations,
      icon: "globe",
      to: "localisations",
    },
    {
      name: "Groupements",
      value: totals.groupements,
      icon: "users",
      to: "localisations",
    },
  ]
  const ChainRow = ({ items }: { items: typeof chainProjet }) => (
    <div className="flex flex-wrap items-stretch gap-2">
      {items.map((n, i) => (
        <div key={n.name} className="flex items-center gap-2">
          {i > 0 && <span style={muted}>→</span>}
          <Kpi
            icon={n.icon}
            name={n.name}
            value={n.value}
            onClick={
              n.to && tabs.some((t) => t.key === n.to)
                ? () => goTab(n.to!)
                : undefined
            }
          />
        </div>
      ))}
    </div>
  )

  const visibleProgs = progStats.filter(
    (p) =>
      match(`${p.name} ${p.description ?? ""}`) ||
      p.acts.some((a) => match(`${a.name} ${a.type ?? ""}`)),
  )

  return (
    <div
      className="flex overflow-hidden"
      style={{ height: "calc(100dvh - var(--nav-h, 64px))" }}
    >
      {/* ═══════════ BARRE LATÉRALE ═══════════ */}
      <aside
        className={`flex-shrink-0 border-r flex flex-col h-full overflow-hidden transition-all duration-300 ${
          collapsed ? "w-[64px]" : "w-[270px] lg:w-[310px]"
        }`}
        style={{ background: "var(--card)", borderColor: "var(--border)" }}
      >
        <div
          className="px-4 py-4 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border)" }}
        >
          {!collapsed && (
            <div className="min-w-0">
              <p
                className="text-[10px] uppercase tracking-[0.2em]"
                style={label}
              >
                SOLOHOTSE
              </p>
              <h1
                className="text-lg leading-tight truncate"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                Mon espace
              </h1>
            </div>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="w-8 h-8 rounded flex items-center justify-center hover:brightness-110 flex-shrink-0"
            style={{
              background: "var(--secondary)",
              border: "1px solid var(--border)",
            }}
            aria-label={
              collapsed ? "Déplier la navigation" : "Replier la navigation"
            }
          >
            <Icon name={collapsed ? "chevR" : "chevL"} size={16} />
          </button>
        </div>

        <nav
          className="px-2 py-3 space-y-0.5"
          aria-label="Navigation mon espace"
        >
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => goTab(t.key)}
              title={
                collapsed
                  ? `${t.label}${t.count != null ? ` (${t.count})` : ""}`
                  : undefined
              }
              aria-current={active === t.key ? "page" : undefined}
              className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center gap-3 transition-colors hover:brightness-125 ${
                collapsed ? "justify-center" : ""
              }`}
              style={{
                background:
                  active === t.key ? "var(--secondary)" : "transparent",
                color:
                  active === t.key
                    ? "var(--foreground)"
                    : "var(--muted-foreground)",
                borderLeft: `2px solid ${
                  active === t.key ? "var(--primary)" : "transparent"
                }`,
              }}
            >
              <Icon name={t.icon} size={16} />
              {!collapsed && <span className="flex-1 truncate">{t.label}</span>}
              {!collapsed && t.count != null && (
                <span
                  className="text-[10px] px-1.5 rounded-full"
                  style={{
                    ...label,
                    border: "1px solid var(--border)",
                    color: "var(--primary)",
                  }}
                >
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </nav>

        {!collapsed ? (
          <div
            className="flex-1 overflow-y-auto px-3 py-3 space-y-4 border-t"
            style={{ borderColor: "var(--border)" }}
          >
            {searchable && (
              <div>
                <p
                  className="text-[10px] uppercase tracking-wider mb-1.5"
                  style={label}
                >
                  Recherche
                </p>
                <SearchInput
                  value={q}
                  onChange={setQ}
                  placeholder={`Filtrer ${TABS.find((t) => t.key === active)?.label.toLowerCase()}…`}
                  className="w-full"
                />
              </div>
            )}

            <div>
              <p
                className="text-[10px] uppercase tracking-wider mb-1.5"
                style={label}
              >
                Mon périmètre
              </p>
              {isGlobal ? (
                <Pill tone="warning">accès global : toutes les données</Pill>
              ) : perimetreVide ? (
                <p className="text-xs" style={{ color: "#fbbf24" }}>
                  Aucun accès assigné.
                </p>
              ) : (
                <div className="space-y-1">
                  {scopeRows.map((r) => (
                    <div
                      key={r.name}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span style={muted}>{r.name}</span>
                      <span
                        className="inline-flex items-center gap-1.5"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        <span style={muted} title="Accès accordés">
                          {r.granted}
                        </span>
                        <span style={muted}>→</span>
                        <span
                          style={{ color: "var(--primary)" }}
                          title="Éléments visibles"
                        >
                          {r.visible}
                        </span>
                        {r.kids && <Pill>+ sous-zones</Pill>}
                      </span>
                    </div>
                  ))}
                  <p className="text-[10px] pt-1" style={muted}>
                    accordés → visibles dans vos données
                  </p>
                </div>
              )}
            </div>

            <div>
              <p
                className="text-[10px] uppercase tracking-wider mb-1.5"
                style={label}
              >
                Taux de saisie
              </p>
              <Bar
                value={totals.filled}
                total={totals.total}
                color={rateColor(globalRate)}
              />
              <p className="text-[10px] mt-1" style={muted}>
                {totals.total > 0
                  ? `${totals.filled.toLocaleString("fr-FR")} / ${totals.total.toLocaleString("fr-FR")} cellules`
                  : "Aucune ligne à remplir"}
              </p>
            </div>
          </div>
        ) : (
          <div
            className="flex-1 flex flex-col items-center gap-2 py-3 border-t text-[10px]"
            style={{ ...label, borderColor: "var(--border)" }}
          >
            <span title="Bénéficiaires">{totals.beneficiaires}</span>
            <span
              title="Taux de saisie"
              style={{
                color: totals.total > 0 ? rateColor(globalRate) : undefined,
              }}
            >
              {totals.total > 0 ? `${globalRate}%` : "—"}
            </span>
          </div>
        )}

        <div className="p-3 border-t" style={{ borderColor: "var(--border)" }}>
          <button
            onClick={refreshAll}
            disabled={refreshing}
            title="Actualiser droits et données"
            className="w-full px-3 py-2 rounded text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            style={ghostBtn}
          >
            <Icon name="refresh" size={13} />
            {!collapsed &&
              (refreshing ? " Actualisation…" : " Actualiser droits & données")}
          </button>
        </div>
      </aside>

      {/* ═══════════ CONTENU ═══════════ */}
      <main
        className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden"
        style={{ height: "100%", background: "var(--background)" }}
      >
        <div className="max-w-7xl mx-auto px-5 md:px-8 py-6 space-y-5">
          <div>
            <h2
              className="text-2xl"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Bonjour {user?.name ?? ""}
            </h2>
            <p className="text-xs" style={muted}>
              {TABS.find((t) => t.key === active)?.label} ·{" "}
              {isGlobal ? "accès global" : "données limitées à votre périmètre"}
            </p>
          </div>

          {error && <ErrorBanner>{error}</ErrorBanner>}
          {perimetreVide && (
            <div
              className="p-4 rounded-lg space-y-1"
              style={{
                background: "rgba(232,201,126,0.1)",
                border: "1px solid rgba(232,201,126,0.4)",
              }}
            >
              <p
                className="text-sm font-semibold inline-flex items-center gap-2"
                style={{ color: "var(--primary)" }}
              >
                <Icon name="alert" size={16} /> Aucun périmètre assigné
              </p>
              <p className="text-xs" style={muted}>
                Un administrateur doit vous affecter au moins un programme et
                une localisation.
              </p>
            </div>
          )}
          {loading && (
            <p className="text-sm" style={muted}>
              Chargement…
            </p>
          )}

          {/* ═══ SYNTHÈSE ═══ */}
          {!loading && active === "synthese" && (
            <div className="space-y-7">
              <section className="space-y-2">
                <SectionTitle
                  icon="dashboard"
                  title="Chaîne de données"
                  subtitle="Du programme jusqu'aux groupement, et du terrain jusqu'aux bénéficiaires"
                />
                <ChainRow items={chainProjet} />
                <ChainRow items={chainTerrain} />
              </section>

              <section className="space-y-3">
                <SectionTitle
                  icon="chart"
                  title="Taux de saisie"
                  subtitle="Lignes remplies (1 bénéficiaire × 1 attribut de type valeur)"
                />
                <div className="p-4 rounded-xl space-y-3" style={card}>
                  <div className="flex items-end justify-between gap-3">
                    <span
                      className="text-4xl"
                      style={{
                        fontFamily: "var(--font-mono)",
                        color:
                          totals.total > 0
                            ? rateColor(globalRate)
                            : "var(--muted-foreground)",
                      }}
                    >
                      {totals.total > 0 ? `${globalRate}%` : "—"}
                    </span>
                    <span className="text-xs" style={muted}>
                      {totals.filled.toLocaleString("fr-FR")} /{" "}
                      {totals.total.toLocaleString("fr-FR")} lignes
                    </span>
                  </div>
                  <Bar
                    value={totals.filled}
                    total={totals.total}
                    color={rateColor(globalRate)}
                  />
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {[
                      [
                        "Bénéf. / groupement",
                        totals.groupements
                          ? (totals.beneficiaires / totals.groupements).toFixed(
                              1,
                            )
                          : "—",
                      ],
                      [
                        "Activités / programme",
                        totals.programmes
                          ? (totals.activites / totals.programmes).toFixed(1)
                          : "—",
                      ],
                      [
                        "Attributs / activité",
                        totals.activites
                          ? (totals.attributs / totals.activites).toFixed(1)
                          : "—",
                      ],
                    ].map(([l, v]) => (
                      <div
                        key={l}
                        className="p-2 rounded-lg text-center"
                        style={{ background: "var(--secondary)" }}
                      >
                        <span
                          className="block text-lg"
                          style={{
                            fontFamily: "var(--font-mono)",
                            color: "var(--primary)",
                          }}
                        >
                          {v}
                        </span>
                        <span className="block text-[10px]" style={muted}>
                          {l}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <SectionTitle
                  icon="folder"
                  title="Programme → Activité → Attribut"
                  subtitle="Dépliez pour voir le remplissage à chaque niveau"
                />
                {visibleProgs.length === 0 ? (
                  <EmptyState icon="folder">
                    Aucun programme
                    {q ? " pour cette recherche" : " dans votre périmètre"}.
                  </EmptyState>
                ) : (
                  <div className="space-y-2">
                    {visibleProgs.map((p) => {
                      const pk = `p${p.id}`
                      const po = open.has(pk) || !!q
                      return (
                        <div
                          key={pk}
                          className="rounded-xl overflow-hidden"
                          style={card}
                        >
                          <div
                            className="flex items-center gap-3 px-4 py-3 flex-wrap"
                            style={{ background: "var(--secondary)" }}
                          >
                            <button
                              onClick={() => toggleOpen(pk)}
                              className="w-6 h-6 rounded flex items-center justify-center"
                              style={ghostBtn}
                              aria-label={po ? "Replier" : "Déplier"}
                            >
                              <Icon name={po ? "chevL" : "chevR"} size={12} />
                            </button>
                            <button
                              onClick={() => openRoot("programmes", p.id)}
                              className="text-sm font-semibold text-left hover:underline flex-1 min-w-[160px] truncate"
                            >
                              {p.name}
                            </button>
                            <Pill tone="primary">
                              {p.acts.length} activité(s)
                            </Pill>
                            <Pill>{p.nbAttrs} attr.</Pill>
                            <Pill>{p.nbGroups} grp.</Pill>
                            <Pill>{p.nbBenefs} bénéf.</Pill>
                            <div className="w-40">
                              <Bar
                                value={p.filled}
                                total={p.total}
                                color={rateColor(pct(p.filled, p.total))}
                              />
                            </div>
                          </div>
                          {po && (
                            <div
                              className="p-3 space-y-2"
                              style={{ background: "var(--background)" }}
                            >
                              {p.acts.length === 0 && (
                                <p className="text-xs" style={muted}>
                                  Aucune activité dans votre périmètre.
                                </p>
                              )}
                              {p.acts
                                .filter(
                                  (a) =>
                                    match(`${a.name} ${a.type ?? ""}`) ||
                                    match(p.name),
                                )
                                .map((a) => {
                                  const ak = `a${a.id}`
                                  const ao = open.has(ak)
                                  return (
                                    <div
                                      key={ak}
                                      className="rounded-lg"
                                      style={card}
                                    >
                                      <div className="flex items-center gap-2 px-3 py-2 flex-wrap">
                                        <button
                                          onClick={() => toggleOpen(ak)}
                                          className="w-5 h-5 rounded flex items-center justify-center"
                                          style={ghostBtn}
                                        >
                                          <Icon
                                            name={ao ? "chevL" : "chevR"}
                                            size={11}
                                          />
                                        </button>
                                        <button
                                          onClick={() =>
                                            openRoot("activites", a.id)
                                          }
                                          className="text-xs font-medium text-left hover:underline flex-1 min-w-[140px] truncate"
                                        >
                                          {a.name}
                                          {a.type ? (
                                            <span style={muted}>
                                              {" "}
                                              · {a.type}
                                            </span>
                                          ) : null}
                                        </button>
                                        <span
                                          className="text-[10px]"
                                          style={muted}
                                        >
                                          {a.groupIds.length} grp. ·{" "}
                                          {a.benefIds.length} bénéf. ·{" "}
                                          {a.attrs.length} attr.
                                        </span>
                                        <div className="w-32">
                                          <Bar
                                            value={a.filled}
                                            total={a.total}
                                            color={rateColor(
                                              pct(a.filled, a.total),
                                            )}
                                          />
                                        </div>
                                      </div>
                                      {ao && (
                                        <div className="px-3 pb-2 space-y-1">
                                          {a.attrs.length === 0 && (
                                            <p
                                              className="text-[11px]"
                                              style={muted}
                                            >
                                              Aucun attribut défini.
                                            </p>
                                          )}
                                          {a.attrs.map((t) => (
                                            <div
                                              key={t.id}
                                              className="flex items-center gap-2 text-[11px]"
                                            >
                                              <button
                                                onClick={() =>
                                                  openRoot("attributs", t.id)
                                                }
                                                className="hover:underline truncate flex-1 text-left"
                                              >
                                                {t.name}
                                              </button>
                                              <Pill>{t.type}</Pill>
                                              <span style={label}>
                                                {t.filled}/{t.total}
                                              </span>
                                              <div className="w-28">
                                                <Bar
                                                  value={t.filled}
                                                  total={t.total}
                                                  color={rateColor(
                                                    pct(t.filled, t.total),
                                                  )}
                                                />
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )
                                })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ═══ Programmes & activités ═══ */}
          {!loading && active === "programmes" && (
            <div className="space-y-6">
              {can("PROGRAMME_READ") && (
                <section className="space-y-2">
                  <SectionTitle
                    icon="folder"
                    title="Mes programmes"
                    subtitle={`${progStats.length} programme(s)`}
                  />
                  {progStats.length === 0 ? (
                    <EmptyState icon="folder">
                      Aucun programme dans votre périmètre.
                    </EmptyState>
                  ) : (
                    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
                      {progStats
                        .filter((p) =>
                          match(`${p.name} ${p.description ?? ""}`),
                        )
                        .map((p) => (
                          <button
                            key={p.id}
                            onClick={() => openRoot("programmes", p.id)}
                            className="text-left p-4 rounded-xl hover:brightness-110 transition-all space-y-1.5"
                            style={card}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-semibold">{p.name}</p>
                              <Pill tone="primary">#{p.id}</Pill>
                            </div>
                            {p.description && (
                              <p className="text-xs line-clamp-2" style={muted}>
                                {p.description}
                              </p>
                            )}
                            <p className="text-[11px]" style={muted}>
                              {p.collaborateur
                                ? `Collab. ${p.collaborateur} · `
                                : ""}
                              {p.period}
                            </p>
                            <div className="flex flex-wrap gap-1">
                              <Pill>{p.acts.length} activité(s)</Pill>
                              <Pill>{p.nbGroups} grp.</Pill>
                              <Pill>{p.nbBenefs} bénéf.</Pill>
                            </div>
                            <Bar
                              value={p.filled}
                              total={p.total}
                              color={rateColor(pct(p.filled, p.total))}
                            />
                          </button>
                        ))}
                    </div>
                  )}
                </section>
              )}
              {can("ACTIVITE_READ") && (
                <section className="space-y-2">
                  <SectionTitle
                    icon="clipboard"
                    title="Mes activités"
                    subtitle={`${actStats.length} activité(s)`}
                  />
                  {actStats.length === 0 ? (
                    <EmptyState icon="clipboard">
                      Aucune activité dans votre périmètre.
                    </EmptyState>
                  ) : (
                    <div className="space-y-1.5">
                      {actStats
                        .filter((a) =>
                          match(`${a.name} ${a.program} ${a.type ?? ""}`),
                        )
                        .map((a) => (
                          <Row2
                            key={a.id}
                            onClick={() => openRoot("activites", a.id)}
                          >
                            <span
                              className="text-xs"
                              style={{
                                color: "var(--primary)",
                                fontFamily: "var(--font-mono)",
                              }}
                            >
                              ACT-{String(a.id).padStart(3, "0")}
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-sm font-medium truncate">
                                {a.name}
                              </span>
                              <span
                                className="block text-xs truncate"
                                style={muted}
                              >
                                {a.program}
                                {a.type ? ` · ${a.type}` : ""} ·{" "}
                                {a.groupIds.length} grp. · {a.benefIds.length}{" "}
                                bén. · {a.attrs.length} attr.
                              </span>
                            </span>
                            <div className="w-32 hidden md:block">
                              <Bar
                                value={a.filled}
                                total={a.total}
                                color={rateColor(pct(a.filled, a.total))}
                              />
                            </div>
                          </Row2>
                        ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* ═══ Zone d'intervention ═══ */}
          {!loading && active === "localisations" && (
            <div className="space-y-3">
              <SectionTitle
                icon="globe"
                title="Zone d'intervention"
                subtitle="Du district aux quartiers, jusqu'aux groupements et bénéficiaires"
              />
              {shownZoneRoots.length === 0 ? (
                <EmptyState icon="globe">
                  Aucune zone ni groupement dans votre périmètre.
                </EmptyState>
              ) : (
                <div className="p-4 rounded-xl space-y-4" style={card}>
                  {shownZoneRoots.map((root) => (
                    <ZoneTree
                      key={root.id}
                      node={root}
                      depth={0}
                      openRoot={openRoot}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {!loading && active === "analytics" && <AnalyticsDashboard />}

          {active === "acces" && user?.id && (
            <div className="space-y-4">
              <PerimetreResume perimetre={acces} />
              <ActeurPerimetreSection idActeur={user.id} editable={false} />
              <div>
                <p
                  className="text-xs uppercase tracking-wider mb-2"
                  style={muted}
                >
                  Mes permissions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(user.permissions ?? []).map((p) => (
                    <Pill key={p} tone="primary">
                      {p}
                    </Pill>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

/* ═══════════ Page ═══════════ */
export default function MonEspacePage() {
  const { user, acces, hasPermission } = useApp()
  const [brut, setBrut] = useState<PerimetreBrut | null>(null)

  const loadBrut = useCallback(async () => {
    if (!user?.id) return
    setBrut(await acteurAccesService.perimetreBrut(user.id))
  }, [user?.id])

  useEffect(() => {
    void loadBrut().catch(() => setBrut(null))
  }, [loadBrut])

  if (!user)
    return (
      <EmptyState icon="shield">
        Connectez-vous pour accéder à votre espace.
      </EmptyState>
    )
  const canEdit = [
    "ACTIVITE_WRITE",
    "BENEFICIAIRE_WRITE",
    "GROUPEMENT_WRITE",
    "VALEUR_WRITE",
    "ATTRIBUT_WRITE",
  ].some(hasPermission)

  return (
    <EntityStoreProvider enabled={!!user.id}>
      <Content brut={brut} reloadBrut={loadBrut} />
      <EntityModalHost canEdit={canEdit} />
    </EntityStoreProvider>
  )
}
