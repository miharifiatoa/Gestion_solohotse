import { useMemo } from "react"
import { rowId } from "../../config/resources"
import type { Row } from "../../services/referenceService"
import type { ExcelWorkbook } from "../../services/excelService"
import { Icon, ghostBtn, muted } from "../mediatheque/ui"
import { idOf, levelsOf } from "../../utils/relations"
import {
  cleanLabel,
  detectColumns,
  diagnose,
  matchLevel,
  normZ,
  statOf,
  type Kind,
} from "../../utils/cleaning"
import {
  blank,
  cellVal,
  extract,
  headersOf,
  rowsOf,
  selSheets,
  toOpts,
  type Src,
} from "../../utils/excelImport"
import { ColSelect } from "./SrcPicker"
import { ColumnTreatment } from "./ColumnTreatment"
import { OptionCard } from "./OptionCard"
import { card, field } from "./styles"
import type { BenefConfig, SheetConfig, Store } from "./types"

// ==================== SECTION BÉNÉFICIAIRES ====================

export function BenefSection({
  cfg,
  wb,
  sheetNames,
  patch,
  rel,
  store,
}: {
  cfg: SheetConfig
  wb: ExcelWorkbook
  sheetNames: string[]
  patch: (p: Partial<SheetConfig>) => void
  rel: Store["rel"]
  store: Store
}) {
  const b = cfg.benef
  const sheets = selSheets(wb, cfg.sheetIndex)
  const headers = headersOf(wb, cfg.sheetIndex)
  const levels = useMemo(
    () => levelsOf(store.data.niveaux as Row[]),
    [store.data.niveaux],
  )
  const rows = useMemo(
    () => rowsOf(wb, cfg.sheetIndex).slice(0, 1500),
    [wb, cfg.sheetIndex],
  )
  const valuesOfCol = (col: string) => rows.map((r) => cellVal(r, col))
  const zoneNames = useMemo(
    () =>
      new Set(
        (store.data.localisations as Row[]).map((l) =>
          normZ(l.nomLocalisation),
        ),
      ),
    [store.data.localisations],
  )

  const patchB = (p: Partial<BenefConfig>) => patch({ benef: { ...b, ...p } })
  const setCol = (key: string, s: Partial<Src>) =>
    patchB({
      cols: { ...b.cols, [key]: { ...(b.cols[key] ?? blank()), ...s } },
    })

  const autoDetect = () => {
    const f = detectColumns(headers, (h) => valuesOfCol(h).slice(0, 400))
    const cols = { ...b.cols }
    const put = (k: string, h?: string) => {
      if (h) cols[k] = blank(h)
    }
    put("personne.nomComplet", f.nom)
    put("personne.cin", f.cin)
    put("codeIdentificationBeneficiaire", f.code)
    put("personne.telephone", f.tel)
    put("personne.email", f.email)
    const zoneCols: Record<string, Src> = {}
    levels.forEach((l) => {
      const h = headers.find((x) => matchLevel(l.name, x))
      if (h) zoneCols[String(l.id)] = blank(h)
    })
    const deepest = levels.filter((l) => zoneCols[String(l.id)]).pop()
    patchB({
      enabled: true,
      cols,
      identCol: f.ident ? blank(f.ident) : b.identCol,
      zoneCols: Object.keys(zoneCols).length ? zoneCols : b.zoneCols,
      niveau: deepest ? String(deepest.id) : b.niveau,
    })
  }

  const locOpts = useMemo(
    () =>
      toOpts(
        "localisations",
        (store.data.localisations as Row[]).filter(
          (l) => !b.niveau || idOf(l.niveau, "idNiveau") === Number(b.niveau),
        ),
      ),
    [store.data.localisations, b.niveau],
  )
  const grpOpts = useMemo(() => {
    let r = store.data.groupements as Row[]
    if (b.localisation) {
      const inLoc = new Set(
        rel
          .groupementsOfLoc(Number(b.localisation))
          .map((g: Row) => rowId(g, "idGroupement")),
      )
      r = r.filter((g) => inLoc.has(rowId(g, "idGroupement")))
    }
    return toOpts("groupements", r)
  }, [store.data, rel, b.localisation])

  const diag = (role: "nom" | "cin" | "code" | "ident", src?: Src) => {
    if (!src?.col) return null
    const st = statOf(valuesOfCol(src.col).map((v) => extract(v, src)))
    const warn = diagnose(role, st, zoneNames)
    const kinds = ([
      "cin",
      "code",
      "nom",
      "tel",
      "nombre",
      "date",
    ] as Kind[]).filter((k) => st.counts[k] > 0)
    return (
      <div className="text-[10px] mt-0.5" style={muted}>
        {kinds.map((k) => `${k} ${st.counts[k]}`).join(" · ")}
        {kinds.length ? " · " : ""}vide {st.counts.vide} · {st.distinct}{" "}
        distinct(s)
        {st.samples.length > 0 && <> · ex. « {st.samples.join(" », « ")} »</>}
        {warn.map((w, i) => (
          <p key={i} style={{ color: "#fbbf24" }}>
            ⚠ {w}
          </p>
        ))}
      </div>
    )
  }
  const unknownZones = (lvId: number, col: string) => {
    const known = new Set(
      (store.data.localisations as Row[])
        .filter((l) => idOf(l.niveau, "idNiveau") === lvId)
        .map((l) => normZ(l.nomLocalisation)),
    )
    return Array.from(
      new Set(valuesOfCol(col).map(cleanLabel).filter(Boolean)),
    ).filter((n) => !known.has(normZ(n)))
  }

  const field1 = (
    key: string,
    label: string,
    role: "nom" | "cin" | "code",
    required = false,
  ) => (
    <div className="min-w-0">
      <ColumnTreatment
        label={label}
        required={required}
        headers={headers}
        sheets={sheets}
        sheetNames={sheetNames}
        src={b.cols[key] ?? blank()}
        onChange={(p) => setCol(key, p)}
      />
      {diag(role, b.cols[key])}
    </div>
  )

  return (
    <div className="rounded-lg p-2 space-y-2" style={card}>
      <div className="flex items-center gap-2 flex-wrap">
        <input
          type="checkbox"
          checked={b.enabled}
          onChange={(e) => {
            patchB({ enabled: e.target.checked })
            if (
              e.target.checked &&
              !Object.keys(b.cols).length &&
              !b.identCol.col
            )
              autoDetect()
          }}
        />
        <span className="flex items-center gap-1 text-xs font-semibold">
          <Icon name="users" size={12} /> Bénéficiaires
        </span>
        {b.enabled && (
          <button
            type="button"
            onClick={autoDetect}
            className="text-[10px] px-2 py-0.5 rounded"
            style={ghostBtn}
          >
            Détecter les colonnes automatiquement
          </button>
        )}
      </div>

      {b.enabled && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-3">
            <div className="sm:col-span-2 min-w-0">
              <ColumnTreatment
                label="Colonne mixte Nom / Code / CIN (chaque cellule est analysée)"
                headers={headers}
                sheets={sheets}
                sheetNames={sheetNames}
                src={b.identCol}
                onChange={(p) => patchB({ identCol: { ...b.identCol, ...p } })}
              />
              {diag("ident", b.identCol)}
              <p className="text-[10px]" style={muted}>
                Une cellule de 12 chiffres est un CIN (un numéro d'ordre devant
                est ignoré), du texte est un nom, un mélange lettres + chiffres
                est un code. Les colonnes ci-dessous ont priorité sur la colonne
                mixte.
              </p>
            </div>
            {field1("personne.nomComplet", "Nom complet", "nom", true)}
            {field1("personne.cin", "CIN (12 chiffres)", "cin")}
            {field1(
              "codeIdentificationBeneficiaire",
              "Code d'identification",
              "code",
            )}
            <ColumnTreatment
              label="Téléphone"
              headers={headers}
              sheets={sheets}
              sheetNames={sheetNames}
              src={b.cols["personne.telephone"] ?? blank()}
              onChange={(p) => setCol("personne.telephone", p)}
            />
            <ColumnTreatment
              label="E-mail"
              headers={headers}
              sheets={sheets}
              sheetNames={sheetNames}
              src={b.cols["personne.email"] ?? blank()}
              onChange={(p) => setCol("personne.email", p)}
            />
          </div>

          <div>
            <span
              className="text-[10px] uppercase tracking-wider block mb-1"
              style={muted}
            >
              Zones : une colonne par niveau (du plus haut au plus bas)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {levels.map((lv) => {
                const col = b.zoneCols[String(lv.id)]?.col ?? ""
                const unk = col ? unknownZones(lv.id, col) : []
                return (
                  <div key={lv.id} className="min-w-0">
                    <span className="text-[10px] block truncate" style={muted}>
                      {lv.name}
                    </span>
                    <ColSelect
                      headers={headers}
                      sheetNames={sheetNames}
                      value={col}
                      placeholder="— Aucune —"
                      onChange={(c) =>
                        patchB({
                          zoneCols: {
                            ...b.zoneCols,
                            [String(lv.id)]: blank(c),
                          },
                        })
                      }
                    />
                    {unk.length > 0 && (
                      <p className="text-[10px]" style={{ color: "#fbbf24" }}>
                        {unk.length} nom(s) inconnu(s) :{" "}
                        {unk.slice(0, 3).join(", ")}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-2">
              <label
                className="flex items-center gap-1 text-[11px]"
                style={muted}
              >
                Niveau de rattachement des groupements
                <select
                  value={b.niveau}
                  onChange={(e) =>
                    patchB({ niveau: e.target.value, localisation: "" })
                  }
                  className="px-1.5 py-0.5 rounded outline-none"
                  style={field}
                >
                  <option value="">— Le plus bas renseigné —</option>
                  {levels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <label
                className="flex items-center gap-1 text-[11px]"
                style={muted}
              >
                <input
                  type="checkbox"
                  checked={b.createZones}
                  onChange={(e) => patchB({ createZones: e.target.checked })}
                />
                Créer les zones manquantes
              </label>
              <label
                className="flex items-center gap-1 text-[11px]"
                style={muted}
              >
                <input
                  type="checkbox"
                  checked={b.autoCode}
                  onChange={(e) => patchB({ autoCode: e.target.checked })}
                />
                Générer un code si absent
              </label>
            </div>
            <p className="text-[10px]" style={muted}>
              La création de zones est désactivée par défaut : elle a produit
              des quartiers en double. Vérifiez d'abord les noms inconnus
              ci-dessus. Un nom est cherché sous son parent (« Commune ›
              Quartier »), sans tenir compte des accents, tirets ni majuscules.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-3 pt-1">
            <OptionCard
              label={`Zone fixe${
                b.niveau ? ` (niveau choisi)` : ""
              } · utilisée si aucune colonne de zone`}
              options={locOpts}
              value={b.localisation}
              onChange={(v) => patchB({ localisation: v, groupement: "" })}
              placeholder="— Aucune —"
            />
            <div className="space-y-2">
              <OptionCard
                label="Groupement cible"
                options={grpOpts}
                value={b.groupement}
                onChange={(v) => patchB({ groupement: v })}
                placeholder="— Choisir un groupement —"
                allowClear
              />
              <ColumnTreatment
                label="Ou colonne Groupement"
                headers={headers}
                sheets={sheets}
                sheetNames={sheetNames}
                src={b.groupementCol ?? blank()}
                onChange={(p) =>
                  patchB({
                    groupementCol: { ...(b.groupementCol ?? blank()), ...p },
                  })
                }
              />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

