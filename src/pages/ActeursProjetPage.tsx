import { useEffect, useMemo, useState } from "react"
import { useApp } from "../context/AppContext"
import {
  profileService,
  type ActeurApi,
  type RoleActeur,
} from "../services/profileService"
import {
  acteurAccesService,
  type AccesEntry,
  type AccesType,
} from "../services/acteurAccesService"
import { getErrorMessage } from "../services/api"
import { endpoints, type Row } from "../services/referenceService"
import { useToast } from "../components/Toast"
import { ActeurCard } from "../components/acteurs/ActeurCard"
import { PerimetreResume } from "../components/acteurs/PerimetreResume"
import {
  MatriceAccesSection,
  type Cible,
} from "../components/acteurs/MatriceAccesSection"
import {
  EmptyState,
  ErrorBanner,
  Pill,
  SearchInput,
  card,
} from "../components/adminUi"
import { Icon, ghostBtn, muted, primaryBtn } from "../components/mediatheque/ui"

type Tab = "liste" | "matrice-programme" | "matrice-localisation" | "matrice-groupement"

export default function ActeursProjetPage() {
  const { user, acces, hasPermission, setPage, setSelectedActeurId } = useApp()
  const { toast } = useToast()

  const [tab, setTab] = useState<Tab>("liste")
  const [acteurs, setActeurs] = useState<ActeurApi[]>([])
  const [roles, setRoles] = useState<RoleActeur[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState("")
  const [roleFilter, setRoleFilter] = useState(0)

  // Matrice
  const [selections, setSelections] = useState<Record<number, Set<number>>>({})
  const [busy, setBusy] = useState(false)
  /* Listes de référence pour les libellés de la matrice */
  const [rowsProgrammes, setRowsProgrammes] = useState<Row[]>([])
  const [rowsLocalisations, setRowsLocalisations] = useState<Row[]>([])
  const [rowsGroupements, setRowsGroupements] = useState<Row[]>([])

  /* Le backend refuse /api/acteurs sans ACTEUR_READ/ALL (403 volontaire) :
     on n'appelle que ce qu'on a le droit d'appeler. Les rôles restent
     chargeables pour le filtre « par rôle » de l'annuaire. */
  const load = async () => {
    setLoading(true)
    setError(null)
    const canReadActeurs = hasPermission("ACTEUR_READ") || hasPermission("ALL")
    try {
      const [a, r] = await Promise.all([
        canReadActeurs
          ? profileService.listActeurs()
          : Promise.resolve([] as ActeurApi[]),
        profileService.listRoles().catch(() => [] as RoleActeur[]),
      ])
      setActeurs(a)
      setRoles(r)
      if (!canReadActeurs) setError(null)
      /* Libellés de la matrice : on charge les listes de référence
         (indépendamment du périmètre, le backend filtre déjà). */
      void Promise.all([
        endpoints.programmes.list().catch(() => [] as Row[]),
        endpoints.localisations.list().catch(() => [] as Row[]),
        endpoints.groupements.list().catch(() => [] as Row[]),
      ]).then(([p, l, g]) => {
        setRowsProgrammes(p)
        setRowsLocalisations(l)
        setRowsGroupements(g)
      })
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void load()
  }, [])

  const filtered = useMemo(
    () =>
      acteurs.filter((a) => {
        const r = a.role ?? a.roleActeur
        if (roleFilter && r?.idRoleActeur !== roleFilter) return false
        if (!q) return true
        return `${a.nomUtilisateur} ${a.personne?.nomComplet ?? ""} ${a.personne?.email ?? ""}`
          .toLowerCase()
          .includes(q.toLowerCase())
      }),
    [acteurs, q, roleFilter],
  )

  /* Chargement matrice quand onglet change */
  useEffect(() => {
    if (tab === "liste") return
    const type: AccesType =
      tab === "matrice-programme"
        ? "PROGRAMME"
        : tab === "matrice-localisation"
          ? "LOCALISATION"
          : "GROUPEMENT"
    ;(async () => {
      try {
        const entries = await Promise.all(
          acteurs.map(async (a) => {
            const list = await acteurAccesService.list(a.idActeur)
            return [
              a.idActeur,
              new Set(
                list.filter((e) => e.typeAcces === type).map((e) => e.idCible),
              ),
            ] as const
          }),
        )
        setSelections(Object.fromEntries(entries))
      } catch (e) {
        toast(getErrorMessage(e), "error")
      }
    })()
  }, [tab, acteurs, toast])

  const cibles: Cible[] = useMemo(() => {
    /* Libellés réels : programmes / localisations / groupements chargés
       depuis leurs endpoints (utilise le store si disponible). */
    const labelFor = (rows: Row[] | undefined, idKey: string, id: number) => {
      const r = rows?.find((x) => Number(x[idKey]) === id)
      const k = r
        ? Object.keys(r).find(
            (x) => /^(nom|libelle|designation)/i.test(x) && typeof r[x] === "string",
          )
        : undefined
      return k && r ? String(r[k]) : `#${id}`
    }
    if (tab === "matrice-programme")
      return rowsProgrammes.map((r) => ({
        id: Number(r.idProgramme),
        libelle: String(r.nomProgramme ?? `#${r.idProgramme}`),
      }))
    if (tab === "matrice-localisation")
      return rowsLocalisations.map((r) => ({
        id: Number(r.idLocalisation),
        libelle: String(r.nomLocalisation ?? `#${r.idLocalisation}`),
      }))
    if (tab === "matrice-groupement")
      return rowsGroupements.map((r) => ({
        id: Number(r.idGroupement),
        libelle: String(r.nomGroupement ?? `#${r.idGroupement}`),
      }))
    return []
  }, [tab, rowsProgrammes, rowsLocalisations, rowsGroupements])

  const toggle = async (
    idActeur: number,
    idCible: number,
    checked: boolean,
  ) => {
    const type: AccesType =
      tab === "matrice-programme"
        ? "PROGRAMME"
        : tab === "matrice-localisation"
          ? "LOCALISATION"
          : "GROUPEMENT"
    setBusy(true)
    try {
      if (checked)
        await acteurAccesService.add(idActeur, { typeAcces: type, idCible })
      else await acteurAccesService.remove(idActeur, type, idCible)
      setSelections((prev) => {
        const next = { ...prev }
        const set = new Set(next[idActeur] ?? [])
        if (checked) set.add(idCible)
        else set.delete(idCible)
        next[idActeur] = set
        return next
      })
    } catch (e) {
      toast(getErrorMessage(e), "error")
    } finally {
      setBusy(false)
    }
  }

  if (!hasPermission("ACTEUR_READ") && !hasPermission("ALL")) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center">
        <p className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
          Accès refusé
        </p>
      </div>
    )
  }

  const TABS: { key: Tab; label: string; icon: any }[] = [
    { key: "liste", label: "Annuaire", icon: "users" },
    { key: "matrice-programme", label: "Matrice programmes", icon: "folder" },
    {
      key: "matrice-localisation",
      label: "Matrice localisations",
      icon: "globe",
    },
    { key: "matrice-groupement", label: "Matrice groupements", icon: "users" },
  ]

  return (
    <div className="max-w-7xl mx-auto px-5 md:px-8 py-6">
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div>
          <h1 className="text-2xl" style={{ fontFamily: "var(--font-serif)" }}>
            Acteurs du projet
          </h1>
          <p className="text-xs" style={muted}>
            {acteurs.length} acteur(s) · {roles.length} rôle(s)
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="px-3 py-2 rounded text-xs inline-flex items-center gap-1.5"
          style={ghostBtn}
        >
          <Icon name="refresh" size={13} /> Actualiser
        </button>
      </div>

      {acces && (
        <div className="mb-4">
          <PerimetreResume perimetre={acces} />
        </div>
      )}
      {error && <ErrorBanner>{error}</ErrorBanner>}

      <div className="flex flex-wrap gap-1 mb-4">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5"
            style={tab === t.key ? primaryBtn : { ...ghostBtn }}
          >
            <Icon name={t.icon} size={13} /> {t.label}
          </button>
        ))}
      </div>

      {tab === "liste" && (
        <>
          <div className="flex flex-wrap gap-2 mb-3">
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder="Nom, e-mail…"
              className="w-72"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(Number(e.target.value))}
              className="px-3 py-2 rounded text-sm"
              style={{
                background: "var(--secondary)",
                border: "1px solid var(--border)",
              }}
            >
              <option value={0}>Tous les rôles</option>
              {roles.map((r) => (
                <option key={r.idRoleActeur} value={r.idRoleActeur}>
                  {r.designationRole}
                </option>
              ))}
            </select>
          </div>
          {loading ? (
            <EmptyState icon="users">Chargement…</EmptyState>
          ) : filtered.length === 0 ? (
            <EmptyState icon="users">Aucun acteur.</EmptyState>
          ) : (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filtered.map((a) => (
                <ActeurCard
                  key={a.idActeur}
                  acteur={a}
                  onOpen={() => {
                    setSelectedActeurId(a.idActeur)
                    setPage("acteurDetail")
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}

      {tab !== "liste" && (
        <MatriceAccesSection
          acteurs={acteurs}
          cibles={cibles}
          type={
            tab === "matrice-programme"
              ? "PROGRAMME"
              : tab === "matrice-localisation"
                ? "LOCALISATION"
                : "GROUPEMENT"
          }
          selections={selections}
          onChange={toggle}
          busy={busy}
        />
      )}
    </div>
  )
}
