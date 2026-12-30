import type { ExcelSheet, ExcelWorkbook } from "../../services/excelService"
import { Icon, ghostBtn, muted } from "../mediatheque/ui"
import type { Opt } from "../../utils/excelImport"
import { BenefSection } from "./BenefSection"
import { ValuesSection } from "./ValuesSection"
import { card, field } from "./styles"
import type { ImportGoal, SheetConfig, Store } from "./types"

// ==================== CARTE DE FEUILLE ====================

export function SheetCard({
  cfg,
  open,
  onToggle,
  onPatch,
  sheet,
  wb,
  sheetNames,
  options,
  rel,
  store,
}: {
  cfg: SheetConfig
  open: boolean
  onToggle: () => void
  onPatch: (p: Partial<SheetConfig>) => void
  sheet: ExcelSheet
  wb: ExcelWorkbook
  sheetNames: string[]
  options: Record<string, Opt[]>
  rel: Store["rel"]
  store: Store
}) {
  const configured = cfg.enabled && (cfg.benef.enabled || cfg.values.enabled)
  const status = !cfg.enabled
    ? { label: "Ignorée", color: "var(--muted-foreground)" }
    : configured
      ? { label: "Configurée", color: "#34d399" }
      : { label: "À configurer", color: "#fbbf24" }

  return (
    <div
      className="rounded-lg overflow-hidden transition-colors"
      style={{
        ...card,
        borderColor: open ? "var(--primary)" : "var(--border)",
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
      >
        <input
          type="checkbox"
          checked={cfg.enabled}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onPatch({ enabled: e.target.checked })}
          title="Inclure cette feuille dans l'import"
        />
        <Icon name={open ? "chevD" : "chevR"} size={14} />
        <Icon name="file" size={14} />
        <span className="text-xs font-semibold truncate">{cfg.sheetName}</span>
        <span className="text-[10px]" style={muted}>
          {sheet.rowCount} × {sheet.columnCount}
        </span>
        <span className="ml-auto flex items-center gap-2">
          {cfg.benef.enabled && (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded-full"
              style={{ ...field, ...muted }}
            >
              <Icon name="users" size={10} /> Bénéf.
            </span>
          )}
          {cfg.values.enabled && (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded-full"
              style={{ ...field, ...muted }}
            >
              <Icon name="tag" size={10} /> Valeurs
            </span>
          )}
          <span
            className="text-[10px] font-medium"
            style={{ color: status.color }}
          >
            ● {status.label}
          </span>
        </span>
      </button>

      {open && (
        <div
          className="px-3 pb-3 pt-1 space-y-3"
          style={{ borderTop: "1px solid var(--border)" }}
        >
          <BenefSection
            cfg={cfg}
            wb={wb}
            sheetNames={sheetNames}
            patch={onPatch}
            rel={rel}
            store={store}
          />
          <ValuesSection
            cfg={cfg}
            wb={wb}
            sheetNames={sheetNames}
            patch={onPatch}
            options={options}
            rel={rel}
            store={store}
          />
          <p className="text-[10px]" style={muted}>
            Cette carte reste re-cliquable : revenez à tout moment pour ajuster
            la configuration.
          </p>
        </div>
      )}
    </div>
  )
}

// ==================== GRILLE DE CARTES ====================

export function CardGrid({
  wb,
  configs,
  openSheet,
  setOpenSheet,
  patchSheet,
  goal,
  options,
  rel,
  store,
}: {
  wb: ExcelWorkbook
  configs: Record<number, SheetConfig>
  openSheet: number | null
  setOpenSheet: (i: number | null) => void
  patchSheet: (i: number, p: Partial<SheetConfig>) => void
  goal: ImportGoal
  options: Record<string, Opt[]>
  rel: Store["rel"]
  store: Store
}) {
  const total = wb.sheets.length
  const active = Object.values(configs).filter(
    (c) => c.enabled && (c.benef.enabled || c.values.enabled),
  ).length

  return (
    <section
      className="rounded-xl p-3"
      style={{ ...card, borderColor: "var(--border)" }}
      aria-label="Feuilles du classeur"
    >
      <header className="flex items-center gap-2 mb-2 flex-wrap">
        <Icon name="library" size={14} />
        <h3 className="text-xs font-semibold">Feuilles du classeur</h3>
        <span className="text-[10px]" style={muted}>
          {active}/{total} configurée(s) · objectif :{" "}
          <b style={{ color: "var(--foreground)" }}>
            {goal.target === "beneficiaires"
              ? "Bénéficiaires"
              : goal.target === "valeurs"
                ? "Valeurs"
                : "Mixte"}
          </b>
        </span>
        <div className="flex-1" />
        <button
          type="button"
          className="text-[10px] px-2 py-0.5 rounded"
          style={ghostBtn}
          onClick={() => setOpenSheet(openSheet !== null ? null : 0)}
        >
          {openSheet !== null ? "Replier" : "Déplier la 1re"}
        </button>
      </header>
      <div className="grid gap-2">
        {wb.sheets.map((s, i) => (
          <SheetCard
            key={i}
            cfg={configs[i]}
            sheet={s}
            open={openSheet === i}
            onToggle={() => setOpenSheet(openSheet === i ? null : i)}
            onPatch={(p) => patchSheet(i, p)}
            wb={wb}
            sheetNames={wb.sheets.map((x) => x.name)}
            options={options}
            rel={rel}
            store={store}
          />
        ))}
      </div>
    </section>
  )
}

