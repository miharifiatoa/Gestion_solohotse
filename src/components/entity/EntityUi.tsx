import { useMemo, useState, type ReactNode } from "react"
import type { EntityKey } from "../../config/entities"
import { Icon, ghostBtn, muted, primaryBtn } from "../mediatheque/ui"
import type { IconName } from "../mediatheque/config"
import { card, SearchInput } from "../adminUi"

/* ═══════════════════════════════════════════════════════════════════
   Briques d'affichage partagées par les fiches d'entité
   — en-tête uniforme (métadonnées, aucune répétition du titre)
   — listes groupées par entité parente
   ═══════════════════════════════════════════════════════════════════ */

/** Métadonnée d'en-tête : libellé discret + valeur forte + icône. */
export interface MetaItem {
  icon?: IconName
  label: string
  value: ReactNode
}

/** Rangée de métadonnées, même rythme sur toutes les fiches. */
export function MetaRow({ items }: { items: MetaItem[] }) {
  if (!items.length) return null
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {items.map((m) => (
        <span
          key={m.label}
          className="inline-flex items-center gap-1.5 text-xs min-w-0"
        >
          {m.icon && <Icon name={m.icon} size={13} />}
          <span style={muted}>{m.label}</span>
          <strong className="truncate">{m.value}</strong>
        </span>
      ))}
    </div>
  )
}

/** Section titrée : même en-tête, même espacement pour toutes les listes. */
export function Section({
  title,
  count,
  action,
  children,
}: {
  title: string
  count?: number
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider" style={muted}>
          {title}
          {count != null && ` (${count})`}
        </p>
        {action}
      </div>
      {children}
    </section>
  )
}

/* ─────────────── Liste uniforme ─────────────── */

export interface ListItem {
  key: string | number
  id: number
  type: EntityKey
  title: string
  subtitle?: string
  badge?: string
  /** ligne de contexte (parent, statut…) affichée à droite du badge */
  hint?: string
}

