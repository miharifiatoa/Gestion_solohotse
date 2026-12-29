import { useApp } from "../context/AppContext"
import type { Page } from "../App"

interface FooterLink {
  label: string
  page: Page
}

const LINKS: FooterLink[] = [
  { label: "Conditions", page: "home" },
  { label: "Confidentialité", page: "home" },
]

const linkCls = "text-xs transition-colors hover:text-[var(--foreground)]"

/** Pied de page fixe et compact : une seule ligne. */
export default function Footer() {
  const { setPage } = useApp()

  const toTop = () =>
    document
      .getElementById("main-scroll")
      ?.scrollTo({ top: 0, behavior: "smooth" })

  return (
    <footer
      className="flex-none border-t px-4 md:px-8 py-2.5"
      style={{
        borderColor: "var(--border)",
        background: "color-mix(in srgb, var(--card) 35%, transparent)",
        color: "var(--muted-foreground)",
        backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)",
        position: "relative",
        zIndex: 10,
      }}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <p
          className="text-xs truncate"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          © {new Date().getFullYear()}{" "}
          <button
            onClick={() => setPage("home")}
            className="hover:text-[var(--foreground)]"
            style={{ color: "var(--primary)" }}
          >
            SOLOHOTSE
          </button>
          <span className="hidden sm:inline"> · Madagascar</span>
        </p>

        <nav
          aria-label="Informations légales"
          className="flex items-center gap-4"
        >
          {LINKS.map((l) => (
            <button
              key={l.label}
              onClick={() => setPage(l.page)}
              className={linkCls}
            >
              {l.label}
            </button>
          ))}
          <button
            onClick={toTop}
            aria-label="Haut de page"
            className="text-xs px-2 py-0.5 rounded transition-colors hover:text-[var(--foreground)]"
            style={{ border: "1px solid var(--border)" }}
          >
            ↑
          </button>
        </nav>
      </div>
    </footer>
  )
}
