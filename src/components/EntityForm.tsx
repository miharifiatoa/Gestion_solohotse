import { useMemo, useState, type ReactNode } from "react"
import {
  DEFS,
  display,
  getPath,
  mergeBody,
  rowId,
  setPath,
  type FieldDef,
  type ResourceDef,
} from "../config/resources"
import type { EntityKey } from "../config/entities"
import { useEntityStore } from "../context/EntityStore"
import { getErrorMessage } from "../services/api"
import type { Row } from "../services/referenceService"
import { locParentField, parentNiveauId } from "../utils/relations"
import { SearchInput } from "./adminUi"

const inputStyle = {
  background: "var(--secondary)",
  color: "var(--foreground)",
  border: "1px solid var(--border)",
}
const muted = { color: "var(--muted-foreground)" }
const cls = "w-full px-3 py-2.5 rounded text-sm outline-none"

export function FieldInput({
  f,
  value,
  onChange,
}: {
  f: FieldDef
  value: string
  onChange: (v: string) => void
}) {
  if (f.type === "textarea") {
    return (
      <textarea
        rows={3}
        className={cls}
        style={inputStyle}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }
  if (f.type === "select") {
    const parseOpt = (o: string) => {
      const idx = o.indexOf(":")
      return idx > 0
        ? { value: o.slice(0, idx), label: o.slice(idx + 1) }
        : { value: o, label: o }
    }
    return (
      <select
        className={cls}
        style={inputStyle}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">— Choisir —</option>
        {(f.options ?? []).map((o) => {
          const { value: optValue, label } = parseOpt(o)
          return (
            <option key={optValue} value={optValue}>
              {label}
            </option>
          )
        })}
      </select>
    )
  }
  if (f.type === "checkbox") {
    return (
      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={value === "true"}
          onChange={(e) => onChange(e.target.checked ? "true" : "false")}
          className="w-4 h-4 rounded"
          style={inputStyle}
        />
        <span className="text-sm">Oui</span>
      </label>
    )
  }
  const listId = f.suggestions ? `dl-${f.key}` : undefined
  return (
    <>
      <input
        type={f.type ?? "text"}
        step={f.type === "number" ? "any" : undefined}
        placeholder={f.placeholder}
        list={listId}
        className={cls}
        style={inputStyle}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {f.suggestions && (
        <datalist id={listId}>
          {f.suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className="block text-xs mb-1.5" style={muted}>
        {label}
      </label>
      {children}
    </div>
  )
}

interface Props {
  def: ResourceDef
  row?: Row // présent = modification
  presetParentId?: number // parent imposé à la création
  presetSelfParentId?: number // localisation parente imposée (sous-localisation)
  initial?: Record<string, string> // valeurs de départ
  onDone: () => void
  onCancel: () => void
}

export default function EntityForm({
  def,
  row,
  presetParentId,
  presetSelfParentId,
  initial,
  onDone,
  onCancel,
}: Props) {
  const store = useEntityStore()
  const editing = !!row
  const isLoc = def.key === "localisations"
  const parentKey = def.parent?.of as EntityKey | undefined
  const multiKey = def.multi?.of as EntityKey | undefined
  const parentDef = parentKey ? DEFS[parentKey] : undefined
  const multiDef = multiKey ? DEFS[multiKey] : undefined

  const parents = useMemo(() => {
    const list = parentKey ? store.data[parentKey] : []
    return parentKey === "niveaux"
      ? list.slice().sort((a, b) => Number(a.ordre) - Number(b.ordre))
      : list
  }, [parentKey, store.data])
  const multiOptions = multiKey ? store.data[multiKey] : []

  const [form, setForm] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(
      def.fields.map((f) => {
        let v = row ? getPath(row, f.key) : undefined
        // Handle nested reference objects (groupement, localisation in valeurs)
        if (
          row &&
          (f.key === "groupement" || f.key === "localisation") &&
          v &&
          typeof v === "object"
        ) {
          const idKey =
            f.key === "groupement" ? "idGroupement" : "idLocalisation"
          v = v[idKey]
        }
        return [f.key, v == null ? "" : String(v)]
      }),
    ),
    ...(initial ?? {}),
  }))

  const [parentId, setParentId] = useState(() => {
    if (row && def.parent) {
      const p = row[def.parent.field]
      return p && typeof p === "object"
        ? String(rowId(p, parentDef?.idKey))
        : ""
    }
    return presetParentId ? String(presetParentId) : ""
  })

  const [selfParentId, setSelfParentId] = useState(() => {
    if (!isLoc) return ""
    if (row) {
      const p = row.localisationParent ?? row.parent
      return p && typeof p === "object"
        ? String(rowId(p, "idLocalisation"))
        : ""
    }
    return presetSelfParentId ? String(presetSelfParentId) : ""
  })

  const [multiIds, setMultiIds] = useState<number[]>(() =>
    def.multi && row && Array.isArray(row[def.multi.field])
      ? row[def.multi.field]
          .map((x: Row) => rowId(x, multiDef?.idKey))
          .filter((n: number) => !Number.isNaN(n))
      : [],
  )

  const [multiSearch, setMultiSearch] = useState("")
  const [multiShowAll, setMultiShowAll] = useState(false)

  const filteredMultiOptions = useMemo(() => {
    if (!multiSearch.trim())
      return multiShowAll ? multiOptions : multiOptions.slice(0, 50)
    const q = multiSearch.trim().toLowerCase()
    return multiOptions.filter((o) => display(o).toLowerCase().includes(q))
  }, [multiOptions, multiSearch, multiShowAll])

  const selectAllVisible = () => {
    const ids = filteredMultiOptions
      .map((o) => rowId(o, multiDef!.idKey))
      .filter((n) => !Number.isNaN(n))
    setMultiIds((p) => Array.from(new Set([...p, ...ids])))
  }
  const deselectAllVisible = () => {
    const ids = filteredMultiOptions
      .map((o) => rowId(o, multiDef!.idKey))
      .filter((n) => !Number.isNaN(n))
    setMultiIds((p) => p.filter((x) => !ids.includes(x)))
  }

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const lockedParent = editing || !!presetParentId

  const selectedParent = useMemo(
    () => parents.find((p) => String(rowId(p, parentDef?.idKey)) === parentId),
    [parents, parentId, parentDef],
  )

  // Dynamic options for valeurs form (groupement, localisation)
  const groupementOptions = useMemo(
    () => store.data.groupements ?? [],
    [store.data.groupements],
  )
  const localisationOptions = useMemo(
    () => store.data.localisations ?? [],
    [store.data.localisations],
  )

  // Le type de saisie d'une valeur suit celui de son attribut
  const fields = useMemo(
    () =>
      def.fields.map((f) => {
        if (def.adaptField && f.key === def.adaptField.key) {
          return { ...f, ...def.adaptField.resolve(selectedParent) }
        }
        if (def.key === "valeurs") {
          if (f.key === "groupement") {
            return {
              ...f,
              options: groupementOptions.map(
                (g) => `${rowId(g, "idGroupement")}:${display(g)}`,
              ),
            }
          }
          if (f.key === "localisation") {
            return {
              ...f,
              options: localisationOptions.map(
                (l) => `${rowId(l, "idLocalisation")}:${display(l)}`,
              ),
            }
          }
        }
        return f
      }),
    [def, selectedParent, groupementOptions, localisationOptions],
  )

  // Localisation : niveau du parent (celui juste au-dessus)
  const levelParentId = useMemo(() => {
    if (!isLoc || !selectedParent) return null
    const pid = parentNiveauId(selectedParent)
    if (!Number.isNaN(pid)) return pid
    const ordre = Number(selectedParent.ordre)
    if (ordre > 1) {
      const lvl = store.data.niveaux.find((n) => Number(n.ordre) === ordre - 1)
      return lvl ? rowId(lvl, "idNiveau") : null
    }
    return null
  }, [isLoc, selectedParent, store.data.niveaux])

  const parentLocOptions = useMemo(
    () =>
      levelParentId == null
        ? []
        : store.data.localisations.filter(
            (l) => l.niveau && rowId(l.niveau, "idNiveau") === levelParentId,
          ),
    [levelParentId, store.data.localisations],
  )

  const onParentChange = (v: string) => {
    setParentId(v)
    setSelfParentId("")
    if (def.adaptField) setForm((f) => ({ ...f, [def.adaptField!.key]: "" }))
    if (def.key === "niveaux") {
      const p = parents.find((x) => String(rowId(x, "idNiveau")) === v)
      setForm((f) => ({ ...f, ordre: p ? String(Number(p.ordre) + 1) : "1" }))
    }
  }

  const submit = async () => {
    const body: Row = {}
    for (const f of fields) {
      const v = (form[f.key] ?? "").trim()
      if (f.required && !v) return setError(`${f.label} : champ obligatoire.`)
      // Handle optional reference fields (groupement, localisation in valeurs)
      if ((f.key === "groupement" || f.key === "localisation") && v) {
        const id = Number(v)
        if (!Number.isNaN(id)) {
          body[f.key] = {
            [f.key === "groupement" ? "idGroupement" : "idLocalisation"]: id,
          }
          continue
        }
      }
      setPath(
        body,
        f.key,
        v === "" ? null : f.type === "number" && !f.asString ? Number(v) : v,
      )
    }
    if (!editing && def.parent?.required && !parentId) {
      return setError(
        `${def.parent.label.split(" (")[0]} : choisissez une valeur.`,
      )
    }
    if (isLoc) {
      if (levelParentId != null && !selfParentId)
        return setError("Localisation parente : choisissez une valeur.")
      if (selfParentId)
        body[locParentField(store.data.localisations)] = {
          idLocalisation: Number(selfParentId),
        }
    }
    if (def.key === "niveaux" && !editing) {
      const ordre = Number(body.ordre)
      if (selectedParent && ordre !== Number(selectedParent.ordre) + 1) {
        return setError(
          `L'ordre doit valoir ${Number(selectedParent.ordre) + 1} (parent d'ordre ${selectedParent.ordre}).`,
        )
      }
      if (!selectedParent && ordre !== 1)
        return setError("Sans niveau parent, l'ordre doit valoir 1.")
    }
    if (def.multi && multiDef) {
      if (def.multi.required && multiIds.length === 0)
        return setError(`${def.multi.label} : choisissez-en au moins un.`)
      body[def.multi.field] = multiIds.map((id) => ({ [multiDef.idKey]: id }))
    }
    const invalid = def.validate?.(body, selectedParent)
    if (invalid) return setError(invalid)

    setSaving(true)
    setError(null)
    try {
      if (!editing)
        await def.api.create(parentId ? Number(parentId) : null, body)
      else if (def.api.update)
        await def.api.update(rowId(row!, def.idKey), mergeBody(row!, body))
      await store.reload()
      onDone()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const parentText = selectedParent
    ? (def.parentLabel?.(selectedParent) ?? display(selectedParent))
    : "—"

  return (
    <div className="max-w-3xl space-y-3">
      {/* 1. Parent */}
      {def.parent && parentDef && (
        <Field label={`${def.parent.label}${def.parent.required ? " *" : ""}`}>
          {lockedParent ? (
            <p
              className="text-sm px-3 py-2.5 rounded"
              style={{ background: "var(--secondary)" }}
            >
              {parentText}
            </p>
          ) : (
            <select
              value={parentId}
              onChange={(e) => onParentChange(e.target.value)}
              className={cls}
              style={inputStyle}
            >
              <option value="">
                {def.parent.required ? "— Choisir —" : "— Aucun (racine) —"}
              </option>
              {parents.map((p) => (
                <option
                  key={rowId(p, parentDef.idKey)}
                  value={rowId(p, parentDef.idKey)}
                >
                  {def.parentLabel?.(p) ?? display(p)}
                  {p.ordre != null ? ` (ordre ${p.ordre})` : ""}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}

      {/* 2. Localisation parente, choisie avant le nom */}
      {isLoc && levelParentId != null && (
        <Field label="Localisation parente *">
          {presetSelfParentId ? (
            <p
              className="text-sm px-3 py-2.5 rounded"
              style={{ background: "var(--secondary)" }}
            >
              {display(store.find("localisations", presetSelfParentId))}
            </p>
          ) : parentLocOptions.length === 0 ? (
            <p className="text-xs" style={{ color: "#f87171" }}>
              Aucune localisation au niveau supérieur : créez-en une d'abord.
            </p>
          ) : (
            <select
              value={selfParentId}
              onChange={(e) => setSelfParentId(e.target.value)}
              className={cls}
              style={inputStyle}
            >
              <option value="">— Choisir —</option>
              {parentLocOptions.map((l) => (
                <option
                  key={rowId(l, "idLocalisation")}
                  value={rowId(l, "idLocalisation")}
                >
                  {display(l)}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      {isLoc && editing && levelParentId == null && (
        <p className="text-xs" style={muted}>
          Le niveau est racine : pas de localisation parente.
        </p>
      )}

      {/* 3. Relation multiple (groupements d'une activité) */}
      {def.multi && multiDef && (
        <Field label={`${def.multi.label}${def.multi.required ? " *" : ""}`}>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={multiSearch}
                onChange={setMultiSearch}
                placeholder="Rechercher un groupement…"
                className="w-72"
              />
              <span className="text-xs" style={muted}>
                {multiIds.length} / {multiOptions.length} sélectionné(s)
              </span>
              <div className="flex-1" />
              <button
                type="button"
                onClick={selectAllVisible}
                className="px-2 py-1 text-xs rounded"
                style={inputStyle}
              >
                Tout cocher
              </button>
              <button
                type="button"
                onClick={deselectAllVisible}
                className="px-2 py-1 text-xs rounded"
                style={inputStyle}
              >
                Tout décocher
              </button>
              {multiOptions.length > 50 && (
                <label
                  className="flex items-center gap-1 text-xs cursor-pointer"
                  style={muted}
                >
                  <input
                    type="checkbox"
                    checked={multiShowAll}
                    onChange={(e) => setMultiShowAll(e.target.checked)}
                  />
                  Afficher tout ({multiOptions.length})
                </label>
              )}
            </div>
            <div
              className="max-h-60 overflow-y-auto rounded p-2 space-y-1"
              style={inputStyle}
            >
              {filteredMultiOptions.length === 0 ? (
                <p className="text-xs" style={muted}>
                  {multiSearch
                    ? "Aucun résultat."
                    : "Aucun groupement disponible."}
                </p>
              ) : (
                filteredMultiOptions.map((o) => {
                  const id = rowId(o, multiDef.idKey)
                  return (
                    <label
                      key={id}
                      className="flex items-center gap-2 text-sm cursor-pointer hover:bg-[var(--secondary)]/50 px-1 py-0.5 rounded"
                    >
                      <input
                        type="checkbox"
                        checked={multiIds.includes(id)}
                        onChange={() =>
                          setMultiIds((p) =>
                            p.includes(id)
                              ? p.filter((x) => x !== id)
                              : [...p, id],
                          )
                        }
                      />
                      <span>{display(o)}</span>
                      {o.localisation && (
                        <span className="text-xs" style={muted}>
                          · {display(o.localisation)}
                        </span>
                      )}
                    </label>
                  )
                })
              )}
            </div>
          </div>
        </Field>
      )}

      {/* 4. Champs */}
      {fields.map((f) => (
        <Field key={f.key} label={`${f.label}${f.required ? " *" : ""}`}>
          <FieldInput
            f={f}
            value={form[f.key] ?? ""}
            onChange={(v) => setForm((s) => ({ ...s, [f.key]: v }))}
          />
        </Field>
      ))}

      {error && (
        <p className="text-sm" style={{ color: "#f87171" }}>
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <button
          onClick={onCancel}
          className="px-4 py-2 rounded text-sm"
          style={{
            border: "1px solid var(--border)",
            color: "var(--muted-foreground)",
          }}
        >
          Annuler
        </button>
        <button
          onClick={submit}
          disabled={saving}
          className="px-4 py-2 rounded text-sm hover:brightness-110 disabled:opacity-60"
          style={{
            background: "var(--primary)",
            color: "var(--primary-foreground)",
          }}
        >
          {saving ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
    </div>
  )
}
