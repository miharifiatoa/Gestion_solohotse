import { useMemo, useState } from "react"
import { useApp } from "../context/AppContext"
import { useToast } from "../components/Toast"
import ResourcePanel from "../components/ResourcePanel"
import EntityModalHost from "../components/EntityModal"
import AnalyticsDashboard from "../components/charts/AnalyticsDashboard"
import { DEFS, display, rowId } from "../config/resources"
import { MANAGE_KEYS, type EntityKey } from "../config/entities"
import { EntityStoreProvider, useEntityStore } from "../context/EntityStore"
import { exportCsv, fmtDate, pick } from "../utils/data"
import { Icon, ghostBtn, muted, primaryBtn } from "../components/mediatheque/ui"
import type { IconName } from "../components/mediatheque/config"
import {
  EmptyState,
  Pill,
  SearchInput,
  SectionTitle,
  StatCard,
  card,
  field,
} from "../components/adminUi"
import { ErrorBanner } from "../components/adminUi"

type View = "dashboard" | "beneficiaries" | "manage" | "analytics"

const NAV_ITEMS: { key: View; icon: IconName; label: string }[] = [
  { key: "dashboard", icon: "dashboard", label: "Programmes & activités" },
  { key: "analytics", icon: "chart", label: "Analytics 3D" },
  { key: "beneficiaries", icon: "users", label: "Bénéficiaires" },
  { key: "manage", icon: "folder", label: "Gestion données" },
]

