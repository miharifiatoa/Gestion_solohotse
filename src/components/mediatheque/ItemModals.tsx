import { useEffect, useState } from "react"
import {
  CATEGORIES,
  LANGUES,
  TYPE_CONFIGS,
  fmtSize,
  isEditable,
  typeConfig,
  type DepotItem,
} from "./config"
import {
  Field,
  Icon,
  Modal,
  Switch,
  TagInput,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "./ui"

/* ───────────── Édition détaillée d'un fichier ───────────── */
export function EditItemModal({
  item,
  onClose,
  onSave,
}: {
  item: DepotItem
  onClose: () => void
  onSave: (uid: string, patch: Partial<DepotItem>) => void
}) {
  const [d, setD] = useState<DepotItem>(item)
  const set = <K extends keyof DepotItem>(k: K, v: DepotItem[K]) =>
    setD((p) => ({ ...p, [k]: v }))
  const compatibles = TYPE_CONFIGS.filter((c) => c.test(item.file))
  const readOnly = !isEditable(item)
  const needsConsent =
    (d.contientPersonne || d.contientMineur) && !d.consentement
  const invalid =
    d.titre.trim().length < 3 || !d.description.trim() || needsConsent

  const save = () => {
    const {
      uid,
      file,
      previewUrl,
      status,
      progress,
      erreur,
      avertissement,
      idMedia,
      ...patch
    } = d
    void uid
    void file
    void previewUrl
    void status
    void progress
    void erreur
    void avertissement
    void idMedia
    onSave(item.uid, patch)
    onClose()
  }

  return (
    <Modal
      title="Modifier les informations"
      onClose={onClose}
      size="md"
      footer={
        <>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded text-sm"
            style={ghostBtn}
          >
            Annuler
          </button>
          <button
            onClick={save}
            disabled={readOnly || invalid}
            className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
            style={primaryBtn}
          >
            Enregistrer
          </button>
        </>
      }
    >
      <p
        className="text-xs mb-4 truncate"
        style={{ ...muted, fontFamily: "var(--font-mono)" }}
      >
        {item.file.name} · {fmtSize(item.file.size)}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <Field label="Titre *">
            <input
              value={d.titre}
              onChange={(e) => set("titre", e.target.value)}
              disabled={readOnly}
              className={inputCls}
              style={inputStyle}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Description *">
            <textarea
              rows={3}
              value={d.description}
              onChange={(e) => set("description", e.target.value)}
              disabled={readOnly}
              className={`${inputCls} resize-none`}
              style={inputStyle}
            />
          </Field>
        </div>
        <Field label="Type de contenu">
          <select
            value={d.typeMedia}
            onChange={(e) =>
              set("typeMedia", e.target.value as DepotItem["typeMedia"])
            }
            disabled={readOnly || compatibles.length < 2}
            className={inputCls}
            style={inputStyle}
          >
            {compatibles.map((c) => (
              <option key={c.type} value={c.type}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Crédit / auteur">
          <input
            value={d.credit}
            onChange={(e) => set("credit", e.target.value)}
            disabled={readOnly}
            className={inputCls}
            style={inputStyle}
          />
        </Field>
        <Field label="Catégorie">
          <select
            value={d.categorie}
            onChange={(e) => set("categorie", e.target.value)}
            disabled={readOnly}
            className={inputCls}
            style={inputStyle}
          >
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Langue">
          <select
            value={d.langue}
            onChange={(e) => set("langue", e.target.value)}
            disabled={readOnly}
            className={inputCls}
            style={inputStyle}
          >
            {LANGUES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Mots-clés" hint="Entrée ou virgule pour ajouter.">
            <TagInput
              value={d.motsCles}
              onChange={(v) => set("motsCles", v)}
              placeholder="ex. sorgho, Betioky…"
            />
          </Field>
        </div>
      </div>

      <div
        className="mt-5 pt-4"
        style={{ borderTop: "1px solid var(--border)" }}
      >
        <Switch
          checked={d.contientPersonne}
          onChange={(v) => set("contientPersonne", v)}
          disabled={readOnly}
          label="Personnes identifiables"
        />
        <Switch
          checked={d.contientMineur}
          onChange={(v) => set("contientMineur", v)}
          disabled={readOnly}
          label="Présence de mineurs"
          desc="Consentement du représentant légal obligatoire."
        />
        <Switch
          checked={d.consentement}
          onChange={(v) => set("consentement", v)}
          disabled={readOnly}
          label="J'ai obtenu le consentement / les droits"
        />
        <Switch
          checked={d.estPublic}
          onChange={(v) => set("estPublic", v)}
          disabled={readOnly}
          label="Visible publiquement après validation"
          desc="Sinon le contenu reste privé."
        />
        {needsConsent && (
          <p
            className="text-xs mt-2 flex items-center gap-1.5"
            style={{ color: "#fbbf24" }}
          >
            <Icon name="alert" size={14} /> Le consentement est requis.
          </p>
        )}
      </div>
    </Modal>
  )
}

/* ───────────── Aperçu ───────────── */
export function PreviewModal({
  item,
  onClose,
}: {
  item: DepotItem
  onClose: () => void
}) {
  const cfg = typeConfig(item.typeMedia)
  const extn = (item.file.name.split(".").pop() ?? "").toLowerCase()
  const [text, setText] = useState<string | null>(null)

  useEffect(() => {
    if (extn === "txt" || extn === "md") {
      item.file
        .slice(0, 20000)
        .text()
        .then(setText)
        .catch(() => setText(null))
    }
  }, [item, extn])

  let body
  if (item.previewUrl && item.file.type.startsWith("image/")) {
    body = (
      <img
        src={item.previewUrl}
        alt={item.titre}
        className="max-h-[65vh] mx-auto rounded"
      />
    )
  } else if (item.previewUrl && item.file.type.startsWith("video/")) {
    body = (
      <video
        src={item.previewUrl}
        controls
        className="max-h-[65vh] w-full rounded"
      />
    )
  } else if (item.previewUrl && item.file.type.startsWith("audio/")) {
    body = <audio src={item.previewUrl} controls className="w-full" />
  } else if (text !== null) {
    body = (
      <pre
        className="text-sm whitespace-pre-wrap max-h-[60vh] overflow-y-auto p-4 rounded"
        style={inputStyle}
      >
        {text}
      </pre>
    )
  } else {
    body = (
      <div className="text-center py-10" style={muted}>
        <div className="flex justify-center mb-3">
          <Icon name={cfg.icon} size={40} />
        </div>
        <p className="text-sm">
          Pas d'aperçu pour ce format ({extn.toUpperCase() || "?"}).
        </p>
      </div>
    )
  }

  return (
    <Modal
      title={item.titre.trim() || item.file.name}
      onClose={onClose}
      size="lg"
    >
      {body}
      <p
        className="text-xs mt-4 text-center"
        style={{ ...muted, fontFamily: "var(--font-mono)" }}
      >
        {item.file.name} · {item.file.type || "type inconnu"} ·{" "}
        {fmtSize(item.file.size)}
      </p>
    </Modal>
  )
}
