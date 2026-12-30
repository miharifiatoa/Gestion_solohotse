import { useMemo, useState } from "react"
import { ghostBtn, muted, primaryBtn } from "../mediatheque/ui"
import { countRows, msg } from "../../utils/excelImport"
import { runImportBatch } from "./runImportBatch"
import { card } from "./styles"
import type { ImportPlan, Log, Store } from "./types"

// ==================== ÉCRAN RÉCAPITULATIF & ENVOI GROUPÉ ====================

export function PlanSummary({
  plan,
  onClose,
  onBack,
  store,
}: {
  plan: ImportPlan
  onClose: () => void
  onBack: () => void
  store: Store
}) {
  const [running, setRunning] = useState(false)
  const [logs, setLogs] = useState<Log[] | null>(null)
  const [progress, setProgress] = useState({ done: 0, total: 0 })

  const totalRows = useMemo(
    () =>
      plan.sheets.reduce(
        (a, s) => a + (s.enabled ? countRows(plan.wb, s.sheetIndex) : 0),
        0,
      ),
    [plan],
  )

  const start = async () => {
    setRunning(true)
    setLogs(null)
    setProgress({ done: 0, total: totalRows })
    try {
      const out = await runImportBatch(plan, store, () =>
        setProgress((p) => ({ ...p, done: Math.min(p.done + 1, p.total) })),
      )
      setLogs(out)
    } catch (e) {
      setLogs([{ label: "Import", created: 0, existing: 0, errors: [msg(e)] }])
    } finally {
      setRunning(false)
    }
  }

  const pct = progress.total
    ? Math.min(100, Math.round((progress.done / progress.total) * 100))
    : 0
  const targetLabel =
    plan.goal.target === "beneficiaires"
      ? "Bénéficiaires"
      : plan.goal.target === "valeurs"
        ? "Valeurs"
        : "Mixte"

  return (
    <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
      <div className="rounded-lg p-3 space-y-1" style={card}>
        <p className="text-xs font-semibold mb-1">Récapitulatif de l'import</p>
        <p className="text-[11px]" style={muted}>
          Objectif : <b style={{ color: "var(--foreground)" }}>{targetLabel}</b>
          {plan.goal.rootProgramme && (
            <> · programme racine #{plan.goal.rootProgramme}</>
          )}
          {" · "}
          {plan.sheets.length} feuille(s)
        </p>
        {plan.sheets.map((s) => {
          const parts = [
            s.benef.enabled && "bénéficiaires",
            s.values.enabled && "valeurs",
          ]
            .filter(Boolean)
            .join(" + ")
          return (
            <p key={s.sheetIndex} className="text-[11px]" style={muted}>
              <span style={{ color: "var(--foreground)" }}>
                « {s.sheetName} »
              </span>{" "}
              ← {countRows(plan.wb, s.sheetIndex)} ligne(s)
              {parts ? ` · ${parts}` : ""}
              {s.values.newAttrs.length > 0 &&
                ` · ${s.values.newAttrs.length} attribut(s) à créer`}
            </p>
          )
        })}
        <p className="text-[10px] pt-1" style={muted}>
          Les feuilles sont traitées dans l'ordre du plan, avec des index
          partagés : une entité créée par une feuille est réutilisée par les
          suivantes. Les partiels sont écrits par bénéficiaire × attribut. Aucun
          nouvel endpoint : mêmes appels que l'import classique.
        </p>
      </div>

      {(running || logs) && (
        <div className="rounded-lg p-3" style={card}>
          <div className="flex items-center gap-2">
            <div
              className="flex-1 h-1.5 rounded-full overflow-hidden"
              style={{ background: "var(--secondary)" }}
            >
              <div
                className="h-full transition-all"
                style={{
                  width: `${logs ? 100 : pct}%`,
                  background: "var(--primary)",
                }}
              />
            </div>
            <span className="text-[11px] font-mono" style={muted}>
              {logs ? "Terminé" : `${progress.done}/${progress.total}`}
            </span>
          </div>
        </div>
      )}

      {logs?.map((l, i) => (
        <div key={`${l.label}-${i}`} className="rounded-lg p-3" style={card}>
          <p className="text-xs">
            <span className="font-semibold">{l.label}</span>
            <span className="ml-2" style={{ color: "#34d399" }}>
              {l.created} créé(s)
            </span>
            <span className="ml-2" style={muted}>
              {l.existing} existant(s)
            </span>
            {l.skipped ? (
              <span className="ml-2" style={muted}>
                {l.skipped} ignorée(s) (sans identité)
              </span>
            ) : null}
            {l.errors.length > 0 && (
              <span className="ml-2" style={{ color: "#f87171" }}>
                {l.errors.length} erreur(s)
              </span>
            )}
          </p>
          {l.errors.length > 0 && (
            <ul
              className="mt-1 max-h-48 overflow-y-auto text-[11px] space-y-0.5"
              style={{ color: "#f87171" }}
            >
              {l.errors.slice(0, 100).map((e, j) => (
                <li key={j}>{e}</li>
              ))}
              {l.errors.length > 100 && (
                <li>… {l.errors.length - 100} autre(s)</li>
              )}
            </ul>
          )}
        </div>
      ))}

      <div className="flex items-center gap-2 pt-1">
        <div className="flex-1" />
        {logs ? (
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded text-xs"
            style={primaryBtn}
          >
            Terminer
          </button>
        ) : (
          <>
            <button
              onClick={onBack}
              disabled={running}
              className="px-3 py-1.5 rounded text-xs disabled:opacity-50"
              style={ghostBtn}
            >
              ← Retour
            </button>
            <button
              onClick={start}
              disabled={running || totalRows === 0}
              className="px-3 py-1.5 rounded text-xs disabled:opacity-50"
              style={primaryBtn}
            >
              {running ? "Import en cours…" : "Envoyer tout au backend"}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

