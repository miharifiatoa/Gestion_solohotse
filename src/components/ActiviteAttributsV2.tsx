import { useMemo, useState } from "react"
import { useEntityStore } from "../context/EntityStore"
import { display, rowId } from "../config/resources"
import { idOf } from "../utils/relations"
import { pick } from "../utils/data"
import { getErrorMessage } from "../services/api"
import { endpoints } from "../services/referenceService"
import { Icon, ghostBtn, inputStyle, muted, primaryBtn } from "./mediatheque/ui"
import { Pill, card, SectionTitle } from "./adminUi"
import type { Row } from "../services/referenceService"
import type { EntityKey } from "../config/entities"
import { classify } from "../utils/attributKind"
import { AttributeManager } from "./eav/AttributeManager"
import { ATTRIBUT_TYPES } from "./eav/eavTypes"

interface Props {
  activite: Row
  canEdit: boolean
  onChange: () => void
  onOpen: (type: EntityKey, id: number) => void
}

export default function ActiviteAttributsV2({
  activite,
  canEdit,
  onChange,
  onOpen,
}: Props) {
  const store = useEntityStore()
  const { data, rel } = store
  const idActivite = rowId(activite, "idActivite")

  const attrs = useMemo(
    () =>
      (rel.attributsOfActivite(idActivite) as Row[]).filter(
        (a) => String(a.portee ?? "BENEFICIAIRE") === "BENEFICIAIRE",
      ),
    [rel, idActivite],
  )

  const benefs = useMemo(() => rel.benefsOfActivite(activite), [rel, activite])

  /* Classify all attributes in one pass */
  const { titres, series, valeurs } = useMemo(
    () => classify(attrs, data.valeurs),
    [attrs, data.valeurs],
  )

  const [serieFilter, setSerieFilter] = useState<{
    aid: number
    value: string
  } | null>(null)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newAttr, setNewAttr] = useState({
    nomAttribut: "",
    typeDonnee: "String",
    portee: "BENEFICIAIRE",
    requis: false,
  })

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      await onChange()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const statFor = (aid: number, rows: { bid: number }[]) => {
    const filled = rows.filter((row) => {
      const bid = row.bid
      return data.valeurs.some(
        (v) =>
          rowId(v.attribut, "idAttribut") === aid &&
          rowId(v.beneficiaire, "idBeneficiaire") === bid,
      )
    }).length
    return {
      filled,
      taux: rows.length ? Math.round((filled / rows.length) * 100) : 0,
    }
  }

  return (
    <div className="space-y-6">
      {/* ═══════ SECTION 1 — Attributs TITRE (une seule fois) ═══════ */}
      {titres.length > 0 && (
        <section className="space-y-2">
          <div className="grid md:grid-cols-2 gap-2">
            {titres.map((a) => {
              const aid = rowId(a, "idAttribut")
              const vals = data.valeurs.filter(
                (v) => rowId(v.attribut, "idAttribut") === aid,
              )
              const uniqueVals = Array.from(
                new Set(vals.map((v) => String(v.valeur ?? ""))),
              ).filter(Boolean)
              return (
                <div
                  key={aid}
                  className="p-3 rounded-lg space-y-1"
                  style={card}
                >
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onOpen("attributs", aid)}
                      className="text-sm font-semibold hover:underline flex-1 text-left truncate"
                    >
                      {String(a.nomAttribut ?? "—")}
                    </button>
                    <Pill tone="warning">
                      {String(a.typeDonnee ?? "Titre")}
                    </Pill>
                  </div>
                  <div className="text-xs space-y-1" style={muted}>
                    {uniqueVals.length === 0 ? (
                      <em>Aucune valeur</em>
                    ) : uniqueVals.length === 1 ? (
                      <div className="flex items-center gap-2">
                        <Pill tone="success">valeur commune</Pill>
                        <strong style={{ color: "var(--foreground)" }}>
                          {uniqueVals[0]}
                        </strong>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <span className="text-[10px] italic">
                          {uniqueVals.length} valeurs distinctes détectées (ne
                          devrait pas arriver pour un Titre)
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {uniqueVals.slice(0, 10).map((v) => (
                            <span
                              key={v}
                              className="px-2 py-0.5 rounded-full"
                              style={{
                                background: "var(--secondary)",
                                border: "1px solid var(--border)",
                              }}
                            >
                              {v}
                            </span>
                          ))}
                          {uniqueVals.length > 10 && (
                            <span>+{uniqueVals.length - 10}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* ═══════ SECTION 2 — Attributs SÉRIE (filtres cliquables) ═══════ */}
      {series.length > 0 && (
        <section className="space-y-2">
          <SectionTitle
            icon="tag"
            title="Séries / Variétés"
            subtitle="Cliquez sur une valeur pour filtrer les bénéficiaires"
          />
          {series.map((a) => {
            const aid = rowId(a, "idAttribut")
            const counts = new Map<string, number>()
            data.valeurs
              .filter((v) => rowId(v.attribut, "idAttribut") === aid)
              .forEach((v) => {
                const val = String(v.valeur ?? "").trim()
                if (val) counts.set(val, (counts.get(val) ?? 0) + 1)
              })
            const sorted = Array.from(counts.entries()).sort(
              (a, b) => b[1] - a[1],
            )

            return (
              <div key={aid} className="p-3 rounded-lg space-y-2" style={card}>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onOpen("attributs", aid)}
                    className="text-sm font-semibold hover:underline flex-1 text-left"
                  >
                    {String(a.nomAttribut ?? "—")}
                  </button>
                  <Pill>{String(a.typeDonnee ?? "Série")}</Pill>
                  <span className="text-[11px]" style={muted}>
                    {sorted.reduce((s, [, n]) => s + n, 0)} valeur(s)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sorted.map(([val, n]) => {
                    const isActive =
                      serieFilter?.aid === aid && serieFilter.value === val
                    return (
                      <button
                        key={val}
                        onClick={() =>
                          setSerieFilter(isActive ? null : { aid, value: val })
                        }
                        className="px-2.5 py-1 rounded-full text-[11px] transition hover:brightness-110"
                        style={{
                          background: isActive
                            ? "var(--primary)"
                            : "var(--secondary)",
                          color: isActive
                            ? "var(--primary-foreground)"
                            : "var(--primary)",
                          border: `1px solid ${
                            isActive ? "var(--primary)" : "var(--border)"
                          }`,
                        }}
                      >
                        {val} <span style={{ opacity: 0.7 }}>({n})</span>
                        {isActive && <span className="ml-1">✓</span>}
                      </button>
                    )
                  })}
                  {sorted.length === 0 && (
                    <span className="text-[11px] italic" style={muted}>
                      Aucune valeur
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* ═══════ SECTION 3 — Attributs VALEUR (redirige vers EAV) ═══════ */}
      {valeurs.length > 0 && (
        <section className="space-y-2">
          <div
            className="p-3 rounded-lg"
            style={{
              background: "rgba(99,102,241,0.08)",
              border: "1px solid rgba(99,102,241,0.3)",
            }}
          >
            <p className="text-sm font-semibold" style={{ color: "#6366f1" }}>
              {valeurs.length} attribut(s) de valeur
            </p>
            <p className="text-xs" style={muted}>
              Utilisez l'onglet <strong>Tableau de valeur</strong> (EAV) pour
              saisir et visualiser les données par bénéficiaire.
            </p>
            <div className="flex flex-wrap gap-1 mt-2">
              {valeurs.map((a) => (
                <Pill key={rowId(a, "idAttribut")} tone="muted">
                  {String(a.nomAttribut)}
                </Pill>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ═══════ SECTION 4 — Attributs et caractéristiques (gestion) ═══════ */}
      {canEdit && (
        <section className="space-y-2">
          <SectionTitle
            icon="edit"
            title="Attributs et caractéristiques"
            subtitle={`${attrs.length} attribut(s) — renommer, changer le type, la portée, ou supprimer`}
          />
          {error && (
            <p className="text-xs" style={{ color: "#e05555" }}>
              {error}
            </p>
          )}
          <div
            className="flex gap-1.5 p-2 rounded-lg"
            style={{
              background: "var(--card)",
              border: "1px dashed var(--border)",
            }}
          >
            <input
              placeholder="Nouvel attribut (ex: Qté semence)"
              value={newAttr.nomAttribut}
              onChange={(e) =>
                setNewAttr({ ...newAttr, nomAttribut: e.target.value })
              }
              className="flex-1 px-2 py-1 rounded text-xs outline-none"
              style={inputStyle}
            />
            <select
              value={newAttr.typeDonnee}
              onChange={(e) =>
                setNewAttr({ ...newAttr, typeDonnee: e.target.value })
              }
              className="px-2 py-1 rounded text-xs outline-none"
              style={inputStyle}
            >
              {ATTRIBUT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select
              value={newAttr.portee}
              onChange={(e) =>
                setNewAttr({ ...newAttr, portee: e.target.value })
              }
              className="px-2 py-1 rounded text-xs outline-none"
              style={inputStyle}
            >
              <option value="BENEFICIAIRE">Bénéficiaire</option>
              <option value="GROUPEMENT">Groupement</option>
              <option value="LOCALISATION">Localisation</option>
              <option value="ACTIVITE">Activité</option>
            </select>
            <label className="flex items-center gap-1 text-xs" style={muted}>
              <input
                type="checkbox"
                checked={newAttr.requis}
                onChange={(e) =>
                  setNewAttr({ ...newAttr, requis: e.target.checked })
                }
              />{" "}
              requis
            </label>
            <button
              disabled={busy}
              className="px-3 py-1 rounded text-xs"
              style={primaryBtn}
              onClick={() => {
                const nom = newAttr.nomAttribut.trim()
                if (!nom) return setError("Nom obligatoire")
                if (
                  attrs.some(
                    (a) =>
                      String(a.nomAttribut).toLowerCase() === nom.toLowerCase(),
                  )
                )
                  return setError("Existe déjà")
                run(async () => {
                  await endpoints.attributs.create(idActivite, {
                    nomAttribut: nom,
                    typeDonnee: newAttr.typeDonnee,
                    portee: newAttr.portee,
                    requis: newAttr.requis,
                  })
                  setNewAttr({
                    nomAttribut: "",
                    typeDonnee: "String",
                    portee: "BENEFICIAIRE",
                    requis: false,
                  })
                })
              }}
            >
              <Icon name="plus" size={12} /> Attribut
            </button>
          </div>
          <div
            className="rounded-lg space-y-2"
            style={{
              background: "var(--card)",
              border: "1px solid var(--border)",
            }}
          >
            <AttributeManager
              allAttrs={attrs}
              titres={titres}
              series={series}
              lines={benefs.map((b) => ({
                b,
                bid: rowId(b, "idBeneficiaire"),
                name: String(
                  b.personne?.nomComplet ??
                    b.codeIdentificationBeneficiaire ??
                    "—",
                ),
                code: String(b.codeIdentificationBeneficiaire ?? ""),
                group: String(b.groupement?.nomGroupement ?? "—"),
                zones: {},
              }))}
              stat={statFor}
              busy={busy}
              run={run}
            />
          </div>
        </section>
      )}
    </div>
  )
}