export function ItemList({
  items,
  onOpen,
  empty,
  onAdd,
  addLabel,
  extra,
  limit = 40,
}: {
  items: ListItem[]
  onOpen: (type: EntityKey, id: number) => void
  empty: string
  onAdd?: () => void
  addLabel?: string
  extra?: ReactNode
  limit?: number
}) {
  const [q, setQ] = useState("")
  const [shown, setShown] = useState(limit)
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return items
    return items.filter((i) =>
      `${i.title} ${i.subtitle ?? ""} ${i.hint ?? ""}`
        .toLowerCase()
        .includes(needle),
    )
  }, [items, q])

  return (
    <div className="space-y-2">
      {(items.length > 8 || extra || onAdd) && (
        <div className="flex flex-wrap items-center gap-2">
          {items.length > 8 && (
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder="Filtrer…"
              className="w-56"
            />
          )}
          <span className="text-[11px]" style={muted}>
            {filtered.length} élément(s)
          </span>
          <div className="flex-1" />
          {extra}
          {onAdd && (
            <button
              onClick={onAdd}
              className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5 hover:brightness-110"
              style={primaryBtn}
            >
              <Icon name="plus" size={13} /> {addLabel ?? "Ajouter"}
            </button>
          )}
        </div>
      )}
      {filtered.length === 0 ? (
        <p className="text-sm px-1" style={muted}>
          {empty}
        </p>
      ) : (
        <div className="space-y-1.5">
          {filtered.slice(0, shown).map((i) => (
            <button
              key={`${i.type}-${i.key}`}
              onClick={() => onOpen(i.type, i.id)}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left hover:brightness-110 transition-all"
              style={card}
            >
              <span
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ background: "var(--primary)" }}
              />
              <span className="flex-1 min-w-0">
                <span className="block text-sm truncate">{i.title}</span>
                {i.subtitle && (
                  <span className="block text-[11px] truncate" style={muted}>
                    {i.subtitle}
                  </span>
                )}
              </span>
              {i.hint && (
                <span
                  className="text-[10px] whitespace-nowrap"
                  style={muted}
                >
                  {i.hint}
                </span>
              )}
              {i.badge && (
                <span
                  className="text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap"
                  style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
                >
                  {i.badge}
                </span>
              )}
              <Icon name="chevR" size={12} />
            </button>
          ))}
          {filtered.length > shown && (
            <button
              onClick={() => setShown((n) => n + limit)}
              className="w-full py-2 rounded text-xs"
              style={ghostBtn}
            >
              Afficher plus ({filtered.length - shown})
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/* ─────────────── Liste groupée par entité parente ─────────────── */

export interface GroupBlock {
  key: string | number
  title: string
  /** entité cliquable du parent (ouvre sa fiche) */
  link?: { type: EntityKey; id: number }
  /** contexte en pills : niveau, nombre, etc. */
  tags?: string[]
  items: ListItem[]
}

export function ParentGroups({
  groups,
  onOpen,
  empty,
  onAdd,
  addLabel,
}: {
  groups: GroupBlock[]
  onOpen: (type: EntityKey, id: number) => void
  empty: string
  onAdd?: () => void
  addLabel?: string
}) {
  if (groups.length === 0)
    return (
      <div className="space-y-2">
        <p className="text-sm px-1" style={muted}>
          {empty}
        </p>
        {onAdd && (
          <button
            onClick={onAdd}
            className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5"
            style={primaryBtn}
          >
            <Icon name="plus" size={13} /> {addLabel ?? "Ajouter"}
          </button>
        )}
      </div>
    )
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <div
          key={g.key}
          className="rounded-lg overflow-hidden"
          style={{ border: "1px solid var(--border)" }}
        >
          <div
            className="flex items-center gap-2 px-3 py-2 flex-wrap"
            style={{ background: "var(--secondary)" }}
          >
            {g.link ? (
              <button
                onClick={() => onOpen(g.link!.type, g.link!.id)}
                className="text-sm font-medium underline underline-offset-2 truncate"
                style={{ color: "var(--primary)" }}
              >
                {g.title}
              </button>
            ) : (
              <span className="text-sm font-medium truncate">{g.title}</span>
            )}
            {g.tags?.map((t) => (
              <span
                key={t}
                className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded"
                style={{ border: "1px solid var(--border)", ...muted }}
              >
                {t}
              </span>
            ))}
            <span className="text-[10px] ml-auto" style={muted}>
              {g.items.length}
            </span>
          </div>
          <div className="p-2">
            {g.items.length === 0 ? (
              <p className="text-[11px] px-1 py-1" style={muted}>
                Aucun élément.
              </p>
            ) : (
              <div className="space-y-1">
                {g.items.map((i) => (
                  <button
                    key={`${i.type}-${i.key}`}
                    onClick={() => onOpen(i.type, i.id)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-left hover:brightness-110 text-xs"
                    style={{ background: "var(--card)" }}
                  >
                    <span
                      className="w-1 h-1 rounded-full flex-shrink-0"
                      style={{ background: "var(--primary)" }}
                    />
                    <span className="block truncate flex-1">{i.title}</span>
                    {i.subtitle && (
                      <span className="hidden sm:block truncate max-w-[40%]" style={muted}>
                        {i.subtitle}
                      </span>
                    )}
                    {i.badge && (
                      <span className="whitespace-nowrap" style={{ color: "var(--primary)" }}>
                        {i.badge}
                      </span>
                    )}
                    <Icon name="chevR" size={11} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

/* ─────────────── Compteurs de remplissage ─────────────── */

const toneFor = (taux: number) =>
  taux >= 80 ? "#34d399" : taux >= 40 ? "#fbbf24" : "#f87171"

export function ProgressBar({ taux }: { taux: number }) {
  const t = toneFor(taux)
  return (
    <div className="flex items-center gap-2 min-w-[90px]">
      <div
        className="flex-1 h-1.5 rounded-full overflow-hidden"
        style={{ background: "var(--secondary)" }}
      >
        <div className="h-full" style={{ width: `${taux}%`, background: t }} />
      </div>
      <span className="text-[10px]" style={{ fontFamily: "var(--font-mono)", color: t }}>
        {taux}%
      </span>
    </div>
  )
}

/** Somme du remplissage d'une liste d'activités (avancement global du groupement). */
export function fillRate(
  activites: { id: number; filled: number; expected: number }[],
) {
  const filled = activites.reduce((s, a) => s + a.filled, 0)
  const expected = activites.reduce((s, a) => s + a.expected, 0)
  return { filled, expected, taux: expected ? Math.round((filled / expected) * 100) : 0 }
}
