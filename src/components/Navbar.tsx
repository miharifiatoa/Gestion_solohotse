import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useApp } from "../context/AppContext"
import { authService } from "../services/authService"
import type { Page } from "../App"
import { Icon, ghostBtn, muted, primaryBtn } from "./mediatheque/ui"
import { Avatar, Pill } from "./adminUi"
import { setQueryParam } from "../utils/nav"
import { useSearchParam } from "../hooks/useSearchParam"
import { profilOf, canUpload } from "../utils/profil"

/* ───────────── Constantes de navigation ───────────── */
const PAGES = {
  home: "home",
  activities: "activities",
  admin: "admin",
  cart: "cart",
  checkout: "checkout",
  profile: "profile",
  upload: "upload",
  catalog: "catalog",
  monEspace: "monEspace",
  acteurs: "acteurs",
} as const satisfies Record<string, Page>

type PageKey = typeof PAGES[keyof typeof PAGES]

type MenuIcon = "dashboard" | "users" | "shield" | "upload" | "cart" | "file" | "chart" | "log" | "globe"

type MenuItem = {
  label: string
  icon: MenuIcon
  action: () => void
  badge?: number
  active?: boolean
}

const TITLES: Record<string, string> = {
  home: "Accueil",
  catalog: "Catalogue",
  detail: "Fiche photo",
  photographer: "Photographe",
  cart: "Panier",
  checkout: "Paiement",
  magazine: "Magazine",
  favorites: "Favoris",
  profile: "Mon profil",
  upload: "Téléverser",
  activities: "Activités",
  admin: "Administration",
  monEspace: "Mon espace",
  acteurs: "Acteurs du projet",
  acteurDetail: "Fiche acteur",
}

const FILTER_PLACEHOLDERS: Record<string, string> = {
  catalog: "Filtrer le catalogue…  ( / )",
}

const PHRASE = ["tsy haligno ty lasa,", "mivazaho ty ho avy"] as const

