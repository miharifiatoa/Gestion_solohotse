import { useEffect, useState, type CSSProperties } from "react"
import { useApp } from "../context/AppContext"
import {
  profileService,
  type ActeurApi,
  type RoleActeur,
} from "../services/profileService"
import { useToast } from "../components/Toast"
import ActeursProjetPage from "./ActeursProjetPage"
import {
  TarifsTab,
  CommandesTab,
  AuditTab,
  NotificationsTab,
  SeriesTab,
  TaxonsTab,
  MediathequeTab,
} from "../components/AdminCommerceTabs"
import { PaiementsTab } from "../components/admin/PaiementsTab"
import UsersTab from "../components/UsersTab"
import RolesTab from "../components/RolesTab"
import { Icon, ghostBtn, muted } from "../components/mediatheque/ui"
import { card } from "../components/adminUi"

import { mediaApi } from "../services/referenceService"
import { resolveMediaSrc } from "../services/mediaService"
import { fixLocalHost } from "../utils/mediaHelpers"
import { setQueryParam } from "../utils/nav"

/* ═══════════════════════════════════════════════════════════════════
   AdminPage — layout consolidé
   ═══════════════════════════════════════════════════════════════════ */

type AdminTab = "overview" | "notifications" | "reports" | "mediatheque" | "series" | "taxons" | "tarifs" | "commandes" | "paiements" | "users" | "roles" | "acteurs-projet" | "audit"

const VALID_TABS: AdminTab[] = [
  "overview",
  "notifications",
  "reports",
  "mediatheque",
  "series",
  "taxons",
  "tarifs",
  "commandes",
  "paiements",
  "users",
  "roles",
  "acteurs-projet",
  "audit",
]

/** Deep-link : lit ?tab= dans l'URL. Compatibilité avec anciens onglets. */
function tabFromUrl(): AdminTab {
  const t = new URLSearchParams(window.location.search).get(
    "tab",
  ) as string | null
  if (t === "media" || t === "moderation" || t === "vente") return "mediatheque"
  return t && VALID_TABS.includes(t as AdminTab) ? t as AdminTab : "overview"
}

/* ═══════════ Carte 60 % transparente (locale) ═══════════ */
const cardGlass: CSSProperties = {
  ...card,
  background: "color-mix(in srgb, var(--card) 60%, transparent)",
  backdropFilter: "blur(12px)",
  WebkitBackdropFilter: "blur(12px)",
  border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
}

