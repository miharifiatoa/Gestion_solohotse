import { useEffect, useMemo, useState } from "react"
import { useApp } from "../../context/AppContext"
import { acteurAccesService, type AccesType } from "../../services/acteurAccesService"
import { profileService, type ActeurApi } from "../../services/profileService"
import { getErrorMessage } from "../../services/api"
import { Avatar, EmptyState, ErrorBanner, Pill, SearchInput, card } from "../adminUi"
import { Icon, muted } from "../mediatheque/ui"

const TITLES: Record<AccesType, string> = {
  PROGRAMME: "Acteurs du programme",
  LOCALISATION: "Acteurs de la zone",
  GROUPEMENT: "Acteurs du groupement",
  NIVEAU: "Acteurs du niveau",
  ACTIVITE: "Acteurs de l'activité",
}

/**
 * Liste les acteurs qui interviennent sur une cible donnée
 * (programme, localisation, groupement, activité ou niveau),
 * via la relation Acteur ↔ ActeurAcces côté backend.
 */
export function ActeursDeLaCibleSection({
  type,
  idCible,
  compact = false,
}: {
  type: AccesType
  idCible: number
  /** Version compacte : 1 ligne par acteur, sans pagination de recherche. */
  compact?: boolean
}) {
  const { user } = useApp()
  const [acteurs, setActeurs] = useState<ActeurApi[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState("")
  const [limit, setLimit] = useState(compact ? 8 : 20)

  const load = async () => {
    setActeurs(null)
    setError(null)
    try {
      const fallback = profileService
        .listActeurs()
        .catch(() => [] as ActeurApi[])
      const [list, pool] = await Promise.all([
        acteurAccesService.acteursDeLaCible(type, idCible),
        fallback,
      ])
      /* Garde l'ordre et les métadonnées (personne/role) de la liste complète. */
      const byId = new Map(pool.map((a) => [a.idActeur, a]))
      setActeurs(list.map((a) => byId.get(a.idActeur) ?? a))
    } catch (e) {
      setError(getErrorMessage(e))
    }
  }

  useEffect(() => {
    void load() /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [type, idCible])

  /* L'admin système n'est pas un intervenant projet : on le masque
     partout où l'on affiche « les acteurs qui interviennent ». */
  const isAdminSys = (a: ActeurApi) => {
    const role = (a.role ?? a.roleActeur) as { code?: string; permissions?: string[] } | null | undefined
    const code = String(role?.code ?? "").toLowerCase()
    return (
      ["admin_sys", "admin-sys", "superadmin", "super_admin"].some((c) =>
        code.includes(c),
      ) || (role?.permissions ?? []).includes("ALL")
    )
  }
  const isSelf = (a: ActeurApi) => user?.id != null && Number(a.idActeur) === Number(user.id)

  const filtered = useMemo(() => {
    const list = (acteurs ?? []).filter(
      (a) => !isAdminSys(a) || isSelf(a),
    )
    if (!q) return list
    const n = q.toLowerCase()
    return list.filter((a) =>
      `${a.nomUtilisateur} ${a.personne?.nomComplet ?? ""} ${a.personne?.email ?? ""}`
        .toLowerCase()
        .includes(n),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acteurs, q, user?.id])

  if (error)
    return (
      <div className="space-y-2">
        <ErrorBanner>{error}</ErrorBanner>
        <button onClick={() => void load()} className="px-2.5 py-1 rounded text-[11px]" style={{ border: "1px solid var(--border)", color: "var(--primary)" }}>
          Réessayer
        </button>
      </div>
    )
  if (acteurs === null)
    return (
      <EmptyState icon="shield">
        <span className="text-xs" style={muted}>Chargement des acteurs…</span>
      </EmptyState>
    )
  if (acteurs.length === 0)
    return (
      <p className="text-xs px-1" style={muted}>
        Aucun acteur n'intervient sur cette cible. Utilisez la matrice d'accès
        pour affecter quelqu'un.
      </p>
    )

  return (
    <div className="space-y-2">
      {!compact && acteurs.length > 6 && (
        <div className="flex items-center gap-2">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Filtrer les acteurs…"
            className="w-56"
          />
          <button
            onClick={() => void load()}
            className="p-1.5 rounded"
            style={muted}
            title="Actualiser"
          >
            <Icon name="refresh" size={13} />
          </button>
        </div>
      )}
      <div className={compact ? "space-y-1" : "space-y-1.5"}>
        {filtered.slice(0, limit).map((a) => {
          const r = a.role ?? a.roleActeur
          return (
            <div
              key={a.idActeur}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left"
              style={card}
            >
              <Avatar name={a.personne?.nomComplet ?? a.nomUtilisateur} />
              <div className="min-w-0 flex-1">
                <p className="text-sm truncate">
                  {a.personne?.nomComplet ?? a.nomUtilisateur}
                </p>
                <p
                  className="text-[10px] truncate"
                  style={{ ...muted, fontFamily: "var(--font-mono)" }}
                >
                  @{a.nomUtilisateur}
                  {r?.designationRole && ` · ${r.designationRole}`}
                </p>
                {r?.description && (
                  <p
                    className="text-[10px] truncate mt-0.5"
                    style={muted}
                    title={r.description}
                  >
                    {r.description}
                  </p>
                )}
              </div>
              {r && (
                <div
                  className="flex-shrink-0 max-w-[38%]"
                  title={`${r.designationRole ?? r.code}${r.description ? ` — ${r.description}` : ""}`}
                >
                  <Pill tone={r.isSystem ? "warning" : "primary"}>
                    <span className="truncate max-w-[140px] inline-block">
                      {r.designationRole ?? r.code}
                    </span>
                  </Pill>
                  <p
                    className="text-[9px] mt-0.5 text-center truncate"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    {r.code}
                  </p>
                </div>
              )}
              {a.actif === false && <Pill tone="warning">inactif</Pill>}
            </div>
          )
        })}
        {filtered.length > limit && (
          <button
            onClick={() => setLimit((l) => l + 20)}
            className="w-full py-2 rounded text-xs"
            style={{ color: "var(--primary)" }}
          >
            Afficher plus ({filtered.length - limit})
          </button>
        )}
      </div>
      {filtered.length > 0 && (
        <p className="text-[10px] px-1" style={muted}>
          <Icon name="users" size={10} /> {filtered.length} acteur(s) sur{" "}
          {TITLES[type].toLowerCase().replace("acteurs ", "")} #{idCible}
        </p>
      )}
    </div>
  )
}
