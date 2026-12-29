import { useState, useMemo, type ReactNode } from "react"
import { rowId, display } from "../config/resources"
import { pick } from "../utils/data"
import { computeAvancement } from "../utils/avancement"
import { classify, benefIdOf } from "../utils/attributKind"
import { useEntityStore } from "../context/EntityStore"
import { Icon, muted } from "./mediatheque/ui"
import { card } from "./adminUi"
import ActiviteTerrain from "./ActiviteTerrain"
import ActiviteAttributsV2 from "./ActiviteAttributsV2"
import { ActeursDeLaCibleSection } from "./acteurs/ActeursDeLaCibleSection"
import EavEditor from "./EavEditor"
import ActiviteAvancement from "./ActiviteAvancement"
import SaisieSuccessive from "./SaisieSuccessive"
import type { EntityKey } from "../config/entities"
import type { Row } from "../services/referenceService"

type Section = "apercu" | "attributs" | "valeurs" | "avancement" | "zone" | "saisie"

const toneFor = (taux: number) =>
  taux >= 80 ? "#34d399" : taux >= 40 ? "#fbbf24" : "#f87171"

function CarteLien({
  titre,
  valeur,
  sousTitre,
  icone,
  onClick,
}: {
  titre: string
  valeur: string
  sousTitre?: string
  icone: "report" | "folder"
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="text-left p-3 rounded-lg transition-all hover:brightness-110"
      style={card}
    >
      <div className="flex items-start gap-2">
        <span style={{ color: "var(--primary)" }}>
          <Icon name={icone} size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-tight truncate">{titre}</p>
          {sousTitre && (
            <p className="text-[11px] mt-0.5 truncate" style={muted}>
              {sousTitre}
            </p>
          )}
        </div>
        <Icon name="chevR" size={13} />
      </div>
      <p
        className="text-lg mt-2 leading-none"
        style={{ fontFamily: "var(--font-mono)", color: "var(--primary)" }}
      >
        {valeur}
      </p>
    </button>
  )
}

