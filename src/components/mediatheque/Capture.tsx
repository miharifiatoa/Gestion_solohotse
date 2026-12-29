import { useEffect, useRef, useState } from "react"
import {
  Field,
  Icon,
  Modal,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "./ui"

/* ───────────── Éditeur de texte intégré (écrivains) ───────────── */
export function TextEditorModal({
  onClose,
  onCreate,
}: {
  onClose: () => void
  onCreate: (file: File) => void
}) {
  const [titre, setTitre] = useState("")
  const [corps, setCorps] = useState("")
  const [format, setFormat] = useState<"md" | "txt">("md")
  const words = corps.trim() ? corps.trim().split(/\s+/).length : 0

  const create = () => {
    const slug =
      titre
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "texte"
    const content =
      format === "md"
        ? `# ${titre.trim()}\n\n${corps}`
        : `${titre.trim()}\n\n${corps}`
    onCreate(
      new File([content], `${slug}.${format}`, {
        type: format === "md" ? "text/markdown" : "text/plain",
      }),
    )
    onClose()
  }

  return (
    <Modal
      title="Rédiger un texte"
      onClose={onClose}
      size="lg"
      footer={
        <>
          <span className="mr-auto text-xs self-center" style={muted}>
            {words} mot{words > 1 ? "s" : ""}
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded text-sm"
            style={ghostBtn}
          >
            Annuler
          </button>
          <button
            onClick={create}
            disabled={titre.trim().length < 3 || !corps.trim()}
            className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
            style={primaryBtn}
          >
            Ajouter au panier
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-4">
          <Field label="Titre *">
            <input
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              className={inputCls}
              style={inputStyle}
            />
          </Field>
          <Field label="Format">
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as "md" | "txt")}
              className={inputCls}
              style={inputStyle}
            >
              <option value="md">Markdown (.md)</option>
              <option value="txt">Texte brut (.txt)</option>
            </select>
          </Field>
        </div>
        <Field label="Texte *">
          <textarea
            rows={14}
            value={corps}
            onChange={(e) => setCorps(e.target.value)}
            className={`${inputCls} resize-y`}
            style={{ ...inputStyle, fontFamily: "var(--font-mono)" }}
          />
        </Field>
      </div>
    </Modal>
  )
}

/* ───────────── Enregistreur audio (podcasts, entretiens) ───────────── */
const EXT_BY_MIME: [string, string][] = [
  ["webm", "webm"],
  ["ogg", "ogg"],
  ["mp4", "m4a"],
  ["mpeg", "mp3"],
  ["wav", "wav"],
]

export function AudioRecorderModal({
  onClose,
  onCreate,
}: {
  onClose: () => void
  onCreate: (file: File) => void
}) {
  const [state, setState] = useState<"idle" | "rec" | "done">("idle")
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | null>(null)

  const cleanup = () => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
  }
  useEffect(() => () => cleanup(), [])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )

  const start = async () => {
    setError(null)
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        throw new Error("Enregistrement non supporté par ce navigateur.")
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const rec = new MediaRecorder(stream)
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      rec.onstop = () => {
        const b = new Blob(chunks, { type: rec.mimeType || "audio/webm" })
        setBlob(b)
        setUrl(URL.createObjectURL(b))
        cleanup()
        setState("done")
      }
      recRef.current = rec
      rec.start()
      setSeconds(0)
      timerRef.current = window.setInterval(
        () => setSeconds((s) => s + 1),
        1000,
      )
      setState("rec")
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Microphone inaccessible (autorisation refusée ?).",
      )
    }
  }

  const stop = () =>
    recRef.current?.state === "recording" && recRef.current.stop()

  const add = () => {
    if (!blob) return
    const mime = blob.type || "audio/webm"
    const extn = EXT_BY_MIME.find(([k]) => mime.includes(k))?.[1] ?? "webm"
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")
    onCreate(
      new File([blob], `enregistrement-${stamp}.${extn}`, { type: mime }),
    )
    onClose()
  }

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0")
  const ss = String(seconds % 60).padStart(2, "0")

  return (
    <Modal
      title="Enregistrer un audio"
      onClose={onClose}
      size="sm"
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
            onClick={add}
            disabled={state !== "done"}
            className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
            style={primaryBtn}
          >
            Ajouter au panier
          </button>
        </>
      }
    >
      <div className="text-center py-4">
        <p className="text-3xl mb-5" style={{ fontFamily: "var(--font-mono)" }}>
          {mm}:{ss}
        </p>
        {state !== "rec" ? (
          <button
            onClick={start}
            className="px-5 py-2.5 rounded text-sm font-medium inline-flex items-center gap-2"
            style={primaryBtn}
          >
            <Icon name="mic" /> {state === "done" ? "Recommencer" : "Démarrer"}
          </button>
        ) : (
          <button
            onClick={stop}
            className="px-5 py-2.5 rounded text-sm font-medium inline-flex items-center gap-2"
            style={{ background: "#f87171", color: "#0c0c0e" }}
          >
            <Icon name="x" /> Arrêter
          </button>
        )}
        {url && state === "done" && (
          <audio src={url} controls className="w-full mt-5" />
        )}
        {error && (
          <p className="text-sm mt-4" style={{ color: "#f87171" }}>
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
