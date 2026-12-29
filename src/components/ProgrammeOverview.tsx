import { useMemo } from "react"
import { rowId, display } from "../config/resources"
import { pick, fmtDate } from "../utils/data"
import { idOf, parentLocId, type Finder } from "../utils/relations"
import { levelsOf } from "../utils/zones"
import { computeAvancement } from "../utils/avancement"
import { useEntityStore } from "../context/EntityStore"
import { Icon, muted } from "./mediatheque/ui"
import { card } from "./adminUi"
import { ActeursDeLaCibleSection } from "./acteurs/ActeursDeLaCibleSection"
import type { EntityKey } from "../config/entities"
import type { Row } from "../services/referenceService"

type Props = {
  programme: Row
  onOpen: (type: EntityKey, id: number) => void
  onAddActivite?: () => void
}

export interface ZoneNode {
  loc: Row
  niveau: string
  ordre: number
  groups: Row[]
  children: ZoneNode[]
}

/**
 * Arbre des zones d'intervention : chaque localisation du plus haut niveau
 * jusqu'aux groupements rattachés, sans niveau intermédiaire vide.
 */
export function buildZoneTree(
  groups: Row[],
  find: Finder,
  niveaux: ReturnType<typeof levelsOf>,
): ZoneNode[] {
  /* 1. groupements par localisation directe */
  const groupsByLoc = new Map<number, Row[]>()
  groups.forEach((g) => {
    const locId = idOf(g.localisation, "idLocalisation")
    if (Number.isNaN(locId)) return
    groupsByLoc.set(locId, [...(groupsByLoc.get(locId) ?? []), g])
  })

  /* 2. toutes les localisations en scope (directes + tous leurs ancêtres) */
  const locMap = new Map<number, Row>()
  groupsByLoc.forEach((_, locId) => {
    let cur = find("localisations", locId)
    const seen = new Set<number>()
    while (cur) {
      const id = rowId(cur, "idLocalisation")
      if (Number.isNaN(id) || seen.has(id)) break
      seen.add(id)
      locMap.set(id, cur)
      const p = parentLocId(cur)
      cur = Number.isNaN(p) ? undefined : find("localisations", p)
    }
  })

  /* 3. racines = localisations sans parent dans le scope */
  const roots: number[] = []
  locMap.forEach((loc, id) => {
    const p = parentLocId(loc)
    if (Number.isNaN(p) || !locMap.has(p)) roots.push(id)
  })

  const niveauOf = (loc: Row) => {
    const nid = idOf(loc.niveau, "idNiveau")
    const niv = Number.isNaN(nid)
      ? undefined
      : niveaux.find((n) => n.id === nid)
    return {
      name: String(
        niv?.name ?? (loc.niveau ? display(loc.niveau) : "Localisation"),
      ),
      ordre: niv?.ordre ?? 99,
    }
  }

  const build = (id: number): ZoneNode => {
    const loc = locMap.get(id)!
    const { name, ordre } = niveauOf(loc)
    const children = Array.from(locMap.keys())
      .filter((cid) => parentLocId(locMap.get(cid)!) === id)
      .map(build)
      .sort(
        (a, b) =>
          a.ordre - b.ordre ||
          display(a.loc).localeCompare(display(b.loc), "fr"),
      )
    return {
      loc,
      niveau: name,
      ordre,
      groups: (groupsByLoc.get(id) ?? []).sort((a, b) =>
        display(a).localeCompare(display(b), "fr"),
      ),
      children,
    }
  }

  return roots
    .map(build)
    .sort(
      (a, b) =>
        a.ordre - b.ordre || display(a.loc).localeCompare(display(b.loc), "fr"),
    )
}

const toneFor = (taux: number) =>
  taux >= 80 ? "#34d399" : taux >= 40 ? "#fbbf24" : "#f87171"

