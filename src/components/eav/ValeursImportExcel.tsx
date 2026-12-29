import { useEffect, useMemo, useRef, useState } from "react"
import { rowId, display } from "../../config/resources"
import { pick } from "../../utils/data"
import { endpoints, type Row } from "../../services/referenceService"
import { getErrorMessage } from "../../services/api"
import { useEntityStore } from "../../context/EntityStore"
import excelService, {
  type ExcelSheet,
  type ExcelRow,
  type ExcelWorkbook,
} from "../../services/excelService"
import { classify } from "../../utils/attributKind"
import { Icon, ghostBtn, muted, primaryBtn, inputStyle } from "../mediatheque/ui"
import { ErrorBanner, Pill, card } from "../adminUi"

type Props = {
  activite: Row
  onImported: () => void | Promise<void>
  onClose: () => void
}

/* ═══════════════════════════ Types ═══════════════════════════ */

/** Destination d'une colonne détectée automatiquement. */
type ColRole =
  | "IGNORE"
  | "GROUPEMENT"
  | "LOCALISATION"
  | "BENEF_CIN"
  | "BENEF_NOM"
  | "BENEF_CODE"
  | "ATTR"

interface ColMapping {
  col: string
  role: ColRole
  /** attribut ciblé (si role === ATTR) */
  attrId?: number
}

/** Une ligne prête à importer, après résolution des références. */
interface PreparedRow {
  rowIndex: number
  /** libellés pour l'aperçu */
  benefLabel: string
  groupementLabel: string
  localisationLabel: string
  /** ids résolus */
  benefId: number | null
  groupementId: number | null
  localisationId: number | null
  /** idAttribut → valeur */
  values: Record<number, string>
  /** cellule CIN brute (pour vérifier l'existence du bénéficiaire) */
  cin: string
  /** statut */
  ok: boolean
  issues: string[]
  include: boolean
}

/* ═══════════════════════════ Utilitaires de détection ═══════════════════════════ */

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "")

const SYNONYMS: Record<Exclude<ColRole, "IGNORE" | "ATTR">, string[]> = {
  GROUPEMENT: ["groupement", "groupe", "association", "kolo", "cooperative"],
  LOCALISATION: ["localisation", "zone", "commune", "fokontany", "region", "district", "localite", "lieu"],
  BENEF_CIN: ["cin", "cinbenef", "numerocin", "cinnational"],
  BENEF_NOM: ["nom", "nomcomplet", "nombeneficiaire", "beneficiaire", "nomagent", "nomdene", "nomprenom", "nomsetprenom", "identite"],
  BENEF_CODE: ["code", "codebeneficiaire", "codeidentification", "identifiant"],
}

/** Correspondance floue d'un en-tête vers un rôle. */
function guessRole(header: string): Exclude<ColRole, "IGNORE" | "ATTR"> | null {
  const h = norm(header)
  if (!h) return null
  for (const [role, syns] of Object.entries(SYNONYMS) as [Exclude<ColRole, "IGNORE" | "ATTR">, string[]][]) {
    if (syns.some((s) => h === s || h.startsWith(s) || h.includes(s))) return role
  }
  return null
}

/** Normalisation des libellés pour le matching en base (insensible casse/accents/espaces). */
const normLabel = (s: string) => norm(s)

/* ═══════════════════════════ Composant principal ═══════════════════════════ */

