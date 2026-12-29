import { Component, type ErrorInfo, type ReactNode } from "react"

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

// Échec de chargement d'un chunk paresseux (ex. après un nouveau déploiement,
// le navigateur garde l'ancien index) : seule une recharge complète récupère
// le nouveau bundle — réinitialiser le boundary ne suffit pas, React.lazy
// conservant le rejet en cache.
function isChunkLoadError(error: Error): boolean {
  return /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i.test(
    error.message,
  )
}

/**
 * Filet d'affichage autour des pages paresseuses (lot 3, LOT2.md §4.5) :
 * sans lui, un échec de chargement de chunk ou un plantage de rendu remplace
 * toute l'application par l'écran d'erreur React par défaut. La chrome
 * (navbar/footer) reste affichée : l'utilisateur peut naviguer ailleurs —
 * la clé `page` posée par App réinitialise le boundary à chaque navigation.
 */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Erreur d'affichage :", error, info.componentStack)
  }

  handleRetry = () => {
    if (this.state.error && isChunkLoadError(this.state.error)) {
      if (typeof window !== "undefined") window.location.reload()
      return
    }
    this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center px-6 py-24 text-center"
      >
        <p className="text-base font-semibold">Une erreur est survenue</p>
        <p
          className="mt-2 max-w-md text-sm"
          style={{ color: "var(--muted-foreground)" }}
        >
          Cette page n'a pas pu s'afficher. Vous pouvez réessayer, ou revenir à
          la page d'accueil via le menu ci-dessus.
        </p>
        <button
          type="button"
          onClick={this.handleRetry}
          className="mt-5 rounded-lg px-4 py-2 text-sm font-medium"
          style={{
            background: "var(--primary)",
            color: "var(--primary-foreground)",
          }}
        >
          Réessayer
        </button>
      </div>
    )
  }
}
