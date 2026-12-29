import { Suspense, lazy, useEffect, useRef, useState } from "react"
import Navbar from "./components/Navbar"
import Footer from "./components/Footer"
import VisitorLandingPage from "./pages/VisitorLandingPage"

// Pages lourdes ou secondaires : chargées à la demande (code-splitting).
// La landing (page par défaut) et la chrome (navbar/footer/modales) restent dans le bundle initial.
const CatalogPage = lazy(() => import("./pages/CatalogPage"))
const PhotoDetailPage = lazy(() => import("./pages/PhotoDetailPage"))
const CartPage = lazy(() => import("./pages/CartPage"))
const CheckoutPage = lazy(() => import("./pages/CheckoutPage"))
const ProfilePage = lazy(() => import("./pages/ProfilePage"))
const AdminPage = lazy(() => import("./pages/AdminPage"))
const UploadPage = lazy(() => import("./pages/UploadPage"))
const ActivitiesPage = lazy(() => import("./pages/ActivitiesPage"))
const MagazinePage = lazy(() => import("./pages/MagazinePage"))
const ActeursProjetPage = lazy(() => import("./pages/ActeursProjetPage"))
const ActeurDetailPage = lazy(() => import("./pages/ActeurDetailPage"))
const MonEspacePage = lazy(() => import("./pages/MonEspacePage"))
import ClientAuthModal from "./components/ClientAuthModal"
import ErrorBoundary from "./components/ErrorBoundary"
import EquipeAuthModal from "./components/EquipeAuthModal"
import { AppContext, useAppState } from "./context/AppContext"
import { BackgroundProvider } from "./context/BackgroundContext"
import { ToastProvider } from "./components/Toast"

export type Page = "home" | "catalog" | "detail" | "magazine" | "activities" | "upload" | "profile" | "admin" | "cart" | "checkout" | "favorites" | "acteurs" | "acteurDetail" | "monEspace"

function PageFallback() {
  return (
    <div
      className="flex items-center justify-center py-24 text-sm"
      style={{ color: "var(--muted-foreground)" }}
      aria-busy="true"
    >
      Chargement…
    </div>
  )
}

function normalizedRole(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\\s-]+/g, "_")
}

export default function App() {
  const [showClientAuth, setShowClientAuth] = useState(false)
  const [showEquipeAuth, setShowEquipeAuth] = useState(false)

  const appState = useAppState({
    openClientAuth: () => {
      setShowEquipeAuth(false)
      setShowClientAuth(true)
    },
    openEquipeAuth: () => {
      setShowClientAuth(false)
      setShowEquipeAuth(true)
    },
  })

  const { page, setPage, selectedActeurId } = appState
  const mainRef = useRef<HTMLElement>(null)
  const prevPage = useRef<Page>(page)

  // Ramener le contenu en haut à chaque navigation.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: "auto" })
  }, [page])

  // Retour depuis le fournisseur de paiement.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("commande")) {
      setPage("checkout")
    }
    // setPage est stable dans useAppState.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Nettoyer le paramètre de retour de paiement lorsqu'on quitte le checkout.
  useEffect(() => {
    if (prevPage.current === "checkout" && page !== "checkout") {
      try {
        const url = new URL(window.location.href)
        if (url.searchParams.has("commande")) {
          url.searchParams.delete("commande")
          window.history.replaceState(window.history.state, "", url.toString())
        }
      } catch {
        // URL indisponible : aucune action nécessaire.
      }
    }
    prevPage.current = page
  }, [page])

  /** Navigation post-authentification, selon le rôle et les permissions. */
  const redirectAfterAuthentication = () => {
    const role = normalizedRole(appState.user?.roleCode || appState.user?.role)
    const permissions = new Set(
      (appState.user?.permissions ?? []).map((permission) =>
        String(permission).toUpperCase(),
      ),
    )

    const isSystemAdmin =
      permissions.has("ALL") ||
      ["admin_sys", "superadmin", "super_admin"].some((candidate) =>
        role.includes(candidate),
      )

    const projectRoles = [
      "chef_mission",
      "coordinateur_projet",
      "agent_terrain",
      "responsable_technique",
      "responsable_financier",
      "superviseur_se",
    ]
    const isProjectMember = projectRoles.some((candidate) =>
      role.includes(candidate),
    )

    if (isSystemAdmin) setPage("activities")
    else if (isProjectMember) setPage("monEspace")
    // Un client ou un autre profil reste sur la page depuis laquelle il s'est connecté.
  }

  const closeClientAuth = () => setShowClientAuth(false)
  const closeEquipeAuth = () => setShowEquipeAuth(false)

  const completeEquipeAuth = () => {
    setShowEquipeAuth(false)
    redirectAfterAuthentication()
  }

  const completeClientAuth = () => {
    setShowClientAuth(false)
    redirectAfterAuthentication()
  }

  return (
    <ToastProvider>
      <BackgroundProvider>
      <AppContext.Provider value={appState}>
        <div
          className="h-dvh flex flex-col overflow-hidden"
          style={{
            background: "var(--background)",
            color: "var(--foreground)",
          }}
        >
          <div className="flex-none">
            <Navbar onAuthOpen={appState.openEquipeAuth} />
          </div>

          <main
            id="main-scroll"
            ref={mainRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain"
          >
            {/* key={page} : naviguer ailleurs réinitialise le boundary. */}
            <ErrorBoundary key={page}>
            <Suspense fallback={<PageFallback />}>
              {page === "home" && (
                <VisitorLandingPage onAuthOpen={appState.openEquipeAuth} />
              )}
              {page === "catalog" && <CatalogPage />}
              {page === "detail" && <PhotoDetailPage />}
              {page === "cart" && <CartPage />}
              {page === "checkout" && <CheckoutPage />}
              {page === "profile" && <ProfilePage />}
              {page === "admin" && <AdminPage />}
              {page === "upload" && <UploadPage />}
              {page === "activities" && <ActivitiesPage />}
              {page === "magazine" && <MagazinePage />}
              {page === "acteurs" && <ActeursProjetPage />}
              {page === "acteurDetail" && selectedActeurId != null && (
                <ActeurDetailPage idActeur={selectedActeurId} />
              )}
              {page === "monEspace" && <MonEspacePage />}
            </Suspense>
            </ErrorBoundary>
          </main>

          <Footer />

          {showClientAuth && (
            <ClientAuthModal
              onClose={closeClientAuth}
              onDone={completeClientAuth}
            />
          )}

          {showEquipeAuth && (
            <EquipeAuthModal
              onClose={closeEquipeAuth}
              onDone={completeEquipeAuth}
            />
          )}
        </div>
      </AppContext.Provider>
      </BackgroundProvider>
    </ToastProvider>
  )
}