export default function AdminPage() {
  const { user, photos, hasPermission, unreadCount } = useApp()
  const { toast } = useToast()
  const [tab, setTab] = useState<AdminTab>(tabFromUrl)
  const [acteurs, setActeurs] = useState<ActeurApi[]>([])
  const [roles, setRoles] = useState<RoleActeur[]>([])
  const [loading, setLoading] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)
  const [bgUrls, setBgUrls] = useState<string[]>([])
  const [bg, setBg] = useState<{ prev: string | null; cur: string | null }>({
    prev: null,
    cur: null,
  })

  const showBg = (u: string) => setBg((b) => ({ prev: b.cur, cur: u }))

  const layer = (url: string | null): CSSProperties => ({
    position: "absolute",
    inset: 0,
    backgroundImage: url ? `url("${url}")` : undefined,
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
  })

  /* ── Deep-link : écoute popstate ── */
  useEffect(() => {
    const onPop = () => setTab(tabFromUrl())
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  /* ── (2) Sync tab → URL via setQueryParam ── */
  useEffect(() => {
    setQueryParam("tab", tab === "overview" ? null : tab, "replace")
  }, [tab])

  /* ── Chargement des URLs de fond (photos PRET) ── */
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        let res: any
        try {
          res = await mediaApi.search({
            page: 0,
            size: 30,
            statut: "PRET",
          } as any)
        } catch {
          return
        }
        const items = res?.content ?? []
        if (cancelled || items.length === 0) return

        const urls: string[] = []
        await Promise.all(items.slice(0, 20).map(async (m: any) => {
            const id = m.idMedia ?? m.id
            if (!id) return
            for (const variant of ["WEB", "MINIATURE"] as const) {
              try {
                const u = await resolveMediaSrc(id, variant)
                if (u) {
                  urls.push(fixLocalHost(u))
                  return
                }
              } catch {
                // Variante indisponible : l'URL suivante est essayée.
              }
            }
          }))

        if (cancelled) return
        setBgUrls(urls)
        if (urls.length > 0) showBg(urls[0])
      } catch (e) {
        console.warn("Fond admin indisponible :", e)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  /* ── Rotation du fond ── */
  useEffect(() => {
    if (bgUrls.length <= 1) return
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    let idx = 0
    const it = setInterval(() => {
      idx = (idx + 1) % bgUrls.length
      const next = bgUrls[idx]
      const img = new Image()
      img.onload = () => showBg(next)
      img.onerror = () => showBg(next)
      img.src = next
    }, 10_000)
    return () => clearInterval(it)
  }, [bgUrls])

  /* ── Chargement acteurs/rôles ── */
  const reload = async () => {
    setLoading(true)
    try {
      const [a, r] = await Promise.all([
        profileService.listActeurs(),
        profileService.listRoles(),
      ])
      setActeurs(a)
      setRoles(r)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    reload()
  }, [])

  /* ── Auth guard ── */
  const roleStr = user?.role as unknown as string ?? ""
  if (
    !roleStr ||
    !["admin", "admin_sys", "admin-sys", "actor"].includes(roleStr)
  ) {
    return (
      <div className="max-w-lg mx-auto px-6 py-20 text-center">
        <p
          className="text-3xl mb-3"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Accès refusé
        </p>
        <p className="text-sm" style={muted}>
          Droits administrateur requis. Votre rôle : {roleStr || "non connecté"}
        </p>
      </div>
    )
  }

  const can = (...perms: string[]) =>
    !user?.permissions || perms.some(hasPermission)
  const pending = photos.filter((p) => p.status === "pending")

  /* (3) go() : c'est <main> qui défile */
  const go = (k: AdminTab) => {
    setTab(k)
    setMenuOpen(false)
    document.getElementById("main-scroll")?.scrollTo({ top: 0 })
  }

  const navigateTo = (url: string) => {
    try {
      const u = new URL(url, window.location.origin)
      const rawTab = u.searchParams.get("tab")
      const t: AdminTab | null =
        rawTab === "media" || rawTab === "moderation" || rawTab === "vente"
          ? "mediatheque"
          : rawTab as AdminTab | null
      if (t && VALID_TABS.includes(t)) setTab(t)
      const id = u.searchParams.get("id")
      if (id) {
        setTimeout(() => {
          document
            .getElementById(`media-${id}`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" })
        }, 400)
      }
    } catch {
      // URL indisponible : aucun paramètre à restaurer.
    }
  }

  /* ── Navigation (sidebar) ── */
  type NavItem = {
    key: AdminTab
    label: string
    icon: any
    badge?: number
    visible: boolean
  }
  const NAV: { title: string; items: NavItem[] }[] = [
    {
      title: "Pilotage",
      items: [
        {
          key: "overview",
          label: "Vue d'ensemble",
          icon: "dashboard",
          visible: true,
        },
        {
          key: "notifications",
          label: "Notifications",
          icon: "log",
          badge: unreadCount,
          visible: true,
        },
        { key: "reports", label: "Rapports", icon: "chart", visible: true },
      ],
    },
    {
      title: "Vitrine numérique",
      items: [
        {
          key: "mediatheque",
          label: "Médiathèque",
          icon: "image",
          badge: pending.length,
          visible: true,
        },
        { key: "series", label: "Séries", icon: "chart", visible: true },
        { key: "taxons", label: "Taxons", icon: "tag", visible: true },
        {
          key: "tarifs",
          label: "Tarifs & licences",
          icon: "tag",
          visible: can("TARIF_READ", "TARIF_WRITE"),
        },
        { key: "commandes", label: "Commandes", icon: "cart", visible: true },
        // (4) NOUVEAU : Paiements
        {
          key: "paiements",
          label: "Paiements",
          icon: "cart",
          visible: can("PAIEMENT_WRITE"),
        },
      ],
    },
    {
      title: "Accès & sécurité",
      items: [
        {
          key: "users",
          label: "Acteurs / Utilisateurs",
          icon: "users",
          badge: acteurs.length,
          visible: true,
        },
        {
          key: "roles",
          label: "Rôles & permissions",
          icon: "shield",
          badge: roles.length,
          visible: true,
        },
        {
          key: "acteurs-projet",
          label: "Acteurs du projet",
          icon: "globe",
          visible: true,
        }, // ⬅️ NOUVEAU
        {
          key: "audit",
          label: "Journal d'audit",
          icon: "log",
          visible: can("AUDIT_READ"),
        },
      ],
    },
  ]

  const current = NAV.flatMap((g) => g.items).find((i) => i.key === tab)

  /* ── Sidebar ── */
  const sidebar = (
    <nav
      className="flex flex-col h-full"
      aria-label="Navigation administration"
    >
      <div
        className="px-5 py-5 border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <p
          className="text-[10px] uppercase tracking-[0.2em]"
          style={{ ...muted, fontFamily: "var(--font-mono)" }}
        >
          SOLOHOTSE
        </p>
        <p className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
          Administration
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV.map((g) => {
          const items = g.items.filter((i) => i.visible)
          if (items.length === 0) return null
          return (
            <div key={g.title}>
              <p
                className="px-2 mb-2 text-[10px] uppercase tracking-[0.18em]"
                style={{ ...muted, fontFamily: "var(--font-mono)" }}
              >
                {g.title}
              </p>
              <ul className="space-y-0.5">
                {items.map((i) => {
                  const active = tab === i.key
                  return (
                    <li key={i.key}>
                      <button
                        onClick={() => go(i.key)}
                        aria-current={active ? "page" : undefined}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm text-left transition-colors hover:brightness-125"
                        style={{
                          background: active
                            ? "color-mix(in srgb, var(--secondary) 70%, transparent)"
                            : "transparent",
                          color: active
                            ? "var(--foreground)"
                            : "var(--muted-foreground)",
                          borderLeft: `2px solid ${
                            active ? "var(--primary)" : "transparent"
                          }`,
                        }}
                      >
                        <span className="w-5 text-center">
                          <Icon name={i.icon} size={15} />
                        </span>
                        <span className="flex-1 truncate">{i.label}</span>
                        {!!i.badge && (
                          <span
                            className="text-[10px] px-1.5 py-0.5 rounded"
                            style={{
                              background:
                                "color-mix(in srgb, var(--card) 80%, transparent)",
                              border: "1px solid var(--border)",
                              color:
                                i.key === "notifications"
                                  ? "#f87171"
                                  : "var(--primary)",
                              fontFamily: "var(--font-mono)",
                            }}
                          >
                            {i.badge}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>

      <div
        className="px-5 py-4 border-t text-xs"
        style={{ borderColor: "var(--border)", ...muted }}
      >
        <p className="truncate">{user?.name ?? "—"}</p>
        <p style={{ fontFamily: "var(--font-mono)" }}>{roleStr}</p>
      </div>
    </nav>
  )

  /* ═══════════ RENDU PRINCIPAL ═══════════ */
  return (
    <>
      <style>{`
        @keyframes adm-fade { from { opacity: 0 } to { opacity: 1 } }
        .adm-fade { animation: adm-fade 1.8s ease-in-out both; }
        @media (prefers-reduced-motion: reduce) {
          .adm-fade { animation: none; }
        }
      `}</style>

      {/* ═══════════ FOND DYNAMIQUE ═══════════ */}
      <div
        aria-hidden
        className="fixed inset-0 z-0 overflow-hidden"
        style={{ background: "var(--background)" }}
      >
        {bg.prev && <div style={layer(bg.prev)} />}
        {bg.cur && (
          <div key={bg.cur} className="adm-fade" style={layer(bg.cur)} />
        )}

        {!bg.cur && (
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse at center, var(--secondary) 0%, var(--background) 70%)",
            }}
          />
        )}

        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, color-mix(in srgb, var(--background) 45%, transparent) 0%, color-mix(in srgb, var(--background) 35%, transparent) 50%, color-mix(in srgb, var(--background) 50%, transparent) 100%)",
          }}
        />
      </div>

      {/* ═══════════ LAYOUT ADMIN ═══════════ */}
      <div className="relative z-[1] flex min-h-[calc(100vh-4rem)]">
        {/* (6) Sidebar desktop : h-[calc(100dvh-4rem)] au lieu de h-screen */}
        <aside
          className="hidden lg:block w-64 shrink-0 sticky top-0 self-start h-[calc(100dvh-4rem)] border-r"
          style={{
            background: "color-mix(in srgb, var(--card) 60%, transparent)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            borderColor: "color-mix(in srgb, var(--border) 60%, transparent)",
          }}
        >
          {sidebar}
        </aside>

        {/* Sidebar mobile (tiroir) */}
        {menuOpen && (
          <div
            className="fixed inset-0 z-[70] lg:hidden"
            role="dialog"
            aria-modal="true"
          >
            <div
              className="absolute inset-0"
              style={{ background: "rgba(0,0,0,0.6)" }}
              onClick={() => setMenuOpen(false)}
            />
            <aside
              className="absolute left-0 top-0 bottom-0 w-72 border-r"
              style={{
                background: "color-mix(in srgb, var(--card) 60%, transparent)",
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
                borderColor:
                  "color-mix(in srgb, var(--border) 60%, transparent)",
              }}
            >
              {sidebar}
            </aside>
          </div>
        )}

        <div className="flex-1 min-w-0">
          {/* Header */}
          <header
            className="sticky top-0 z-10 flex items-center gap-3 px-5 md:px-8 py-4 border-b backdrop-blur-md"
            style={{
              background:
                "color-mix(in srgb, var(--background) 60%, transparent)",
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              borderColor: "color-mix(in srgb, var(--border) 60%, transparent)",
            }}
          >
            <button
              onClick={() => setMenuOpen(true)}
              className="lg:hidden w-9 h-9 rounded flex items-center justify-center"
              style={ghostBtn}
              aria-label="Ouvrir le menu"
            >
              <Icon name="menu" size={16} />
            </button>
            <div className="flex-1 min-w-0">
              <h1
                className="text-2xl truncate"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                {current?.label ?? "Administration"}
              </h1>
            </div>
            {tab === "notifications" && unreadCount > 0 && (
              <span
                className="text-xs px-2 py-1 rounded"
                style={{
                  background: "#f87171",
                  color: "#0c0c0e",
                  fontFamily: "var(--font-mono)",
                  fontWeight: 600,
                }}
              >
                {unreadCount} non lue(s)
              </span>
            )}
          </header>

          <main className="px-5 md:px-8 py-8 max-w-7xl">
            {/* ═══════════ OVERVIEW ═══════════ */}
            {tab === "overview" && (
              <div className="space-y-8">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      label: "Acteurs",
                      value: acteurs.length,
                      to: "users" as AdminTab,
                    },
                    {
                      label: "Rôles",
                      value: roles.length,
                      to: "roles" as AdminTab,
                    },
                    {
                      label: "Médias en attente",
                      value: pending.length,
                      to: "mediatheque" as AdminTab,
                    },
                    {
                      label: "Notifications",
                      value: unreadCount,
                      to: "notifications" as AdminTab,
                    },
                  ].map((k) => (
                    <button
                      key={k.label}
                      onClick={() => go(k.to)}
                      className="text-left p-4 rounded-lg transition-colors hover:brightness-110"
                      style={cardGlass}
                    >
                      <p
                        className="text-[11px] uppercase tracking-wider"
                        style={{ ...muted, fontFamily: "var(--font-mono)" }}
                      >
                        {k.label}
                      </p>
                      <p
                        className="text-3xl mt-1"
                        style={{
                          fontFamily: "var(--font-mono)",
                          color: "var(--primary)",
                        }}
                      >
                        {k.value}
                      </p>
                    </button>
                  ))}
                </div>
                <div>
                  <p
                    className="text-xs uppercase tracking-wider mb-3"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    Accès rapide
                  </p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {NAV.flatMap((g) => g.items)
                      .filter((i) => i.visible && i.key !== "overview")
                      .map((i) => (
                        <button
                          key={i.key}
                          onClick={() => go(i.key)}
                          className="flex items-center gap-3 p-3 rounded-lg text-left text-sm transition-colors hover:brightness-110"
                          style={cardGlass}
                        >
                          <span className="text-lg">
                            <Icon name={i.icon} size={18} />
                          </span>
                          <span>{i.label}</span>
                          {!!i.badge && (
                            <span
                              className="ml-auto text-[10px] px-1.5 py-0.5 rounded"
                              style={{
                                background:
                                  "color-mix(in srgb, var(--secondary) 70%, transparent)",
                                fontFamily: "var(--font-mono)",
                                color: "var(--primary)",
                              }}
                            >
                              {i.badge}
                            </span>
                          )}
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {/* ═══════════ ONGLETS CONSOLIDÉS ═══════════ */}
            {tab === "mediatheque" && (
              <MediathequeTab onGoTab={(t) => go(t as AdminTab)} />
            )}
            {tab === "users" && (
              <UsersTab
                acteurs={acteurs}
                roles={roles}
                loading={loading}
                onReload={reload}
              />
            )}
            {tab === "acteurs-projet" && <ActeursProjetPage />}
            {tab === "roles" && <RolesTab roles={roles} onReload={reload} />}
            {tab === "tarifs" && <TarifsTab />}
            {tab === "commandes" && <CommandesTab />}
            {tab === "paiements" && <PaiementsTab />}
            {tab === "audit" && <AuditTab />}
            {tab === "notifications" && (
              <NotificationsTab onNavigate={navigateTo} />
            )}
            {tab === "series" && <SeriesTab />}
            {tab === "taxons" && <TaxonsTab />}

            {tab === "reports" && (
              <div className="p-5 rounded-lg" style={cardGlass}>
                <p className="text-sm" style={muted}>
                  Rapports — {acteurs.length} acteurs, {photos.length} photos.
                </p>
              </div>
            )}
          </main>
        </div>
      </div>
    </>
  )
}
