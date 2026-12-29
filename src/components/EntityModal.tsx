import { useEffect, useState, type ReactNode } from "react"
import {
  DEFS,
  display,
  fmtDateTime,
  listOf,
  rowId,
  type ResourceDef,
} from "../config/resources"
import { ENTITY_LABEL, ID_KEY, type EntityKey } from "../config/entities"
import { useEntityStore, type NavItem } from "../context/EntityStore"
import { type Row } from "../services/referenceService"
import { getErrorMessage } from "../services/api"
import { fmtDate, pick } from "../utils/data"
import { idOf } from "../utils/relations"
import EntityForm from "./EntityForm"
import EavEditor from "./EavEditor"
import ProgrammeOverview from "./ProgrammeOverview"
import ActiviteOverview from "./ActiviteOverview"
import BeneficiaireOverview from "./entity/BeneficiaireOverview"
import GroupementOverview from "./entity/GroupementOverview"
import LocalisationOverview from "./entity/LocalisationOverview"
import NiveauOverview from "./entity/NiveauOverview"
import Brand from "./Brand"
import {
  Icon,
  Modal,
  ghostBtn,
  muted,
  primaryBtn,
} from "./mediatheque/ui"
import { ErrorBanner, Pill, SearchInput, card } from "./adminUi"

type Store = ReturnType<typeof useEntityStore>

interface RelItem {
  key: string | number
  type: EntityKey
  id: number
  title: string
  sub?: string
  badge?: string
}
interface Fact {
  label: string
  value?: unknown
  link?: { type: EntityKey; id: number }
  wide?: boolean
  chain?: boolean
  list?: {
    label: string
    sub?: string
    link?: { type: EntityKey; id: number }
  }[]
}
interface FormReq {
  def: ResourceDef
  row?: Row
  title: string
  presetParentId?: number
  presetSelfParentId?: number
  initial?: Record<string, string>
}
interface Ctx {
  store: Store
  canEdit: boolean
  openForm: (r: FormReq) => void
}
interface TabDef {
  key: string
  label: string
  count?: number
  render: () => ReactNode
}
interface HeaderItem {
  label: string
  value: ReactNode
  link?: { type: EntityKey; id: number }
}

interface View {
  title: string
  subtitle?: string
  facts: Fact[]
  tabs: TabDef[]
  deleteBlock?: string | null
  deleteNote?: string
  header?: HeaderItem[]
  chain?: Fact["list"]
  description?: string
  selectMode?: boolean
}