export default function ValeursImportExcel({ activite, onImported, onClose }: Props) {
  const store = useEntityStore()
  const { data, rel, reload } = store
  const idActivite = rowId(activite, "idActivite")

  const fileRef = useRef<HTMLInputElement>(null)
  const [wb, setWb] = useState<ExcelWorkbook | null>(null)
  const [sheetIdx, setSheetIdx] = useState(0)
  const [mapping, setMapping] = useState<ColMapping[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [importLog, setImportLog] = useState<{ created: number; skipped: number; failed: number } | null>(null)

  /* ═══ Étape 1 : fichier ═══ */
  const pickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const parsed = await excelService.parseExcelFile(file)
      setWb(parsed)
      setSheetIdx(0)
    } catch (err) {
      setError(`Lecture impossible : ${getErrorMessage(err)}`)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  const sheet: ExcelSheet | null = wb?.sheets[sheetIdx] ?? null

  /* ═══ Étape 2 : auto-mapping des colonnes (recalculé à chaque changement de feuille) ═══ */
  const attributs = rel.attributsOfActivite(idActivite)
  const usedAttrs = useMemo(
    () => classify(attributs, data.valeurs).valeurs, // saisissables (hors TITRE / SÉRIE)
    [attributs, data.valeurs],
  )

  const autoMap = (s: ExcelSheet | null): ColMapping[] => {
    if (!s) return []
    const used = new Set<Exclude<ColRole, "IGNORE" | "ATTR">>()
    const out: ColMapping[] = s.headers.map((col) => {
      const role = guessRole(col)
      if (role && !used.has(role)) {
        used.add(role)
        return { col, role }
      }
      /* Sinon, essaie de faire correspondre un attribut par son nom. */
      const match = usedAttrs.find((a) => {
        const an = norm(String(a.nomAttribut ?? ""))
        const cn = norm(col)
        return an && (cn === an || cn.includes(an) || an.includes(cn))
      })
      if (match)
        return { col, role: "ATTR", attrId: rowId(match, "idAttribut") }
      return { col, role: "IGNORE" }
    })
    /* Si aucun attribut n'a été détecté et qu'il reste des colonnes ignorées,
       on prend la première colonne libre comme attribut (débrayage manuel possible). */
    if (!out.some((m) => m.role === "ATTR") && usedAttrs.length > 0) {
      const free = out.findIndex((m) => m.role === "IGNORE")
      if (free >= 0) out[free] = { col: out[free].col, role: "ATTR", attrId: rowId(usedAttrs[0], "idAttribut") }
    }
    return out
  }

  useEffect(() => {
    setMapping(autoMap(sheet))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetIdx, wb, usedAttrs.length])

  const setRole = (col: string, role: ColRole, attrId?: number) =>
    setMapping((m) =>
      m.map((x) => {
        if (x.col !== col) {
          /* Libère le rôle si pris par une autre colonne */
          if (role !== "IGNORE" && role !== "ATTR" && x.role === role) return { ...x, role: "IGNORE" }
          if (role === "ATTR" && x.role === "ATTR" && x.attrId === attrId)
            return { ...x, role: "IGNORE" }
          return x
        }
        return { ...x, role, attrId }
      }),
    )

  /* ═══ Étape 3 : préparation (résolution des refs + validation) ═══ */

  /** Index de recherche des bénéficiaires (par CIN normalisé, code, nom). */
  const benefIndex = useMemo(() => {
    const byCin = new Map<string, Row>()
    const byCode = new Map<string, Row>()
    const byName = new Map<string, Row>()
    data.beneficiaires.forEach((b) => {
      const cid = normLabel(String(pick(b.personne, "cin") ?? ""))
      if (cid) byCin.set(cid, b)
      const code = normLabel(String(pick(b, "codeIdentificationBeneficiaire") ?? ""))
      if (code) byCode.set(code, b)
      const name = normLabel(String(pick(b.personne, "nomComplet") ?? ""))
      if (name) byName.set(name, b)
    })
    return { byCin, byCode, byName }
  }, [data.beneficiaires])

  const groupIndex = useMemo(() => {
    const m = new Map<string, Row>()
    data.groupements.forEach((g) =>
      m.set(normLabel(String(pick(g, "nomGroupement") ?? display(g))), g),
    )
    return m
  }, [data.groupements])

  const locIndex = useMemo(() => {
    const m = new Map<string, Row>()
    data.localisations.forEach((l) =>
      m.set(normLabel(String(pick(l, "nomLocalisation") ?? display(l))), l),
    )
    return m
  }, [data.localisations])

  const prepared = useMemo<PreparedRow[]>(() => {
    if (!sheet) return []
    const colBenefCin = mapping.find((m) => m.role === "BENEF_CIN")
    const colBenefNom = mapping.find((m) => m.role === "BENEF_NOM")
    const colBenefCode = mapping.find((m) => m.role === "BENEF_CODE")
    const colGrp = mapping.find((m) => m.role === "GROUPEMENT")
    const colLoc = mapping.find((m) => m.role === "LOCALISATION")
    const colAttrs = mapping.filter((m) => m.role === "ATTR" && m.attrId != null)

    const seenKeys = new Set<string>()
    return sheet.rows
      .filter((r) => Object.values(r.data).some((c) => c.formatted)) // ignore lignes vides
      .map((r: ExcelRow): PreparedRow => {
        const issues: string[] = []
        const rawCin = colBenefCin ? r.data[colBenefCin.col]?.formatted ?? "" : ""
        const rawName = colBenefNom ? r.data[colBenefNom.col]?.formatted ?? "" : ""
        const rawCode = colBenefCode ? r.data[colBenefCode.col]?.formatted ?? "" : ""
        const rawGrp = colGrp ? r.data[colGrp.col]?.formatted ?? "" : ""
        const rawLoc = colLoc ? r.data[colLoc.col]?.formatted ?? "" : ""

        /* ── Résolution du bénéficiaire : CIN prioritaire, puis code, puis nom ── */
        let benefId: number | null = null
        let benefLabel = ""
        const cand =
          (rawCin && benefIndex.byCin.get(normLabel(rawCin))) ||
          (rawCode && benefIndex.byCode.get(normLabel(rawCode))) ||
          (rawName && benefIndex.byName.get(normLabel(rawName)))
        if (cand) {
          benefId = rowId(cand, "idBeneficiaire")
          benefLabel = String(
            pick(cand.personne, "nomComplet") ??
            pick(cand, "codeIdentificationBeneficiaire") ??
            display(cand),
          )
          /* Divergence CIN : l'Excel donne un CIN différent de celui en base. */
          const baseCin = String(pick(cand.personne, "cin") ?? "")
          if (rawCin && baseCin && normLabel(rawCin) !== normLabel(baseCin))
            issues.push(`CIN saisi (${rawCin}) ≠ base (${baseCin})`)
        } else {
          benefLabel = rawName || rawCode || rawCin || `ligne ${r.rowIndex + 2}`
          issues.push(
            rawCin
              ? `Bénéficiaire introuvable (CIN ${rawCin})`
              : "Bénéficiaire introuvable (aucun identifiant)",
          )
        }

        /* ── Groupement / localisation : uniquement pour cohérence de l'aperçu ── */
        let groupementId: number | null = null
        let localisationId: number | null = null
        const grpCand = rawGrp && groupIndex.get(normLabel(rawGrp))
        if (grpCand) {
          groupementId = rowId(grpCand, "idGroupement")
          const grpLocId = grpCand.localisation ? idOf(grpCand.localisation as any, "idLocalisation") : NaN
          /* Si une localisation Excel est donnée, on vérifie la cohérence. */
          const locCand = rawLoc && locIndex.get(normLabel(rawLoc))
          if (locCand) {
            const lid = rowId(locCand, "idLocalisation")
            localisationId = lid
            if (!Number.isNaN(grpLocId) && grpLocId !== lid)
              issues.push("Localisation ≠ celle du groupement en base")
          }
        } else if (rawGrp) {
          issues.push(`Groupement introuvable (${rawGrp})`)
        }

        /* ── Valeurs d'attributs ── */
        const values: Record<number, string> = {}
        colAttrs.forEach((m) => {
          const v = r.data[m.col]?.formatted ?? ""
          if (v) values[m.attrId!] = v
        })
        if (Object.keys(values).length === 0) issues.push("Aucune valeur d'attribut")

        /* Anti-doublon : même bénéf + mêmes attributs */
        const key = `${benefId}|${Object.keys(values).sort().join(",")}`
        if (seenKeys.has(key)) issues.push("Doublon de la ligne précédente")
        seenKeys.add(key)

        return {
          rowIndex: r.rowIndex,
          benefLabel,
          groupementLabel: rawGrp,
          localisationLabel: rawLoc,
          benefId,
          groupementId,
          localisationId,
          values,
          cin: rawCin,
          ok: benefId != null && Object.keys(values).length > 0 && !seenKeys.has(key),
          issues,
          include: benefId != null && Object.keys(values).length > 0,
        }
      })
  }, [sheet, mapping, benefIndex, groupIndex, locIndex])

  /* Filtrage : uniquement les lignes valides ET incluses */
  const importable = prepared.filter((r) => r.include && r.ok)
  const blocked = prepared.filter((r) => !r.include || !r.ok)

  /* ═══ Étape 4 : import ═══ */
  const doImport = async () => {
    if (!importable.length) return
    setBusy(true)
    setError(null)
    let created = 0
    let skipped = 0
    let failed = 0
    try {
      /* Valeurs déjà en base : évite de recréer un doublon. */
      const existing = new Set(
        data.valeurs
          .filter((v) => rowId(v.attribut, "idAttribut") !== NaN)
          .map((v) => {
            const a = rowId(v.attribut, "idAttribut")
            const b = v.beneficiaire ? rowId(v.beneficiaire, "idBeneficiaire") : -1
            return `${a}|${b}`
          }),
      )
      for (const r of importable) {
        for (const [attrIdStr, valeur] of Object.entries(r.values)) {
          const attrId = Number(attrIdStr)
          const attr = usedAttrs.find((a) => rowId(a, "idAttribut") === attrId)
          const portee = String(attr?.portee ?? "BENEFICIAIRE")
          const body: Record<string, unknown> = {
            valeur,
            description: `Import Excel`,
          }
          if (portee === "BENEFICIAIRE") {
            if (r.benefId == null) { skipped++; continue }
            const key = `${attrId}|${r.benefId}`
            if (existing.has(key)) { skipped++; continue }
            body.beneficiaire = { idBeneficiaire: r.benefId }
            existing.add(key)
          } else if (portee === "GROUPEMENT") {
            body.groupement = { idGroupement: r.groupementId ?? undefined }
            if (body.groupement === undefined) { skipped++; continue }
          } else if (portee === "LOCALISATION") {
            body.localisation = { idLocalisation: r.localisationId ?? undefined }
            if (body.localisation === undefined) { skipped++; continue }
          }
          try {
            await endpoints.valeurs.create(attrId, body)
            created++
          } catch {
            failed++
          }
        }
      }
      setImportLog({ created, skipped, failed })
      await onImported()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  /* ═══ Rendu ═══ */
  const steps = wb ? ["Fichier", "Feuille & colonnes", "Aperçu & validation", "Import"] : ["Fichier"]
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (wb && step === 0) setStep(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wb])

  return (
    <div className="space-y-4">
      {/* Fil d'étapes */}
      <div className="flex items-center gap-2 flex-wrap text-[11px]">
        {steps.map((s, i) => (
          <span
            key={s}
            className="px-2 py-1 rounded-full"
            style={{
              background: i === step ? "var(--secondary)" : "transparent",
              border: "1px solid var(--border)",
              color: i <= step ? "var(--foreground)" : "var(--muted-foreground)",
            }}
          >
            {i + 1}. {s}
          </span>
        ))}
      </div>

      {error && <ErrorBanner>{error}</ErrorBanner>}
      {importLog && (
        <div className="p-3 rounded-lg" style={card}>
          <p className="text-sm font-semibold" style={{ color: "#34d399" }}>
            Import terminé
          </p>
          <p className="text-xs" style={muted}>
            {importLog.created} valeur(s) créée(s) · {importLog.skipped} ignorée(s) ·{" "}
            {importLog.failed} échec(s).
          </p>
          <button onClick={onClose} className="mt-2 px-3 py-1.5 rounded text-xs" style={primaryBtn}>
            Fermer
          </button>
        </div>
      )}

      {/* ── Étape 0 : fichier ── */}
      {step === 0 && (
        <div
          className="p-6 rounded-xl text-center space-y-3"
          style={card}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const f = e.dataTransfer.files?.[0]
            if (f) pickFile({ target: { files: [f] } } as any)
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={pickFile}
          />
          <Icon name="file" size={32} style={{ color: "var(--primary)" }} />
          <p className="text-sm">
            Déposez un fichier Excel (.xlsx) ici, ou{" "}
            <button
              onClick={() => fileRef.current?.click()}
              className="underline"
              style={{ color: "var(--primary)" }}
            >
              parcourez
            </button>
            .
          </p>
          <p className="text-[11px]" style={muted}>
            Colonnes attendues : groupement, localisation, bénéficiaire (CIN ou
            nom ou code), puis une colonne par attribut de l'activité.
          </p>
          {busy && <p className="text-xs" style={muted}>Analyse du fichier…</p>}
        </div>
      )}

      {/* ── Étape 1 : feuille & mapping ── */}
      {step === 1 && sheet && (
        <div className="space-y-3">
          {wb!.sheets.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-xs" style={muted}>Feuille :</p>
              {wb!.sheets.map((s, i) => (
                <button
                  key={i}
                  onClick={() => setSheetIdx(i)}
                  className="px-2.5 py-1 rounded-full text-[11px]"
                  style={{
                    border: "1px solid var(--border)",
                    background: i === sheetIdx ? "var(--secondary)" : "transparent",
                    color: i === sheetIdx ? "var(--foreground)" : "var(--muted-foreground)",
                  }}
                >
                  {s.name} ({s.rowCount} lignes)
                </button>
              ))}
            </div>
          )}

          <p className="text-xs" style={muted}>
            Les colonnes ont été mappées automatiquement. Vérifiez et ajustez si
            besoin : chaque colonne peut devenir un identifiant (groupement,
            zone, bénéficiaire) ou porter les valeurs d'un attribut.
          </p>
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {mapping.map((m) => (
              <div
                key={m.col}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-[12px]"
                style={card}
              >
                <span className="flex-1 truncate font-medium">{m.col}</span>
                <select
                  value={m.role}
                  onChange={(e) => setRole(m.col, e.target.value as ColRole)}
                  className="px-2 py-1 rounded text-[11px]"
                  style={inputStyle}
                >
                  <option value="IGNORE">Ignorer</option>
                  <option value="GROUPEMENT">Groupement</option>
                  <option value="LOCALISATION">Localisation</option>
                  <option value="BENEF_CIN">Bénéf. — CIN</option>
                  <option value="BENEF_NOM">Bénéf. — Nom</option>
                  <option value="BENEF_CODE">Bénéf. — Code</option>
                  <option value="ATTR">Attribut…</option>
                </select>
                {m.role === "ATTR" && (
                  <select
                    value={m.attrId ?? ""}
                    onChange={(e) => setRole(m.col, "ATTR", Number(e.target.value))}
                    className="px-2 py-1 rounded text-[11px] max-w-[180px]"
                    style={inputStyle}
                  >
                    <option value="">— attribut —</option>
                    {usedAttrs.map((a) => (
                      <option key={rowId(a, "idAttribut")} value={rowId(a, "idAttribut")}>
                        {String(a.nomAttribut)} ({String(a.portee ?? "BENEFICIAIRE")})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button onClick={() => setStep(0)} className="px-3 py-1.5 rounded text-xs" style={ghostBtn}>
              Retour
            </button>
            <button
              onClick={() => setStep(2)}
              disabled={!mapping.some((m) => m.role === "ATTR") || (!mapping.some((m) => m.role.startsWith("BENEF_")))}
              className="px-4 py-1.5 rounded text-xs disabled:opacity-50"
              style={primaryBtn}
            >
              Voir l'aperçu →
            </button>
          </div>
        </div>
      )}

      {/* ── Étape 2 : aperçu & validation ── */}
      {step === 2 && (
        <div className="space-y-3">
          <div className="flex items-center gap-3 flex-wrap text-[11px]">
            <Pill tone="success">{importable.length} prête(s)</Pill>
            {blocked.length > 0 && <Pill tone="warning">{blocked.length} à corriger / ignorée(s)</Pill>}
            <button onClick={() => setStep(1)} className="ml-auto px-3 py-1 rounded text-[11px]" style={ghostBtn}>
              ← Colonnes
            </button>
          </div>

          {blocked.length > 0 && (
            <details className="px-3 py-2 rounded-lg text-[11px]" style={card}>
              <summary className="cursor-pointer" style={muted}>
                Lignes bloquées ({blocked.length}) — déplier pour voir les motifs
              </summary>
              <ul className="mt-2 space-y-1 max-h-40 overflow-y-auto">
                {blocked.slice(0, 30).map((r, i) => (
                  <li key={i} style={muted}>
                    Ligne {r.rowIndex + 2} — {r.issues.join(" · ")}
                  </li>
                ))}
              </ul>
              <p className="mt-1" style={muted}>
                Corrigez le fichier ou le mapping, ou importez uniquement les
                lignes valides (les bloquées seront ignorées).
              </p>
            </details>
          )}

          <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-lg border" style={{ borderColor: "var(--border)" }}>
            <table className="w-full text-[11px]">
              <thead style={{ background: "var(--secondary)", position: "sticky", top: 0 }}>
                <tr>
                  <th className="px-2 py-1.5 text-left" style={muted}>Bénéficiaire</th>
                  {usedAttrs.map((a) => (
                    <th key={rowId(a, "idAttribut")} className="px-2 py-1.5 text-left" style={muted}>
                      {String(a.nomAttribut)}
                    </th>
                  ))}
                  <th className="px-2 py-1.5" style={muted}>✓</th>
                </tr>
              </thead>
              <tbody>
                {importable.map((r) => (
                  <tr key={r.rowIndex} style={{ borderTop: "1px solid var(--border)" }}>
                    <td className="px-2 py-1 truncate max-w-[180px]">{r.benefLabel}</td>
                    {usedAttrs.map((a) => (
                      <td key={rowId(a, "idAttribut")} className="px-2 py-1 font-mono truncate max-w-[120px]">
                        {r.values[rowId(a, "idAttribut")] ?? "—"}
                      </td>
                    ))}
                    <td className="px-2 py-1 text-center" style={{ color: r.ok ? "#34d399" : "#f87171" }}>
                      {r.ok ? "✓" : "✕"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2">
            <button onClick={() => setStep(1)} className="px-3 py-1.5 rounded text-xs" style={ghostBtn}>
              Retour
            </button>
            <button
              onClick={doImport}
              disabled={busy || importable.length === 0}
              className="px-4 py-2 rounded text-sm disabled:opacity-50 inline-flex items-center gap-1.5"
              style={primaryBtn}
            >
              {busy ? "Import en cours…" : `Importer ${importable.length} valeur(s)`}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* Petit utilitaire réimporté ici pour lisibilité (idOf) */
function idOf(ref: unknown, key: string): number {
  if (ref && typeof ref === "object" && key in (ref as Record<string, unknown>)) {
    return Number((ref as Record<string, unknown>)[key])
  }
  return NaN
}
