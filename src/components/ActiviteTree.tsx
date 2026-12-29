import { useMemo, useState } from "react"
import { useEntityStore } from "../context/EntityStore"
import { display, listOf, rowId } from "../config/resources"
import { idOf, parentLocId } from "../utils/relations"
import { pick } from "../utils/data"
import { Icon, ghostBtn, muted } from "./mediatheque/ui"
import { Pill, card } from "./adminUi"
import type { Row } from "../services/referenceService"
import type { EntityKey } from "../config/entities"

interface Props {
  activite: Row
  canEdit: boolean
  onOpen: (type: EntityKey, id: number) => void
}

interface GroupementItem {
  id: number
  row: Row
  nbBenefs: number
}

interface LocalisationNode {
  id: number
  row: Row
  niveau: string
  niveauOrdre: number
  children: LocalisationNode[]
  groupements: GroupementItem[]
}

export default function ActiviteTree({ activite, canEdit, onOpen }: Props) {
  const store = useEntityStore()
  const { data, rel } = store

  /* IDs des groupements de l'activité */
  const activiteGroupIds = useMemo(
    () =>
      new Set(
        listOf(activite, "groupements").map((g) => rowId(g, "idGroupement")),
      ),
    [activite],
  )

  /* Groupements de l'activité (avec nb bénéficiaires) */
  const groupements = useMemo<GroupementItem[]>(() => {
    return data.groupements
      .filter((g) => activiteGroupIds.has(rowId(g, "idGroupement")))
      .map((g) => ({
        id: rowId(g, "idGroupement"),
        row: g,
        nbBenefs: rel.benefsOfGroupement(rowId(g, "idGroupement")).length,
      }))
  }, [data.groupements, activiteGroupIds, rel])

  /* Construire l'arbre Localisation → Sous-localisations → Groupements */
  const tree = useMemo<LocalisationNode[]>(() => {
    /* 1. Trouver les localisations "racines" des groupements de l'activité */
    const locOfGroup = new Map<number, number>() // groupId → locId
    groupements.forEach((g) => {
      const lid = idOf(g.row.localisation, "idLocalisation")
      if (!Number.isNaN(lid)) locOfGroup.set(g.id, lid)
    })

    /* 2. Construire la carte complète des localisations concernées (racines + parents) */
    const locMap = new Map<number, Row>()
    const allLocIds = new Set<number>()
    locOfGroup.forEach((lid) => {
      allLocIds.add(lid)
      // remonter la chaîne des parents
      let cur = store.find("localisations", lid)
      const seen = new Set<number>()
      while (cur) {
        const id = rowId(cur, "idLocalisation")
        if (Number.isNaN(id) || seen.has(id)) break
        seen.add(id)
        allLocIds.add(id)
        locMap.set(id, cur)
        cur = store.find("localisations", parentLocId(cur))
      }
    })

    /* 3. Trouver les racines (localisations sans parent DANS le périmètre) */
    const roots: number[] = []
    allLocIds.forEach((lid) => {
      const loc = locMap.get(lid)
      if (!loc) return
      const parentId = parentLocId(loc)
      if (!parentId || !allLocIds.has(parentId)) roots.push(lid)
    })

    /* 4. Construire récursivement l'arbre */
    const buildNode = (lid: number, depth: number = 0): LocalisationNode => {
      const loc = locMap.get(lid)!
      const niv =
        store.find("niveaux", idOf(loc.niveau, "idNiveau")) ?? loc.niveau
      const niveauOrdre = Number(niv?.ordre ?? 99)

      /* Sous-localisations */
      const childIds = Array.from(allLocIds).filter((id) => {
        const child = locMap.get(id)
        return child && parentLocId(child) === lid
      })
      const children = childIds
        .map((id) => buildNode(id, depth + 1))
        .sort(
          (a, b) =>
            a.niveauOrdre - b.niveauOrdre ||
            display(a.row).localeCompare(display(b.row)),
        )

      /* Groupements directement rattachés à CETTE localisation — uniquement si pas de sous-localisations */
      const childLocs = data.localisations.filter((l) => parentLocId(l) === lid)
      const groups =
        childLocs.length > 0
          ? []
          : groupements.filter((g) => locOfGroup.get(g.id) === lid)

      return {
        id: lid,
        row: loc,
        niveau: String(niv?.nomNiveau ?? "—"),
        niveauOrdre,
        children,
        groupements: groups.sort((a, b) =>
          display(a.row).localeCompare(display(b.row)),
        ),
      }
    }

    return roots
      .map((lid) => buildNode(lid))
      .sort(
        (a, b) =>
          a.niveauOrdre - b.niveauOrdre ||
          display(a.row).localeCompare(display(b.row)),
      )
  }, [groupements, store])

  /* Compteurs totaux */
  const totals = useMemo(() => {
    let totalGrp = 0,
      totalBenefs = 0
    const walk = (nodes: LocalisationNode[]) => {
      nodes.forEach((n) => {
        totalGrp += n.groupements.length
        n.groupements.forEach((g) => (totalBenefs += g.nbBenefs))
        walk(n.children)
      })
    }
    walk(tree)
    return { totalGrp, totalBenefs }
  }, [tree])

  if (groupements.length === 0) {
    return (
      <p className="text-sm" style={muted}>
        Aucun groupement dans cette activité. Modifiez l'activité pour en
        ajouter.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      {/* En-tête résumé */}
      <div className="flex flex-wrap items-center gap-2 text-xs" style={muted}>
        <Pill tone="primary">{groupements.length} groupement(s)</Pill>
        <Pill>{totals.totalBenefs} bénéficiaire(s)</Pill>
        <span>·</span>
        <span>{tree.length} zone(s) racine</span>
      </div>

      {/* Arbre */}
      <div className="space-y-2">
        {tree.map((node) => (
          <LocNode key={node.id} node={node} depth={0} onOpen={onOpen} />
        ))}
      </div>
    </div>
  )
}

/* ─── Un nœud de localisation ─── */
function LocNode({
  node,
  depth,
  onOpen,
}: {
  node: LocalisationNode
  depth: number
  onOpen: (type: EntityKey, id: number) => void
}) {
  const [open, setOpen] = useState(depth < 2)
  const hasContent = node.children.length > 0 || node.groupements.length > 0
  const nbBenefsTotal =
    node.groupements.reduce((s, g) => s + g.nbBenefs, 0) +
    node.children.reduce((s, c) => s + countBenefs(c), 0)

  return (
    <div
      className="rounded-lg overflow-hidden"
      style={{ ...card, marginLeft: depth * 14 }}
    >
      {/* En-tête localisation */}
      <div
        className="flex items-center gap-2 px-3 py-2"
        style={{ background: "var(--secondary)" }}
      >
        {hasContent ? (
          <button
            onClick={() => setOpen((o) => !o)}
            className="w-6 h-6 rounded flex items-center justify-center flex-shrink-0"
            style={ghostBtn}
            aria-label={open ? "Replier" : "Déplier"}
          >
            <Icon name={open ? "chevL" : "chevR"} size={12} />
          </button>
        ) : (
          <span className="w-6" />
        )}

        <button
          onClick={() => onOpen("localisations", node.id)}
          className="flex-1 min-w-0 text-left hover:underline"
        >
          <span className="block text-sm font-semibold truncate">
            {String(pick(node.row, "nomLocalisation") ?? display(node.row))}
          </span>
          <span
            className="block text-[10px] uppercase tracking-wider"
            style={muted}
          >
            {node.niveau}
          </span>
        </button>

        <Pill>{node.children.length} sous-zone(s)</Pill>
        <Pill tone="primary">{node.groupements.length} grp.</Pill>
        <Pill>{nbBenefsTotal} bén.</Pill>
      </div>

      {/* Contenu */}
      {open && (
        <div
          className="p-2 space-y-1.5"
          style={{ background: "var(--background)" }}
        >
          {/* 1️⃣ Sous-localisations D'ABORD */}
          {node.children.length > 0 && (
            <div className="space-y-1.5">
              {node.children.map((child) => (
                <LocNode
                  key={child.id}
                  node={child}
                  depth={depth + 1}
                  onOpen={onOpen}
                />
              ))}
            </div>
          )}

          {/* 2️⃣ Groupements ENSUITE (rattachés directement à cette localisation) — uniquement si pas de sous-localisations */}
          {node.children.length === 0 && node.groupements.length > 0 && (
            <div className="space-y-1">
              {node.groupements.map((g) => (
                <GroupementRow key={g.id} g={g} onOpen={onOpen} />
              ))}
            </div>
          )}

          {/* Cas vide */}
          {!hasContent && (
            <p className="text-xs italic px-2 py-1" style={muted}>
              Aucune sous-zone ni groupement.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/* ─── Un groupement ─── */
function GroupementRow({
  g,
  onOpen,
}: {
  g: GroupementItem
  onOpen: (type: EntityKey, id: number) => void
}) {
  return (
    <button
      onClick={() => onOpen("groupements", g.id)}
      className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-left hover:brightness-110 transition-all"
      style={card}
    >
      <span
        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
        style={{ background: "var(--primary)" }}
      />
      <span className="flex-1 min-w-0">
        <span className="block text-xs font-medium truncate">
          {String(pick(g.row, "nomGroupement") ?? display(g.row))}
        </span>
      </span>
      <Pill tone={g.nbBenefs > 0 ? "primary" : "muted"}>{g.nbBenefs} bén.</Pill>
    </button>
  )
}

/* ─── Compter les bénéficiaires d'un nœud récursivement ─── */
function countBenefs(node: LocalisationNode): number {
  return (
    node.groupements.reduce((s, g) => s + g.nbBenefs, 0) +
    node.children.reduce((s, c) => s + countBenefs(c), 0)
  )
}