function ZoneTreeView({
  nodes,
  depth,
  onOpen,
  nbOf,
}: {
  nodes: ZoneNode[]
  depth: number
  onOpen: (type: EntityKey, id: number) => void
  nbOf: (gid: number) => number
}) {
  return (
    <div
      className={
        depth === 0 ? "space-y-2" : "space-y-1.5 pl-4 mt-1"
      }
      style={
        depth === 0
          ? undefined
          : { borderLeft: "1px dashed var(--border)", marginLeft: 6 }
      }
    >
      {nodes.map((n) => (
        <div key={rowId(n.loc, "idLocalisation")}>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-medium">
              {String(pick(n.loc, "nomLocalisation") ?? display(n.loc))}
            </span>
            <span
              className="text-[9px] uppercase tracking-wider"
              style={{ color: "var(--primary)" }}
            >
              {n.niveau}
            </span>
            {n.groups.length > 0 && (
              <span className="text-[10px]" style={muted}>
                {n.groups.length} grp.
              </span>
            )}
          </div>

          {n.groups.map((g) => {
            const gid = rowId(g, "idGroupement")
            return (
              <button
                key={gid}
                onClick={() => onOpen("groupements", gid)}
                className="w-full text-left text-xs ml-3 mt-0.5 px-2 py-1 rounded inline-flex items-center gap-1.5 hover:brightness-110 max-w-full"
                style={{ background: "var(--secondary)" }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                  style={{ background: "var(--primary)" }}
                />
                <span className="truncate">
                  {String(pick(g, "nomGroupement") ?? display(g))}
                </span>
                <span style={{ color: "var(--muted-foreground)" }}>
                  ({nbOf(gid)} bénéf.)
                </span>
              </button>
            )
          })}

          {n.children.length > 0 && (
            <ZoneTreeView
              nodes={n.children}
              depth={depth + 1}
              onOpen={onOpen}
              nbOf={nbOf}
            />
          )}
        </div>
      ))}
    </div>
  )
}

/** Fiche programme : identité, activités cliquables et groupements en arbre de zones. */
export default function ProgrammeOverview({
  programme,
  onOpen,
  onAddActivite,
}: Props) {
  const store = useEntityStore()
  const { data, rel, find } = store

  const idProgramme = rowId(programme, "idProgramme")
  const nom = String(pick(programme, "nomProgramme") ?? display(programme))
  const description = pick(programme, "description") as string | undefined
  const collaborateur = pick(programme, "collaborateur")
  const debut = pick(programme, "dateDebut")
  const duree = pick(programme, "duree")
  const objectif = pick(programme, "objectifProgramme")

  const activites = useMemo(
    () => rel.activitesOfProgramme(idProgramme),
    [rel, idProgramme],
  )

  const perAct = useMemo(
    () =>
      activites.map((a) => {
        const r = computeAvancement(data, find, a, rel)
        return {
          id: rowId(a, "idActivite"),
          nom: String(pick(a, "nomActivite") ?? display(a)),
          type: pick(a, "typeActivite"),
          taux: r.taux,
          filled: r.filled,
          expected: r.expected,
          benefs: r.benefDetails.length,
        }
      }),
    [activites, data, find, rel],
  )

  const groups = useMemo(
    () => rel.groupementsOfProgramme(idProgramme),
    [rel, idProgramme],
  )

  const zones = useMemo(
    () => buildZoneTree(groups, find, levelsOf(data.niveaux)),
    [groups, find, data.niveaux],
  )

  const nbBenefs = rel.benefsOfProgramme(idProgramme).length
  const nbOf = (gid: number) => rel.benefsOfGroupement(gid).length

  return (
    <div className="space-y-5">
      {/* ═══════ 1. Identité du programme ═══════ */}
      <section
        className="relative overflow-hidden rounded-xl p-5"
        style={{
          background:
            "linear-gradient(135deg, rgba(232,201,126,0.14), rgba(232,201,126,0.02))",
          border: "1px solid rgba(232,201,126,0.35)",
        }}
      >
        <div className="flex items-start gap-3 flex-wrap">
          <div className="min-w-0 flex-1">
            <p
              className="text-[10px] uppercase tracking-[0.2em] mb-1.5"
              style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
            >
              Programme · #{idProgramme}
            </p>
            <h1
              className="text-2xl sm:text-3xl leading-tight"
              style={{
                fontFamily: "var(--font-serif)",
                color: "var(--foreground)",
              }}
            >
              {nom}
            </h1>
            {objectif && (
              <p className="text-sm mt-2 max-w-3xl" style={muted}>
                {String(objectif)}
              </p>
            )}
          </div>
        </div>

        {/* Métadonnées */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4">
          {collaborateur && (
            <span className="inline-flex items-center gap-1.5 text-xs">
              <Icon name="book" size={13} />
              <span style={muted}>Collaborateur</span>
              <strong>{String(collaborateur)}</strong>
            </span>
          )}
          {debut && (
            <span className="inline-flex items-center gap-1.5 text-xs">
              <Icon name="report" size={13} />
              <span style={muted}>Début</span>
              <strong>{fmtDate(debut)}</strong>
            </span>
          )}
          {duree && (
            <span className="inline-flex items-center gap-1.5 text-xs">
              <Icon name="clipboard" size={13} />
              <span style={muted}>Durée</span>
              <strong>{String(duree)}</strong>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-xs">
            <Icon name="file" size={13} />
            <span style={muted}>Activités</span>
            <strong>{activites.length}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs">
            <Icon name="folder" size={13} />
            <span style={muted}>Groupements</span>
            <strong>{groups.length}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs">
            <Icon name="cart" size={13} />
            <span style={muted}>Bénéficiaires</span>
            <strong>{nbBenefs}</strong>
          </span>
        </div>

        {description && (
          <div
            className="mt-4 pt-3 text-sm whitespace-pre-line"
            style={{
              borderTop: "1px solid rgba(232,201,126,0.25)",
              color: "var(--foreground)",
            }}
          >
            {description}
          </div>
        )}
      </section>

      {/* ═══════ 2. Activités du programme (cliquables) ═══════ */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p
            className="text-xs font-semibold uppercase tracking-wider"
            style={muted}
          >
            Activités ({activites.length})
          </p>
          {onAddActivite && (
            <button
              onClick={onAddActivite}
              className="px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
              style={{
                border: "1px solid var(--border)",
                color: "var(--primary)",
              }}
            >
              <Icon name="plus" size={12} /> Activité
            </button>
          )}
        </div>

        {activites.length === 0 ? (
          <p className="text-sm" style={muted}>
            Aucune activité dans ce programme.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {perAct.map((a) => {
              const t = toneFor(a.taux)
              return (
                <button
                  key={a.id}
                  onClick={() => onOpen("activites", a.id)}
                  className="text-left p-3 rounded-lg transition-all hover:brightness-110"
                  style={card}
                >
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-tight truncate">
                        {a.nom}
                      </p>
                      <p className="text-[11px] mt-0.5" style={muted}>
                        {[
                          a.type,
                          `${a.benefs} bénéf.`,
                          `${a.filled}/${a.expected} cellules`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <Icon name="chevR" size={13} />
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <div
                      className="flex-1 h-1.5 rounded-full overflow-hidden"
                      style={{ background: "var(--secondary)" }}
                    >
                      <div
                        className="h-full"
                        style={{ width: `${a.taux}%`, background: t }}
                      />
                    </div>
                    <span
                      className="text-[10px]"
                      style={{ fontFamily: "var(--font-mono)", color: t }}
                    >
                      {a.taux}%
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* ═══════ 3bis. Acteurs qui interviennent sur ce programme ═══════ */}
      <section className="space-y-2">
        <p
          className="text-xs font-semibold uppercase tracking-wider"
          style={muted}
        >
          Acteurs intervenant sur ce programme
        </p>
        <ActeursDeLaCibleSection type="PROGRAMME" idCible={idProgramme} />
      </section>

      {/* ═══════ 4. Groupements participants — arbre des zones ═══════ */}
      <section className="space-y-2">
        <p
          className="text-xs font-semibold uppercase tracking-wider"
          style={muted}
        >
          Groupements participants ({groups.length})
        </p>

        {zones.length === 0 ? (
          <p className="text-sm" style={muted}>
            Aucun groupement : ils sont rattachés via les activités.
          </p>
        ) : (
          <div className="p-3 rounded-lg" style={card}>
            <p
              className="text-[10px] uppercase tracking-wider font-semibold mb-2"
              style={muted}
            >
              Zone d'intervention
            </p>
            <ZoneTreeView nodes={zones} depth={0} onOpen={onOpen} nbOf={nbOf} />
          </div>
        )}
      </section>
    </div>
  )
}
