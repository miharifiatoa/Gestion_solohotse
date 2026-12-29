import type { Page } from "../App"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { CommandeDto } from "../services/commerceService"
import type { NotificationDto } from "../services/notificationService"
import type {
  MediaTaxonDto,
  MediaTaxonWriteRequest,
} from "../services/mediaTaxonService"
import type {
  MediaSerieDto,
  MediaSerieItemDto,
  MediaSerieWriteRequest,
  MediaSerieItemWriteRequest,
} from "../services/mediaSerieService"
import {
  mediaClassificationService,
  type MediaClassificationDto,
  type MediaClassificationWriteRequest,
} from "../services/mediaClassificationService"
import { mediaAdmin } from "../services/mediaAdminService"
import { hasToken } from "../utils/token"
import {
  LS_FAV,
  LS_QUERIES,
  readJSON,
  writeJSON,
} from "./appStateStorage"
import { useAuthState } from "./useAuthState"
import { useCommandesState } from "./useCommandesState"
import { useMagazineState } from "./useMagazineState"
import { usePanierState } from "./usePanierState"
import { useNotificationsState } from "./useNotificationsState"
import {
  useSeriesState,
  useTaxonsState,
} from "./useTaxonsSeriesState"

/* ═══════════════════════════ Types ═══════════════════════════ */

export interface Photo {
  id: string
  title: string
  photographer: string
  photographerId: string
  price: number
  devise?: string
  category: string
  keywords: string[]
  rating: number
  reviewCount: number
  sales: number
  unsplashId: string
  description: string
  status: "approved" | "pending" | "rejected"
  uploadedAt: string
}

export interface CartItem {
  photo: Photo
  quantity: number
  licence: string
  idLigne?: number
  prixUnitaire?: number
  devise?: string
  erreur?: string | null
}

export interface Review {
  photoId: string
  user: string
  rating: number
  comment: string
  date: string
}

export interface Perimetre {
  global: boolean
  programmes: number[]
  localisations: number[]
  groupements: number[]
  niveaux: number[]
  activites: number[]
}

export interface User {
  id?: number
  name: string
  email: string
  role: string
  roleCode?: string
  avatar: string
  isFirstLogin?: boolean
  permissions?: string[]
  acces?: Perimetre
}

export interface MagazineIssue {
  id: string
  title: string
  issue: string
  date: string
  summary: string
  contents: string[]
  price: number
  image: string
}

interface AppContextType {
  page: Page
  setPage: (p: Page) => void
  selectedPhoto: Photo | null
  setSelectedPhoto: (p: Photo | null) => void

  pageQuery: string
  setPageQuery: (q: string) => void

  cart: CartItem[]
  addToCart: (photo: Photo, licence?: string) => Promise<string | null>
  buyNow: (photo: Photo, licence?: string) => Promise<string | null>
  openAuth: () => void
  removeFromCart: (id: string) => Promise<void>
  clearCart: () => Promise<void>
  changeLicence: (id: string, licence: string) => Promise<void>
  refreshCart: () => Promise<void>
  cartTotal: number
  cartDevise: string
  cartBusy: boolean
  cartError: string | null

  commandes: CommandeDto[]
  refreshCommandes: () => Promise<void>
  passerCommande: () => Promise<CommandeDto>
  confirmerPaiement: (
    idCommande: number,
    reference: string,
  ) => Promise<CommandeDto>

  user: User | null
  setUser: (u: User | null) => void
  hasPermission: (permission: string) => boolean

  notifications: NotificationDto[]
  notificationsLoading: boolean
  unreadCount: number
  refreshNotifications: (page?: number, size?: number) => Promise<void>
  marquerNotificationLue: (id: number) => Promise<void>
  marquerToutesNotificationsLues: () => Promise<void>

  categories: MediaTaxonDto[]
  natures: MediaTaxonDto[]
  taxonsLoading: boolean
  refreshTaxons: () => Promise<void>
  createTaxon: (req: MediaTaxonWriteRequest) => Promise<MediaTaxonDto>
  updateTaxon: (
    id: number,
    req: MediaTaxonWriteRequest,
  ) => Promise<MediaTaxonDto>
  deleteTaxon: (id: number) => Promise<void>

