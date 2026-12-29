import { useMemo, useState, useEffect, type KeyboardEvent } from "react"
import { rowId, display } from "../config/resources"
import { pick } from "../utils/data"
import { endpoints, type Row } from "../services/referenceService"
import { getErrorMessage } from "../services/api"
import { useEntityStore } from "../context/EntityStore"
import { chainOf, levelsOf, zonesOfGroupement } from "../utils/zones"
import { computeAvancement } from "../utils/avancement"
import { classify } from "../utils/attributKind"
import { Icon, Modal, ghostBtn, inputStyle, muted, primaryBtn } from "./mediatheque/ui"
import { ErrorBanner, card, field, Pill } from "./adminUi"
import { ValueInput } from "./eav/EavInputs"
import ValeursImportExcel from "./eav/ValeursImportExcel"

type Props = {
  activite: Row
  onChange: () => void | Promise<void>
}

type StepKind = "activite" | "zone" | "groupement" | "beneficiaire"
interface Step {
  kind: StepKind
  entity: Row
  attrs: Row[]
  parent?: Step
  index: number
  total: number
  title: string
  subtitle?: string
}

const porteeLabels: Record<string, string> = {
  ACTIVITE: "Activité",
  LOCALISATION: "Localisation",
  GROUPEMENT: "Groupement",
  BENEFICIAIRE: "Bénéficiaire",
}

const toneFor = (taux: number) =>
  taux >= 80 ? "#34d399" : taux >= 40 ? "#fbbf24" : "#f87171"

/** Libellé d'un bénéficiaire : nom, sinon code. */
const benefLabel = (b: Row) =>
  String(
    pick(b.personne, "nomComplet") ?? pick(b, "codeIdentificationBeneficiaire") ?? display(b),
  )

/** Libellé de l'entité d'une étape. */
function stepTitle(s: Omit<Step, "index" | "total" | "title">): string {
  if (s.kind === "activite") return String(pick(s.entity, "nomActivite") ?? display(s.entity))
  if (s.kind === "zone") return String(pick(s.entity, "nomLocalisation") ?? display(s.entity))
  if (s.kind === "groupement") return String(pick(s.entity, "nomGroupement") ?? display(s.entity))
  return benefLabel(s.entity)
}

