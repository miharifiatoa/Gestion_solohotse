import { useEffect, useState } from "react"
import { useApp } from "../context/AppContext"
import { authService } from "../services/authService"
import { getErrorMessage } from "../services/api"

interface Props {
  onClose: () => void
  onDone?: () => void
}

const field = {
  background: "var(--secondary)",
  color: "var(--foreground)",
  border: "1px solid var(--border)",
} as const

export default function EquipeAuthModal({ onClose, onDone }: Props) {
  const { setUser } = useApp()

  const [nomUtilisateur, setNomUtilisateur] = useState("")
  const [motDePasse, setMotDePasse] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onClose()
      }
    }

    window.addEventListener("keydown", onKey)

    return () => {
      window.removeEventListener("keydown", onKey)
    }
  }, [onClose, loading])

  const handleLogin = async () => {
    // Éviter les doubles soumissions
    if (loading) return

    const username = nomUtilisateur.trim()

    if (!username || !motDePasse) {
      setError("Identifiant et mot de passe requis.")
      return
    }

    setLoading(true)
    setError(null)

    try {
      const user = await authService.login(username, motDePasse)

      // Enregistrer l'utilisateur dans le contexte global
      setUser(user)

      // Signaler la réussite à App.tsx
      if (onDone) {
        onDone()
      } else {
        onClose()
      }
    } catch (e) {
      setError(getErrorMessage(e) || "Connexion impossible.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.8)" }}
      onClick={() => !loading && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Connexion équipe"
        className="w-full max-w-md rounded-lg p-8 relative"
        style={{
          background: "var(--card)",
          border: "1px solid var(--border)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Bouton fermer */}
        <button
          onClick={onClose}
          disabled={loading}
          aria-label="Fermer"
          className="absolute top-4 right-4 text-sm disabled:opacity-50"
          style={{ color: "var(--muted-foreground)" }}
        >
          ✕
        </button>

        {/* En-tête */}
        <h2
          className="text-2xl mb-1"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Espace équipe
        </h2>

        <p
          className="text-sm mb-5"
          style={{ color: "var(--muted-foreground)" }}
        >
          Connexion réservée aux acteurs et administrateurs.
        </p>

        {/* Formulaire */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleLogin()
          }}
        >
          <div className="space-y-3 mb-4">
            <input
              type="text"
              name="username"
              autoComplete="username"
              placeholder="Nom d'utilisateur"
              value={nomUtilisateur}
              onChange={(e) => setNomUtilisateur(e.target.value)}
              className="w-full px-3 py-2.5 rounded text-sm outline-none"
              style={field}
              autoFocus
              disabled={loading}
              required
            />

            <input
              type="password"
              name="password"
              autoComplete="current-password"
              placeholder="Mot de passe"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              className="w-full px-3 py-2.5 rounded text-sm outline-none"
              style={field}
              disabled={loading}
              required
            />
          </div>

          {/* Message d'erreur */}
          {error && (
            <p
              className="text-sm mb-3"
              role="alert"
              style={{ color: "#f87171" }}
            >
              {error}
            </p>
          )}

          {/* Bouton connexion */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded font-medium text-sm transition-all hover:brightness-110 disabled:opacity-50"
            style={{
              background: "var(--primary)",
              color: "var(--primary-foreground)",
            }}
          >
            {loading ? "Connexion…" : "Se connecter"}
          </button>
        </form>

        {/* Pied de page */}
        <div
          className="border-t mt-6 pt-4 text-center"
          style={{ borderColor: "var(--border)" }}
        >
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            Les comptes équipe sont créés depuis la page d'administration.
          </p>
        </div>
      </div>
    </div>
  )
}
