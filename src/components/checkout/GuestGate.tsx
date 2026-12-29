import { muted, primaryBtn } from "./styles"

export function GuestGate({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="max-w-md mx-auto px-6 py-20 text-center space-y-4">
      <h1 className="text-2xl" style={{ fontFamily: "var(--font-serif)" }}>
        Connectez-vous pour payer
      </h1>
      <p className="text-sm" style={muted}>
        Votre panier est conservé et sera retrouvé après la connexion.
      </p>
      <button
        onClick={onLogin}
        className="px-5 py-2.5 rounded text-sm font-medium"
        style={primaryBtn}
      >
        Se connecter
      </button>
    </div>
  )
}
