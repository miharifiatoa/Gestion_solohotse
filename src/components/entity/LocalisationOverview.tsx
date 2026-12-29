import { useMemo } from "react"
import { display, rowId } from "../../config/resources"
import { pick } from "../../utils/data"
import { idOf, parentLocId } from "../../utils/relations"
import { levelsOf } from "../../utils/zones"
import { useEntityStore } from "../../context/EntityStore"
import type { EntityKey } from "../../config/entities"
import type { Row } from "../../services/referenceService"
import { Icon, muted } from "../mediatheque/ui"
import { MetaRow, Section, ParentGroups, type ListItem } from "./EntityUi"
import { ActeursDeLaCibleSection } from "../acteurs/ActeursDeLaCibleSection"

type Props = {
  localisation: Row
  onOpen: (type: EntityKey, id: number) => void
  onAddGroupement?: () => void
  onAddChild?: () => void
}

/** Fiche localisation : identité, hiérarchie, groupements regroupés par sous-zone. */
export default function LocalisationOverview({
  localisation,
  onOpen,
  onAddGroupement,
  onAddChild,
}: Props) {
  const store = useEntityStore()
  const { data, rel, find } = store
  const id = rowId(localisation, "idLocalisation")
  const nom = String(pick(localisation, "nomLocalisation") ?? display(localisation))

  const niv = find("niveaux", idOf(localisation.niveau, "idNiveau")) ?? localisation.niveau
  const niveaux = useMemo(() => levelsOf(data.niveaux), [data.niveaux])

  const chain = useMemo(() => {
    const out: { loc: Row; level: string; label: string }[] = []
    const seen = new Set<number>()
    let cur: Row | undefined = localisation
    while (cur) {
      const lid = rowId(cur, "idLocalisation")
      if (Number.isNaN(lid) || seen.has(lid)) break
      seen.add(lid)
      const n = find("niveaux", idOf(cur.niveau, "idNiveau")) ?? cur.niveau
      out.unshift({
        loc: cur,
        level: String(n?.nomNiveau ?? "Zone"),
        label: String(pick(cur, "nomLocalisation") ?? display(cur)),
      })
      const p = parentLocId(cur)
      cur = Number.isNaN(p) ? undefined : find("localisations", p)
    }
    return out
  }, [localisation, find])

  const children = useMemo(() => rel.childrenLoc(id), [rel, id])
  const groups = useMemo(() => rel.groupementsOfLoc(id), [rel, id])
  const childLevel = niv ? rel.childrenNiveau(rowId(niv, "idNiveau"))[0] : undefined

  /* Total de groupements dans tout le sous-arbre (pour le résumé) */
  const allGroups = useMemo(() => {
    const out: Row[] = [...groups]
    const seen = new Set<number>([id])
    const walk = (lid: number) => {
      rel.childrenLoc(lid).forEach((c) => {
        const cid = rowId(c, "idLocalisation")
        if (seen.has(cid)) return
        seen.add(cid)
        out.push(...rel.groupementsOfLoc(cid))
        walk(cid)
      })
    }
    walk(id)
    return out
  }, [groups, rel, id])

  const nbBenefs = (gid: number) => rel.benefsOfGroupement(gid).length

  /* Groupements directs + ceux des sous-localisations, regroupés par parent */
  const blocks = useMemo(() => {
    const mk = (g: Row): ListItem => ({
      key: rowId(g, "idGroupement"),
      type: "groupements" as EntityKey,
      id: rowId(g, "idGroupement"),
      title: String(pick(g, "nomGroupement") ?? display(g)),
      badge: `${nbBenefs(rowId(g, "idGroupement"))} bén.`,
    })

    const gl = (l: Row) => {
      const items: ListItem[] = rel
        .groupementsOfLoc(rowId(l, "idLocalisation"))
        .map(mk)
      return items.sort((a, b) => a.title.localeCompare(b.title, "fr"))
    }

    /* Regroupement par niveau enfant, puis par localisation */
    const byLevel = new Map<string, { level: Row; locs: Row[] }>()
    children.forEach((c) => {
      const nid = idOf(c.niveau, "idNiveau")
      const level: Row =
        find("niveaux", nid) ?? (c.niveau as Row | undefined) ?? { nomNiveau: "Zone" }
      const key = `${nid}`
      const e = byLevel.get(key) ?? { level, locs: [] }
      e.locs.push(c)
      byLevel.set(key, e)
    })

    const order = (n: Row) =>
      niveaux.find((x) => x.id === rowId(n, "idNiveau"))?.ordre ?? 99

    const direct: ListItem[] = gl(localisation)
    const rest = Array.from(byLevel.values())
      .sort((a, b) => order(a.level) - order(b.level))
      .flatMap(({ level, locs }) =>
        locs
          .sort((a, b) =>
            display(a).localeCompare(display(b), "fr", { sensitivity: "base" }),
          )
          .map((l) => ({
            key: rowId(l, "idLocalisation"),
            title: String(pick(l, "nomLocalisation") ?? display(l)),
            link: {
              type: "localisations" as EntityKey,
              id: rowId(l, "idLocalisation"),
            },
            tags: [String(level?.nomNiveau ?? "Zone")],
            items: gl(l),
          })),
      )
      .filter((b) => b.items.length > 0)

    /* Le bloc « direct » n'apparaît que s'il contient des groupements :
       sinon l'en-tête de section suffit (pas de compteur orphelin). */
    return direct.length > 0
      ? [
          {
            key: "direct",
            title: "Groupements de cette localisation",
            tags: [String(niv?.nomNiveau ?? "Zone")],
            items: direct,
          },
          ...rest,
        ]
      : rest
  }, [children, groups, localisation, niveaux, rel, find, niv])

  return (
    <div className="space-y-5">
      {/* ═══════ 1. Identité ═══════ */}
      <section
        className="rounded-xl p-4"
        style={{
          background:
            "linear-gradient(135deg, rgba(232,201,126,0.12), rgba(232,201,126,0.02))",
          border: "1px solid rgba(232,201,126,0.3)",
        }}
      >
        <div className="flex items-start gap-3 flex-wrap">
          <div
            className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ background: "var(--secondary)", color: "var(--primary)" }}
          >
            <Icon name="book" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-[10px] uppercase tracking-[0.18em] mb-0.5"
              style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
            >
              {String(niv?.nomNiveau ?? "Localisation")}
            </p>
            <h3
              className="text-lg leading-tight truncate"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {nom}
            </h3>
          </div>
        </div>

        <div className="mt-3 pt-3" style={{ borderTop: "1px solid rgba(232,201,126,0.22)" }}>
          <MetaRow
            items={[
              { icon: "folder", label: "Sous-localisations", value: children.length },
              { icon: "file", label: "Groupements directs", value: groups.length },
              ...(allGroups.length !== groups.length
                ? [
                    {
                      icon: "report" as const,
                      label: "Groupements (sous-arbre)",
                      value: allGroups.length,
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </section>

      {/* ═══════ 2. Hiérarchie : ancêtres ═══════ */}
      {chain.length > 1 && (
        <Section title="Hiérarchie">
          <div className="flex flex-wrap items-center gap-1">
            {chain.map((c, i) => {
              const last = i === chain.length - 1
              return (
                <span key={rowId(c.loc, "idLocalisation")} className="inline-flex items-center gap-1">
                  {i > 0 && <span style={muted}>›</span>}
                  <button
                    disabled={last}
                    onClick={() => onOpen("localisations", rowId(c.loc, "idLocalisation"))}
                    className="px-2 py-0.5 rounded-full text-[11px] inline-flex items-baseline gap-1"
                    style={{
                      border: "1px solid var(--border)",
                      color: last ? "var(--foreground)" : "var(--primary)",
                      background: last ? "var(--secondary)" : undefined,
                    }}
                  >
                    <span className="text-[9px] uppercase tracking-wider" style={muted}>
                      {c.level}
                    </span>
                    {c.label}
                  </button>
                </span>
              )
            })}
          </div>
        </Section>
      )}

      {/* ═══════ 3. Groupements regroupés par entité parente ═══════ */}
      <Section
        title="Groupements"
        count={allGroups.length}
        action={
          <div className="flex gap-1">
            {onAddChild && (
              <button
                onClick={onAddChild}
                className="px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
                style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
              >
                <Icon name="plus" size={12} /> Sous-zone
              </button>
            )}
            {onAddGroupement && (
              <button
                onClick={onAddGroupement}
                className="px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
                style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
              >
                <Icon name="plus" size={12} /> Groupement
              </button>
            )}
          </div>
        }
      >
        <ParentGroups
          groups={blocks}
          onOpen={onOpen}
          empty="Aucun groupement dans cette localisation."
        />
      </Section>

      {/* ═══════ 3bis. Acteurs intervenant sur cette zone ═══════ */}
      <Section title="Acteurs intervenant sur cette zone">
        <ActeursDeLaCibleSection type="LOCALISATION" idCible={id} compact />
      </Section>

      {/* ═══════ 4. Sous-localisations sans groupement ═══════ */}
      {children.length > 0 && (
        <Section title="Sous-localisations" count={children.length}>
          <div className="flex flex-wrap gap-1.5">
            {children.map((c) => {
              const cid = rowId(c, "idLocalisation")
              const nb = rel.groupementsOfLoc(cid).length
              return (
                <button
                  key={cid}
                  onClick={() => onOpen("localisations", cid)}
                  className="px-2.5 py-1 rounded-full text-[11px] inline-flex items-center gap-1.5"
                  style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
                >
                  {String(pick(c, "nomLocalisation") ?? display(c))}
                  <span className="text-[10px]" style={muted}>
                    {nb}
                  </span>
                </button>
              )
            })}
          </div>
          {!childLevel && (
            <p className="text-[11px] px-1" style={muted}>
              Ce niveau n'a pas de niveau inférieur.
            </p>
          )}
        </Section>
      )}
    </div>
  )
}
