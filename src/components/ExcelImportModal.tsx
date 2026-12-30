import { useMemo, useState } from "react"
import { useEntityStore } from "../context/EntityStore"
import type { Row } from "../services/referenceService"
import type {
  ExcelWorkbook,
} from "../services/excelService"
import {
  Modal,
  ghostBtn,
  primaryBtn,
  muted,
  inputStyle,
} from "./mediatheque/ui"
import { SearchInput } from "./adminUi"
import type { ImportGoal, ImportPlan, SheetConfig } from "./excelImport/types"
export type { GoalTarget, ImportGoal, BenefConfig, ExistingAttrMap, NewAttrSpec, ActivityCreate, ValuesConfig, SheetConfig, ImportPlan } from "./excelImport/types"
import { CardGrid } from "./excelImport/SheetCard"
import { REF_KEYS } from "./excelImport/config"
import { GoalScreen } from "./excelImport/GoalScreen"
import { PlanSummary } from "./excelImport/PlanSummary"
import {
  EMPTY_CTX,
  blank,
  toOpts,
  type Opt,
} from "../utils/excelImport"

// ==================== MODAL PRINCIPAL ====================

const SCREENS = ["Objectif", "Feuilles", "Récapitulatif"] as const

export default function ExcelImportModal({
  wb,
  initialTarget,
  onClose,
}: {
  wb: ExcelWorkbook
  initialTarget?: string
  onClose: () => void
}) {
  const store = useEntityStore()
  const { rel } = store
  const sheetNames = useMemo(() => wb.sheets.map((s) => s.name), [wb])

  const [screen, setScreen] = useState(0)
  const [goal, setGoal] = useState<ImportGoal | null>(() => {
    if (
      initialTarget === "beneficiaires" ||
      initialTarget === "valeurs" ||
      initialTarget === "mixte"
    ) {
      return { target: initialTarget }
    }
    return null
  })
  const [openSheet, setOpenSheet] = useState<number | null>(null)

  const [configs, setConfigs] = useState<Record<number, SheetConfig>>(() =>
    Object.fromEntries(
      wb.sheets.map((s, i) => [
        i,
        {
          sheetIndex: i,
          sheetName: s.name,
          enabled: false,
          ctx: { ...EMPTY_CTX },
          benef: {
            enabled: false,
            match: "nom",
            cols: {},
            identCol: blank(),
            zoneCols: {},
            niveau: "",
            createZones: false,
            autoCode: true,
            groupement: "",
            localisation: "",
            groupementCol: blank(),
          },
          values: {
            enabled: false,
            activite: "",
            existingAttrs: {},
            newAttrs: [],
            multi: true,
            autoLinkGroupement: false,
          },
        } satisfies SheetConfig,
      ]),
    ),
  )

  const patchSheet = (i: number, p: Partial<SheetConfig>) =>
    setConfigs((c) => ({ ...c, [i]: { ...c[i], ...p } }))

  const options = useMemo(() => {
    const o = {} as Record<string, Opt[]>
    REF_KEYS.forEach((k) => {
      o[k] = toOpts(k, store.data[k] as Row[])
    })
    return o
  }, [store.data])

  const plan: ImportPlan | null = useMemo(() => {
    if (!goal) return null
    const sheets = Object.values(configs)
      .filter((c) => c.enabled && (c.benef.enabled || c.values.enabled))
      .sort((a, b) => a.sheetIndex - b.sheetIndex)
    if (!sheets.length) return null
    return { wb, goal, sheets }
  }, [goal, configs, wb])

  return (
    <Modal title="Import Excel" onClose={onClose} size="full">
      {/* Stepper 3 écrans */}
      <div
        className="flex items-center gap-2 flex-shrink-0 mb-3 overflow-x-auto"
        role="tablist"
      >
        {SCREENS.map((s, i) => (
          <div
            key={s}
            className="flex items-center gap-2 flex-shrink-0"
            role="tab"
            aria-selected={i === screen}
          >
            <span
              className="w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-semibold"
              style={
                i <= screen
                  ? primaryBtn
                  : { background: "var(--secondary)", ...muted }
              }
            >
              {i < screen ? "✓" : i + 1}
            </span>
            <span
              className="text-xs"
              style={{
                color:
                  i === screen
                    ? "var(--foreground)"
                    : "var(--muted-foreground)",
              }}
            >
              {s}
            </span>
            {i < SCREENS.length - 1 && (
              <span
                className="w-8 h-px"
                style={{ background: "var(--border)" }}
              />
            )}
          </div>
        ))}
      </div>

      {/* Corps */}
      <div className="flex-1 min-h-0 flex flex-col">
        {screen === 0 && (
          <GoalScreen
            wb={wb}
            goal={goal}
            setGoal={setGoal}
            onNext={() => {
              if (!goal) setGoal({ target: "mixte" })
              setScreen(1)
            }}
          />
        )}

        {screen === 1 && goal && (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
            <CardGrid
              wb={wb}
              configs={configs}
              openSheet={openSheet}
              setOpenSheet={setOpenSheet}
              patchSheet={patchSheet}
              goal={goal}
              options={options}
              rel={rel}
              store={store}
            />
          </div>
        )}

        {screen === 2 && plan && (
          <PlanSummary
            plan={plan}
            store={store}
            onBack={() => setScreen(1)}
            onClose={onClose}
          />
        )}
        {screen === 2 && !plan && (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-xs" style={muted}>
              Aucune feuille configurée. Revenez à l'écran précédent.
            </p>
          </div>
        )}
      </div>

      {/* Pied global (écrans 0 et 1) */}
      <div
        className="flex items-center gap-2 flex-shrink-0 mt-3 pt-2 border-t"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="flex-1" />
        {screen === 0 && (
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded text-xs"
            style={ghostBtn}
          >
            Annuler
          </button>
        )}
        {screen === 1 && (
          <>
            <button
              onClick={() => setScreen(0)}
              className="px-3 py-1.5 rounded text-xs"
              style={ghostBtn}
            >
              ← Objectif
            </button>
            <button
              onClick={() => setScreen(2)}
              disabled={!plan}
              className="px-3 py-1.5 rounded text-xs disabled:opacity-50"
              style={primaryBtn}
            >
              Récapitulatif →
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
