import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
} from "react"
import { endpoints, type Row } from "../../services/referenceService"
import {
  CATEGORIES,
  LANGUES,
  TYPE_CONFIGS,
  fmtSize,
  isEditable,
  typeConfig,
  type DepotItem,
  type MediaLien,
  type MediaType,
} from "./config"
import {
  Field,
  Icon,
  ProgressBar,
  StatusBadge,
  Switch,
  TagInput,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "./ui"

/* ═════════════ Étape 1 — Fichiers ═════════════ */
export function StepFiles({
  kind,
  setKind,
  onFiles,
  onOpenEditor,
  onOpenRecorder,
}: {
  kind: MediaType
  setKind: (k: MediaType) => void
  onFiles: (files: File[]) => void
  onOpenEditor: () => void
  onOpenRecorder: () => void
}) {
  const cfg = typeConfig(kind)
  const [dragging, setDragging] = useState(false)
  const pickRef = useRef<HTMLInputElement>(null)
  const dirRef = useRef<HTMLInputElement>(null)
  const capRef = useRef<HTMLInputElement>(null)

  // Coller une image (Ctrl/Cmd+V), hors champs de saisie
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? [])
      const t = e.target as HTMLElement | null
      if (
        !files.length ||
        (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA"))
      )
        return
      onFiles(files)
    }
    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
  }, [onFiles])

  const fromInput = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ""
    if (files.length) onFiles(files)
  }

  const dirAttrs = {
    webkitdirectory: "",
    directory: "",
  } as unknown as InputHTMLAttributes<HTMLInputElement>

  return (
    <div className="space-y-8">
      <div>
        <h2
          className="text-xl mb-1"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Que souhaitez-vous déposer ?
        </h2>
        <p className="text-sm mb-4" style={muted}>
          Vous pouvez mélanger plusieurs types dans le même panier.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {TYPE_CONFIGS.map((c) => {
            const active = c.type === kind
            return (
              <button
                key={c.type}
                type="button"
                onClick={() => setKind(c.type)}
                aria-pressed={active}
                className="text-left p-3 rounded-lg transition-all"
                style={{
                  background: active
                    ? "rgba(232,201,126,0.08)"
                    : "var(--secondary)",
                  border: `1px solid ${
                    active ? "var(--primary)" : "var(--border)"
                  }`,
                }}
              >
                <span
                  style={{
                    color: active
                      ? "var(--primary)"
                      : "var(--muted-foreground)",
                  }}
                >
                  <Icon name={c.icon} size={22} />
                </span>
                <p className="text-sm font-medium mt-2">{c.label}</p>
                <p className="text-xs" style={muted}>
                  {c.profil}
                </p>
              </button>
            )
          })}
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const f = Array.from(e.dataTransfer.files)
          if (f.length) onFiles(f)
        }}
        className="rounded-lg p-8 text-center transition-all"
        style={{
          border: `2px dashed ${dragging ? "var(--primary)" : "var(--border)"}`,
          background: dragging ? "rgba(232,201,126,0.05)" : "var(--secondary)",
        }}
      >
        <div className="flex justify-center mb-3" style={muted}>
          <Icon name="upload" size={34} />
        </div>
        <p className="text-sm">
          Glissez vos fichiers <strong>{cfg.label.toLowerCase()}</strong> ici
        </p>
        <p className="text-xs mt-1 mb-5" style={muted}>
          {cfg.formats} — max {cfg.maxMB} Mo par fichier —{" "}
          {cfg.desc.toLowerCase()}
        </p>

        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => pickRef.current?.click()}
            className="px-4 py-2 rounded text-sm font-medium inline-flex items-center gap-2"
            style={primaryBtn}
          >
            <Icon name="upload" size={16} /> Parcourir
          </button>
          <button
            type="button"
            onClick={() => dirRef.current?.click()}
            className="px-4 py-2 rounded text-sm inline-flex items-center gap-2"
            style={ghostBtn}
          >
            <Icon name="folder" size={16} /> Dossier complet
          </button>
          {cfg.capture && (
            <button
              type="button"
              onClick={() => capRef.current?.click()}
              className="px-4 py-2 rounded text-sm inline-flex items-center gap-2"
              style={ghostBtn}
            >
              <Icon name="camera" size={16} /> Capturer
            </button>
          )}
          {cfg.type === "AUDIO" && (
            <button
              type="button"
              onClick={onOpenRecorder}
              className="px-4 py-2 rounded text-sm inline-flex items-center gap-2"
              style={ghostBtn}
            >
              <Icon name="mic" size={16} /> Enregistrer
            </button>
          )}
          {cfg.textual && (
            <button
              type="button"
              onClick={onOpenEditor}
              className="px-4 py-2 rounded text-sm inline-flex items-center gap-2"
              style={ghostBtn}
            >
              <Icon name="edit" size={16} /> Rédiger un texte
            </button>
          )}
        </div>
        <p
          className="text-xs mt-4 inline-flex items-center gap-1.5"
          style={muted}
        >
          <Icon name="clipboard" size={14} /> Astuce : collez une image avec
          Ctrl+V
        </p>

        <input
          ref={pickRef}
          type="file"
          multiple
          accept={cfg.accept}
          className="hidden"
          onChange={fromInput}
        />
        <input
          ref={dirRef}
          type="file"
          multiple
          className="hidden"
          onChange={fromInput}
          {...dirAttrs}
        />
        <input
          ref={capRef}
          type="file"
          accept={cfg.accept}
          capture={cfg.capture}
          className="hidden"
          onChange={fromInput}
        />
      </div>
    </div>
  )
}

