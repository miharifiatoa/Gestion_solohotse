import { useMemo } from "react"
import { display, rowId } from "../../config/resources"
import { pick } from "../../utils/data"
import { idOf } from "../../utils/relations"
import { levelsOf } from "../../utils/zones"
import { useEntityStore } from "../../context/EntityStore"
import type { EntityKey } from "../../config/entities"
import type { Row } from "../../services/referenceService"
import { Icon, muted } from "../mediatheque/ui"
import { MetaRow, Section, ParentGroups, type ListItem } from "./EntityUi"

type Props = {
  niveau: Row
  onOpen: (type: EntityKey, id: number) => void
  onAddLocalisation?: () => void
  onAddChild?: () => void
}

/** Fiche niveau : place dans la hiérarchie et localisations groupées par parent. */
export default function NiveauOverview({
  niveau,
  onOpen,
  onAddLocalisation,
  onAddChild,
}: Props) {
  const store = useEntityStore()
  const { data, rel, find } = store
  const id = rowId(niveau, "idNiveau")
  const nom = String(niveau.nomNiveau ?? display(niveau))
  const ordre = Number(niveau.ordre ?? 0)

  const niveaux = useMemo(() => levelsOf(data.niveaux), [data.niveaux])

  const parent = useMemo(() => {
    const pid = idOf(niveau.niveauParent, "idNiveau") || Number(niveau.idNiveauParent)
    return Number.isNaN(pid) ? undefined : find("niveaux", pid)
  }, [niveau, find])

  const children = useMemo(() => rel.childrenNiveau(id), [rel, id])
  const locs = useMemo(() => rel.locsOfNiveau(id), [rel, id])

  const nbGroups = (lid: number) => rel.groupementsOfLoc(lid).length

  /* Localisations regroupées par niveau enfant (parente de chacune) */
  const blocks = useMemo(() => {
    const mk = (l: Row): ListItem => {
      const lid = rowId(l, "idLocalisation")
      const g = nbGroups(lid)
      return {
        key: lid,
        type: "localisations",
        id: lid,
        title: String(pick(l, "nomLocalisation") ?? display(l)),
        badge: `${g} grp.`,
      }
    }

    const roots: ListItem[] = []
    const byParent = new Map<number, ListItem[]>()
    locs.forEach((l) => {
      const p = find(
        "localisations",
        idOf(l.localisationParent, "idLocalisation") || Number(l.idLocalisationParent),
      )
      if (!p) roots.push(mk(l))
      else {
        const pid = rowId(p, "idLocalisation")
        byParent.set(pid, [...(byParent.get(pid) ?? []), mk(l)])
      }
    })

    const sortFr = (items: ListItem[]) =>
      items.sort((a, b) => a.title.localeCompare(b.title, "fr", { sensitivity: "base" }))

    return [
      {
        key: "racines",
        title: `Sans localisation parente`,
        tags: [String(niveau.nomNiveau ?? "")],
        items: sortFr(roots),
      },
      ...Array.from(byParent.entries()).map(([pid, items]) => {
        const parentLoc = find("localisations", pid)
        return {
          key: pid,
          title: parentLoc
            ? String(pick(parentLoc, "nomLocalisation") ?? display(parentLoc))
            : `Localisation #${pid}`,
          link: { type: "localisations" as EntityKey, id: pid },
          tags: parentLoc?.niveau?.nomNiveau
            ? [String(parentLoc.niveau.nomNiveau)]
            : [],
          items: sortFr(items),
        }
      }),
    ].filter((b) => b.items.length > 0)
  }, [locs, find, niveau, rel])

  /* Échelle de la hiérarchie : ancêtres puis descendants, sans ce niveau */
  const scale = useMemo(() => {
    const pid = Number(rowId(parent ?? {}, "idNiveau"))
    const anc: typeof niveaux = []
    const seen = new Set<number>()
    let cur = Number.isNaN(pid) ? undefined : parent
    while (cur) {
      const cid = rowId(cur, "idNiveau")
      if (Number.isNaN(cid) || seen.has(cid)) break
      seen.add(cid)
      const lv = niveaux.find((n) => n.id === cid)
      if (lv) anc.unshift(lv)
      const p = idOf(cur.niveauParent, "idNiveau") || Number(cur.idNiveauParent)
      cur = Number.isNaN(p) ? undefined : find("niveaux", p)
    }
    return [...anc, ...niveaux.filter((n) => n.id !== id && !seen.has(n.id))]
  }, [niveaux, id, parent, find])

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
            <Icon name="clipboard" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-[10px] uppercase tracking-[0.18em] mb-0.5"
              style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
            >
              Niveau hiérarchique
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
              { icon: "report", label: "Ordre", value: ordre || "—" },
              { icon: "folder", label: "Niveaux enfants", value: children.length },
              { icon: "book", label: "Localisations", value: locs.length },
            ]}
          />
        </div>
      </section>

      {/* ═══════ 2. Position dans la hiérarchie ═══════ */}
      <Section title="Position dans la hiérarchie">
        <div className="flex flex-wrap items-center gap-1">
          {scale.map((n) => {
            const nid = rowId(n, "idNiveau")
            const isParent = nid === rowId(parent ?? {}, "idNiveau")
            return (
              <button
                key={nid}
                onClick={() => onOpen("niveaux", nid)}
                className="px-2 py-0.5 rounded-full text-[11px] inline-flex items-baseline gap-1"
                style={{
                  border: "1px solid var(--border)",
                  color: isParent ? "var(--foreground)" : "var(--primary)",
                  background: isParent ? "var(--secondary)" : undefined,
                }}
              >
                <span className="text-[9px] uppercase tracking-wider" style={muted}>
                  ordre {n.ordre}
                </span>
                {n.name}
              </button>
            )
          })}
          <span className="px-2 py-0.5 rounded-full text-[11px]" style={{ background: "var(--primary)", color: "var(--primary-foreground)" }}>
            {nom}
          </span>
        </div>
      </Section>

      {/* ═══════ 3. Localisations regroupées par entité parente ═══════ */}
      <Section
        title="Localisations"
        count={locs.length}
        action={
          onAddLocalisation && (
            <button
              onClick={onAddLocalisation}
              className="px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
              style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
            >
              <Icon name="plus" size={12} /> Localisation
            </button>
          )
        }
      >
        <ParentGroups
          groups={blocks}
          onOpen={onOpen}
          empty="Aucune localisation à ce niveau."
        />
      </Section>

      {/* ═══════ 4. Niveaux enfants ═══════ */}
      <Section
        title="Niveaux enfants"
        count={children.length}
        action={
          onAddChild && (
            <button
              onClick={onAddChild}
              className="px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
              style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
            >
              <Icon name="plus" size={12} /> Niveau enfant
            </button>
          )
        }
      >
        {children.length === 0 ? (
          !onAddChild && (
            <p className="text-sm px-1" style={muted}>
              Aucun niveau enfant.
            </p>
          )
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {children.map((c) => {
              const cid = rowId(c, "idNiveau")
              const nb = rel.locsOfNiveau(cid).length
              return (
                <button
                  key={cid}
                  onClick={() => onOpen("niveaux", cid)}
                  className="px-2.5 py-1 rounded-full text-[11px] inline-flex items-center gap-1.5"
                  style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
                >
                  {String(c.nomNiveau ?? display(c))}
                  <span className="text-[10px]" style={muted}>
                    {nb} loc.
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </Section>
    </div>
  )
}
