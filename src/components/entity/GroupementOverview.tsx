import { useMemo } from "react"
import { display, rowId } from "../../config/resources"
import { exportCsv, pick } from "../../utils/data"
import { idOf, parentLocId } from "../../utils/relations"
import { computeAvancement } from "../../utils/avancement"
import { useEntityStore } from "../../context/EntityStore"
import type { EntityKey } from "../../config/entities"
import type { Row } from "../../services/referenceService"
import { Icon, muted } from "../mediatheque/ui"
import { card } from "../adminUi"
import { ActeursDeLaCibleSection } from "../acteurs/ActeursDeLaCibleSection"
import { MetaRow, Section, ProgressBar, fillRate, type ListItem } from "./EntityUi"

type Props = {
  groupement: Row
  onOpen: (type: EntityKey, id: number) => void
  onAddBenef?: () => void
}

/** Fiche groupement : identité, chaîne de zones, bénéficiaires et activités. */
export default function GroupementOverview({ groupement, onOpen, onAddBenef }: Props) {
  const store = useEntityStore()
  const { data, rel, find } = store
  const id = rowId(groupement, "idGroupement")
  const nom = String(pick(groupement, "nomGroupement") ?? display(groupement))

  const loc =
    find("localisations", idOf(groupement.localisation, "idLocalisation")) ??
    groupement.localisation

  const chain = useMemo(() => {
    const out: { loc: Row; level: string; label: string }[] = []
    const seen = new Set<number>()
    let cur: Row | undefined = loc
    while (cur) {
      const lid = rowId(cur, "idLocalisation")
      if (Number.isNaN(lid) || seen.has(lid)) break
      seen.add(lid)
      const niv = find("niveaux", idOf(cur.niveau, "idNiveau")) ?? cur.niveau
      out.unshift({
        loc: cur,
        level: String(niv?.nomNiveau ?? "Zone"),
        label: String(pick(cur, "nomLocalisation") ?? display(cur)),
      })
      const p = parentLocId(cur)
      cur = Number.isNaN(p) ? undefined : find("localisations", p)
    }
    return out
  }, [loc, find])

  const benefs = useMemo(() => rel.benefsOfGroupement(id), [rel, id])
  const acts = useMemo(() => rel.activitesOfGroupement(id), [rel, id])

  const actStats = useMemo(
    () =>
      acts
        .map((a) => ({
          act: a,
          av: computeAvancement(data, find, a, rel),
        }))
        .sort((x, y) => y.av.taux - x.av.taux),
    [acts, data, find, rel],
  )

  const global = fillRate(actStats.map((s) => ({ id: rowId(s.act, "idActivite"), ...s.av })))

  const benefItems: ListItem[] = benefs.map((b) => ({
    key: rowId(b, "idBeneficiaire"),
    type: "beneficiaires",
    id: rowId(b, "idBeneficiaire"),
    title: String(b.personne?.nomComplet ?? b.codeIdentificationBeneficiaire ?? display(b)),
    subtitle: [
      b.codeIdentificationBeneficiaire,
      b.personne?.cin ? `CIN ${b.personne.cin}` : "",
      b.personne?.telephone,
    ]
      .filter(Boolean)
      .join(" · "),
  }))

  const exportBenefs = () =>
    exportCsv(
      [
        ["Nom", "Code", "CIN", "Téléphone"],
        ...benefs.map((b) => [
          String(b.personne?.nomComplet ?? ""),
          String(b.codeIdentificationBeneficiaire ?? ""),
          String(b.personne?.cin ?? ""),
          String(b.personne?.telephone ?? ""),
        ]),
      ],
      `beneficiaires-${nom}.csv`,
    )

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
            <Icon name="folder" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-[10px] uppercase tracking-[0.18em] mb-0.5"
              style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
            >
              Groupement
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
              { icon: "cart", label: "Bénéficiaires", value: benefs.length },
              { icon: "file", label: "Activités", value: acts.length },
              {
                icon: "report",
                label: "Remplissage",
                value: `${global.filled}/${global.expected}`,
              },
            ]}
          />
        </div>
      </section>

      {/* ═══════ 2. Rattachement géographique (une seule fois) ═══════ */}
      {chain.length > 0 && (
        <Section title="Rattachement géographique">
          <div className="flex flex-wrap items-center gap-1">
            {chain.map((c, i) => (
              <span key={rowId(c.loc, "idLocalisation")} className="inline-flex items-center gap-1">
                {i > 0 && <span style={muted}>›</span>}
                <button
                  onClick={() => onOpen("localisations", rowId(c.loc, "idLocalisation"))}
                  className="px-2 py-0.5 rounded-full text-[11px] inline-flex items-baseline gap-1"
                  style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
                >
                  <span className="text-[9px] uppercase tracking-wider" style={muted}>
                    {c.level}
                  </span>
                  {c.label}
                </button>
              </span>
            ))}
          </div>
        </Section>
      )}

      {/* ═══════ 3. Bénéficiaires ═══════ */}
      <Section
        title="Bénéficiaires"
        count={benefs.length}
        action={
          <div className="flex gap-1">
            {benefs.length > 0 && (
              <button
                onClick={exportBenefs}
                className="px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
                style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
              >
                <Icon name="report" size={12} /> CSV
              </button>
            )}
            {onAddBenef && (
              <button
                onClick={onAddBenef}
                className="px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
                style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
              >
                <Icon name="plus" size={12} /> Bénéficiaire
              </button>
            )}
          </div>
        }
      >
        {benefItems.length === 0 ? (
          <p className="text-sm px-1" style={muted}>
            Aucun bénéficiaire dans ce groupement.
          </p>
        ) : (
          <div className="space-y-1">
            {benefItems.map((b) => (
              <button
                key={b.key}
                onClick={() => onOpen(b.type, b.id)}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-left hover:brightness-110"
                style={card}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                  style={{ background: "var(--primary)" }}
                />
                <span className="text-xs truncate flex-1">{b.title}</span>
                <span className="hidden sm:block text-[10px] truncate max-w-[45%]" style={muted}>
                  {b.subtitle}
                </span>
                <Icon name="chevR" size={11} />
              </button>
            ))}
          </div>
        )}
      </Section>

      {/* ═══════ 3bis. Acteurs intervenant sur ce groupement ═══════ */}
      <Section title="Acteurs intervenant sur ce groupement">
        <ActeursDeLaCibleSection type="GROUPEMENT" idCible={id} compact />
      </Section>

      {/* ═══════ 4. Activités avec avancement ═══════ */}
      <Section title="Activités participantes" count={acts.length}>
        {actStats.length === 0 ? (
          <p className="text-sm px-1" style={muted}>
            Aucune activité rattachée à ce groupement.
          </p>
        ) : (
          <div className="space-y-1.5">
            {actStats.map(({ act, av }) => {
              const aid = rowId(act, "idActivite")
              return (
                <button
                  key={aid}
                  onClick={() => onOpen("activites", aid)}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left"
                  style={card}
                >
                  <span className="text-xs truncate flex-1">
                    {String(pick(act, "nomActivite") ?? display(act))}
                  </span>
                  <span className="text-[10px] whitespace-nowrap" style={muted}>
                    {av.filled}/{av.expected}
                  </span>
                  <ProgressBar taux={av.taux} />
                </button>
              )
            })}
          </div>
        )}
      </Section>
    </div>
  )
}