/* ═════════════ Étape 2 — Informations ═════════════ */
export function StepInfos({
  items,
  update,
  applyToAll,
  onEdit,
}: {
  items: DepotItem[]
  update: (uid: string, p: Partial<DepotItem>) => void
  applyToAll: (p: Partial<DepotItem>) => void
  onEdit: (uid: string) => void
}) {
  const [credit, setCredit] = useState("")
  const [categorie, setCategorie] = useState("")
  const [langue, setLangue] = useState("")
  const [tags, setTags] = useState<string[]>([])

  const apply = () => {
    const p: Partial<DepotItem> = {}
    if (credit.trim()) p.credit = credit.trim()
    if (categorie) p.categorie = categorie
    if (langue) p.langue = langue
    if (tags.length) p.motsCles = tags
    applyToAll(p)
  }

  return (
    <div className="space-y-6">
      <div>
        <h2
          className="text-xl mb-1"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Informations
        </h2>
        <p className="text-sm" style={muted}>
          Un titre et une description clairs facilitent la recherche et la
          validation.
        </p>
      </div>

      <details
        className="rounded-lg"
        style={{ background: "var(--card)", border: "1px solid var(--border)" }}
      >
        <summary className="px-4 py-3 text-sm cursor-pointer">
          Appliquer des valeurs communes à tous les fichiers
        </summary>
        <div className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Crédit / auteur">
            <input
              value={credit}
              onChange={(e) => setCredit(e.target.value)}
              className={inputCls}
              style={inputStyle}
            />
          </Field>
          <Field label="Catégorie">
            <select
              value={categorie}
              onChange={(e) => setCategorie(e.target.value)}
              className={inputCls}
              style={inputStyle}
            >
              <option value="">— inchangée —</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Langue">
            <select
              value={langue}
              onChange={(e) => setLangue(e.target.value)}
              className={inputCls}
              style={inputStyle}
            >
              <option value="">— inchangée —</option>
              {LANGUES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Mots-clés">
            <TagInput
              value={tags}
              onChange={setTags}
              placeholder="Entrée pour ajouter"
            />
          </Field>
          <div className="sm:col-span-2">
            <button
              type="button"
              onClick={apply}
              className="px-4 py-2 rounded text-sm font-medium"
              style={primaryBtn}
            >
              Appliquer à tous
            </button>
          </div>
        </div>
      </details>

      <ul className="space-y-3">
        {items.filter(isEditable).map((i) => {
          const cfg = typeConfig(i.typeMedia)
          const titreKo = i.titre.trim().length < 3
          const descKo = !i.description.trim()
          return (
            <li
              key={i.uid}
              className="rounded-lg p-4"
              style={{
                background: "var(--card)",
                border: "1px solid var(--border)",
              }}
            >
              <div
                className="flex items-center gap-2 mb-3 text-xs"
                style={muted}
              >
                <Icon name={cfg.icon} size={14} />
                <span
                  className="truncate"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {i.file.name}
                </span>
                <span>· {fmtSize(i.file.size)}</span>
                <button
                  type="button"
                  onClick={() => onEdit(i.uid)}
                  className="ml-auto underline"
                  style={{ color: "var(--primary)" }}
                >
                  Tous les champs
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <input
                    value={i.titre}
                    onChange={(e) => update(i.uid, { titre: e.target.value })}
                    placeholder="Titre *"
                    aria-invalid={titreKo}
                    className={inputCls}
                    style={{
                      ...inputStyle,
                      borderColor: titreKo ? "#f87171" : "var(--border)",
                    }}
                  />
                </div>
                <div>
                  <textarea
                    rows={2}
                    value={i.description}
                    onChange={(e) =>
                      update(i.uid, { description: e.target.value })
                    }
                    placeholder="Description *"
                    aria-invalid={descKo}
                    className={`${inputCls} resize-none`}
                    style={{
                      ...inputStyle,
                      borderColor: descKo ? "#f87171" : "var(--border)",
                    }}
                  />
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* ═════════════ Étape 3 — Droits ═════════════ */
export function StepRights({
  items,
  update,
  applyToAll,
}: {
  items: DepotItem[]
  update: (uid: string, p: Partial<DepotItem>) => void
  applyToAll: (p: Partial<DepotItem>) => void
}) {
  const editable = items.filter(isEditable)
  return (
    <div className="space-y-6">
      <div>
        <h2
          className="text-xl mb-1"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Droits et visibilité
        </h2>
        <p className="text-sm" style={muted}>
          Indiquez si des personnes apparaissent dans le contenu. Les mineurs
          exigent le consentement de leur représentant légal.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            applyToAll({
              contientPersonne: false,
              contientMineur: false,
              consentement: false,
            })
          }
          className="px-3 py-1.5 rounded text-xs"
          style={ghostBtn}
        >
          Aucun fichier avec personnes
        </button>
        <button
          type="button"
          onClick={() => applyToAll({ consentement: true })}
          className="px-3 py-1.5 rounded text-xs"
          style={ghostBtn}
        >
          Consentement obtenu pour tous
        </button>
        <button
          type="button"
          onClick={() => applyToAll({ estPublic: true })}
          className="px-3 py-1.5 rounded text-xs"
          style={ghostBtn}
        >
          Tous publics après validation
        </button>
        <button
          type="button"
          onClick={() => applyToAll({ estPublic: false })}
          className="px-3 py-1.5 rounded text-xs"
          style={ghostBtn}
        >
          Tous privés
        </button>
      </div>

      <ul className="space-y-3">
        {editable.map((i) => {
          const needs =
            (i.contientPersonne || i.contientMineur) && !i.consentement
          return (
            <li
              key={i.uid}
              className="rounded-lg p-4"
              style={{
                background: "var(--card)",
                border: `1px solid ${needs ? "#f87171" : "var(--border)"}`,
              }}
            >
              <p className="text-sm font-medium truncate mb-1">
                {i.titre.trim() || i.file.name}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
                <Switch
                  checked={i.contientPersonne}
                  onChange={(v) => update(i.uid, { contientPersonne: v })}
                  label="Personnes identifiables"
                />
                <Switch
                  checked={i.contientMineur}
                  onChange={(v) => update(i.uid, { contientMineur: v })}
                  label="Présence de mineurs"
                />
                <Switch
                  checked={i.consentement}
                  onChange={(v) => update(i.uid, { consentement: v })}
                  label="Consentement / droits obtenus"
                />
                <Switch
                  checked={i.estPublic}
                  onChange={(v) => update(i.uid, { estPublic: v })}
                  label="Public après validation"
                  desc="Sinon : privé"
                />
              </div>
              {needs && (
                <p
                  className="text-xs mt-1 flex items-center gap-1.5"
                  style={{ color: "#f87171" }}
                >
                  <Icon name="alert" size={14} /> Consentement requis.
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* ═════════════ Étape 4 — Rattachement ═════════════ */
type LinkKey = "idProgramme" | "idActivite" | "idLocalisation" | "idGroupement"

const SOURCES: {
  key: LinkKey
  label: string
  load: () => Promise<Row[]>
  names: string[]
}[] = [
  {
    key: "idProgramme",
    label: "Programme",
    load: () => endpoints.programmes.list(),
    names: ["nomProgramme", "nom", "designation", "titre", "libelle"],
  },
  {
    key: "idActivite",
    label: "Activité",
    load: () => endpoints.activites.list(),
    names: ["nomActivite", "nom", "designation", "titre", "libelle"],
  },
  {
    key: "idLocalisation",
    label: "Localisation",
    load: () => endpoints.localisations.list(),
    names: ["nomLocalisation", "nom", "designation", "libelle"],
  },
  {
    key: "idGroupement",
    label: "Groupement",
    load: () => endpoints.groupements.list(),
    names: ["nomGroupement", "nom", "designation", "libelle"],
  },
]

const labelOf = (r: Row, idKey: string, names: string[]) => {
  for (const n of names)
    if (typeof r[n] === "string" && r[n]) return r[n] as string
  return `#${r[idKey]}`
}

export function StepLinks({
  items,
  applyToAll,
}: {
  items: DepotItem[]
  applyToAll: (p: Partial<DepotItem>) => void
}) {
  const [rows, setRows] = useState<Partial<Record<LinkKey, Row[]>>>({})
  const [sel, setSel] = useState<Partial<Record<LinkKey, number>>>({})
  const [legende, setLegende] = useState("")
  const [applied, setApplied] = useState<string | null>(null)

  useEffect(() => {
    SOURCES.forEach((s) => {
      s.load()
        .then((r) => setRows((p) => ({ ...p, [s.key]: r })))
        .catch(() => {
          /* liste indisponible : champ masqué */
        })
    })
  }, [])

  const apply = () => {
    const lien: MediaLien = { ...sel } as MediaLien
    if (legende.trim()) lien.legende = legende.trim()
    if (!Object.keys(sel).length) {
      applyToAll({ liens: [] })
      setApplied("Rattachements retirés.")
      return
    }
    applyToAll({ liens: [lien] })
    setApplied(
      `Rattachement appliqué à ${items.filter(isEditable).length} fichier(s).`,
    )
  }

  const available = SOURCES.filter((s) => rows[s.key]?.length)

  return (
    <div className="space-y-6">
      <div>
        <h2
          className="text-xl mb-1"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Rattachement
        </h2>
        <p className="text-sm" style={muted}>
          Optionnel : reliez vos fichiers à un programme, une activité, une
          localisation ou un groupement.
        </p>
      </div>

      {available.length === 0 ? (
        <p className="text-sm p-4 rounded" style={{ ...inputStyle, ...muted }}>
          Aucune donnée de référence disponible pour le moment. Vous pouvez
          passer à l'étape suivante.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {available.map((s) => (
            <Field key={s.key} label={s.label}>
              <select
                value={sel[s.key] ?? ""}
                className={inputCls}
                style={inputStyle}
                onChange={(e) => {
                  const v = e.target.value
                  setSel((p) => {
                    const n = { ...p }
                    if (v) n[s.key] = Number(v)
                    else delete n[s.key]
                    return n
                  })
                }}
              >
                <option value="">— aucun —</option>
                {rows[s.key]!.map((r) => (
                  <option key={String(r[s.key])} value={String(r[s.key])}>
                    {labelOf(r, s.key, s.names)}
                  </option>
                ))}
              </select>
            </Field>
          ))}
          <div className="sm:col-span-2">
            <Field label="Légende (optionnelle)">
              <input
                value={legende}
                onChange={(e) => setLegende(e.target.value)}
                className={inputCls}
                style={inputStyle}
              />
            </Field>
          </div>
          <div className="sm:col-span-2 flex items-center gap-3">
            <button
              type="button"
              onClick={apply}
              className="px-4 py-2 rounded text-sm font-medium"
              style={primaryBtn}
            >
              Appliquer à tous les fichiers
            </button>
            {applied && (
              <span className="text-xs" style={muted}>
                {applied}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/* ═════════════ Étape 5 — Envoi ═════════════ */
export function StepSend({
  items,
  running,
  onSend,
  onReset,
  onPublications,
}: {
  items: DepotItem[]
  running: boolean
  onSend: () => void
  onReset: () => void
  onPublications: () => void
}) {
  const done = items.filter((i) => i.status === "done").length
  const errors = items.filter((i) => i.status === "error").length
  const pending = items.filter(isEditable).length
  const finished = items.length > 0 && pending === 0 && !running && done > 0
  const overall = items.length
    ? items.reduce((s, i) => s + (i.status === "done" ? 100 : i.progress), 0) /
      items.length
    : 0

  return (
    <div className="space-y-6">
      <div>
        <h2
          className="text-xl mb-1"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          {finished ? "Dépôt terminé" : "Récapitulatif et envoi"}
        </h2>
        <p className="text-sm" style={muted}>
          {finished
            ? "Vos fichiers sont envoyés. Ils seront traités puis validés avant publication."
            : "Vérifiez le récapitulatif : après envoi, chaque fichier est traité puis validé par un administrateur."}
        </p>
      </div>

      {(running || done > 0) && (
        <div>
          <ProgressBar value={overall} />
          <p className="text-xs mt-1" style={muted}>
            {done} / {items.length} envoyé(s)
            {errors ? ` · ${errors} en échec` : ""}
          </p>
        </div>
      )}

      <ul
        className="rounded-lg divide-y"
        style={{ background: "var(--card)", border: "1px solid var(--border)" }}
      >
        {items.map((i) => (
          <li
            key={i.uid}
            className="p-4"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="flex items-center gap-3">
              <span style={muted}>
                <Icon name={typeConfig(i.typeMedia).icon} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm truncate">{i.titre}</p>
                <p className="text-xs truncate" style={muted}>
                  {typeConfig(i.typeMedia).label} · {i.categorie} ·{" "}
                  {i.langue.toUpperCase()} ·{" "}
                  {i.estPublic ? "public après validation" : "privé"}
                  {i.liens.length ? " · rattaché" : ""}
                </p>
              </div>
              <StatusBadge status={i.status} />
            </div>
            {i.status === "uploading" && (
              <div className="mt-2">
                <ProgressBar value={i.progress} />
              </div>
            )}
            {i.erreur && (
              <p className="text-xs mt-2" style={{ color: "#f87171" }}>
                {i.erreur}
              </p>
            )}
            {i.avertissement && (
              <p className="text-xs mt-2" style={{ color: "#fbbf24" }}>
                {i.avertissement}
              </p>
            )}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-3">
        {!finished && (
          <button
            type="button"
            onClick={onSend}
            disabled={running || pending === 0}
            className="px-6 py-3 rounded text-sm font-medium disabled:opacity-50 hover:brightness-110"
            style={primaryBtn}
          >
            {running
              ? "Envoi en cours…"
              : errors
                ? `Réessayer ${errors} fichier(s)`
                : `Envoyer ${pending} fichier(s)`}
          </button>
        )}
        {finished && (
          <>
            <button
              type="button"
              onClick={onPublications}
              className="px-6 py-3 rounded text-sm font-medium"
              style={primaryBtn}
            >
              Voir mes publications
            </button>
            <button
              type="button"
              onClick={onReset}
              className="px-6 py-3 rounded text-sm"
              style={ghostBtn}
            >
              Nouveau dépôt
            </button>
          </>
        )}
      </div>
    </div>
  )
}
