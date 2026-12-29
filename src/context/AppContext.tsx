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
import api, { getErrorMessage } from "../services/api"
import {
  panierApi,
  commandeApi,
  type PanierDto,
  type PanierLigneDto,
  type CommandeDto,
} from "../services/commerceService"
import {
  notificationService,
  type NotificationDto,
} from "../services/notificationService"
import {
  mediaTaxonService,
  type MediaTaxonDto,
  type MediaTaxonWriteRequest,
} from "../services/mediaTaxonService"
import {
  mediaSerieService,
  type MediaSerieDto,
  type MediaSerieItemDto,
  type MediaSerieWriteRequest,
  type MediaSerieItemWriteRequest,
} from "../services/mediaSerieService"
import {
  mediaClassificationService,
  type MediaClassificationDto,
  type MediaClassificationWriteRequest,
} from "../services/mediaClassificationService"
import { mediaAdmin } from "../services/mediaAdminService"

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

/* ═══════════════════════════ Persistance ═══════════════════════════ */

const LS_USER = "sh_user"
const LS_FAV = "sh_favorites"
const LS_CART = "sh_cart"
const LS_MAG = "sh_magazine_cart"
const LS_QUERIES = "sh_page_queries"

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* quota */
  }
}

const hasToken = () => {
  try {
    return !!localStorage.getItem("token")
  } catch {
    return false
  }
}

const isServerId = (id: string) => /^\d+$/.test(id)

