import { useMemo, useState } from "react"
import { display, rowId, fmtDateTime } from "../../config/resources"
import { pick } from "../../utils/data"
import { idOf, parentLocId } from "../../utils/relations"
import { computeAvancement } from "../../utils/avancement"
import { useEntityStore } from "../../context/EntityStore"
import type { EntityKey } from "../../config/entities"
import type { Row } from "../../services/referenceService"
import { Icon, ghostBtn, muted } from "../mediatheque/ui"
import { card } from "../adminUi"
import { MetaRow, Section, ProgressBar } from "./EntityUi"

type Props = {
  beneficiaire: Row
  onOpen: (type: EntityKey, id: number) => void
  onEdit?: () => void
  onAddValeur?: () => void
}

export const benefName = (b: Row) =>
  String(b.personne?.nomComplet ?? b.codeIdentificationBeneficiaire ?? display(b))

const FIELD_ORDER = [
  "nomComplet",
  "cin",
  "telephone",
  "email",
  "adresse",
  "dateNaissance",
  "sexe",
  "profession",
]

export default function BeneficiaireOverview({
  beneficiaire,
  onOpen,
  onEdit,
  onAddValeur,
}: Props) {
  const store = useEntityStore()
  const { data, rel, find } = store
  const id = rowId(beneficiaire, "idBeneficiaire")

  const grp =
    find("groupements", idOf(beneficiaire.groupement, "idGroupement")) ??
    beneficiaire.groupement
  const gid = grp ? rowId(grp, "idGroupement") : NaN

  const loc = grp?.localisation
    ? (find("localisations", idOf(grp.localisation, "idLocalisation")) ??
      grp.localisation)
    : undefined

  /* Chaîne de zones du plus haut niveau au groupement, sans doublon */
  const chain = useMemo(() => {
    const out: { label: string; level: string; loc: Row }[] = []
    const seen = new Set<number>()
    let cur: Row | undefined = loc
    while (cur) {
      const lid = rowId(cur, "idLocalisation")
      if (Number.isNaN(lid) || seen.has(lid)) break
      seen.add(lid)
      const niv = find("niveaux", idOf(cur.niveau, "idNiveau")) ?? cur.niveau
      out.unshift({
        label: String(pick(cur, "nomLocalisation") ?? display(cur)),
        level: String(niv?.nomNiveau ?? "Zone"),
        loc: cur,
      })
      const p = parentLocId(cur)
      cur = Number.isNaN(p) ? undefined : find("localisations", p)
    }
    return out
  }, [loc, find])

  /* Valeurs saisies groupées par activité (entité parente) */
  const vals = useMemo(
    () =>
      data.valeurs.filter(
        (v) => idOf(v.beneficiaire, "idBeneficiaire") === id,
      ),
    [data.valeurs, id],
  )

  const byActivite = useMemo(() => {
    const m = new Map<number, Row[]>()
    vals.forEach((v) => {
      const attr =
        find("attributs", idOf(v.attribut, "idAttribut")) ?? v.attribut
      const aid = attr ? Number(idOf(attr.activite, "idActivite")) : NaN
      const key = Number.isNaN(aid) ? 0 : aid
      m.set(key, [...(m.get(key) ?? []), v])
    })
    return Array.from(m.entries())
      .map(([aid, rows]) => {
        const act = aid ? find("activites", aid) : undefined
        /* Une seule valeur par attribut : la plus récente (évite les doublons). */
        const latest = new Map<number, Row>()
        rows.forEach((v) => {
          const key = idOf(v.attribut, "idAttribut")
          if (!latest.has(key)) latest.set(key, v)
        })
        return {
          aid,
          act,
          name: act
            ? String(pick(act, "nomActivite") ?? display(act))
            : "Hors activité",
          latest: Array.from(latest.values()),
          total: rows.length,
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name, "fr"))
  }, [vals, find])

  /* Avancement des activités du groupement de ce bénéficiaire */
  const actsOfGroup = useMemo(
    () => (Number.isNaN(gid) ? [] : rel.activitesOfGroupement(gid)),
    [rel, gid],
  )
  const avancement = useMemo(
    () =>
      actsOfGroup.map((a) => ({
        act: a,
        av: computeAvancement(data, find, a, rel),
      })),
    [actsOfGroup, data, find, rel],
  )

  /* Champs de la personne : uniquement ceux qui sont renseignés */
  const person = beneficiaire.personne as Record<string, unknown> | undefined
  const fields = FIELD_ORDER.filter(
    (k) => person?.[k] != null && String(person[k]).trim() !== "",
  ).map((k) => ({ key: k, label: personLabel(k), value: String(person![k]) }))

  const [showAll, setShowAll] = useState(false)

  return (
    <div className="space-y-5">
      {/* ═══════ 1. Identité — l'en-tête du modal porte déjà le nom ═══════ */}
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
            <Icon name="cart" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-[10px] uppercase tracking-[0.18em] mb-0.5"
              style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
            >
              Bénéficiaire · code {String(beneficiaire.codeIdentificationBeneficiaire ?? "—")}
            </p>
            <h3
              className="text-lg leading-tight truncate"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {benefName(beneficiaire)}
            </h3>
            <p className="text-sm" style={muted}>
              {grp ? String(pick(grp, "nomGroupement") ?? display(grp)) : "Sans groupement"}
            </p>
          </div>
          {onEdit && (
            <button
              onClick={onEdit}
              className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5"
              style={ghostBtn}
            >
              <Icon name="edit" size={12} /> Modifier
            </button>
          )}
        </div>

        {/* Métadonnées sans doublon : uniquement ce qui n'est pas dans le nom */}
        <div className="mt-3 pt-3" style={{ borderTop: "1px solid rgba(232,201,126,0.22)" }}>
          <MetaRow
            items={[
              ...(fields.filter((f) => f.key !== "nomComplet").map((f) => ({ label: f.label, value: f.value }))),
              ...(actsOfGroup.length
                ? [{ label: "Activités", value: actsOfGroup.length }]
                : []),
            ]}
          />
        </div>
      </section>

      {/* ═══════ 2. Zones — chaîne hiérarchique cliquable ═══════ */}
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
            {grp && (
              <>
                <span style={muted}>›</span>
                <button
                  onClick={() => onOpen("groupements", gid)}
                  className="px-2 py-0.5 rounded-full text-[11px]"
                  style={{ background: "var(--secondary)", color: "var(--foreground)" }}
                >
                  {String(pick(grp, "nomGroupement") ?? display(grp))}
                </button>
              </>
            )}
          </div>
        </Section>
      )}

      {/* ═══════ 3. Valeurs saisies, groupées par activité ═══════ */}
      <Section
        title="Valeurs saisies"
        count={vals.length}
        action={
          onAddValeur && (
            <button
              onClick={onAddValeur}
              className="px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
              style={{ border: "1px solid var(--border)", color: "var(--primary)" }}
            >
              <Icon name="plus" size={12} /> Valeur
            </button>
          )
        }
      >
        {vals.length === 0 ? (
          <p className="text-sm px-1" style={muted}>
            Aucune valeur saisie pour ce bénéficiaire.
          </p>
        ) : (
          <div className="space-y-2">
            {byActivite.map(({ aid, act, name, latest, total }) => {
              const shown = showAll ? latest : latest.slice(0, 6)
              return (
                <div key={aid} className="rounded-lg overflow-hidden" style={card}>
                  <button
                    onClick={() => act && onOpen("activites", aid)}
                    disabled={!act}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left"
                    style={{ background: "var(--secondary)" }}
                  >
                    <Icon name="file" size={13} />
                    <span className="text-xs font-medium truncate flex-1">{name}</span>
                    <span className="text-[10px]" style={muted}>
                      {total} valeur(s)
                    </span>
                    {act && <Icon name="chevR" size={11} />}
                  </button>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-0.5 px-3 py-2">
                    {shown.map((v) => {
                      const attr =
                        find("attributs", idOf(v.attribut, "idAttribut")) ?? v.attribut
                      return (
                        <div
                          key={rowId(v, "idValeur")}
                          className="flex items-baseline gap-2 min-w-0 py-0.5"
                        >
                          <dt className="text-[11px] flex-shrink-0 max-w-[55%] truncate" style={muted}>
                            {String(attr?.nomAttribut ?? "Attribut")}
                          </dt>
                          <dd className="text-xs font-medium truncate flex-1 text-right">
                            {String(v.valeur ?? "—")}
                          </dd>
                        </div>
                      )
                    })}
                  </dl>
                  {latest.length > 6 && (
                    <button
                      onClick={() => setShowAll((s) => !s)}
                      className="w-full py-1 text-[10px]"
                      style={{ ...muted, borderTop: "1px solid var(--border)" }}
                    >
                      {showAll ? "Réduire" : `Afficher tout (${latest.length})`}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Section>

      {/* ═══════ 4. Dernière saisie + avancement des activités ═══════ */}
      {avancement.length > 0 && (
        <Section title="Avancement des activités du groupement">
          <div className="space-y-1.5">
            {avancement.map(({ act, av }) => {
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
        </Section>
      )}

      {/* Dernière saisie, une seule fois */}
      {vals.length > 0 && (
        <p className="text-[10px] text-right" style={muted}>
          Dernière saisie :{" "}
          {fmtDateTime(
            vals
              .map((v) => String(v.dateSaisie ?? ""))
              .sort()
              .reverse()[0],
          ) || "—"}
        </p>
      )}
    </div>
  )
}

function personLabel(key: string) {
  const labels: Record<string, string> = {
    nomComplet: "Nom",
    cin: "CIN",
    telephone: "Téléphone",
    email: "E-mail",
    adresse: "Adresse",
    dateNaissance: "Naissance",
    sexe: "Sexe",
    profession: "Profession",
  }
  return labels[key] ?? key
}
