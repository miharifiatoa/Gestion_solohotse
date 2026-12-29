import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { rowId } from "../config/resources"
import { ENTITY_KEYS, ID_KEY, type EntityKey } from "../config/entities"
import { endpoints, type Row } from "../services/referenceService"
import { getErrorMessage } from "../services/api"
import { buildRelations, type Data, type Relations } from "../utils/relations"

export interface NavItem {
  type: EntityKey
  id: number
  tab?: string
}

interface Store {
  data: Data
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  find: (type: EntityKey, id: number | null | undefined) => Row | undefined
  rel: Relations
  stack: NavItem[]
  openRoot: (type: EntityKey, id: number, tab?: string) => void
  open: (type: EntityKey, id: number, tab?: string) => void
  goTo: (index: number) => void
  close: () => void
}

const LOADERS: Record<EntityKey, () => Promise<Row[]>> = {
  programmes: endpoints.programmes.list,
  activites: endpoints.activites.list,
  attributs: endpoints.attributs.list,
  valeurs: endpoints.valeurs.list,
  groupements: endpoints.groupements.list,
  beneficiaires: endpoints.beneficiaires.list,
  personnes: endpoints.personnes.list,
  localisations: endpoints.localisations.list,
  niveaux: endpoints.niveaux.list,
}

const EMPTY = Object.fromEntries(
  ENTITY_KEYS.map((k) => [k, [] as Row[]]),
) as Data

const Ctx = createContext<Store | null>(null)

export function useEntityStore(): Store {
  const s = useContext(Ctx)
  if (!s)
    throw new Error(
      "useEntityStore doit être utilisé dans <EntityStoreProvider>",
    )
  return s
}

export function EntityStoreProvider({
  enabled,
  scope,
  children,
}: {
  enabled: boolean
  scope?: (d: Data) => Data
  children: ReactNode
}) {
  const [raw, setRaw] = useState<Data>(EMPTY)
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)
  const [stack, setStack] = useState<NavItem[]>([])

  const reload = useCallback(async () => {
    if (!enabled) return
    const errors: string[] = []
    const entries = await Promise.all(
      ENTITY_KEYS.map(async (k) => {
        try {
          return [k, await LOADERS[k]()] as const
        } catch (e) {
          errors.push(`${k} : ${getErrorMessage(e)}`)
          return [k, [] as Row[]] as const
        }
      }),
    )
    setRaw(Object.fromEntries(entries) as Data)
    setError(errors.length ? `Chargement partiel — ${errors[0]}` : null)
    setLoading(false)
  }, [enabled])

  useEffect(() => {
    reload()
  }, [reload])

  const data = useMemo(() => (scope ? scope(raw) : raw), [raw, scope])

  const maps = useMemo(
    () =>
      Object.fromEntries(
        ENTITY_KEYS.map((k) => [
          k,
          new Map(data[k].map((r) => [rowId(r, ID_KEY[k]), r])),
        ]),
      ) as Record<EntityKey, Map<number, Row>>,
    [data],
  )

  const find = useCallback(
    (type: EntityKey, id: number | null | undefined) =>
      id == null || Number.isNaN(id) ? undefined : maps[type].get(Number(id)),
    [maps],
  )

  const rel = useMemo(() => buildRelations(data, find), [data, find])

  const open = useCallback((type: EntityKey, id: number, tab?: string) => {
    if (Number.isNaN(id)) return
    setStack((s) => {
      const top = s[s.length - 1]
      return top && top.type === type && top.id === id
        ? s
        : [...s, { type, id, tab }]
    })
  }, [])

  const openRoot = useCallback((type: EntityKey, id: number, tab?: string) => {
    if (!Number.isNaN(id)) setStack([{ type, id, tab }])
  }, [])

  const goTo = useCallback(
    (index: number) => setStack((s) => s.slice(0, index + 1)),
    [],
  )
  const close = useCallback(() => setStack([]), [])

  const value = useMemo(
    () => ({
      data,
      loading,
      error,
      reload,
      find,
      rel,
      stack,
      openRoot,
      open,
      goTo,
      close,
    }),
    [
      data,
      loading,
      error,
      reload,
      find,
      rel,
      stack,
      openRoot,
      open,
      goTo,
      close,
    ],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