  series: MediaSerieDto[]
  seriesLoading: boolean
  refreshSeries: () => Promise<void>
  createSerie: (req: MediaSerieWriteRequest) => Promise<MediaSerieDto>
  updateSerie: (
    id: number,
    req: MediaSerieWriteRequest,
  ) => Promise<MediaSerieDto>
  deleteSerie: (id: number) => Promise<void>
  getSerieItems: (idSerie: number) => Promise<MediaSerieItemDto[]>
  addSerieItem: (
    idSerie: number,
    req: MediaSerieItemWriteRequest,
  ) => Promise<MediaSerieItemDto>
  removeSerieItem: (idSerie: number, idMedia: number) => Promise<void>

  getClassification: (idMedia: number) => Promise<MediaClassificationDto | null>
  getClassificationsMany: (
    ids: number[],
  ) => Promise<Record<string, MediaClassificationDto>>
  upsertClassification: (
    idMedia: number,
    req: MediaClassificationWriteRequest,
  ) => Promise<MediaClassificationDto>
  deleteClassification: (idMedia: number) => Promise<void>

  validerMedia: (idMedia: number, commentaire?: string) => Promise<void>
  rejeterMedia: (idMedia: number, motif?: string) => Promise<void>

  photos: Photo[]
  setPhotos: (photos: Photo[]) => void
  reviews: Review[]
  addReview: (r: Review) => void
  orders: string[]
  favorites: string[]
  toggleFavorite: (id: string) => void
  selectedPhotographerId: string | null
  setSelectedPhotographerId: (id: string | null) => void
  magazineCart: MagazineIssue[]
  addMagazineToCart: (issue: MagazineIssue) => void
  removeMagazineFromCart: (id: string) => void
  clearMagazineCart: () => void
  magazineOrders: MagazineIssue[]
  addMagazineOrder: (issue: MagazineIssue) => void
  createSerieFromMedia: (
    idMedia: number,
    req?: Partial<MediaSerieWriteRequest>,
  ) => Promise<MediaSerieDto>

  acces: Perimetre | null
  refreshAcces: () => Promise<void>
  canAccessProgramme: (id: number) => boolean
  canAccessActivite: (id: number) => boolean
  canAccessGroupement: (id: number) => boolean
  canAccessLocalisation: (id: number) => boolean

  selectedActeurId: number | null
  setSelectedActeurId: (id: number | null) => void
  openClientAuth: () => void
  openEquipeAuth: () => void
}

/* ═══════════════════════════ Contexte ═══════════════════════════ */

export const AppContext = createContext<AppContextType>({} as AppContextType)

export interface AuthHandlers {
  openClientAuth: () => void
  openEquipeAuth: () => void
}

const noopAuthHandler = () => {}

const DEFAULT_AUTH_HANDLERS: AuthHandlers = {
  openClientAuth: noopAuthHandler,
  openEquipeAuth: noopAuthHandler,
}