/** Section activité : aperçu unifié + navigation interne vers les sous-sections. */
export default function ActiviteOverview({
  activite,
  canEdit,
  onChange,
  onOpen,
}: {
  activite: Row
  canEdit: boolean
  onChange: () => void | Promise<void>
  onOpen: (type: EntityKey, id: number) => void
}) {
  const store = useEntityStore()
  const { data, rel, find } = store
  const [section, setSection] = useState<Section>("apercu")

  const idActivite = rowId(activite, "idActivite")
  const attrs = rel.attributsOfActivite(idActivite)
  const vals = rel.valeursOfActivite(idActivite)
  const groups = rel.groupementsOfActivite(activite)
  const adv = computeAvancement(data, find, activite, rel)
  const ton = toneFor(adv.taux)

  /* Attributs TITRE (valeurs communes) et SÉRIES (filtres) de l'activité */
  const { titres, series, byAttr } = useMemo(
    () => classify(attrs, data.valeurs),
    [attrs, data.valeurs],
  )
  const titresInfos = titres.map((a) => {
    const aid = rowId(a, "idAttribut")
    const unique = Array.from(
      new Set(
        (byAttr.get(aid) ?? []).map((v) => String(v.valeur ?? "").trim()),
      ),
    ).filter(Boolean)
    return { a, aid, unique }
  })
  const seriesInfos = series.map((a) => {
    const aid = rowId(a, "idAttribut")
    const counts = new Map<string, number>()
    ;(byAttr.get(aid) ?? [])
      .filter((v) => !Number.isNaN(benefIdOf(v)))
      .forEach((v) => {
        const k = String(v.valeur ?? "").trim()
        if (k) counts.set(k, (counts.get(k) ?? 0) + 1)
      })
    return {
      a,
      aid,
      sorted: Array.from(counts.entries()).sort((x, y) => y[1] - x[1]),
    }
  })

  const retour = (
    <button
      onClick={() => setSection("apercu")}
      className="inline-flex items-center gap-1 text-[11px] mb-2"
      style={{ color: "var(--primary)" }}
    >
      <Icon name="chevL" size={11} /> Retour à l'aperçu
    </button>
  )

  const sectionActeurs = (
    <section className="space-y-2">
      <p
        className="text-xs font-semibold uppercase tracking-wider"
        style={muted}
      >
        Acteurs intervenant sur cette activité
      </p>
      <ActeursDeLaCibleSection type="ACTIVITE" idCible={idActivite} />
    </section>
  )

  if (section !== "apercu") {
    let contenu: ReactNode
    if (section === "attributs")
      contenu = (
        <ActiviteAttributsV2
          activite={activite}
          canEdit={canEdit}
          onChange={() => void onChange()}
          onOpen={onOpen}
        />
      )
    else if (section === "valeurs")
      contenu = (
        <EavEditor
          activite={activite}
          canEdit={canEdit}
          onChange={onChange}
          onOpen={onOpen}
        />
      )
    else if (section === "avancement")
      contenu = <ActiviteAvancement activite={activite} onOpen={onOpen} />
    else if (section === "zone")
      contenu = (
        <ActiviteTerrain
          activite={activite}
          canEdit={canEdit}
          onChange={onChange}
          onOpen={onOpen}
        />
      )
    else
      contenu = (
        <SaisieSuccessive activite={activite} onChange={() => void onChange()} />
      )

    return (
      <div className="space-y-2">
        {retour}
        {contenu}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* ═══════ Identité de l'activité ═══════ */}
      <section
        className="rounded-xl p-5"
        style={{
          background:
            "linear-gradient(135deg, rgba(232,201,126,0.14), rgba(232,201,126,0.02))",
          border: "1px solid rgba(232,201,126,0.35)",
        }}
      >
        <p
          className="text-[10px] uppercase tracking-[0.2em] mb-1.5"
          style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
        >
          Activité · #{idActivite}
        </p>
        <h1
          className="text-2xl sm:text-3xl leading-tight"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          {String(pick(activite, "nomActivite") ?? display(activite))}
        </h1>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4">
          {pick(activite, "typeActivite") && (
            <span className="inline-flex items-center gap-1.5 text-xs">
              <Icon name="book" size={13} />
              <span style={muted}>Type</span>
              <strong>{String(pick(activite, "typeActivite"))}</strong>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-xs">
            <Icon name="folder" size={13} />
            <span style={muted}>Groupements</span>
            <strong>{groups.length}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs">
            <Icon name="file" size={13} />
            <span style={muted}>Attributs</span>
            <strong>{attrs.length}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs">
            <Icon name="clipboard" size={13} />
            <span style={muted}>Valeurs</span>
            <strong>{vals.length}</strong>
          </span>
        </div>
        {pick(activite, "objectifActivite") && (
          <p className="text-sm mt-3" style={muted}>
            {String(pick(activite, "objectifActivite"))}
          </p>
        )}

        {/* Attributs TITRE — valeurs communes de l'activité */}
        {titresInfos.length > 0 && (
          <div
            className="mt-4 pt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3"
            style={{ borderTop: "1px solid rgba(232,201,126,0.25)" }}
          >
            {titresInfos.map(({ a, unique }) => (
              <div key={rowId(a, "idAttribut")}>
                <p
                  className="text-[10px] uppercase tracking-wider mb-0.5"
                  style={muted}
                >
                  {String(a.nomAttribut)}
                </p>
                <p
                  className="text-base leading-snug"
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  {unique.length === 0 ? (
                    <span style={muted}>—</span>
                  ) : unique.length === 1 ? (
                    unique[0]
                  ) : (
                    unique.join(" · ")
                  )}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Attributs SÉRIE — répartition des valeurs */}
        {seriesInfos.length > 0 && (
          <div
            className="mt-4 pt-4 space-y-2.5"
            style={{ borderTop: "1px solid rgba(232,201,126,0.25)" }}
          >
            {seriesInfos.map(({ a, sorted }) => {
              const total = sorted.reduce((s, [, n]) => s + n, 0)
              return (
                <div key={rowId(a, "idAttribut")}>
                  <div className="flex items-baseline gap-2 mb-1">
                    <p className="text-[10px] uppercase tracking-wider" style={muted}>
                      {String(a.nomAttribut)}
                    </p>
                    <span className="text-[10px]" style={muted}>
                      {total} valeur(s)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {sorted.map(([val, n]) => (
                      <span
                        key={val}
                        className="px-2.5 py-1 rounded-full text-[11px] inline-flex items-center gap-1.5"
                        style={{
                          border: "1px solid rgba(245,158,11,0.45)",
                          background: "rgba(245,158,11,0.12)",
                        }}
                        title={`${val} — ${n} valeur(s)`}
                      >
                        {val}
                        <span style={{ color: "#b45309", fontFamily: "var(--font-mono)" }}>
                          {n}
                        </span>
                      </span>
                    ))}
                    {sorted.length === 0 && (
                      <span className="text-[11px] italic" style={muted}>
                        Aucune valeur
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* ═══════ Deux cartes d'accès rapide ═══════ */}
      <section className="grid sm:grid-cols-2 gap-2">
        <CarteLien
          titre="Avancement"
          valeur={`${adv.taux}%`}
          sousTitre={`${adv.filled}/${adv.expected} cellules — ouvrir le tableau de valeur`}
          icone="report"
          onClick={() => setSection("valeurs")}
        />
        <CarteLien
          titre="Zone d'intervention"
          valeur={`${groups.length} groupement(s)`}
          sousTitre={`${adv.benefDetails.length} bénéficiaire(s)`}
          icone="folder"
          onClick={() => setSection("zone")}
        />
      </section>

      {/* ═══════ Accès aux autres sous-sections ═══════ */}
      <section className="flex flex-wrap gap-1.5">
        {[
          { key: "attributs" as Section, label: `Attributs (${attrs.length})` },
          { key: "avancement" as Section, label: "Avancement détaillé" },
          { key: "saisie" as Section, label: "Saisie successive" },
        ].map((b) => (
          <button
            key={b.key}
            onClick={() => setSection(b.key)}
            className="px-2.5 py-1 rounded text-[11px] inline-flex items-center gap-1"
            style={{
              border: "1px solid var(--border)",
              color: "var(--primary)",
            }}
          >
            {b.label} <Icon name="chevR" size={10} />
          </button>
        ))}
      </section>

      {/* ═══════ Zone d'intervention : aperçu compact, cliquable ═══════ */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p
            className="text-xs font-semibold uppercase tracking-wider"
            style={muted}
          >
            Zone d'intervention ({groups.length} groupement(s))
          </p>
          <button
            onClick={() => setSection("zone")}
            className="text-[10px] inline-flex items-center gap-1"
            style={{ color: "var(--primary)" }}
          >
            Ouvrir <Icon name="chevR" size={10} />
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {groups.slice(0, 12).map((g) => {
            const gid = rowId(g, "idGroupement")
            return (
              <button
                key={gid}
                onClick={() => onOpen("groupements", gid)}
                className="px-2.5 py-1 rounded-full text-[11px] inline-flex items-center gap-1.5 hover:brightness-110"
                style={{
                  border: "1px solid var(--border)",
                  background: "var(--secondary)",
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ background: "var(--primary)" }}
                />
                <span className="truncate">
                  {String(pick(g, "nomGroupement") ?? display(g))}
                </span>
                <span style={{ color: "var(--muted-foreground)" }}>
                  {rel.benefsOfGroupement(gid).length}
                </span>
              </button>
            )
          })}
          {groups.length > 12 && (
            <button
              onClick={() => setSection("zone")}
              className="px-2.5 py-1 rounded-full text-[11px]"
              style={{ color: "var(--primary)" }}
            >
              +{groups.length - 12} autres
            </button>
          )}
        </div>
      </section>

      <p className="text-[10px]" style={muted}>
        Avancement : <span style={{ color: ton }}>{adv.taux}%</span> ·{" "}
        {adv.benefsComplete} complets · {adv.benefsPartial} partiels ·{" "}
        {adv.benefsEmpty} vides
      </p>

      {sectionActeurs}
    </div>
  )
}
