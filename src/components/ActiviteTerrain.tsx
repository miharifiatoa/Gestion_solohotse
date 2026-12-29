import { useMemo } from "react"
import { rowId, display } from "../config/resources"
import { pick } from "../utils/data"
import type { Row } from "../services/referenceService"
import { useEntityStore } from "../context/EntityStore"
import { levelsOf } from "../utils/zones"
import { computeAvancement } from "../utils/avancement"
import { idOf, parentLocId } from "../utils/relations"
import { muted } from "./mediatheque/ui"
import { Pill, card } from "./adminUi"
import type { EntityKey } from "../config/entities"

type Props = {
  activite: Row
  canEdit: boolean
  onChange: () => void | Promise<void>
  onOpen?: (type: EntityKey, id: number) => void
}

const porteeColors: Record<string, string> = {
  GROUPEMENT: "#f59e0b",
}

export default function ActiviteTerrain({
  activite,
  canEdit,
  onChange,
  onOpen,
}: Props) {
  const store = useEntityStore()
  const { data, rel, find } = store

  const prog = rel.programmeOfActivite(activite)
  const groups = rel.groupementsOfActivite(activite)

  /* Zone tree — correct hierarchy: groupements only at their direct localisation */
  const zoneTree = useMemo(() => {
    /* 1. Map groupement -> its direct localisation only */
    const groupsByLoc = new Map<number, Row[]>()
    groups.forEach((g) => {
      const locId = idOf(g.localisation, "idLocalisation")
      if (!locId) return
      const list = groupsByLoc.get(locId) ?? []
      list.push(g)
      groupsByLoc.set(locId, list)
    })

    /* 2. Collect all localisations in scope (direct + parents) */
    const allLocIds = new Set<number>()
    const locMap = new Map<number, Row>()
    groupsByLoc.forEach((_, locId) => {
      let cur = find("localisations", locId)
      const seen = new Set<number>()
      while (cur) {
        const id = rowId(cur, "idLocalisation")
        if (Number.isNaN(id) || seen.has(id)) break
        seen.add(id)
        allLocIds.add(id)
        locMap.set(id, cur)
        cur = find("localisations", parentLocId(cur))
      }
    })

    /* 3. Find roots (no parent in scope) */
    const roots: number[] = []
    allLocIds.forEach((lid) => {
      const loc = locMap.get(lid)
      if (!loc) return
      const parentId = parentLocId(loc)
      if (!parentId || !allLocIds.has(parentId)) roots.push(lid)
    })

    /* 4. Build recursive tree */
    interface LocNode {
      id: number
      loc: Row
      niveau: string
      niveauOrdre: number
      children: LocNode[]
      groups: Row[]
    }

    const buildNode = (lid: number): LocNode => {
      const loc = locMap.get(lid)!
      const niv = find("niveaux", idOf(loc.niveau, "idNiveau")) ?? loc.niveau
      const niveauOrdre = Number(niv?.ordre ?? 99)

      const childIds = Array.from(allLocIds).filter(
        (id) => parentLocId(locMap.get(id)!) === lid,
      )
      const children = childIds
        .map(buildNode)
        .sort(
          (a, b) =>
            a.niveauOrdre - b.niveauOrdre ||
            display(a.loc).localeCompare(display(b.loc)),
        )

      const directGroups = (groupsByLoc.get(lid) ?? []).sort((a, b) =>
        display(a).localeCompare(display(b)),
      )

      return {
        id: lid,
        loc,
        niveau: String(niv?.nomNiveau ?? "—"),
        niveauOrdre,
        children,
        groups: directGroups,
      }
    }

    return roots
      .map(buildNode)
      .sort(
        (a, b) =>
          a.niveauOrdre - b.niveauOrdre ||
          display(a.loc).localeCompare(display(b.loc)),
      )
  }, [groups, find])

  /* Flatten tree for old-style rendering (but with correct data) */
  const flatZones = useMemo(() => {
    interface FlatZone {
      loc: Row
      niveau: string
      niveauOrdre: number
      groups: Row[]
    }
    const out: FlatZone[] = []
    const walk = (node: {
      loc: Row
      niveau: string
      niveauOrdre: number
      groups: Row[]
      children: {
        loc: Row
        niveau: string
        niveauOrdre: number
        groups: Row[]
        children: unknown[]
      }[]
    }): void => {
      out.push({
        loc: node.loc,
        niveau: node.niveau,
        niveauOrdre: node.niveauOrdre,
        groups: node.groups,
      })
      node.children.forEach((c) =>
        walk(c as unknown as Parameters<typeof walk>[0]),
      )
    }
    zoneTree.forEach((n) =>
      walk(n as unknown as Parameters<typeof walk>[0]),
    )
    return out
  }, [zoneTree])

  const adv = computeAvancement(data, find, activite, rel)

  void canEdit
  void onChange
  void onOpen

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span
          className="text-[10px] uppercase tracking-[0.15em]"
          style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
        >
          {prog ? `${pick(prog, "nomProgramme")} ›` : ""}{" "}
          {pick(activite, "nomActivite")}
        </span>
        <Pill tone="primary">{pick(activite, "typeActivite") ?? "—"}</Pill>
        <span className="text-xs" style={muted}>
          {groups.length} groupement(s)
        </span>
      </div>

      <div className="grid lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-3">
          {/* Zone tree */}
          <div className="p-3 rounded-lg space-y-2" style={card}>
            <p
              className="text-xs font-semibold uppercase tracking-wider"
              style={muted}
            >
              Zone d'intervention
            </p>
            {flatZones.map((z) => {
              const niveau = levelsOf(data.niveaux).find(
                (n) => n.id === rowId(z.loc.niveau, "idNiveau"),
              )
              return (
                <div
                  key={rowId(z.loc, "idLocalisation")}
                  className="pl-4 border-l border-dashed"
                  style={{ borderColor: "var(--border)" }}
                >
                  <p className="text-sm font-medium flex items-center gap-2">
                    {String(pick(z.loc, "nomLocalisation") ?? display(z.loc))}
                    {niveau && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded"
                        style={{ background: "var(--secondary)", ...muted }}
                      >
                        {niveau.name}
                      </span>
                    )}
                  </p>
                  {z.groups.map((g) => (
                    <p
                      key={rowId(g, "idGroupement")}
                      className="text-xs ml-2 flex items-center gap-1"
                      style={muted}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ background: porteeColors.GROUPEMENT }}
                      />
                      {String(pick(g, "nomGroupement") ?? display(g))} (
                      {rel.benefsOfGroupement(rowId(g, "idGroupement")).length}{" "}
                      bénéf.)
                    </p>
                  ))}
                </div>
              )
            })}
          </div>
        </div>

        <div className="space-y-3">
          {/* Avancement summary */}
          <div className="p-3 rounded-lg space-y-2" style={card}>
            <p
              className="text-xs font-semibold uppercase tracking-wider"
              style={muted}
            >
              Avancement
            </p>
            <div className="flex items-end justify-between">
              <span
                className="text-3xl"
                style={{
                  fontFamily: "var(--font-mono)",
                  color:
                    adv.taux >= 80
                      ? "#34d399"
                      : adv.taux >= 40
                        ? "#fbbf24"
                        : "#f87171",
                }}
              >
                {adv.taux}%
              </span>
              <span className="text-xs" style={muted}>
                {adv.filled}/{adv.expected} cellules
              </span>
            </div>
            <div
              className="h-1.5 rounded-full overflow-hidden"
              style={{ background: "var(--secondary)" }}
            >
              <div
                className="h-full"
                style={{
                  width: `${adv.taux}%`,
                  background:
                    adv.taux >= 80
                      ? "#34d399"
                      : adv.taux >= 40
                        ? "#fbbf24"
                        : "#f87171",
                }}
              />
            </div>
            <div className="grid grid-cols-3 gap-1 text-[10px]" style={muted}>
              <div>
                Complets:{" "}
                <span className="font-medium" style={{ color: "#34d399" }}>
                  {adv.benefsComplete}
                </span>
              </div>
              <div>
                Partiels:{" "}
                <span className="font-medium" style={{ color: "#fbbf24" }}>
                  {adv.benefsPartial}
                </span>
              </div>
              <div>
                Vides:{" "}
                <span className="font-medium" style={{ color: "#f87171" }}>
                  {adv.benefsEmpty}
                </span>
              </div>
            </div>
            {adv.firstSaisie && (
              <p className="text-[10px]">Première saisie: {adv.firstSaisie}</p>
            )}
            {adv.lastSaisie && (
              <p className="text-[10px]">Dernière saisie: {adv.lastSaisie}</p>
            )}
            {adv.rythme > 0 && (
              <p className="text-[10px]">
                Rythme: {adv.rythme} cellules/jour
                {adv.estimatedEnd && (
                  <span className="ml-1">
                    · Fin estimée: {adv.estimatedEnd}
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