export function useAppState(
  authHandlers: AuthHandlers = DEFAULT_AUTH_HANDLERS,
): AppContextType {
  // Protection contre les appels sans argument ou un objet incomplet.
  // Les handlers passés par App sont des closures recréées à chaque rendu :
  // on les lit via une ref pour exposer des callbacks stables (la valeur du
  // contexte est mémoïsée plus bas), toujours avec le dernier handler reçu.
  const authHandlersRef = useRef(authHandlers)
  authHandlersRef.current = authHandlers
  const openClientAuth = useCallback(() => {
    const handlers = authHandlersRef.current
    ;(handlers?.openClientAuth ?? noopAuthHandler)()
  }, [])
  const openEquipeAuth = useCallback(() => {
    const handlers = authHandlersRef.current
    ;(handlers?.openEquipeAuth ?? noopAuthHandler)()
  }, [])
  const [page, setPage] = useState<Page>("home")
  const [selectedPhoto, setSelectedPhoto] = useState<Photo | null>(null)
  const [selectedActeurId, setSelectedActeurId] = useState<number | null>(null)

  const [queries, setQueries] = useState<Record<string, string>>(() =>
    readJSON<Record<string, string>>(LS_QUERIES, {}),
  )
  const pageQuery = queries[String(page)] ?? ""
  const setPageQuery = useCallback(
    (q: string) =>
      setQueries((prev) =>
        prev[String(page)] === q ? prev : { ...prev, [String(page)]: q },
      ),
    [page],
  )
  useEffect(() => {
    writeJSON(LS_QUERIES, queries)
  }, [queries])

  const {
    cart,
    addToCart,
    buyNow,
    removeFromCart,
    clearCart,
    changeLicence,
    refreshCart,
    cartTotal,
    cartDevise,
    cartBusy,
    cartError,
    applyPanier,
    clearServerLines,
    syncLocalToServer,
  } = usePanierState(setPage)

  const {
    user,
    setUser,
    hasPermission,
    acces,
    refreshAcces,
    canAccessProgramme,
    canAccessActivite,
    canAccessGroupement,
    canAccessLocalisation,
  } = useAuthState()

  const [photos, setPhotos] = useState<Photo[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [favorites, setFavorites] = useState<string[]>(() =>
    readJSON<string[]>(LS_FAV, []),
  )
  const [selectedPhotographerId, setSelectedPhotographerId] =
    useState<string | null>(null)

  const {
    magazineCart,
    magazineOrders,
    addMagazineToCart,
    removeMagazineFromCart,
    clearMagazineCart,
    addMagazineOrder,
  } = useMagazineState()

  const {
    notifications,
    notificationsLoading,
    unreadCount,
    refreshNotifications,
    marquerNotificationLue,
    marquerToutesNotificationsLues,
    resetNotifications,
  } = useNotificationsState(user)

  const {
    categories,
    natures,
    taxonsLoading,
    refreshTaxons,
    createTaxon,
    updateTaxon,
    deleteTaxon,
  } = useTaxonsState()
  const {
    series,
    seriesLoading,
    refreshSeries,
    createSerie,
    updateSerie,
    deleteSerie,
    getSerieItems,
    addSerieItem,
    removeSerieItem,
    createSerieFromMedia,
  } = useSeriesState()

  const syncedFor = useRef<string | number | null>(null)

  useEffect(() => {
    writeJSON(LS_FAV, favorites)
  }, [favorites])
  const {
    commandes,
    refreshCommandes,
    passerCommande,
    confirmerPaiement,
    orders,
    resetCommandes,
  } = useCommandesState(applyPanier)

  /* ═══════════════════════════ Classification ═══════════════════════════ */

  const getClassification = useCallback(
    async (idMedia: number) => mediaClassificationService.get(idMedia),
    [],
  )

  const getClassificationsMany = useCallback(
    async (ids: number[]) =>
      ids.length ? mediaClassificationService.getMany(ids) : {},
    [],
  )

  const upsertClassification = useCallback(
    async (idMedia: number, req: MediaClassificationWriteRequest) =>
      mediaClassificationService.upsert(idMedia, req),
    [],
  )

  const deleteClassification = useCallback(async (idMedia: number) => {
    await mediaClassificationService.remove(idMedia)
  }, [])

  /* ═══════════════════════════ Validation média ═══════════════════════════ */

  const validerMedia = useCallback(
    async (idMedia: number, commentaire?: string) => {
      await mediaAdmin.valider(idMedia, commentaire)
      refreshNotifications().catch(() => {})
    },
    [refreshNotifications],
  )

  const rejeterMedia = useCallback(
    async (idMedia: number, motif?: string) => {
      await mediaAdmin.rejeter(idMedia, motif)
      refreshNotifications().catch(() => {})
    },
    [refreshNotifications],
  )

  /* ═══════════════════════════ Effet utilisateur ═══════════════════════════ */

  useEffect(() => {
    if (!user || !hasToken()) {
      syncedFor.current = null
      clearServerLines()
      resetCommandes()
      resetNotifications()
      return
    }
    const key = user.id ?? user.email
    if (syncedFor.current === key) return
    syncedFor.current = key
    ;(async () => {
      await syncLocalToServer()

      refreshCommandes().catch(() => {})
      if (hasPermission("NOTIFICATION_READ"))
        refreshNotifications().catch(() => {})
      if (hasPermission("MEDIA_READ")) {
        refreshTaxons().catch(() => {})
        refreshSeries().catch(() => {})
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, hasPermission])

  /* ═══════════════════════════ Dérivés ═══════════════════════════ */

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id],
    )
  }, [])

  const addReview = useCallback(
    (r: Review) => setReviews((prev) => [...prev, r]),
    [],
  )

  /* ═══════════════════════════ Retour ═══════════════════════════ */

  // Valeur mémoïsée : sans changement des dépendances, les consommateurs du
  // contexte ne sont pas re-rendus (ex. ouverture d'une modale d'auth dans
  // App). La liste exhaustive est vérifiée par react-hooks/exhaustive-deps.
  return useMemo<AppContextType>(
    () => ({
      page,
      setPage,
      selectedPhoto,
      setSelectedPhoto,
      pageQuery,
      setPageQuery,

      cart,
      addToCart,
      buyNow,
      removeFromCart,
      clearCart,
      changeLicence,
      refreshCart,
      cartTotal,
      cartDevise,
      cartBusy,
      cartError,

      commandes,
      refreshCommandes,
      passerCommande,
      confirmerPaiement,

      user,
      setUser,
      hasPermission,

      notifications,
      notificationsLoading,
      unreadCount,
      refreshNotifications,
      marquerNotificationLue,
      marquerToutesNotificationsLues,

      categories,
      natures,
      taxonsLoading,
      refreshTaxons,
      createTaxon,
      updateTaxon,
      deleteTaxon,

      series,
      seriesLoading,
      refreshSeries,
      createSerie,
      updateSerie,
      deleteSerie,
      getSerieItems,
      addSerieItem,
      removeSerieItem,

      getClassification,
      getClassificationsMany,
      upsertClassification,
      deleteClassification,

      acces,
      refreshAcces,
      canAccessProgramme,
      canAccessActivite,
      canAccessGroupement,
      canAccessLocalisation,

      validerMedia,
      rejeterMedia,

      photos,
      setPhotos,
      reviews,
      addReview,
      orders,
      favorites,
      toggleFavorite,
      selectedPhotographerId,
      setSelectedPhotographerId,
      magazineCart,
      addMagazineToCart,
      removeMagazineFromCart,
      clearMagazineCart,
      magazineOrders,
      addMagazineOrder,
      createSerieFromMedia,

      selectedActeurId,
      setSelectedActeurId,

      // Point d'entrée unique pour les deux parcours d'authentification.
      openAuth: openClientAuth,
      openClientAuth,
      openEquipeAuth,
    }),
    [
      page,
      selectedPhoto,
      selectedActeurId,
      pageQuery,
      setPageQuery,
      cart,
      addToCart,
      buyNow,
      removeFromCart,
      clearCart,
      changeLicence,
      refreshCart,
      cartTotal,
      cartDevise,
      cartBusy,
      cartError,
      commandes,
      refreshCommandes,
      passerCommande,
      confirmerPaiement,
      user,
      setUser,
      hasPermission,
      notifications,
      notificationsLoading,
      unreadCount,
      refreshNotifications,
      marquerNotificationLue,
      marquerToutesNotificationsLues,
      categories,
      natures,
      taxonsLoading,
      refreshTaxons,
      createTaxon,
      updateTaxon,
      deleteTaxon,
      series,
      seriesLoading,
      refreshSeries,
      createSerie,
      updateSerie,
      deleteSerie,
      getSerieItems,
      addSerieItem,
      removeSerieItem,
      getClassification,
      getClassificationsMany,
      upsertClassification,
      deleteClassification,
      acces,
      refreshAcces,
      canAccessProgramme,
      canAccessActivite,
      canAccessGroupement,
      canAccessLocalisation,
      validerMedia,
      rejeterMedia,
      photos,
      reviews,
      addReview,
      orders,
      favorites,
      toggleFavorite,
      selectedPhotographerId,
      magazineCart,
      addMagazineToCart,
      removeMagazineFromCart,
      clearMagazineCart,
      magazineOrders,
      addMagazineOrder,
      createSerieFromMedia,
      // Point d'entrée unique pour les deux parcours d'authentification.
      openClientAuth,
      openEquipeAuth,
    ],
  )
}

export function useApp() {
  return useContext(AppContext)
}
