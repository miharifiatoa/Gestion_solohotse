import { useEffect, useMemo, useState } from "react"
import { endpoints, type Row } from "../../services/referenceService"
import type {
  AccesType,
  AccesWriteRequest,
} from "../../services/acteurAccesService"
import { getErrorMessage } from "../../services/api"
import { ErrorBanner, Pill, SearchInput } from "../adminUi"
import { StepBar, ghostBtn, muted, primaryBtn } from "../mediatheque/ui"

const SUB_STEPS = [
  { key: "programme", label: "Programme" },
  { key: "niveau", label: "Niveau" },
  { key: "localisation", label: "Localisation" },
] as const

const labelOf = (r: Row, idKey: string): string => {
  const k = Object.keys(r).find(
    (x) => /^(nom|libelle|designation)/i.test(x) && typeof r[x] === "string",
  )
  return k ? r[k] : `#${r[idKey]}`
}

/** Niveau d'une localisation : adaptez si votre entité nomme ce champ autrement. */
const niveauOf = (r: Row): number | null =>
  r.niveau?.idNiveau ?? r.niveauLocalisation?.idNiveau ?? r.idNiveau ?? null

export default function PerimetreEditor({
  value,
  onChange,
}: {
  value: AccesWriteRequest[]
  onChange: (v: AccesWriteRequest[]) => void
}) {
  const [sub, setSub] = useState(0)
  const [programmes, setProgrammes] = useState<Row[] | null>(null)
  const [niveaux, setNiveaux] = useState<Row[] | null>(null)
  const [localisations, setLocalisations] = useState<Row[] | null>(null)
  const [niveauId, setNiveauId] = useState<number | null>(null) // filtre UI uniquement
  const [err, setErr] = useState<string | null>(null)
  const [q, setQ] = useState("")

  useEffect(() => {
    let cancelled = false
    Promise.all([
      endpoints.programmes.list(),
      endpoints.niveaux.list(),
      endpoints.localisations.list(),
    ])
      .then(([p, n, l]) => {
        if (!cancelled) {
          setProgrammes(p)
          setNiveaux(n)
          setLocalisations(l)
        }
      })
      .catch((e) => {
        if (!cancelled) setErr(getErrorMessage(e))
      })
    return () => {
      cancelled = true
    }
  }, [])

  const has = (type: AccesType, id: number) =>
    value.some((v) => v.typeAcces === type && v.idCible === id)
  const count = (type: AccesType) =>
    value.filter((v) => v.typeAcces === type).length

  // Ne touche qu'à PROGRAMME / LOCALISATION : les autres entrées existantes sont conservées.
  const toggle = (type: AccesType, id: number) =>
    onChange(
      has(type, id)
        ? value.filter((v) => !(v.typeAcces === type && v.idCible === id))
        : [...value, { typeAcces: type, idCible: id, inclureEnfants: true }],
    )

  const setChildren = (id: number, b: boolean) =>
    onChange(
      value.map((v) =>
        v.typeAcces === "LOCALISATION" && v.idCible === id
          ? { ...v, inclureEnfants: b }
          : v,
      ),
    )

  const locsFiltered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (localisations ?? []).filter(
      (r) =>
        (niveauId === null || niveauOf(r) === niveauId) &&
        (!s || labelOf(r, "idLocalisation").toLowerCase().includes(s)),
    )
  }, [localisations, niveauId, q])

  const maxReachable = count("PROGRAMME") > 0 ? 2 : 0
  const loading = !err && (!programmes || !niveaux || !localisations)

  const Row = ({
    checked,
    label,
    onClick,
    extra,
  }: {
    checked: boolean
    label: string
    onClick: () => void
    extra?: React.ReactNode
  }) => (
    <div
      className="flex items-center gap-2 px-3 py-2 text-sm"
      style={{ borderBottom: "1px solid var(--border)" }}
    >
      <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
        <input type="checkbox" checked={checked} onChange={onClick} />
        <span className="truncate">{label}</span>
      </label>
      {extra}
    </div>
  )

  const box = "rounded-lg max-h-56 overflow-y-auto"
  const boxStyle = {
    background: "var(--secondary)",
    border: "1px solid var(--border)",
  }

  return (
    <div className="space-y-3">
      <StepBar
        steps={SUB_STEPS}
        current={sub}
        maxReachable={maxReachable}
        onGo={setSub}
      />
      {err && <ErrorBanner>{err}</ErrorBanner>}
      {loading && (
        <p className="p-4 text-xs text-center" style={muted}>
          Chargement…
        </p>
      )}

      {!loading && !err && sub === 0 && (
        <>
          <p className="text-xs" style={muted}>
            Choisissez le ou les programmes. Leurs activités sont rattachées
            automatiquement.
          </p>
          <div className={box} style={boxStyle}>
            {(programmes ?? []).map((r) => {
              const id = Number(r.idProgramme)
              return (
                <Row
                  key={id}
                  checked={has("PROGRAMME", id)}
                  label={labelOf(r, "idProgramme")}
                  onClick={() => toggle("PROGRAMME", id)}
                />
              )
            })}
          </div>
        </>
      )}

      {!loading && !err && sub === 1 && (
        <>
          <p className="text-xs" style={muted}>
            Choisissez le niveau d'intervention (ex. région, district, commune).
            Il filtre la liste des localisations.
          </p>
          <div className={box} style={boxStyle}>
            <label
              className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer"
              style={{ borderBottom: "1px solid var(--border)" }}
            >
              <input
                type="radio"
                name="niveau"
                checked={niveauId === null}
                onChange={() => setNiveauId(null)}
              />
              <span>Tous les niveaux</span>
            </label>
            {(niveaux ?? []).map((r) => {
              const id = Number(r.idNiveau)
              return (
                <label
                  key={id}
                  className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer"
                  style={{ borderBottom: "1px solid var(--border)" }}
                >
                  <input
                    type="radio"
                    name="niveau"
                    checked={niveauId === id}
                    onChange={() => setNiveauId(id)}
                  />
                  <span>{labelOf(r, "idNiveau")}</span>
                </label>
              )
            })}
          </div>
        </>
      )}

      {!loading && !err && sub === 2 && (
        <>
          <p className="text-xs" style={muted}>
            Choisissez les zones. L'acteur intervient sur les groupements,
            activités et bénéficiaires de ces zones.
          </p>
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Rechercher une localisation…"
            className="w-full"
          />
          <div className={box} style={boxStyle}>
            {locsFiltered.length === 0 ? (
              <p className="p-4 text-xs text-center" style={muted}>
                Aucune localisation pour ce niveau.
              </p>
            ) : (
              locsFiltered.map((r) => {
                const id = Number(r.idLocalisation)
                const sel = value.find(
                  (v) => v.typeAcces === "LOCALISATION" && v.idCible === id,
                )
                return (
                  <Row
                    key={id}
                    checked={!!sel}
                    label={labelOf(r, "idLocalisation")}
                    onClick={() => toggle("LOCALISATION", id)}
                    extra={
                      sel && (
                        <label
                          className="flex items-center gap-1 text-[11px] cursor-pointer"
                          style={muted}
                        >
                          <input
                            type="checkbox"
                            checked={sel.inclureEnfants ?? false}
                            onChange={(e) => setChildren(id, e.target.checked)}
                          />
                          + sous-zones
                        </label>
                      )
                    }
                  />
                )
              })
            )}
          </div>
        </>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <Pill tone="primary">{count("PROGRAMME")} programme(s)</Pill>
          <Pill tone="primary">{count("LOCALISATION")} localisation(s)</Pill>
        </div>
        <div className="flex gap-2">
          {sub > 0 && (
            <button
              type="button"
              onClick={() => setSub(sub - 1)}
              className="px-3 py-1.5 rounded text-xs"
              style={ghostBtn}
            >
              Précédent
            </button>
          )}
          {sub < 2 && (
            <button
              type="button"
              onClick={() => setSub(sub + 1)}
              disabled={sub >= maxReachable}
              className="px-3 py-1.5 rounded text-xs disabled:opacity-50"
              style={primaryBtn}
            >
              Suivant
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