function ligneToItem(l: PanierLigneDto, known?: Photo): CartItem {
  const id = String(l.idMedia)
  const devise = (l.devise ?? "USD").toUpperCase()
  const base: Photo = known ?? {
    id,
    title: l.titre ?? `Media #${id}`,
    photographer: "SOLOHOTSE",
    photographerId: "solohotse",
    price: 0,
    devise,
    category: "Androy",
    keywords: [],
    rating: 0,
    reviewCount: 0,
    sales: 0,
    unsplashId: "",
    description: "",
    status: "approved",
    uploadedAt: new Date().toISOString(),
  }
  const prix = Number(l.prixUnitaire ?? 0)
  return {
    photo: { ...base, title: l.titre ?? base.title, price: prix, devise },
    quantity: l.quantite ?? 1,
    licence: l.licence ?? "WEB",
    idLigne: l.idLigne,
    prixUnitaire: prix,
    devise,
    erreur: l.erreur ?? null,
  }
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

  const [cart, setCart] = useState<CartItem[]>(() =>
    readJSON<CartItem[]>(LS_CART, []).map((i) => {
      const devise = (i.devise ?? i.photo?.devise ?? "USD").toUpperCase()
      return {
        ...i,
        licence: i.licence || "WEB",
        devise,
        photo: { ...i.photo, devise },
      }
    }),
  )
  const [serverTotal, setServerTotal] = useState<{
    total: number
    devise: string | null
  } | null>(null)
  const [cartBusy, setCartBusy] = useState(false)
  const [cartError, setCartError] = useState<string | null>(null)
  const [commandes, setCommandes] = useState<CommandeDto[]>([])

  const [user, setUser] = useState<User | null>(() =>
    readJSON<User | null>(LS_USER, null),
  )

  /* ⬇️ hasPermission AVANT useEffect */
  const hasPermission = useCallback(
    (permission: string) => {
      const perms = user?.permissions
      if (!perms) return false
      return perms.includes("ALL") || perms.includes(permission)
    },
    [user],
  )

  /* ⬇️ Périmètre */
  const [acces, setAcces] = useState<Perimetre | null>(
    () => user?.acces ?? null,
  )

  const refreshAcces = useCallback(async () => {
    if (!user?.id || !hasToken()) {
      setAcces(null)
      return
    }
    try {
      const { data } = await api.get<Perimetre>(
        `/api/acteurs/${user.id}/acces/effectif`,
      )
      setAcces(data)
      setUser((prev) => (prev ? { ...prev, acces: data } : prev))
    } catch (e) {
      console.warn("Accès indisponible :", getErrorMessage(e))
    }
  }, [user?.id])

  useEffect(() => {
    if (!user || !hasToken()) {
      setAcces(null)
      return
    }
    if (user.acces) setAcces(user.acces)
    else refreshAcces()
  }, [user, refreshAcces])

  const canAccessProgramme = useCallback(
    (id: number) => !!acces && (acces.global || acces.programmes.includes(id)),
    [acces],
  )
  const canAccessActivite = useCallback(
    (id: number) => !!acces && (acces.global || acces.activites.includes(id)),
    [acces],
  )
  const canAccessGroupement = useCallback(
    (id: number) => !!acces && (acces.global || acces.groupements.includes(id)),
    [acces],
  )
  const canAccessLocalisation = useCallback(
    (id: number) =>
      !!acces && (acces.global || acces.localisations.includes(id)),
    [acces],
  )

  const [photos, setPhotos] = useState<Photo[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [favorites, setFavorites] = useState<string[]>(() =>
    readJSON<string[]>(LS_FAV, []),
  )
  const [selectedPhotographerId, setSelectedPhotographerId] =
    useState<string | null>(null)

  const [magazineCart, setMagazineCart] = useState<MagazineIssue[]>(() =>
    readJSON<MagazineIssue[]>(LS_MAG, []),
  )
  const [magazineOrders, setMagazineOrders] = useState<MagazineIssue[]>([])

  const [notifications, setNotifications] = useState<NotificationDto[]>([])
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)

  const [categories, setCategories] = useState<MediaTaxonDto[]>([])
  const [natures, setNatures] = useState<MediaTaxonDto[]>([])
  const [taxonsLoading, setTaxonsLoading] = useState(false)

  const [series, setSeries] = useState<MediaSerieDto[]>([])
  const [seriesLoading, setSeriesLoading] = useState(false)

  const cartRef = useRef(cart)
  cartRef.current = cart
  const syncedFor = useRef<string | number | null>(null)

  const createSerieFromMedia = useCallback(
    async (idMedia: number, req?: Partial<MediaSerieWriteRequest>) => {
      const s = await mediaSerieService.createFromMedia(idMedia, req)
      setSeries((prev) => [...prev, s])
      return s
    },
    [],
  )

  useEffect(() => {
    writeJSON(LS_FAV, favorites)
  }, [favorites])
  useEffect(() => {
    writeJSON(LS_CART, cart)
  }, [cart])
  useEffect(() => {
    writeJSON(LS_MAG, magazineCart)
  }, [magazineCart])
  useEffect(() => {
    if (user) {
      writeJSON(LS_USER, user)
      if (localStorage.getItem("token"))
        localStorage.setItem("user", JSON.stringify(user))
    } else {
      localStorage.removeItem(LS_USER)
    }
  }, [user])

  /* ═══════════════════════════ Panier ═══════════════════════════ */

  const applyPanier = useCallback((p: PanierDto) => {
    setCart((prev) => {
      const mapped = (p.lignes ?? []).map((l) =>
        ligneToItem(
          l,
          prev.find((i) => i.photo.id === String(l.idMedia))?.photo,
        ),
      )
      const keep = prev.filter((i) => !i.idLigne && !isServerId(i.photo.id))
      return [...mapped, ...keep]
    })
    setServerTotal({ total: Number(p.total ?? 0), devise: p.devise ?? null })
  }, [])

  const run = useCallback(
    async (fn: () => Promise<void>): Promise<string | null> => {
      setCartBusy(true)
      setCartError(null)
      try {
        await fn()
        return null
      } catch (e) {
        const msg = getErrorMessage(e) || "Opération impossible"
        setCartError(msg)
        return msg
      } finally {
        setCartBusy(false)
      }
    },
    [],
  )

  const refreshCart = useCallback(async () => {
    if (!hasToken()) return
    await run(async () => {
      applyPanier(await panierApi.get())
    })
  }, [run, applyPanier])

  const addToCart = useCallback(
    async (photo: Photo, licence = "WEB"): Promise<string | null> => {
      const devise = photo.devise ?? "USD"
      if (hasToken() && isServerId(photo.id)) {
        return run(async () => {
          applyPanier(await panierApi.ajouter(Number(photo.id), licence))
        })
      }
      setCart((prev) =>
        prev.some((i) => i.photo.id === photo.id)
          ? prev
          : [
              ...prev,
              { photo: { ...photo, devise }, quantity: 1, licence, devise },
            ],
      )
      return null
    },
    [run, applyPanier],
  )

  const buyNow = useCallback(
    async (photo: Photo, licence = "WEB"): Promise<string | null> => {
      if (!cartRef.current.some((i) => i.photo.id === photo.id)) {
        const err = await addToCart(photo, licence)
        if (err) return err
      }
      setPage("checkout" as Page)
      return null
    },
    [addToCart],
  )

  const removeFromCart = useCallback(
    async (id: string) => {
      const item = cartRef.current.find((i) => i.photo.id === id)
      if (item?.idLigne && hasToken()) {
        const idLigne = item.idLigne
        await run(async () => {
          applyPanier(await panierApi.retirer(idLigne))
        })
        return
      }
      setCart((prev) => prev.filter((i) => i.photo.id !== id))
    },
    [applyPanier, run],
  )

  const changeLicence = useCallback(
    async (id: string, licence: string) => {
      const item = cartRef.current.find((i) => i.photo.id === id)
      if (!item || item.licence === licence) return
      if (item.idLigne && hasToken()) {
        const idLigne = item.idLigne
        await run(async () => {
          try {
            await panierApi.retirer(idLigne)
            applyPanier(await panierApi.ajouter(Number(id), licence))
          } catch (e) {
            try {
              applyPanier(await panierApi.get())
            } catch {
              /* ignore */
            }
            throw e
          }
        })
        return
      }
      setCart((prev) =>
        prev.map((i) => (i.photo.id === id ? { ...i, licence } : i)),
      )
    },
    [applyPanier, run],
  )

  const clearCart = useCallback(async () => {
    if (hasToken() && cartRef.current.some((i) => i.idLigne)) {
      let ok = true
      await run(async () => {
        try {
          await panierApi.vider()
        } catch (e) {
          ok = false
          throw e
        }
      })
      if (!ok) return
    }
    setCart([])
    setServerTotal(null)
  }, [run])

  /* ═══════════════════════════ Commandes ═══════════════════════════ */

  const refreshCommandes = useCallback(async () => {
    if (!hasToken()) return
    try {
      setCommandes(await commandeApi.mesCommandes())
    } catch (e) {
      console.warn("Commandes indisponibles :", getErrorMessage(e))
    }
  }, [])

  const passerCommande = useCallback(async (): Promise<CommandeDto> => {
    const c = await commandeApi.passer()
    setCommandes((prev) => [
      c,
      ...prev.filter((x) => x.idCommande !== c.idCommande),
    ])
    try {
      applyPanier(await panierApi.get())
    } catch {
      /* ignore */
    }
    return c
  }, [applyPanier])

  const confirmerPaiement = useCallback(
    async (idCommande: number, reference: string): Promise<CommandeDto> => {
      const c = await commandeApi.confirmerPaiement(idCommande, reference)
      setCommandes((prev) =>
        prev.map((x) => (x.idCommande === c.idCommande ? { ...x, ...c } : x)),
      )
      return c
    },
    [],
  )

  /* ═══════════════════════════ Notifications ═══════════════════════════ */

  const refreshNotifications = useCallback(async (page = 0, size = 20) => {
    if (!hasToken()) {
      setNotifications([])
      setUnreadCount(0)
      return
    }
    setNotificationsLoading(true)
    try {
      const [inbox, count] = await Promise.all([
        notificationService.inbox(page, size),
        notificationService.countNonLues(),
      ])
      setNotifications(inbox.content ?? [])
      setUnreadCount(count)
    } catch (e) {
      console.warn("Notifications indisponibles :", getErrorMessage(e))
    } finally {
      setNotificationsLoading(false)
    }
  }, [])

  const marquerNotificationLue = useCallback(async (id: number) => {
    await notificationService.marquerLue(id)
    setNotifications((prev) =>
      prev.map((n) => (n.idNotification === id ? { ...n, lue: true } : n)),
    )
    setUnreadCount((c) => Math.max(0, c - 1))
  }, [])

  const marquerToutesNotificationsLues = useCallback(async () => {
    await notificationService.marquerToutesLues()
    setNotifications((prev) => prev.map((n) => ({ ...n, lue: true })))
    setUnreadCount(0)
  }, [])

  /* ═══════════════════════════ Taxons ═══════════════════════════ */

  const refreshTaxons = useCallback(async () => {
    setTaxonsLoading(true)
    try {
      const [cats, nats] = await Promise.all([
        mediaTaxonService.list("CATEGORIE"),
        mediaTaxonService.list("NATURE"),
      ])
      setCategories(cats)
      setNatures(nats)
    } catch (e) {
      console.warn("Taxons indisponibles :", getErrorMessage(e))
    } finally {
      setTaxonsLoading(false)
    }
  }, [])

  const createTaxon = useCallback(async (req: MediaTaxonWriteRequest) => {
    const t = await mediaTaxonService.create(req)
    if (t.axe === "CATEGORIE") setCategories((prev) => [...prev, t])
    else setNatures((prev) => [...prev, t])
    return t
  }, [])

  const updateTaxon = useCallback(
    async (id: number, req: MediaTaxonWriteRequest) => {
      const t = await mediaTaxonService.update(id, req)
      if (t.axe === "CATEGORIE")
        setCategories((prev) => prev.map((x) => (x.idTaxon === id ? t : x)))
      else setNatures((prev) => prev.map((x) => (x.idTaxon === id ? t : x)))
      return t
    },
    [],
  )

  const deleteTaxon = useCallback(async (id: number) => {
    await mediaTaxonService.remove(id)
    setCategories((prev) => prev.filter((x) => x.idTaxon !== id))
    setNatures((prev) => prev.filter((x) => x.idTaxon !== id))
  }, [])

  /* ═══════════════════════════ Séries ═══════════════════════════ */

  const refreshSeries = useCallback(async () => {
    setSeriesLoading(true)
    try {
      setSeries(await mediaSerieService.list())
    } catch (e) {
      console.warn("Séries indisponibles :", getErrorMessage(e))
    } finally {
      setSeriesLoading(false)
    }
  }, [])

  const createSerie = useCallback(async (req: MediaSerieWriteRequest) => {
    const s = await mediaSerieService.create(req)
    setSeries((prev) => [...prev, s])
    return s
  }, [])

  const updateSerie = useCallback(
    async (id: number, req: MediaSerieWriteRequest) => {
      const s = await mediaSerieService.update(id, req)
      setSeries((prev) => prev.map((x) => (x.idSerie === id ? s : x)))
      return s
    },
    [],
  )

  const deleteSerie = useCallback(async (id: number) => {
    await mediaSerieService.remove(id)
    setSeries((prev) => prev.filter((x) => x.idSerie !== id))
  }, [])

  const getSerieItems = useCallback(
    async (idSerie: number) => mediaSerieService.items(idSerie),
    [],
  )

  const addSerieItem = useCallback(
    async (idSerie: number, req: MediaSerieItemWriteRequest) => {
      const item = await mediaSerieService.addItem(idSerie, req)
      setSeries((prev) =>
        prev.map((x) =>
          x.idSerie === idSerie ? { ...x, nbItems: (x.nbItems ?? 0) + 1 } : x,
        ),
      )
      return item
    },
    [],
  )

  const removeSerieItem = useCallback(
    async (idSerie: number, idMedia: number) => {
      await mediaSerieService.removeItem(idSerie, idMedia)
      setSeries((prev) =>
        prev.map((x) =>
          x.idSerie === idSerie
            ? { ...x, nbItems: Math.max(0, (x.nbItems ?? 1) - 1) }
            : x,
        ),
      )
    },
    [],
  )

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
      setCart((prev) =>
        prev.some((i) => i.idLigne) ? prev.filter((i) => !i.idLigne) : prev,
      )
      setCommandes((prev) => (prev.length ? [] : prev))
      setServerTotal(null)
      setNotifications([])
      setUnreadCount(0)
      return
    }
    const key = user.id ?? user.email
    if (syncedFor.current === key) return
    syncedFor.current = key
    ;(async () => {
      setCartBusy(true)
      try {
        let last: PanierDto | null = null
        const locals = cartRef.current.filter(
          (i) => !i.idLigne && isServerId(i.photo.id),
        )
        for (const i of locals) {
          try {
            last = await panierApi.ajouter(
              Number(i.photo.id),
              i.licence || "WEB",
            )
          } catch {
            /* ignore */
          }
        }
        applyPanier(last ?? (await panierApi.get()))
      } catch (e) {
        setCartError(getErrorMessage(e) || "Panier indisponible")
      } finally {
        setCartBusy(false)
      }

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

  useEffect(() => {
    if (!user || !hasToken()) return
    const id = setInterval(() => {
      notificationService
        .countNonLues()
        .then(setUnreadCount)
        .catch(() => {})
    }, 60_000)
    return () => clearInterval(id)
  }, [user])

  /* ═══════════════════════════ Dérivés ═══════════════════════════ */

  const hasLocalOnly = cart.some((i) => !i.idLigne)
  const cartTotal =
    serverTotal && !hasLocalOnly
      ? serverTotal.total
      : cart.reduce(
          (s, i) => s + (i.prixUnitaire ?? i.photo.price) * i.quantity,
          0,
        )
  const cartDevise =
    serverTotal?.devise ?? cart.find((i) => i.devise)?.devise ?? "USD"

  const orders = useMemo(
    () =>
      Array.from(
        new Set(
          commandes
            .filter((c) => c.statut === "PAYEE")
            .flatMap((c) => (c.lignes ?? []).map((l) => String(l.idMedia))),
        ),
      ),
    [commandes],
  )

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id],
    )
  }, [])

  const addReview = useCallback(
    (r: Review) => setReviews((prev) => [...prev, r]),
    [],
  )

  const addMagazineToCart = useCallback((issue: MagazineIssue) => {
    setMagazineCart((prev) =>
      prev.some((item) => item.id === issue.id) ? prev : [...prev, issue],
    )
  }, [])
  const removeMagazineFromCart = useCallback((id: string) => {
    setMagazineCart((prev) => prev.filter((item) => item.id !== id))
  }, [])
  const clearMagazineCart = useCallback(() => {
    setMagazineCart([])
  }, [])
  const addMagazineOrder = useCallback((issue: MagazineIssue) => {
    setMagazineOrders((prev) =>
      prev.some((item) => item.id === issue.id) ? prev : [...prev, issue],
    )
  }, [])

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