function Content({ isBackendUser }: { isBackendUser: boolean }) {
  const { toast } = useToast()
  const { data, loading, error, rel, openRoot } = useEntityStore()

  const [view, setView] = useState<View>("dashboard")
  const [manageTab, setManageTab] = useState<EntityKey>("programmes")
  const [query, setQuery] = useState("")
  const [type, setType] = useState("Tous")
  const [leftCollapsed, setLeftCollapsed] = useState(false)

  const activityRows = useMemo(
    () =>
      data.activites.map((a) => {
        const id = rowId(a, "idActivite")
        const prog = rel.programmeOfActivite(a)
        const groups = rel.groupementsOfActivite(a)
        const loc = groups[0]?.localisation
        return {
          id,
          name: String(pick(a, "nomActivite") ?? display(a)),
          objectif: String(pick(a, "objectifActivite") ?? ""),
          program: prog
            ? String(pick(prog, "nomProgramme") ?? display(prog))
            : "—",
          type: pick(a, "typeActivite") as string | undefined,
          nbGroupements: groups.length,
          nbBenefs: rel.benefsOfActivite(a).length,
          nbAttrs: rel.attributsOfActivite(id).length,
          place: loc
            ? String(pick(loc, "nomLocalisation") ?? display(loc))
            : "—",
          date: prog
            ? pick(prog, "dateDebut") as string | undefined
            : undefined,
        }
      }),
    [data.activites, rel],
  )

  const types = useMemo(
    () => [
      "Tous",
      ...Array.from(
        new Set(activityRows.map((r) => r.type).filter(Boolean) as string[]),
      ),
    ],
    [activityRows],
  )

  const filteredActivities = useMemo(
    () =>
      activityRows.filter(
        (r) =>
          (type === "Tous" || r.type === type) &&
          `${r.name} ${r.program} ${r.place} ${r.objectif}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [activityRows, type, query],
  )

  const programCards = useMemo(
    () =>
      data.programmes.map((p) => {
        const id = rowId(p, "idProgramme")
        const debut = pick(p, "dateDebut") as string | undefined
        const duree = pick(p, "duree") as string | undefined
        return {
          id,
          name: String(pick(p, "nomProgramme") ?? display(p)),
          description: pick(p, "description") as string | undefined,
          collaborateur: pick(p, "collaborateur") as string | undefined,
          period: debut
            ? `${fmtDate(debut)}${duree ? ` · ${duree}` : ""}`
            : duree || "—",
          nbActivities: rel.activitesOfProgramme(id).length,
          nbGroups: rel.groupementsOfProgramme(id).length,
          nbBenefs: rel.benefsOfProgramme(id).length,
        }
      }),
    [data.programmes, rel],
  )

  const benefRows = useMemo(
    () =>
      data.beneficiaires.map((b) => ({
        id: rowId(b, "idBeneficiaire"),
        name: String(b.personne?.nomComplet ?? "—"),
        cin: String(b.personne?.cin ?? ""),
        code: String(b.codeIdentificationBeneficiaire ?? "—"),
        group: b.groupement
          ? String(pick(b.groupement, "nomGroupement") ?? display(b.groupement))
          : "—",
        groupId: b.groupement ? rowId(b.groupement, "idGroupement") : NaN,
        place: b.groupement?.localisation
          ? String(pick(b.groupement.localisation, "nomLocalisation") ?? "—")
          : "—",
      })),
    [data.beneficiaires],
  )

  const byGroup = useMemo(() => {
    const m = new Map<string, { count: number; id: number }>()
    benefRows.forEach((r) => {
      const e = m.get(r.group) ?? { count: 0, id: r.groupId }
      e.count += 1
      m.set(r.group, e)
    })
    return Array.from(m.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 8)
  }, [benefRows])

  const handleExport = () => {
    exportCsv(
      [
        ["Nom complet", "Code", "CIN", "Groupement", "Localisation"],
        ...benefRows.map((r) => [r.name, r.code, r.cin, r.group, r.place]),
      ],
      "beneficiaires.csv",
    )
    toast("Export CSV généré.", "success")
  }

  const navStyle = (active: boolean) => ({
    background: active ? "var(--secondary)" : "transparent",
    color: active ? "var(--foreground)" : "var(--muted-foreground)",
    borderLeft: `2px solid ${active ? "var(--primary)" : "transparent"}`,
  })

  return (
    <div
      className="flex overflow-hidden"
      style={{ height: "calc(100dvh - var(--nav-h, 64px))" }}
    >
      {/* SIDEBAR FIXE */}
      <aside
        className={`flex-shrink-0 border-r flex flex-col transition-all duration-300 sticky top-0 self-start h-full overflow-hidden ${
          leftCollapsed ? "w-[64px]" : "w-[280px] lg:w-[320px]"
        }`}
        style={{ background: "var(--card)", borderColor: "var(--border)" }}
      >
        <div
          className="px-4 py-4 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border)" }}
        >
          {!leftCollapsed && (
            <div className="min-w-0">
              <p
                className="text-[10px] uppercase tracking-[0.2em]"
                style={{ ...muted, fontFamily: "var(--font-mono)" }}
              >
                SOLOHOTSE
              </p>
              <h1
                className="text-lg leading-tight truncate"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                Gestion terrain
              </h1>
            </div>
          )}
          <button
            onClick={() => setLeftCollapsed(!leftCollapsed)}
            className="w-8 h-8 rounded flex items-center justify-center hover:brightness-110 flex-shrink-0"
            style={{
              background: "var(--secondary)",
              border: "1px solid var(--border)",
            }}
            aria-label={
              leftCollapsed ? "Déplier la navigation" : "Replier la navigation"
            }
          >
            <Icon name={leftCollapsed ? "chevR" : "chevL"} size={16} />
          </button>
        </div>

        <nav
          className="px-2 py-3 space-y-0.5"
          aria-label="Navigation activités"
        >
          {NAV_ITEMS.map(({ key, icon, label }) => (
            <button
              key={key}
              onClick={() => setView(key)}
              title={leftCollapsed ? label : undefined}
              className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center gap-3 transition-colors hover:brightness-125 ${
                leftCollapsed ? "justify-center" : ""
              }`}
              style={navStyle(view === key)}
            >
              <Icon name={icon} size={16} />
              {!leftCollapsed && (
                <span className="flex-1 truncate">{label}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {!leftCollapsed && view === "dashboard" && (
            <>
              <div>
                <p
                  className="text-[10px] uppercase tracking-wider mb-1.5"
                  style={{ ...muted, fontFamily: "var(--font-mono)" }}
                >
                  Recherche activité
                </p>
                <SearchInput
                  value={query}
                  onChange={setQuery}
                  placeholder="Nom, programme, lieu…"
                  className="w-full"
                />
              </div>
              {types.length > 1 && (
                <div>
                  <p
                    className="text-[10px] uppercase tracking-wider mb-1.5"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    Type
                  </p>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full px-3 py-2 rounded text-sm outline-none"
                    style={field}
                  >
                    {types.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
              )}
              <div
                className="grid grid-cols-2 gap-1.5 pt-2 border-t"
                style={{ borderColor: "var(--border)" }}
              >
                {([
                  ["Programmes", data.programmes.length],
                  ["Activités", data.activites.length],
                  ["Bénéficiaires", data.beneficiaires.length],
                  ["Groupements", data.groupements.length],
                ] as [string, number][]).map(([label, value]) => (
                  <div
                    key={label}
                    className="px-2 py-2 rounded-md text-center min-w-0"
                    style={card}
                  >
                    <span
                      className="text-base font-mono font-bold block leading-none"
                      style={{ color: "var(--primary)" }}
                    >
                      {loading ? "…" : value.toLocaleString("fr-FR")}
                    </span>
                    <span
                      className="text-[10px] leading-tight block mt-1 truncate"
                      style={muted}
                    >
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {!leftCollapsed && view === "analytics" && (
            <div
              className="p-3 rounded-lg text-[11px] leading-relaxed"
              style={{
                background: "rgba(232,201,126,0.1)",
                border: "1px solid rgba(232,201,126,0.3)",
              }}
            >
              <p
                className="inline-flex items-center gap-1.5 font-semibold mb-1"
                style={{ color: "var(--primary)" }}
              >
                <Icon name="chart" size={14} /> Analytics Pro
              </p>
              Dashboard multi-dimension paramétrable.
              <ul className="mt-1 space-y-0.5 list-disc list-inside">
                <li>
                  Axe X : Programme, Localisation, Niveau, Groupement, Activité
                </li>
                <li>Couleur : 2ᵉ dimension</li>
                <li>
                  Métriques : Bénéficiaires, Groupements, Activités, Valeurs
                </li>
              </ul>
            </div>
          )}

          {!leftCollapsed && view === "manage" && (
            <div>
              <p
                className="text-[10px] uppercase tracking-wider mb-1.5"
                style={{ ...muted, fontFamily: "var(--font-mono)" }}
              >
                Tables
              </p>
              <div className="space-y-0.5">
                {MANAGE_KEYS.map((k) => (
                  <button
                    key={k}
                    onClick={() => setManageTab(k)}
                    className="w-full text-left px-3 py-2 rounded text-xs"
                    style={{
                      background:
                        manageTab === k ? "var(--primary)" : "transparent",
                      color:
                        manageTab === k
                          ? "var(--primary-foreground)"
                          : "var(--muted-foreground)",
                    }}
                  >
                    {DEFS[k].label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!leftCollapsed && view === "beneficiaries" && (
            <div className="space-y-2">
              <p
                className="text-[10px] uppercase tracking-wider px-1"
                style={{ ...muted, fontFamily: "var(--font-mono)" }}
              >
                Répartition
              </p>
              {byGroup.slice(0, 5).map(([label, g]) => (
                <div key={label} className="px-1">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="truncate">{label}</span>
                    <span
                      style={{
                        fontFamily: "var(--font-mono)",
                        color: "var(--primary)",
                      }}
                    >
                      {g.count}
                    </span>
                  </div>
                  <div
                    className="h-1 rounded-full"
                    style={{ background: "var(--secondary)" }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(g.count / (byGroup[0]?.[1].count || 1)) * 100}%`,
                        background: "var(--primary)",
                      }}
                    />
                  </div>
                </div>
              ))}
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => {
                    setManageTab("beneficiaires")
                    setView("manage")
                  }}
                  className="flex-1 py-2 rounded text-xs"
                  style={ghostBtn}
                >
                  Ajouter
                </button>
                <button
                  onClick={handleExport}
                  disabled={benefRows.length === 0}
                  className="flex-1 py-2 rounded text-xs disabled:opacity-50"
                  style={primaryBtn}
                >
                  Exporter
                </button>
              </div>
            </div>
          )}

          {!isBackendUser && !leftCollapsed && (
            <div
              className="p-2 rounded-lg text-[11px]"
              style={{
                background: "rgba(232,201,126,0.1)",
                border: "1px solid rgba(232,201,126,0.3)",
              }}
            >
              Compte démo : données non chargées.
            </div>
          )}
        </div>
      </aside>

      {/* CONTENU */}
      <main
        className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden bg-[var(--background)]"
        style={{ height: "100%" }}
      >
        <div className="max-w-7xl mx-auto px-5 md:px-8 py-6">
          {error && (
            <div className="mb-4">
              <ErrorBanner>{error}</ErrorBanner>
            </div>
          )}
          {loading && (
            <p className="text-sm" style={muted}>
              Chargement…
            </p>
          )}

          {!loading && view === "analytics" && <AnalyticsDashboard />}

          {!loading && view === "dashboard" && (
            <>
              <SectionTitle
                icon="folder"
                title="Programmes"
                subtitle={`${programCards.length} programme(s)`}
              />
              {programCards.length === 0 ? (
                <EmptyState icon="folder">
                  Aucun programme. Créez-en un dans « Gestion des données ».
                </EmptyState>
              ) : (
                <div className="grid lg:grid-cols-2 xl:grid-cols-3 gap-4 mb-8">
                  {programCards.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => openRoot("programmes", p.id)}
                      className="text-left p-5 rounded-xl hover:brightness-110 transition-all flex flex-col gap-2"
                      style={card}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h2
                          className="text-lg font-semibold leading-tight"
                          style={{ fontFamily: "var(--font-serif)" }}
                        >
                          {p.name}
                        </h2>
                        <Pill tone="primary">#{p.id}</Pill>
                      </div>
                      {p.description && (
                        <p className="text-xs line-clamp-2" style={muted}>
                          {p.description}
                        </p>
                      )}
                      <p className="text-xs" style={muted}>
                        {p.collaborateur ? (
                          <>
                            Collab.{" "}
                            <span style={{ color: "var(--foreground)" }}>
                              {p.collaborateur}
                            </span>{" "}
                            ·{" "}
                          </>
                        ) : null}
                        {p.period}
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        <Pill tone="primary">{p.nbActivities} activités</Pill>
                        <Pill>{p.nbBenefs} bénéf.</Pill>
                        <Pill>{p.nbGroups} grp.</Pill>
                      </div>
                      <p
                        className="text-xs mt-2 font-medium inline-flex items-center gap-1"
                        style={{ color: "var(--primary)" }}
                      >
                        Ouvrir la fiche <Icon name="chevR" size={12} />
                      </p>
                    </button>
                  ))}
                </div>
              )}

              <SectionTitle
                icon="clipboard"
                title="Activités"
                subtitle={`${filteredActivities.length} activité(s)${
                  query ? ` · filtrées par « ${query} »` : ""
                }`}
              />
              {filteredActivities.length === 0 ? (
                <EmptyState icon="clipboard">Aucune activité.</EmptyState>
              ) : (
                <div className="space-y-1.5">
                  {filteredActivities.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => openRoot("activites", a.id)}
                      className="w-full grid md:grid-cols-[90px_1fr_160px_120px] gap-3 items-center p-4 rounded-xl text-left hover:brightness-105 transition-all"
                      style={card}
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
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{a.name}</p>
                        <p className="text-xs mt-1" style={muted}>
                          {a.program}
                          {a.type ? ` · ${a.type}` : ""} · {a.nbGroupements}{" "}
                          grp. · {a.nbBenefs} bén. · {a.nbAttrs} attr.
                        </p>
                        {a.objectif && (
                          <p
                            className="text-xs mt-1 line-clamp-1"
                            style={muted}
                          >
                            {a.objectif}
                          </p>
                        )}
                      </div>
                      <p className="text-xs truncate">{a.place}</p>
                      <p
                        className="text-xs md:text-right inline-flex md:justify-end items-center gap-1"
                        style={muted}
                      >
                        {fmtDate(a.date)} <Icon name="chevR" size={12} />
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {!loading && view === "beneficiaries" && (
            <div className="rounded-xl overflow-hidden" style={card}>
              {benefRows.length === 0 ? (
                <EmptyState icon="users">Aucun bénéficiaire.</EmptyState>
              ) : (
                <>
                  <div
                    className="p-4 flex items-center justify-between border-b"
                    style={{
                      borderColor: "var(--border)",
                      background: "var(--secondary)",
                    }}
                  >
                    <h3 className="text-sm font-semibold">
                      {benefRows.length} bénéficiaires
                    </h3>
                    <span className="text-xs" style={muted}>
                      Trié par groupement
                    </span>
                  </div>
                  <div
                    className="divide-y"
                    style={{ borderColor: "var(--border)" }}
                  >
                    {benefRows.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => openRoot("beneficiaires", r.id)}
                        className="w-full grid grid-cols-[1fr_140px_1.2fr] gap-3 px-5 py-3.5 text-sm text-left hover:bg-[var(--secondary)]/50 transition-colors"
                      >
                        <span>
                          {r.name}
                          <small className="block mt-0.5" style={muted}>
                            {r.group} · {r.code}
                          </small>
                        </span>
                        <span
                          style={{
                            color: "var(--primary)",
                            fontFamily: "var(--font-mono)",
                          }}
                        >
                          {r.cin || "—"}
                        </span>
                        <span style={muted}>{r.place}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {!loading && view === "manage" && (
            <ResourcePanel key={manageTab} def={DEFS[manageTab]} canEdit />
          )}
        </div>
      </main>
    </div>
  )
}

export default function ActivitiesPage() {
  const { user } = useApp()
  if (
    !user ||
    !["admin", "actor", "admin-sys", "admin_sys"].includes(user.role)
  ) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center">
        <p
          className="text-xs uppercase tracking-[0.25em] mb-4"
          style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
        >
          Section A
        </p>
        <h1
          className="text-4xl mb-4"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Espace activités sécurisé
        </h1>
        <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
          Connectez-vous avec le compte administrateur ou acteur.
        </p>
      </div>
    )
  }
  return (
    <EntityStoreProvider enabled={!!user.id}>
      <Content isBackendUser={!!user.id} />
      <EntityModalHost canEdit />
    </EntityStoreProvider>
  )
}
