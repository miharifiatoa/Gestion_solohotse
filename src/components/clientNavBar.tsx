import { useState } from "react"
import { useApp } from "../context/AppContext"

interface Props {
  onAuthOpen: () => void
}

export default function Navbar({ onAuthOpen }: Props) {
  const { page, setPage, cart, magazineCart, user, setUser, favorites } =
    useApp()
  const [mobileOpen, setMobileOpen] = useState(false)

  const navLinks = [
    { label: "Activités", page: "activities" },
    { label: "Photothèque", page: "catalog" },
    { label: "Magazine", page: "magazine" },
    ...(user?.role === "photographer"
      ? [{ label: "Publier", page: "upload" }]
      : []),
    { label: "Mon compte", page: "profile" },
    ...(user?.role === "admin"
      ? [{ label: "Administration", page: "admin" }]
      : []),
  ] as const

  return (
    <header
      className="sticky top-0 z-50 border-b"
      style={{ background: "var(--background)", borderColor: "var(--border)" }}
    >
      <div className="flex items-center justify-between px-6 md:px-10 h-16">
        {/* Logo */}
        <button
          onClick={() => {
            setPage("catalog")
            setMobileOpen(false)
          }}
          className="flex items-center gap-3"
        >
          <span
            className="text-xl leading-none"
            style={{ fontFamily: "var(--font-serif)", color: "var(--primary)" }}
          >
            SOLOHOTSE
          </span>
          <span
            className="text-xs tracking-widest uppercase hidden sm:block"
            style={{
              color: "var(--muted-foreground)",
              fontFamily: "var(--font-mono)",
            }}
          >
            Madagascar
          </span>
        </button>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm">
          {navLinks.map((l) => (
            <button
              key={l.page}
              onClick={() => setPage(l.page as any)}
              className="transition-colors hover:text-foreground relative py-1"
              style={{
                color:
                  page === l.page
                    ? "var(--foreground)"
                    : "var(--muted-foreground)",
              }}
            >
              {l.label}
              {page === l.page && (
                <span
                  className="absolute -bottom-[21px] left-0 right-0 h-0.5"
                  style={{ background: "var(--primary)" }}
                />
              )}
            </button>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {/* Favorites */}
          <button
            onClick={() => setPage("profile")}
            className="relative hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded text-sm transition-colors hover:bg-secondary"
            style={{ color: "var(--muted-foreground)" }}
            title="Favoris"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill={favorites.length > 0 ? "var(--primary)" : "none"}
              stroke={favorites.length > 0 ? "var(--primary)" : "currentColor"}
              strokeWidth="1.5"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
            {favorites.length > 0 && (
              <span
                className="text-xs"
                style={{
                  fontFamily: "var(--font-mono)",
                  color: "var(--primary)",
                }}
              >
                {favorites.length}
              </span>
            )}
          </button>

          {/* Cart */}
          <button
            onClick={() => setPage("cart")}
            className="relative flex items-center gap-1.5 px-2.5 py-1.5 rounded text-sm transition-colors hover:bg-secondary"
            style={{ color: "var(--foreground)" }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </svg>
            <span className="hidden sm:inline">Panier</span>
            {cart.length + magazineCart.length > 0 && (
              <span
                className="absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center text-xs"
                style={{
                  background: "var(--primary)",
                  color: "var(--primary-foreground)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {cart.length + magazineCart.length}
              </span>
            )}
          </button>

          {/* Auth */}
          {user ? (
            <div className="hidden md:flex items-center gap-2">
              <button
                onClick={() => setPage("profile")}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded text-sm transition-colors hover:bg-secondary"
              >
                <img
                  src={user.avatar}
                  alt={user.name}
                  className="w-6 h-6 rounded-full object-cover"
                />
                <span style={{ color: "var(--foreground)" }}>
                  {user.name.split(" ")[0]}
                </span>
              </button>
              <button
                onClick={() => setUser(null)}
                className="text-xs px-2 py-1 rounded transition-colors hover:bg-secondary"
                style={{ color: "var(--muted-foreground)" }}
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              onClick={onAuthOpen}
              className="hidden md:block px-4 py-1.5 rounded text-sm font-medium transition-all hover:brightness-110"
              style={{
                background: "var(--primary)",
                color: "var(--primary-foreground)",
              }}
            >
              Connexion
            </button>
          )}

          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 rounded transition-colors hover:bg-secondary"
            style={{ color: "var(--foreground)" }}
          >
            {mobileOpen ? (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div
          className="md:hidden border-t"
          style={{ background: "var(--card)", borderColor: "var(--border)" }}
        >
          <div className="px-6 py-4 space-y-1">
            {navLinks.map((l) => (
              <button
                key={l.page}
                onClick={() => {
                  setPage(l.page as any)
                  setMobileOpen(false)
                }}
                className="block w-full text-left px-3 py-2.5 rounded text-sm transition-colors hover:bg-secondary"
                style={{
                  color:
                    page === l.page ? "var(--primary)" : "var(--foreground)",
                }}
              >
                {l.label}
              </button>
            ))}
            <div
              className="pt-3 border-t"
              style={{ borderColor: "var(--border)" }}
            >
              {user ? (
                <div className="flex items-center justify-between px-3 py-2">
                  <div className="flex items-center gap-2">
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-7 h-7 rounded-full object-cover"
                    />
                    <span className="text-sm">{user.name}</span>
                  </div>
                  <button
                    onClick={() => {
                      setUser(null)
                      setMobileOpen(false)
                    }}
                    className="text-xs px-2 py-1 rounded"
                    style={{
                      color: "var(--muted-foreground)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    Déconnexion
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    onAuthOpen()
                    setMobileOpen(false)
                  }}
                  className="w-full py-2.5 rounded text-sm font-medium transition-all hover:brightness-110"
                  style={{
                    background: "var(--primary)",
                    color: "var(--primary-foreground)",
                  }}
                >
                  Connexion
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
