import { useEffect, useRef, useState } from "react"
import { useApp } from "../context/AppContext"
import { authService } from "../services/authService"
import { getErrorMessage } from "../services/api"

const muted = { color: "var(--muted-foreground)" } as const
const field = {
  background: "var(--secondary)",
  color: "var(--foreground)",
  border: "1px solid var(--border)",
} as const
const primary = {
  background: "var(--primary)",
  color: "var(--primary-foreground)",
} as const
const RESEND_S = 30

/** compact : sans titre ni marges (à l'intérieur de AuthModal) */
export function QuickAuth({
  onDone,
  compact = false,
}: {
  onDone?: () => void
  compact?: boolean
}) {
  const { setUser } = useApp()
  const [step, setStep] = useState<"email" | "code">("email")
  const [nom, setNom] = useState("")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [wait, setWait] = useState(0)
  const codeRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  useEffect(() => {
    if (step === "code") codeRef.current?.focus()
  }, [step])

  const mail = email.trim().toLowerCase()
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  const verifyingRef = useRef(false)

  const envoyer = async () => {
    if (!EMAIL_REGEX.test(mail)) {
      setErr("Adresse email invalide")
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await authService.demanderCode(mail, nom.trim() || undefined)
      setStep("code")
      setWait(RESEND_S)
    } catch (e) {
      setErr(getErrorMessage(e) || "Envoi impossible")
    } finally {
      setBusy(false)
    }
  }

  const verifier = async (c: string) => {
    if (busy || verifyingRef.current || c.length !== 6) return

    verifyingRef.current = true
    setBusy(true)
    setErr(null)

    try {
      const user = await authService.verifierCode(mail, c)

      setUser(user)
      onDone?.()
    } catch (e) {
      setErr(getErrorMessage(e) || "Code incorrect ou expiré")
      setCode("")
    } finally {
      verifyingRef.current = false
      setBusy(false)
    }
  }

  const onCode = (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 6)
    setCode(d)
    if (d.length === 6 && !busy) void verifier(d)
  }

  return (
    <div
      className={
        compact ? "space-y-3" : "max-w-sm mx-auto px-6 py-16 space-y-4"
      }
    >
      {!compact && (
        <h1
          className="text-2xl text-center"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          {step === "email" ? "Avant de payer" : "Entrez votre code"}
        </h1>
      )}

      {step === "email" ? (
        <>
          <p className="text-sm" style={muted}>
            Une code devrait etre envoyer par email pour verification
          </p>
          <input
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            name="name"
            autoComplete="name"
            placeholder="Nom complet (nouveau client)"
            className="w-full px-3 py-2.5 rounded text-sm outline-none"
            style={field}
          />
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder="Email"
            onKeyDown={(e) => e.key === "Enter" && envoyer()}
            className="w-full px-3 py-2.5 rounded text-sm outline-none"
            style={field}
          />
          <button
            onClick={envoyer}
            disabled={busy || !email}
            className="w-full py-3 rounded text-sm font-medium disabled:opacity-50"
            style={primary}
          >
            {busy ? "…" : "Recevoir mon code"}
          </button>
        </>
      ) : (
        <>
          <p className="text-sm" style={muted}>
            Code envoyé à <b>{mail}</b>. Vérifiez aussi vos courriers
            indésirables.
          </p>
          <input
            ref={codeRef}
            value={code}
            onChange={(e) => onCode(e.target.value)}
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={6}
            placeholder="······"
            aria-label="Code à 6 chiffres"
            disabled={busy}
            className="w-full px-3 py-3 rounded text-center text-2xl tracking-[0.5em] outline-none"
            style={{ ...field, fontFamily: "var(--font-mono)" }}
          />
          <div className="flex justify-between text-xs" style={muted}>
            <button
              onClick={() => {
                setStep("email")
                setCode("")
                setErr(null)
              }}
            >
              Changer d'email
            </button>
            <button
              onClick={envoyer}
              disabled={wait > 0 || busy}
              className="disabled:opacity-50"
            >
              {wait > 0 ? `Renvoyer (${wait}s)` : "Renvoyer le code"}
            </button>
          </div>
        </>
      )}

      {err && (
        <p className="text-xs" role="alert" style={{ color: "#f87171" }}>
          {err}
        </p>
      )}
    </div>
  )
}