function Facts({
  facts,
  onOpen,
}: {
  facts: Fact[]
  onOpen: (t: EntityKey, id: number) => void
}) {
  if (!facts.length) return null
  return (
    <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {facts.map((f) => {
        const empty = f.list
          ? f.list.length === 0
          : f.value == null || f.value === "" || f.value === "—"
        return (
          <div
            key={f.label}
            className={`p-3 rounded-lg ${
              f.wide ? "sm:col-span-2 lg:col-span-3" : ""
            }`}
            style={{ background: "var(--secondary)" }}
          >
            <dt
              className="text-[11px] uppercase tracking-wider mb-1"
              style={muted}
            >
              {f.label}
            </dt>
            <dd className="text-sm break-words whitespace-pre-line">
              {empty ? (
                <span style={muted}>—</span>
              ) : f.list ? (
                <div className="flex flex-wrap gap-1 items-center">
                  {f.list.map((it, i) => (
                    <span key={i} className="inline-flex items-center gap-1">
                      {f.chain && i > 0 && <span style={muted}>›</span>}
                      <button
                        disabled={!it.link}
                        onClick={() =>
                          it.link && onOpen(it.link.type, it.link.id)
                        }
                        className="px-2 py-0.5 rounded-full text-xs"
                        style={{
                          border: "1px solid var(--border)",
                          color: "var(--primary)",
                        }}
                      >
                        {it.label}
                        {it.sub && (
                          <span className="ml-1 opacity-60 text-[10px]">
                            {it.sub}
                          </span>
                        )}
                      </button>
                    </span>
                  ))}
                </div>
              ) : f.link ? (
                <button
                  onClick={() => onOpen(f.link!.type, f.link!.id)}
                  className="underline underline-offset-4 text-left"
                  style={{ color: "var(--primary)" }}
                >
                  {String(f.value)} →
                </button>
              ) : (
                String(f.value)
              )}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

function RelList({
  items,
  onOpen,
  empty,
  onAdd,
  addLabel,
  extra,
}: {
  items: RelItem[]
  onOpen: (t: EntityKey, id: number) => void
  empty: string
  onAdd?: () => void
  addLabel?: string
  extra?: ReactNode
}) {
  const [q, setQ] = useState("")
  const [limit, setLimit] = useState(60)
  const shown = items.filter(
    (i) =>
      !q || `${i.title} ${i.sub ?? ""}`.toLowerCase().includes(q.toLowerCase()),
  )
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {items.length > 8 && (
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Filtrer…"
            className="w-64"
          />
        )}
        <span className="text-xs" style={muted}>
          {shown.length} élément(s)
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
      {shown.length === 0 ? (
        <p className="text-sm" style={muted}>
          {empty}
        </p>
      ) : (
        <div className="space-y-1.5">
          {shown.slice(0, limit).map((i) => (
            <button
              key={`${i.type}-${i.key}`}
              onClick={() => onOpen(i.type, i.id)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left hover:brightness-110 transition-all"
              style={card}
            >
              <span
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ background: "var(--primary)" }}
              />
              <span className="flex-1 min-w-0">
                <span className="block text-sm truncate">{i.title}</span>
                {i.sub && (
                  <span className="block text-xs truncate" style={muted}>
                    {i.sub}
                  </span>
                )}
              </span>
              {i.badge && <Pill tone="primary">{i.badge}</Pill>}
              <Icon name="chevR" size={12} />
            </button>
          ))}
          {shown.length > limit && (
            <button
              onClick={() => setLimit((l) => l + 30)}
              className="w-full py-2 rounded text-xs"
              style={ghostBtn}
            >
              Afficher plus ({shown.length - limit})
            </button>
          )}
        </div>
      )}
    </div>
  )
}

const lk = (type: EntityKey, target: Row | null | undefined): Fact["link"] => {
  if (!target) return undefined
  const id = rowId(target, ID_KEY[type])
  return Number.isNaN(id) ? undefined : { type, id }
}

const benefName = (b: Row) =>
  String(b.personne?.nomComplet ?? b.codeIdentificationBeneficiaire ?? "—")

function makers(store: Store) {
  const { rel } = store
  return {
    act: (a: Row): RelItem => {
      const id = rowId(a, "idActivite")
      return {
        key: id,
        type: "activites",
        id,
        title: String(pick(a, "nomActivite") ?? display(a)),
        sub: [
          pick(a, "typeActivite"),
          `${listOf(a, "groupements").length} groupement(s)`,
        ]
          .filter(Boolean)
          .join(" · "),
        badge: `${rel.attributsOfActivite(id).length} attr.`,
      }
    },
    grp: (g: Row): RelItem => {
      const id = rowId(g, "idGroupement")
      const loc = store.find(
        "localisations",
        idOf(g.localisation, "idLocalisation"),
      )
      return {
        key: id,
        type: "groupements",
        id,
        title: String(pick(g, "nomGroupement") ?? display(g)),
        sub: loc ? display(loc) : undefined,
        badge: `${rel.benefsOfGroupement(id).length} bén.`,
      }
    },
    ben: (b: Row): RelItem => ({
      key: rowId(b, "idBeneficiaire"),
      type: "beneficiaires",
      id: rowId(b, "idBeneficiaire"),
      title: benefName(b),
      sub: [b.codeIdentificationBeneficiaire, b.groupement?.nomGroupement]
        .filter(Boolean)
        .join(" · "),
    }),
    val: (v: Row): RelItem => {
      const attr =
        store.find("attributs", idOf(v.attribut, "idAttribut")) ?? v.attribut
      return {
        key: rowId(v, "idValeur"),
        type: "valeurs",
        id: rowId(v, "idValeur"),
        title: String(v.valeur ?? "—"),
        sub: [
          attr?.nomAttribut,
          v.beneficiaire ? benefName(v.beneficiaire) : "Général",
          fmtDateTime(v.dateSaisie),
        ]
          .filter(Boolean)
          .join(" · "),
      }
    },
    attr: (a: Row): RelItem => {
      const id = rowId(a, "idAttribut")
      return {
        key: id,
        type: "attributs",
        id,
        title: String(a.nomAttribut ?? "—"),
        sub: `${a.typeDonnee ?? "String"}`,
        badge: `${rel.valeursOfAttribut(id).length} val.`,
      }
    },
    loc: (l: Row): RelItem => {
      const id = rowId(l, "idLocalisation")
      return {
        key: id,
        type: "localisations",
        id,
        title: String(pick(l, "nomLocalisation") ?? display(l)),
        sub: l.niveau ? String(l.niveau.nomNiveau ?? "") : undefined,
        badge: `${rel.groupementsOfLoc(id).length} grp.`,
      }
    },
    niv: (n: Row): RelItem => {
      const id = rowId(n, "idNiveau")
      return {
        key: id,
        type: "niveaux",
        id,
        title: String(n.nomNiveau ?? display(n)),
        sub: `Ordre ${n.ordre ?? "?"}`,
        badge: `${rel.locsOfNiveau(id).length} loc.`,
      }
    },
  }
}

const VIEWS: Record<EntityKey, (row: Row, c: Ctx) => View> = {
  programmes: (row, c) => {
    const { store, canEdit, openForm } = c
    const { rel } = store
    const id = rowId(row, "idProgramme")
    const title = String(pick(row, "nomProgramme") ?? display(row))
    const acts = rel.activitesOfProgramme(id)
    const debut = pick(row, "dateDebut")
    return {
      title,
      selectMode: false,
      subtitle: [
        pick(row, "collaborateur")
          ? `Collab. ${pick(row, "collaborateur")}`
          : "",
        debut ? fmtDate(debut) : "",
        pick(row, "duree") ? String(pick(row, "duree")) : "",
      ]
        .filter(Boolean)
        .join(" · "),
      header: [],
      description: undefined,
      facts: [],
      tabs: [
        {
          key: "apercu",
          label: "Programme",
          render: () => (
            <ProgrammeOverview
              programme={row}
              onOpen={store.open}
              onAddActivite={
                canEdit
                  ? () =>
                      openForm({
                        def: DEFS.activites,
                        presetParentId: id,
                        title: `Nouvelle activité · ${title}`,
                      })
                  : undefined
              }
            />
          ),
        },
      ],
      deleteBlock: acts.length
        ? `Ce programme contient ${acts.length} activité(s) : supprimez-les d'abord.`
        : null,
    }
  },

  activites: (row, c) => {
    const { store } = c
    const { rel } = store
    const id = rowId(row, "idActivite")
    const title = String(pick(row, "nomActivite") ?? display(row))
    const prog = rel.programmeOfActivite(row)
    const attrs = rel.attributsOfActivite(id)
    const vals = rel.valeursOfActivite(id)
    return {
      title,
      selectMode: false,
      facts: [],
      subtitle:
        [prog?.nomProgramme, pick(row, "typeActivite")]
          .filter(Boolean)
          .join(" · ") || undefined,
      header: [],
      description: undefined,
      tabs: [
        {
          key: "apercu",
          label: "Activité",
          render: () => (
            <ActiviteOverview
              activite={row}
              canEdit={c.canEdit}
              onChange={store.reload}
              onOpen={store.open}
            />
          ),
        },
      ],
      deleteNote: attrs.length
        ? `Supprime aussi ${attrs.length} attribut(s) et ${vals.length} valeur(s).`
        : undefined,
    }
  },

  attributs: (row, c) => {
    const { store } = c
    const { rel } = store
    const m = makers(store)
    const id = rowId(row, "idAttribut")
    const act = store.find("activites", idOf(row.activite, "idActivite"))
    const prog = act ? rel.programmeOfActivite(act) : undefined
    const vals = rel.valeursOfAttribut(id)
    const generales = vals.filter((v) => !v.beneficiaire).length
    return {
      title: String(row.nomAttribut ?? display(row)),
      selectMode: false,
      facts: [],
      subtitle:
        [act?.nomActivite, prog?.nomProgramme, row.typeDonnee]
          .filter(Boolean)
          .join(" · ") || undefined,
      header: [
        { label: "Tableau de valeur", value: vals.length },
        { label: "Générales", value: generales },
        { label: "Par bénéf.", value: vals.length - generales },
      ],
      tabs: [
        {
          key: "valeurs",
          label: "Tableau de valeur",
          count: vals.length,
          render: () =>
            act ? (
              <EavEditor
                activite={act}
                only={id}
                canEdit={c.canEdit}
                onChange={store.reload}
                onOpen={store.open}
              />
            ) : (
              <RelList
                items={vals.map(m.val)}
                onOpen={store.open}
                empty="Aucune valeur."
              />
            ),
        },
      ],
      deleteNote: vals.length
        ? `Supprime aussi ${vals.length} valeur(s).`
        : undefined,
    }
  },

  valeurs: (row, c) => {
    const { store } = c
    const { rel } = store
    const m = makers(store)
    const attr =
      store.find("attributs", idOf(row.attribut, "idAttribut")) ?? row.attribut
    const act = attr
      ? store.find("activites", idOf(attr.activite, "idActivite"))
      : undefined
    const ben = row.beneficiaire
      ? (store.find(
          "beneficiaires",
          idOf(row.beneficiaire, "idBeneficiaire"),
        ) ?? row.beneficiaire)
      : null
    const same = attr
      ? rel
          .valeursOfAttribut(rowId(attr, "idAttribut"))
          .filter((v) => rowId(v, "idValeur") !== rowId(row, "idValeur"))
      : []
    return {
      title: String(row.valeur ?? "—"),
      selectMode: false,
      facts: [],
      subtitle:
        [
          attr?.nomAttribut,
          attr?.typeDonnee,
          act?.nomActivite,
          ben ? benefName(ben) : "Général",
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
      header: [
        {
          label: "Bénéficiaire",
          value: ben ? benefName(ben) : "Général",
          link: lk("beneficiaires", ben),
        },
        { label: "Saisie", value: fmtDateTime(row.dateSaisie) || "—" },
      ],
      tabs: [
        {
          key: "autres",
          label: "Autres valeurs de l'attribut",
          count: same.length,
          render: () => (
            <RelList
              items={same.map(m.val)}
              onOpen={store.open}
              empty="Aucune autre valeur pour cet attribut."
            />
          ),
        },
      ],
    }
  },

  personnes: (row, c) => {
    const { store } = c
    const { rel } = store
    const m = makers(store)
    const ben = rel.benefOfPersonne(row)
    const vals = ben
      ? rel.valeursOfBeneficiaire(rowId(ben, "idBeneficiaire"))
      : []
    return {
      title: String(row.nomComplet ?? display(row)),
      selectMode: false,
      facts: [],
      subtitle:
        [row.cin, row.telephone, row.email].filter(Boolean).join(" · ") ||
        undefined,
      header: [
        {
          label: "Profil bénéficiaire",
          value: ben ? String(ben.codeIdentificationBeneficiaire) : "Aucun",
          link: lk("beneficiaires", ben),
        },
        {
          label: "Groupement",
          value: String(ben?.groupement?.nomGroupement ?? "—"),
          link: lk("groupements", ben?.groupement),
        },
      ],
      tabs: ben
        ? [
            {
              key: "valeurs",
              label: "Valeurs saisies",
              count: vals.length,
              render: () => (
                <RelList
                  items={vals.map(m.val)}
                  onOpen={store.open}
                  empty="Aucune valeur saisie."
                />
              ),
            },
          ]
        : [],
      deleteBlock: ben
        ? "Cette personne est liée à un bénéficiaire : supprimez le bénéficiaire (la personne disparaît avec lui)."
        : null,
    }
  },

  beneficiaires: (row, c) => {
    const { store } = c
    const { rel } = store
    const id = rowId(row, "idBeneficiaire")
    const vals = rel.valeursOfBeneficiaire(id)
    return {
      title: benefName(row),
      selectMode: false,
      header: [],
      facts: [],
      tabs: [
        {
          key: "apercu",
          label: "Bénéficiaire",
          render: () => (
            <BeneficiaireOverview
              beneficiaire={row}
              onOpen={store.open}
            />
          ),
        },
      ],
      deleteNote: `Supprime aussi la personne liée${
        vals.length ? ` et ${vals.length} valeur(s) saisie(s)` : ""
      }.`,
    }
  },

  groupements: (row, c) => {
    const { store, canEdit, openForm } = c
    const { rel } = store
    const id = rowId(row, "idGroupement")
    const title = String(pick(row, "nomGroupement") ?? display(row))
    const benefs = rel.benefsOfGroupement(id)
    const acts = rel.activitesOfGroupement(id)
    return {
      title,
      selectMode: false,
      facts: [],
      header: [],
      tabs: [
        {
          key: "apercu",
          label: "Groupement",
          render: () => (
            <GroupementOverview
              groupement={row}
              onOpen={store.open}
              onAddBenef={
                canEdit
                  ? () =>
                      openForm({
                        def: DEFS.beneficiaires,
                        presetParentId: id,
                        title: `Nouveau bénéficiaire · ${title}`,
                      })
                  : undefined
              }
            />
          ),
        },
      ],
      deleteBlock:
        benefs.length || acts.length
          ? `Ce groupement contient ${benefs.length} bénéficiaire(s) et participe à ${acts.length} activité(s) : détachez-les d'abord.`
          : null,
    }
  },

  localisations: (row, c) => {
    const { store, canEdit, openForm } = c
    const { rel } = store
    const id = rowId(row, "idLocalisation")
    const title = String(pick(row, "nomLocalisation") ?? display(row))
    const niv =
      store.find("niveaux", idOf(row.niveau, "idNiveau")) ?? row.niveau
    const children = rel.childrenLoc(id)
    const groups = rel.groupementsOfLoc(id)
    const childLevel = niv
      ? rel.childrenNiveau(rowId(niv, "idNiveau"))[0]
      : undefined
    return {
      title,
      selectMode: false,
      facts: [],
      header: [],
      tabs: [
        {
          key: "apercu",
          label: "Localisation",
          render: () => (
            <LocalisationOverview
              localisation={row}
              onOpen={store.open}
              onAddGroupement={
                canEdit
                  ? () =>
                      openForm({
                        def: DEFS.groupements,
                        presetParentId: id,
                        title: `Nouveau groupement · ${title}`,
                      })
                  : undefined
              }
              onAddChild={
                canEdit && childLevel
                  ? () =>
                      openForm({
                        def: DEFS.localisations,
                        presetParentId: rowId(childLevel, "idNiveau"),
                        presetSelfParentId: id,
                        title: `Nouvelle ${String(childLevel.nomNiveau ?? "localisation").toLowerCase()} · ${title}`,
                      })
                  : undefined
              }
            />
          ),
        },
      ],
      deleteBlock:
        children.length || groups.length
          ? `Cette localisation contient ${children.length} sous-localisation(s) et ${groups.length} groupement(s) : supprimez-les d'abord.`
          : null,
    }
  },

  niveaux: (row, c) => {
    const { store, canEdit, openForm } = c
    const id = rowId(row, "idNiveau")
    const title = String(row.nomNiveau ?? display(row))
    return {
      title,
      selectMode: false,
      facts: [],
      header: [],
      tabs: [
        {
          key: "apercu",
          label: "Niveau",
          render: () => (
            <NiveauOverview
              niveau={row}
              onOpen={store.open}
              onAddLocalisation={
                canEdit
                  ? () =>
                      openForm({
                        def: DEFS.localisations,
                        presetParentId: id,
                        title: `Nouvelle localisation · ${title}`,
                      })
                  : undefined
              }
              onAddChild={
                canEdit
                  ? () =>
                      openForm({
                        def: DEFS.niveaux,
                        presetParentId: id,
                        initial: { ordre: String(Number(row.ordre) + 1) },
                        title: `Nouveau niveau sous ${title}`,
                      })
                  : undefined
              }
            />
          ),
        },
      ],
    }
  },
}

function ModalFrame({ item, canEdit }: { item: NavItem; canEdit: boolean }) {
  const store = useEntityStore()
  const { stack, goTo, close, find, reload, open, loading } = store
  const def = DEFS[item.type]
  const row = find(item.type, item.id)

  const [formReq, setFormReq] = useState<FormReq | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!row && !loading) goTo(stack.length - 2)
  }, [row, loading, goTo, stack.length])

  if (!row) return null

  const view = VIEWS[item.type](row, { store, canEdit, openForm: setFormReq })
  const editable = canEdit && !!def.api.update
  const deletable = canEdit && !!def.api.remove

  const onDelete = async () => {
    if (view.deleteBlock) return setError(view.deleteBlock)
    if (
      !window.confirm(
        `Supprimer définitivement ${ENTITY_LABEL[item.type].toLowerCase()} « ${view.title} » ?${
          view.deleteNote ? `\n\n${view.deleteNote}` : ""
        }`,
      )
    )
      return
    setBusy(true)
    setError(null)
    try {
      await def.api.remove!(item.id)
      await reload()
    } catch (e) {
      setError(`Suppression impossible : ${getErrorMessage(e)}`)
    } finally {
      setBusy(false)
    }
  }

  const tabs = view.tabs
  const current = tabs[0]
  const crumb = (s: NavItem) =>
    `${ENTITY_LABEL[s.type]} · ${display(find(s.type, s.id)).slice(0, 22)}`

  // Hauteur de l'en-tête : ~20% du modal, plafonnée pour rester lisible
  const HEADER = "min-h-[20%] max-h-[180px]"

  return (
    <Modal
      title="" /* le titre est rendu dans l'en-tête custom ci-dessous */
      size="xl"
      onClose={close}
      header={
        <div
          className={`sticky top-0 z-20 flex-shrink-0 ${HEADER} px-5 pt-4 pb-3 border-b`}
          style={{ background: "var(--card)", borderColor: "var(--border)" }}
        >
          {/* Fil d'Ariane compact */}
          {stack.length > 1 && (
            <div
              className="flex items-center gap-1 flex-wrap text-[11px] mb-2"
              style={muted}
            >
              {stack.map((s, i) => (
                <span
                  key={`${s.type}-${s.id}-${i}`}
                  className="flex items-center gap-1"
                >
                  {i > 0 && <span>›</span>}
                  <button
                    disabled={i === stack.length - 1}
                    onClick={() => goTo(i)}
                    className={
                      i === stack.length - 1
                        ? "font-medium"
                        : "underline underline-offset-2"
                    }
                    style={
                      i === stack.length - 1
                        ? { color: "var(--foreground)" }
                        : undefined
                    }
                  >
                    {crumb(s)}
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Titre unique + actions */}
          {item.type !== "beneficiaires" && (
            <div className="flex items-start gap-3">
              <Brand compact />
              <div className="min-w-0 flex-1">
                {/* Type + ID */}
                {item.type !== "programmes" && (
                  <p
                    className="text-[10px] uppercase tracking-[0.15em] leading-none mb-1"
                    style={{
                      color: "var(--primary)",
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    {ENTITY_LABEL[item.type]} · #{item.id}
                  </p>
                )}

                {/* Titre : masqué quand le corps de la fiche porte déjà l'identité */}
                {item.type !== "programmes" &&
                  item.type !== "activites" &&
                  item.type !== "groupements" &&
                  item.type !== "localisations" &&
                  item.type !== "niveaux" && (
                  <h2
                    className="text-xl leading-tight truncate"
                    style={{ fontFamily: "var(--font-serif)" }}
                  >
                    {view.title}
                  </h2>
                )}

                {view.subtitle && item.type !== "programmes" && (
                  <p className="text-xs truncate mt-0.5" style={muted}>
                    {view.subtitle}
                  </p>
                )}
                {view.chain && view.chain.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 mt-1.5">
                    {view.chain.map((it, i) => (
                      <span key={i} className="inline-flex items-center gap-1">
                        {i > 0 && <span style={muted}>›</span>}
                        <button
                          disabled={!it.link}
                          onClick={() =>
                            it.link && open(it.link.type, it.link.id)
                          }
                          className="px-2 py-0.5 rounded-full text-[11px]"
                          style={{
                            border: "1px solid var(--border)",
                            color: "var(--primary)",
                          }}
                        >
                          {it.label}
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                {editable && (
                  <button
                    onClick={() =>
                      setFormReq({
                        def,
                        row,
                        title: `Modifier · ${view.title}`,
                      })
                    }
                    className="p-2 rounded"
                    style={primaryBtn}
                    title="Modifier"
                    aria-label="Modifier"
                  >
                    <Icon name="edit" size={14} />
                  </button>
                )}
                {deletable && (
                  <button
                    onClick={onDelete}
                    disabled={busy}
                    className="p-2 rounded disabled:opacity-50"
                    style={{
                      border: "1px solid rgba(200,60,60,0.3)",
                      color: "#e05555",
                    }}
                    title="Supprimer"
                    aria-label="Supprimer"
                  >
                    <Icon name="trash" size={14} />
                  </button>
                )}
                <button
                  onClick={close}
                  className="p-2 rounded"
                  style={ghostBtn}
                  title="Fermer"
                  aria-label="Fermer"
                >
                  <Icon name="x" size={14} />
                </button>
              </div>
            </div>
          )}
          {item.type === "beneficiaires" && (
            <div>
              {view.chain && view.chain.length > 0 && (
                <div
                  className="flex flex-wrap items-center gap-1 mb-2"
                  style={muted}
                >
                  {view.chain.map((it, i) => (
                    <span key={i} className="inline-flex items-center gap-1">
                      {i > 0 && <span>›</span>}
                      <button
                        disabled={!it.link}
                        onClick={() =>
                          it.link && open(it.link.type, it.link.id)
                        }
                        className="px-2 py-0.5 rounded-full text-[11px] underline underline-offset-2"
                        style={{
                          border: "1px solid var(--border)",
                          color: "var(--primary)",
                        }}
                      >
                        {it.label}
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between">
                <div className="flex-1" />
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {deletable && (
                    <button
                      onClick={onDelete}
                      disabled={busy}
                      className="px-3 py-1.5 rounded text-xs disabled:opacity-50"
                      style={{
                        border: "1px solid rgba(200,60,60,0.3)",
                        color: "#e05555",
                      }}
                    >
                      Supprimer
                    </button>
                  )}
                  {editable && (
                    <button
                      onClick={() =>
                        setFormReq({
                          def,
                          row,
                          title: `Modifier · ${view.title}`,
                        })
                      }
                      className="px-3 py-1.5 rounded text-xs"
                      style={primaryBtn}
                    >
                      Modifier
                    </button>
                  )}
                  <button
                    onClick={close}
                    className="px-3 py-1.5 rounded text-xs"
                    style={ghostBtn}
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Chips de résumé (métriques non redondantes avec les onglets) */}
          {view.header && view.header.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {view.header.map((h) => (
                <span
                  key={h.label}
                  className="inline-flex items-baseline gap-1 px-2 py-0.5 rounded-full text-[11px]"
                  style={{
                    border: "1px solid var(--border)",
                    background: "var(--secondary)",
                  }}
                >
                  <span style={muted}>{h.label}</span>
                  {h.link ? (
                    <button
                      onClick={() => open(h.link!.type, h.link!.id)}
                      className="font-medium underline underline-offset-2"
                      style={{ color: "var(--primary)" }}
                    >
                      {h.value} →
                    </button>
                  ) : (
                    <span
                      className="font-medium"
                      style={{ color: "var(--foreground)" }}
                    >
                      {h.value}
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}

          {/* Description courte, une seule fois */}
          {view.description && (
            <p
              className="text-[11px] mt-1.5 line-clamp-1"
              style={muted}
              title={view.description}
            >
              {view.description}
            </p>
          )}
        </div>
      }
      footer={
        <>
          {!def.api.update && (
            <span className="text-xs" style={muted}>
              Modification et suppression indisponibles côté serveur pour cet
              élément.
            </span>
          )}
          <div className="flex-1" />
          {stack.length > 1 && (
            <button
              onClick={() => goTo(stack.length - 2)}
              className="px-4 py-2 rounded text-sm inline-flex items-center gap-1.5"
              style={ghostBtn}
            >
              <Icon name="chevL" size={14} /> Retour
            </button>
          )}
          <button
            onClick={close}
            className="px-4 py-2 rounded text-sm inline-flex items-center gap-1.5"
            style={{ ...ghostBtn, color: "var(--primary)" }}
          >
            <Icon name="chevR" size={14} /> Reprendre
          </button>
        </>
      }
    >
      {/* Corps scrollable */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3">
        {error && (
          <div className="mb-3">
            <ErrorBanner>{error}</ErrorBanner>
          </div>
        )}

        {formReq ? (
          <div className="max-w-3xl">
            <h3
              className="text-lg mb-4"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {formReq.title}
            </h3>
            <EntityForm
              def={formReq.def}
              row={formReq.row}
              presetParentId={formReq.presetParentId}
              presetSelfParentId={formReq.presetSelfParentId}
              initial={formReq.initial}
              onDone={() => setFormReq(null)}
              onCancel={() => setFormReq(null)}
            />
          </div>
        ) : tabs.length > 0 ? (
          (current ?? tabs[0])?.render()
        ) : (
          <Facts facts={view.facts} onOpen={open} />
        )}
      </div>
    </Modal>
  )
}

export default function EntityModalHost({ canEdit }: { canEdit: boolean }) {
  const { stack } = useEntityStore()
  const top = stack[stack.length - 1]
  if (!top) return null
  return (
    <ModalFrame
      key={`${stack.length}-${top.type}-${top.id}`}
      item={top}
      canEdit={canEdit}
    />
  )
}
