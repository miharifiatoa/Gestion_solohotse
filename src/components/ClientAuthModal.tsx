import { useEffect } from "react"
import { QuickAuth } from "./QuickAuth"

interface Props {
  onClose: () => void
  onDone?: () => void
}

export default function ClientAuthModal({ onClose, onDone }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.8)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Connexion client"
        className="w-full max-w-md rounded-lg p-8 relative"
        style={{ background: "var(--card)", border: "1px solid var(--border)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-4 right-4 text-sm"
          style={{ color: "var(--muted-foreground)" }}
        >
          ✕
        </button>

        <h2
          className="text-2xl mb-1"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Acheter sur SOLOHOTSE
        </h2>
        <p
          className="text-sm mb-5"
          style={{ color: "var(--muted-foreground)" }}
        >
          Identifiez-vous en 30 secondes par code email, sans mot de passe.
        </p>

        <QuickAuth compact onDone={onDone ?? onClose} />

        <div
          className="border-t mt-6 pt-4 text-center"
          style={{ borderColor: "var(--border)" }}
        >
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            Pas besoin de créer un compte : le code reçu par email suffit.
          </p>
        </div>
      </div>
    </div>
  )
}