export default function SaisieSuccessive({ activite, onChange }: Props) {
  const store = useEntityStore()
  const { data, rel, find } = store
  const idActivite = rowId(activite, "idActivite")

  const allAttrs = rel.attributsOfActivite(idActivite)

  /* Attributs saisissables uniquement : les TITRES et SÉRIES sont des métadonnées, pas des champs */
  const { titres, series, valeurs: saisissables } = useMemo(
    () => classify(allAttrs, data.valeurs),
    [allAttrs, data.valeurs],
  )
  const titleAttr = (aid: number) =>
    [...titres, ...series].find((a) => rowId(a, "idAttribut") === aid)

  const byPortee = useMemo(() => {
    const of = (p: string) =>
      saisissables.filter((a) => String(a.portee ?? "BENEFICIAIRE") === p)
    return {
      ACTIVITE: of("ACTIVITE"),
      LOCALISATION: of("LOCALISATION"),
      GROUPEMENT: of("GROUPEMENT"),
      BENEFICIAIRE: of("BENEFICIAIRE"),
    }
  }, [saisissables])

  const groups = useMemo(
    () =>
      rel.groupementsOfActivite(activite).sort((a, b) => {
        const za = zonesOfGroupement(a, find)
        const zb = zonesOfGroupement(b, find)
        return Object.values(za)
          .join(" > ")
          .localeCompare(Object.values(zb).join(" > "))
      }),
    [activite, rel, find],
  )

  const steps = useMemo<Step[]>(() => {
    const s: Step[] = []
    if (byPortee.ACTIVITE.length)
      s.push({
        kind: "activite",
        entity: activite,
        attrs: byPortee.ACTIVITE,
        index: 0,
        total: 0,
        title: stepTitle({
          kind: "activite",
          entity: activite,
          attrs: byPortee.ACTIVITE,
        }),
      })

    const zonesMap = new Map<number, Row>()
    groups.forEach((g) => {
      chainOf(g.localisation, find).forEach((loc) => {
        const id = rowId(loc, "idLocalisation")
        if (!zonesMap.has(id)) zonesMap.set(id, loc)
      })
    })
    const niveaux = levelsOf(data.niveaux)
    const sortedZones = Array.from(zonesMap.values()).sort((a, b) => {
      const oa = niveaux.find((n) => n.id === rowId(a.niveau, "idNiveau"))?.ordre ?? 99
      const ob = niveaux.find((n) => n.id === rowId(b.niveau, "idNiveau"))?.ordre ?? 99
      return oa - ob
    })
    if (byPortee.LOCALISATION.length)
      sortedZones.forEach((z) =>
        s.push({
          kind: "zone",
          entity: z,
          attrs: byPortee.LOCALISATION,
          index: 0,
          total: 0,
          title: stepTitle({ kind: "zone", entity: z, attrs: byPortee.LOCALISATION }),
        }),
      )

    groups.forEach((g) => {
      const nb = rel.benefsOfGroupement(rowId(g, "idGroupement")).length
      if (byPortee.GROUPEMENT.length)
        s.push({
          kind: "groupement",
          entity: g,
          attrs: byPortee.GROUPEMENT,
          index: 0,
          total: 0,
          title: stepTitle({
            kind: "groupement",
            entity: g,
            attrs: byPortee.GROUPEMENT,
          }),
          subtitle: `${nb} bénéficiaire(s)`,
        })
      if (!byPortee.BENEFICIAIRE.length) return
      rel.benefsOfGroupement(rowId(g, "idGroupement")).forEach((b) =>
        s.push({
          kind: "beneficiaire",
          entity: b,
          attrs: byPortee.BENEFICIAIRE,
          parent: s[s.length - 1],
          index: 0,
          total: 0,
          title: stepTitle({
            kind: "beneficiaire",
            entity: b,
            attrs: byPortee.BENEFICIAIRE,
          }),
          subtitle: String(pick(g, "nomGroupement") ?? display(g)),
        }),
      )
    })
    s.forEach((step, i) => {
      step.index = i
      step.total = s.length
    })
    return s
  }, [byPortee, groups, rel, data.niveaux, find, activite])

  const [stepIdx, setStepIdx] = useState(0)
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saveCount, setSaveCount] = useState(0)
  const [done, setDone] = useState(false)
  const [showImport, setShowImport] = useState(false)

  useEffect(() => {
    setStepIdx((i) => (steps.length ? Math.min(i, steps.length - 1) : 0))
  }, [steps.length])

  const step = steps[stepIdx]
  const isLast = stepIdx >= steps.length - 1
  const progress = steps.length ? Math.round(((stepIdx + 1) / steps.length) * 100) : 0

  /* Chaîne de localisation du groupement/bénéficiaire courant */
  const chain = useMemo(() => {
    if (!step) return []
    const loc =
      step.kind === "beneficiaire"
        ? step.parent?.entity.localisation
        : step.kind === "groupement"
          ? step.entity.localisation
          : step.kind === "zone"
            ? step.entity
            : undefined
    const niveaux = levelsOf(data.niveaux)
    return chainOf(loc, find).map((z) => {
      const niv = niveaux.find((n) => n.id === rowId(z.niveau, "idNiveau"))
      return {
        label: niv?.name ?? "Zone",
        value: String(pick(z, "nomLocalisation") ?? display(z)),
      }
    })
  }, [step, data.niveaux, find])

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      saveAndNext()
    }
  }

  const saveAndNext = async () => {
    if (!step) return
    const vides = step.attrs.filter(
      (a) => a.requis === true && !(drafts[rowId(a, "idAttribut")] ?? "").trim(),
    )
    if (vides.length) {
      setError(
        `Champ(s) requis : ${vides.map((a) => a.nomAttribut).join(", ")}. Utilisez « Passer » pour laisser vide.`,
      )
      return
    }
    setError(null)
    setBusy(true)
    try {
      for (const a of step.attrs) {
        const aid = rowId(a, "idAttribut")
        const v = drafts[aid]?.trim()
        if (!v) continue
        const body: Record<string, unknown> = { valeur: v, description: "partiel" }
        if (a.portee === "BENEFICIAIRE") {
          const bid = rowId(step.entity, "idBeneficiaire")
          if (Number.isNaN(bid)) continue
          body.beneficiaire = { idBeneficiaire: bid }
        } else if (a.portee === "GROUPEMENT") {
          const gid = rowId(step.entity, "idGroupement")
          if (Number.isNaN(gid)) continue
          body.groupement = { idGroupement: gid }
        } else if (a.portee === "LOCALISATION") {
          const lid = rowId(step.entity, "idLocalisation")
          if (Number.isNaN(lid)) continue
          body.localisation = { idLocalisation: lid }
        }
        await endpoints.valeurs.create(aid, body)
      }
      setDrafts({})
      setSaveCount((c) => c + 1)
      if (saveCount >= 24) {
        await onChange()
        setSaveCount(0)
      }
      if (!isLast) setStepIdx((i) => i + 1)
      else setDone(true)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const skip = () => {
    setDrafts({})
    setError(null)
    if (!isLast) setStepIdx((i) => i + 1)
    else setDone(true)
  }

  const previous = () => {
    setDrafts({})
    setError(null)
    if (stepIdx > 0) setStepIdx((i) => i - 1)
  }

  const jumpTo = (kind: StepKind) => {
    let i = stepIdx + 1
    while (i < steps.length && steps[i].kind !== kind) i++
    if (i < steps.length) {
      setDrafts({})
      setStepIdx(i)
    }
  }

  const finir = async () => {
    await onChange()
    setDone(true)
  }

  const adv = computeAvancement(data, find, activite, rel)

  if (done || !step) {
    return (
      <div className="p-8 rounded-xl text-center space-y-3" style={card}>
        <span
          className="inline-flex w-14 h-14 rounded-full items-center justify-center"
          style={{ background: "rgba(52,211,153,0.15)", color: "#34d399" }}
        >
          <Icon name="check" size={28} />
        </span>
        <h3 className="text-lg" style={{ fontFamily: "var(--font-serif)" }}>
          Saisie terminée
        </h3>
        <p className="text-sm" style={muted}>
          Avancement actuel : {adv.filled}/{adv.expected} cellules ({adv.taux}%).
        </p>
        <button
          onClick={finir}
          className="px-4 py-2 rounded text-sm inline-flex items-center gap-1.5"
          style={primaryBtn}
        >
          <Icon name="refresh" size={13} /> Recharger les données
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* ═══════ Barre de progression + navigation rapide ═══════ */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex-1 min-w-[160px]">
          <div className="flex items-baseline justify-between mb-1">
            <span
              className="text-[10px] uppercase tracking-[0.15em]"
              style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
            >
              Étape {stepIdx + 1} / {steps.length}
            </span>
            <span className="text-[11px]" style={muted}>
              {progress}%
            </span>
          </div>
          <div
            className="h-1.5 rounded-full overflow-hidden"
            style={{ background: "var(--secondary)" }}
          >
            <div
              className="h-full transition-all"
              style={{ width: `${progress}%`, background: "var(--primary)" }}
            />
          </div>
        </div>
        {step.kind === "beneficiaire" && (
          <div className="flex gap-1">
            <button
              onClick={() => jumpTo("groupement")}
              className="px-2 py-1 rounded text-[11px]"
              style={ghostBtn}
            >
              Groupement suivant
            </button>
            <button
              onClick={() => jumpTo("zone")}
              className="px-2 py-1 rounded text-[11px]"
              style={ghostBtn}
            >
              Zone suivante
            </button>
          </div>
        )}
        <button
          onClick={() => setShowImport(true)}
          className="px-3 py-1.5 rounded text-[11px] inline-flex items-center gap-1.5"
          style={primaryBtn}
          title="Importer des valeurs depuis un fichier Excel"
        >
          <Icon name="upload" size={12} /> Import Excel
        </button>
      </div>

      {error && <ErrorBanner>{error}</ErrorBanner>}

      {/* ═══════ Contexte hiérarchique stylisé ═══════ */}
      <div
        className="rounded-xl p-4"
        style={{
          background:
            "linear-gradient(135deg, rgba(232,201,126,0.12), rgba(232,201,126,0.02))",
          border: "1px solid rgba(232,201,126,0.3)",
        }}
      >
        {chain.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 mb-2">
            {chain.map((c, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                {i > 0 && <span style={muted}>›</span>}
                <span
                  className="px-2 py-0.5 rounded-full text-[10px]"
                  style={{
                    border: "1px solid var(--border)",
                    background: "var(--card)",
                  }}
                  title={c.label}
                >
                  {c.value}
                </span>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-start gap-2 flex-wrap">
          <Pill tone="primary">{porteeLabels[step.kind.toUpperCase()] ?? step.kind}</Pill>
          <h2
            className="text-xl leading-tight flex-1 min-w-0"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {step.title}
          </h2>
        </div>
        {step.subtitle && (
          <p className="text-xs mt-1" style={muted}>
            {step.subtitle}
          </p>
        )}
      </div>

      {/* ═══════ Attributs TITRE de l'activité (contexte, lecture seule) ═══════ */}
      {titres.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-2 px-1">
          {titres.map((a) => {
            const aid = rowId(a, "idAttribut")
            const unique = Array.from(
              new Set(
                data.valeurs
                  .filter((v) => rowId(v.attribut, "idAttribut") === aid)
                  .map((v) => String(v.valeur ?? "").trim()),
              ),
            ).filter(Boolean)
            return (
              <div key={aid} className="min-w-0">
                <p className="text-[9px] uppercase tracking-wider" style={muted}>
                  {String(a.nomAttribut)}
                </p>
                <p className="text-xs font-medium truncate" title={unique.join(" · ")}>
                  {unique.length ? unique.join(" · ") : "—"}
                </p>
              </div>
            )
          })}
        </div>
      )}

      {/* ═══════ Champs de saisie ═══════ */}
      <div className="rounded-xl p-4 space-y-4" style={card}>
        {step.attrs.length === 0 ? (
          <p className="text-sm text-center py-6" style={muted}>
            Aucun attribut à saisir pour cette étape.
          </p>
        ) : (
          step.attrs.map((a) => {
            const aid = rowId(a, "idAttribut")
            const val = drafts[aid] ?? ""
            const meta = titleAttr(aid)
            return (
              <div key={aid} className="space-y-1.5">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <label className="text-sm font-medium">
                    {String(a.nomAttribut)}
                    {a.requis === true && (
                      <span style={{ color: "#f87171" }}> *</span>
                    )}
                  </label>
                  <Pill tone="muted">{String(a.typeDonnee ?? "String")}</Pill>
                  {a.requis === true && <Pill tone="danger">Requis</Pill>}
                  <Pill tone="success">
                    {porteeLabels[String(a.portee ?? "BENEFICIAIRE")]}
                  </Pill>
                  {meta && (
                    <span className="text-[10px]" style={muted}>
                      {String(meta.nomAttribut)}
                    </span>
                  )}
                </div>
                <ValueInput
                  type={a.typeDonnee}
                  value={val}
                  onChange={(v) => setDrafts((d) => ({ ...d, [aid]: v }))}
                  onEnter={saveAndNext}
                  className="w-full"
                />
              </div>
            )
          })
        )}

        <div
          className="flex flex-wrap items-center gap-2 pt-3"
          style={{ borderTop: "1px solid var(--border)" }}
        >
          <button
            onClick={previous}
            disabled={stepIdx === 0}
            className="px-3 py-1.5 rounded text-xs disabled:opacity-50 inline-flex items-center gap-1"
            style={ghostBtn}
          >
            <Icon name="chevL" size={12} /> Précédent
          </button>
          <button onClick={skip} className="px-3 py-1.5 rounded text-xs" style={ghostBtn}>
            Passer
          </button>
          <div className="flex-1" />
          <button
            onClick={saveAndNext}
            disabled={busy}
            className="px-4 py-2 rounded text-sm disabled:opacity-50 inline-flex items-center gap-1.5"
            style={primaryBtn}
          >
            {busy ? "Enregistrement…" : isLast ? "Terminer" : "Enregistrer"}
            {!isLast && <Icon name="chevR" size={12} />}
          </button>
        </div>
      </div>

      {/* Saisie au clavier : un champ à la fois */}
      {step.attrs.length > 0 && (
        <p className="text-[10px] text-center" style={muted}>
          Entrée pour enregistrer · l'étape suivante s'ouvre automatiquement
        </p>
      )}

      {/* ═══════ Import Excel ═══════ */}
      {showImport && (
        <Modal
          title="Import Excel des valeurs"
          onClose={() => setShowImport(false)}
          size="xl"
        >
          <ValeursImportExcel
            activite={activite}
            onImported={async () => {
              await onChange()
            }}
            onClose={() => setShowImport(false)}
          />
        </Modal>
      )}
    </div>
  )
}