/* ═══════════════════════════ Marque animée ═══════════════════════════ */
function Brand() {
  const wordRef = useRef<HTMLSpanElement | null>(null)
  const m0 = useRef<HTMLSpanElement | null>(null)
  const m1 = useRef<HTMLSpanElement | null>(null)
  const [fit, setFit] = useState<{ w: number; size: number } | null>(null)

  useLayoutEffect(() => {
    const measure = () => {
      const w = wordRef.current?.offsetWidth ?? 0
      const natural = Math.max(
        m0.current?.offsetWidth ?? 0,
        m1.current?.offsetWidth ?? 0,
      )
      if (!w || !natural) return
      const size = Math.min(12, Math.max(6, (10 * w * 0.985) / natural))
      setFit((p) =>
        p && p.w === w && Math.abs(p.size - size) < 0.05 ? p : { w, size },
      )
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (wordRef.current) ro.observe(wordRef.current)
    document.fonts?.ready.then(measure).catch(() => {})
    return () => ro.disconnect()
  }, [])

  let n = 0
  const lines = PHRASE.map((line) =>
    line
      .split(" ")
      .map((word) => Array.from(word).map((ch) => ({ ch, i: n++ }))),
  )

  const tagStyle = {
    fontFamily: "var(--font-mono)",
    letterSpacing: "0.06em",
    textTransform: "uppercase" as const,
  }

  return (
    <span className="flex min-w-0 flex-col items-start">
      <style>{`
        @keyframes tl-wave {
          0% { opacity: 0; transform: translateY(3px); }
          7% { opacity: 1; transform: none; }
          82% { opacity: 1; transform: none; }
          92%, 100% { opacity: 0; }
        }
        .tl-ch { display: inline-block; animation: tl-wave 10s ease-in-out infinite both; }
        @media (prefers-reduced-motion: reduce) { .tl-ch { animation: none; opacity: 1; transform: none; } }
      `}</style>

      <span
        ref={wordRef}
        className="whitespace-nowrap text-[12px] leading-none tracking-[0.12em]"
        style={{ fontFamily: "var(--font-serif)", color: "var(--foreground)" }}
      >
        SOLOHOTSE
      </span>

      <span
        aria-hidden
        className="mt-1 block"
        style={{
          ...tagStyle,
          width: fit?.w,
          fontSize: fit?.size,
          lineHeight: 1.25,
          color: "var(--muted-foreground)",
          visibility: fit ? "visible" : "hidden",
        }}
      >
        {lines.map((words, li) => (
          <span
            key={li}
            className="block"
            style={{ textAlign: "justify", textAlignLast: "justify" }}
          >
            {words.map((chars, wi) => (
              <span key={wi}>
                {wi > 0 && " "}
                <span className="inline-block">
                  {chars.map(({ ch, i }) => (
                    <span
                      key={i}
                      className="tl-ch"
                      style={{ animationDelay: `${i * 60}ms` }}
                    >
                      {ch}
                    </span>
                  ))}
                </span>
              </span>
            ))}
          </span>
        ))}
      </span>

      {[m0, m1].map((ref, k) => (
        <span
          key={k}
          ref={ref}
          aria-hidden
          className="pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap"
          style={{ ...tagStyle, fontSize: 10 }}
        >
          {PHRASE[k]}
        </span>
      ))}
    </span>
  )
}

interface Props {
  onAuthOpen: () => void
}

export default function Navbar({ onAuthOpen }: Props) {
  const {
    page,
    setPage,
    user,
    cart,
    setUser,
    unreadCount,
    pageQuery,
    setPageQuery,
    hasPermission,
  } = useApp()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const filterRef = useRef<HTMLInputElement | null>(null)

  const isLogged = !!user
  const rawRole = user?.role as string || ""
  const roleLower = rawRole.toLowerCase()

  const isAdminSys = ["admin_sys", "admin-sys", "superadmin", "super"].some(
    (r) => roleLower.includes(r),
  )
  const isAdmin =
    isAdminSys ||
    ["admin"].some((r) => roleLower === r || roleLower.includes("admin"))
  const isClient = roleLower === "client"

  const profil = profilOf(user)
  const isTerrain = profil === "terrain"
  const canUploadMedia = canUpload(user)

  const isActor =
    !isAdmin &&
    !isClient &&
    !isTerrain &&
    ["actor", "acteur", "photographer"].some((r) => roleLower.includes(r))

  const canAdminPage = isAdmin || isActor || isTerrain

  const cartCount = cart?.length || 0

  const pageKey = String(page)
  const title =
    TITLES[pageKey] ?? pageKey.charAt(0).toUpperCase() + pageKey.slice(1)
  const filterPlaceholder = FILTER_PLACEHOLDERS[pageKey]
  const filterable = !!filterPlaceholder

  /* Fermer le menu utilisateur au clic extérieur + Escape */
  useEffect(() => {
    if (!userMenuOpen) return
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node))
        setUserMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setUserMenuOpen(false)
    }
    document.addEventListener("mousedown", onClick)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onClick)
      document.removeEventListener("keydown", onKey)
    }
  }, [userMenuOpen])

  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [mobileOpen])

  useEffect(() => {
    if (!filterable) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) &&
        filterRef.current?.offsetParent
      ) {
        e.preventDefault()
        filterRef.current.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [filterable])

  const goPage = (p: PageKey, adminTabKey?: string) => {
    if (p === PAGES.admin && adminTabKey) {
      setQueryParam("tab", adminTabKey, "push")
      window.dispatchEvent(new PopStateEvent("popstate"))
    } else if (p !== PAGES.admin) {
      setQueryParam("tab", null)
    }
    setPage(p)
    setMobileOpen(false)
    setUserMenuOpen(false)
  }

  const handleLogout = () => {
    try {
      authService.logout()
    } catch {
      /* noop */
    }
    setUser(null)
    try {
      localStorage.removeItem("token")
      localStorage.removeItem("user")
      localStorage.removeItem("sh_user")
      localStorage.removeItem("sh_favorites")
      localStorage.removeItem("sh_cart")
      localStorage.removeItem("sh_magazine_cart")
      localStorage.removeItem("sh_page_queries")
    } catch {
      /* noop */
    }
    setQueryParam("commande", null)
    goPage(PAGES.home)
  }

  const adminTab = useSearchParam("tab", "overview")
  const onAdmin = page === "admin"

  /* ── Helpers menu ── */
  const can = (...perms: string[]) =>
    !user?.permissions || perms.some(hasPermission)

  /* ── Items de base ── */
  const catalogItem: MenuItem = {
    label: "Catalogue",
    icon: "file",
    action: () => goPage(PAGES.catalog),
    active: page === "catalog",
  }

  const activitiesItem: MenuItem | null = can("ACTIVITE_READ")
    ? {
        label: "Activités",
        icon: "dashboard",
        action: () => goPage(PAGES.activities),
        active: page === "activities",
      }
    : null

  const monEspaceItem: MenuItem = {
    label: "Mon espace",
    icon: "dashboard",
    action: () => goPage(PAGES.monEspace),
    active: page === "monEspace",
  }

  const acteursProjetItem: MenuItem | null = can("ACTEUR_READ")
    ? {
        label: "Acteurs du projet",
        icon: "globe",
        action: () => goPage(PAGES.acteurs),
        active: page === "acteurs" || page === "acteurDetail",
      }
    : null

  const notifItem: MenuItem | null =
    canAdminPage && can("NOTIFICATION_READ")
      ? {
          label: "Notifications",
          icon: "log",
          action: () => goPage(PAGES.admin, "notifications"),
          badge: unreadCount,
          active: onAdmin && adminTab === "notifications",
        }
      : null

  const cartItem: MenuItem = {
    label: "Panier",
    icon: "cart",
    action: () => goPage(PAGES.cart),
    badge: cartCount,
    active: page === "cart" || page === "checkout",
  }

  const adminItem: MenuItem | null =
    isAdmin || isAdminSys
      ? {
          label: "Administration",
          icon: "shield",
          action: () => goPage(PAGES.admin, "overview"),
          active: onAdmin && !["series", "notifications"].includes(adminTab),
        }
      : null

  const uploadItem: MenuItem | null = canUploadMedia
    ? {
        label: "Téléverser",
        icon: "upload",
        action: () => goPage(PAGES.upload),
        active: page === "upload",
      }
    : null

  const profileItem: MenuItem = {
    label: "Mon profil",
    icon: "users",
    action: () => goPage(PAGES.profile),
    active: page === "profile",
  }

  /**
   * Menus calculés selon rôle ET permissions.
   * Utilise `.filter(Boolean)` pour nettoyer les items conditionnels.
   */
  const getMenus = (): MenuItem[] => {
    if (!isLogged) return []

    /* ── AdminSys ── */
    if (isAdminSys) {
      return [
        activitiesItem,
        {
          label: "Séries",
          icon: "chart",
          action: () => goPage(PAGES.admin, "series"),
          active: onAdmin && adminTab === "series",
        },
        monEspaceItem,
        acteursProjetItem,
        adminItem,
      ].filter(Boolean) as MenuItem[]
    }

    /* ── Admin classique ── */
    if (isAdmin) {
      return [
        activitiesItem,
        monEspaceItem,
        acteursProjetItem,
        adminItem,
      ].filter(Boolean) as MenuItem[]
    }

    /* ── Terrain (chef, coord, agent, etc.) ── */
    if (isTerrain) {
      return [monEspaceItem, activitiesItem, profileItem].filter(
        Boolean,
      ) as MenuItem[]
    }

    /* ── Client ── */
    if (isClient) {
      return [catalogItem]
    }

    /* ── Acteur générique / photographe ── */
    if (isActor) {
      return [uploadItem, profileItem].filter(Boolean) as MenuItem[]
    }

    return []
  }

  const menus = getMenus()

  const rolePills = (
    <>
      {isAdminSys && <Pill tone="warning">super admin</Pill>}
      {isAdmin && !isAdminSys && <Pill tone="primary">admin</Pill>}
      {isTerrain && <Pill>terrain</Pill>}
      {isClient && <Pill>client</Pill>}
      {isActor && !isTerrain && <Pill>acteur</Pill>}
    </>
  )

  return (
    <header
      className="relative z-50 border-b"
      style={{
        background: "color-mix(in srgb, var(--background) 50%, transparent)",
        backdropFilter: "blur(20px) saturate(1.3)",
        WebkitBackdropFilter: "blur(20px) saturate(1.3)",
        borderColor: "color-mix(in srgb, var(--border) 60%, transparent)",
      }}
    >
      <div className="flex h-16 items-center gap-3 px-5 md:px-8">
        <button
          onClick={() => goPage(PAGES.home)}
          className="relative flex shrink-0 items-center gap-3 text-left"
          aria-label="Retour à l'accueil SOLOHOTSE"
          title={PHRASE.join(" ")}
        >
          <img
            src="/data/pict/logo.png"
            alt=""
            className="hidden h-8 w-auto md:block"
            onError={(e) =>
              ((e.currentTarget as HTMLImageElement).style.display = "none")
            }
          />
          <Brand />
        </button>

        {filterable && (
          <div className="relative hidden min-w-[140px] max-w-md flex-1 md:block">
            <span
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
              style={muted}
            >
              <Icon name="search" size={14} />
            </span>
            <input
              ref={filterRef}
              type="search"
              value={pageQuery}
              onChange={(e) => setPageQuery(e.target.value)}
              placeholder={filterPlaceholder}
              aria-label={`Filtrer le contenu : ${title}`}
              className="w-full rounded-md py-1.5 pl-8 pr-8 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{
                background: "var(--secondary)",
                color: "var(--foreground)",
                border: "1px solid var(--border)",
              }}
            />
            {pageQuery && (
              <button
                onClick={() => {
                  setPageQuery("")
                  filterRef.current?.focus()
                }}
                aria-label="Effacer le filtre"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5"
                style={muted}
              >
                <Icon name="x" size={13} />
              </button>
            )}
          </div>
        )}

        <div className="ml-auto flex items-center gap-2">
          {isLogged && menus.length > 0 && (
            <nav
              className="mr-1 hidden items-center gap-0.5 md:flex"
              aria-label="Navigation principale"
            >
              {menus.map((m) => (
                <button
                  key={m.label}
                  onClick={m.action}
                  title={m.label}
                  aria-current={m.active ? "page" : undefined}
                  className="relative inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-[13px] transition-colors hover:brightness-125 xl:px-3"
                  style={{
                    color: m.active
                      ? "var(--foreground)"
                      : "var(--muted-foreground)",
                    background: m.active ? "var(--secondary)" : "transparent",
                  }}
                >
                  <Icon name={m.icon} size={14} />
                  <span className="hidden xl:inline">{m.label}</span>
                </button>
              ))}
            </nav>
          )}

          {!isLogged && (
            <button
              onClick={() => goPage(PAGES.catalog)}
              aria-current={page === "catalog" ? "page" : undefined}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-[13px] transition-colors hover:brightness-125"
              style={{
                color:
                  page === "catalog"
                    ? "var(--foreground)"
                    : "var(--muted-foreground)",
                background:
                  page === "catalog" ? "var(--secondary)" : "transparent",
              }}
            >
              <Icon name="file" size={14} />
              Catalogue
            </button>
          )}

          {/* Connexion par un lien texte discret */}
          {!isLogged && (
            <button
              onClick={onAuthOpen}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-[13px] transition-colors hover:brightness-125"
              style={{ color: "var(--muted-foreground)" }}
              aria-label="Ouvrir l'espace membre"
              title="Espace membre"
            >
              <Icon name="lock" size={12} />
              <span
                className="text-[11px] uppercase tracking-wider"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                Espace membre
              </span>
              <span
                className="text-[10px] italic"
                style={{ color: "var(--primary)" }}
              >
                ici
              </span>
            </button>
          )}

          {isLogged && (
            <div className="relative hidden md:block" ref={menuRef}>
              <button
                onClick={() => setUserMenuOpen((o) => !o)}
                className="relative flex items-center gap-2 rounded-full px-2 py-1.5 transition hover:brightness-125"
                style={{
                  background: userMenuOpen ? "var(--secondary)" : "transparent",
                  border: `1px solid ${
                    userMenuOpen ? "var(--primary)" : "var(--border)"
                  }`,
                }}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                aria-label="Menu utilisateur"
              >
                <Avatar name={user?.name ?? "?"} />
                <span
                  className="hidden max-w-[120px] truncate text-xs 2xl:inline"
                  style={{
                    fontFamily: "var(--font-mono)",
                    color: "var(--foreground)",
                  }}
                >
                  {user?.name}
                </span>
                <Icon name={userMenuOpen ? "chevL" : "chevR"} size={12} />
                {(unreadCount > 0 || cartCount > 0) && (
                  <span
                    className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px]"
                    style={{
                      background: "#f87171",
                      color: "#0c0c0e",
                      fontFamily: "var(--font-mono)",
                      fontWeight: 600,
                    }}
                  >
                    {unreadCount + cartCount > 99
                      ? "99+"
                      : unreadCount + cartCount}
                  </span>
                )}
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-72 overflow-hidden rounded-lg shadow-xl"
                  style={{
                    background:
                      "color-mix(in srgb, var(--card) 90%, transparent)",
                    backdropFilter: "blur(16px)",
                    WebkitBackdropFilter: "blur(16px)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <div
                    className="border-b p-3"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <p className="truncate text-sm font-medium">{user?.name}</p>
                    <p
                      className="mt-0.5 text-[10px] uppercase tracking-wider"
                      style={{ ...muted, fontFamily: "var(--font-mono)" }}
                    >
                      {user?.roleCode || rawRole || "—"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">{rolePills}</div>
                  </div>

                  <ul className="p-1.5">
                    {menus.map((m) => (
                      <li key={m.label}>
                        <button
                          role="menuitem"
                          onClick={m.action}
                          className="flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-xs transition-colors hover:brightness-125"
                          style={{
                            color: "var(--foreground)",
                            background: m.active
                              ? "var(--secondary)"
                              : "transparent",
                          }}
                        >
                          <Icon name={m.icon} size={14} />
                          <span className="flex-1 truncate">{m.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>

                  <div
                    className="border-t p-1.5"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <p
                      className="px-2 pb-1 text-[10px] uppercase tracking-wider"
                      style={{ ...muted, fontFamily: "var(--font-mono)" }}
                    >
                      Accès rapides
                    </p>
                    {notifItem && (
                      <button
                        role="menuitem"
                        onClick={notifItem.action}
                        className="flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-xs transition-colors hover:brightness-125"
                        style={{
                          color: "var(--foreground)",
                          background: notifItem.active
                            ? "var(--secondary)"
                            : "transparent",
                        }}
                      >
                        <Icon name={notifItem.icon} size={14} />
                        <span className="flex-1 truncate">
                          {notifItem.label}
                        </span>
                        {!!notifItem.badge && notifItem.badge > 0 && (
                          <Pill tone="danger">
                            {notifItem.badge > 99 ? "99+" : notifItem.badge}
                          </Pill>
                        )}
                      </button>
                    )}
                    <button
                      role="menuitem"
                      onClick={cartItem.action}
                      className="flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-xs transition-colors hover:brightness-125"
                      style={{
                        color: "var(--foreground)",
                        background: cartItem.active
                          ? "var(--secondary)"
                          : "transparent",
                      }}
                    >
                      <Icon name={cartItem.icon} size={14} />
                      <span className="flex-1 truncate">{cartItem.label}</span>
                      {!!cartItem.badge && cartItem.badge > 0 && (
                        <Pill tone="primary">
                          {cartItem.badge > 99 ? "99+" : cartItem.badge}
                        </Pill>
                      )}
                    </button>
                  </div>

                  <div
                    className="border-t p-1.5"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <button
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-xs transition-colors hover:brightness-125"
                      style={{ color: "#f87171" }}
                    >
                      <Icon name="power" size={14} />
                      <span>Déconnexion</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {isLogged && (
            <button
              onClick={() => setMobileOpen((o) => !o)}
              className="relative flex h-9 w-9 items-center justify-center rounded-full transition hover:brightness-125 md:hidden"
              style={{
                background: "var(--secondary)",
                border: "1px solid var(--border)",
              }}
              aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={mobileOpen}
            >
              <Icon name={mobileOpen ? "x" : "menu"} size={16} />
              {(unreadCount > 0 || cartCount > 0) && (
                <span
                  className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px]"
                  style={{
                    background: "#f87171",
                    color: "#0c0c0e",
                    fontFamily: "var(--font-mono)",
                    fontWeight: 600,
                  }}
                >
                  {unreadCount + cartCount > 99
                    ? "99+"
                    : unreadCount + cartCount}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {isLogged && mobileOpen && (
        <div
          className="border-t md:hidden"
          style={{
            background: "color-mix(in srgb, var(--card) 90%, transparent)",
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
            borderColor: "var(--border)",
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Menu mobile"
        >
          <div className="space-y-1 px-4 py-3">
            <div
              className="mb-2 flex items-center justify-between gap-2 border-b pb-3"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="flex min-w-0 items-center gap-2">
                <Avatar name={user?.name ?? "?"} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{user?.name}</p>
                  <p
                    className="truncate text-[10px] uppercase tracking-wider"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    {user?.roleCode || rawRole || "—"}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 gap-1">{rolePills}</div>
            </div>

            {menus.map((m) => (
              <button
                key={m.label}
                onClick={m.action}
                className="flex w-full items-center gap-2.5 rounded px-3 py-2.5 text-left text-sm transition-colors hover:brightness-125"
                style={{
                  color: "var(--foreground)",
                  background: m.active ? "var(--secondary)" : "transparent",
                }}
              >
                <Icon name={m.icon} size={15} />
                <span className="flex-1">{m.label}</span>
              </button>
            ))}

            <div
              className="mt-2 border-t pt-2"
              style={{ borderColor: "var(--border)" }}
            >
              <p
                className="px-3 pb-1 text-[10px] uppercase tracking-wider"
                style={{ ...muted, fontFamily: "var(--font-mono)" }}
              >
                Accès rapides
              </p>
              {notifItem && (
                <button
                  onClick={notifItem.action}
                  className="flex w-full items-center gap-2.5 rounded px-3 py-2.5 text-left text-sm transition-colors hover:brightness-125"
                  style={{
                    color: "var(--foreground)",
                    background: notifItem.active
                      ? "var(--secondary)"
                      : "transparent",
                  }}
                >
                  <Icon name={notifItem.icon} size={15} />
                  <span className="flex-1">{notifItem.label}</span>
                  {!!notifItem.badge && notifItem.badge > 0 && (
                    <Pill tone="danger">
                      {notifItem.badge > 99 ? "99+" : notifItem.badge}
                    </Pill>
                  )}
                </button>
              )}
              <button
                onClick={cartItem.action}
                className="flex w-full items-center gap-2.5 rounded px-3 py-2.5 text-left text-sm transition-colors hover:brightness-125"
                style={{
                  color: "var(--foreground)",
                  background: cartItem.active
                    ? "var(--secondary)"
                    : "transparent",
                }}
              >
                <Icon name={cartItem.icon} size={15} />
                <span className="flex-1">{cartItem.label}</span>
                {!!cartItem.badge && cartItem.badge > 0 && (
                  <Pill tone="primary">
                    {cartItem.badge > 99 ? "99+" : cartItem.badge}
                  </Pill>
                )}
              </button>
            </div>

            <div
              className="mt-3 border-t pt-3"
              style={{ borderColor: "var(--border)" }}
            >
              <button
                onClick={handleLogout}
                className="inline-flex w-full items-center justify-center gap-2 rounded py-2.5 text-sm transition hover:brightness-125"
                style={{
                  ...ghostBtn,
                  color: "#f87171",
                  borderColor: "rgba(248,113,113,0.3)",
                }}
              >
                <Icon name="power" size={15} />
                Déconnexion
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
