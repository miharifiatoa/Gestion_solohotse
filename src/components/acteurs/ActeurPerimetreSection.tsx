import { useEffect, useState } from "react"
import {
  acteurAccesService,
  type AccesEntry,
  type AccesType,
} from "../../services/acteurAccesService"
import { getErrorMessage } from "../../services/api"
import { useToast } from "../Toast"
import { Icon, ghostBtn, muted } from "../mediatheque/ui"
import { EmptyState, ErrorBanner, Pill, card } from "../adminUi"

const LABELS: Record<AccesType, string> = {
  PROGRAMME: "Programme",
  LOCALISATION: "Localisation",
  GROUPEMENT: "Groupement",
  NIVEAU: "Niveau",
  ACTIVITE: "Activité",
}

export function ActeurPerimetreSection({
  idActeur,
  editable = false,
}: {
  idActeur: number
  editable?: boolean
}) {
  const { toast } = useToast()
  const [list, setList] = useState<AccesEntry[]>([])
  const [roleList, setRoleList] = useState<AccesEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [a, r] = await Promise.all([
        acteurAccesService.list(idActeur),
        acteurAccesService.roleAcces(idActeur),
      ])
      setList(a)
      setRoleList(r)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load() /* eslint-disable-next-line */
  }, [idActeur])

  const remove = async (e: AccesEntry) => {
    if (!e.idAcces) return
    try {
      await acteurAccesService.remove(idActeur, e.typeAcces, e.idCible)
      toast("Accès retiré", "success")
      void load()
    } catch (err) {
      toast(getErrorMessage(err), "error")
    }
  }

  const groups = Object.entries(
    [...roleList, ...list].reduce<Record<string, AccesEntry[]>>((acc, e) => {
      ;(acc[e.typeAcces] ??= []).push(e)
      return acc
    }, {}),
  )

  if (loading) return <EmptyState icon="shield">Chargement…</EmptyState>

  return (
    <div className="space-y-3">
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {groups.length === 0 ? (
        <EmptyState icon="shield">Aucun périmètre défini.</EmptyState>
      ) : (
        groups.map(([type, entries]) => (
          <div key={type} className="rounded-lg p-3" style={card}>
            <p className="text-xs uppercase tracking-wider mb-2" style={muted}>
              <Icon name="globe" size={12} /> {LABELS[(type as AccesType)]} (
              {entries.length})
            </p>
            <ul className="space-y-1">
              {entries.map((e, i) => (
                <li
                  key={`${e.typeAcces}-${e.idCible}-${i}`}
                  className="flex items-center gap-2 text-sm"
                >
                  <Pill tone={e.source === "ROLE" ? "muted" : "primary"}>
                    {e.source === "ROLE" ? "rôle" : "acteur"}
                  </Pill>
                  <span className="flex-1 truncate">
                    {e.libelle ?? `#${e.idCible}`}
                  </span>
                  {e.inclureEnfants && <Pill>+ enfants</Pill>}
                  {editable && e.source === "ACTEUR" && (
                    <button
                      onClick={() => remove(e)}
                      className="p-1 rounded text-xs"
                      style={ghostBtn}
                    >
                      <Icon name="trash" size={12} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </div>
  )
}
