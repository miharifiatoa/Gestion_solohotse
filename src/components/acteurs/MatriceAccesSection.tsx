import { useMemo, useState } from "react"
import type { ActeurApi } from "../../services/profileService"
import type { AccesType } from "../../services/acteurAccesService"
import { Avatar, EmptyState, Pill, SearchInput, card } from "../adminUi"
import { muted } from "../mediatheque/ui"

export interface Cible {
  id: number
  libelle: string
}
export interface MatriceProps {
  acteurs: ActeurApi[]
  cibles: Cible[]
  type: AccesType
  /** Map idActeur → Set(idCible) — calculé en amont par le parent */
  selections: Record<number, Set<number>>
  onChange: (idActeur: number, idCible: number, checked: boolean) => void
  busy?: boolean
}

export function MatriceAccesSection({
  acteurs,
  cibles,
  type,
  selections,
  onChange,
  busy,
}: MatriceProps) {
  const [q, setQ] = useState("")
  const filteredActeurs = useMemo(
    () =>
      acteurs.filter(
        (a) =>
          !q ||
          `${a.nomUtilisateur} ${a.personne?.nomComplet ?? ""}`
            .toLowerCase()
            .includes(q.toLowerCase()),
      ),
    [acteurs, q],
  )

  if (cibles.length === 0)
    return <EmptyState icon="shield">Aucune cible à affecter.</EmptyState>

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Filtrer les acteurs…"
          className="w-60"
        />
        <Pill tone="primary">{type}</Pill>
        <p className="text-xs" style={muted}>
          {acteurs.length} acteur(s) · {cibles.length} cible(s)
        </p>
      </div>
      <div className="rounded-lg overflow-x-auto" style={card}>
        <table className="w-full text-xs">
          <thead>
            <tr style={{ background: "var(--secondary)" }}>
              <th
                className="text-left px-3 py-2 sticky left-0 z-10"
                style={{ ...muted, background: "var(--secondary)" }}
              >
                Acteur
              </th>
              {cibles.map((c) => (
                <th
                  key={c.id}
                  className="px-2 py-2 text-center"
                  style={muted}
                  title={c.libelle}
                >
                  <span className="inline-block max-w-[100px] truncate">
                    {c.libelle}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredActeurs.map((a) => (
              <tr
                key={a.idActeur}
                style={{ borderTop: "1px solid var(--border)" }}
              >
                <td
                  className="px-3 py-1.5 sticky left-0 z-10"
                  style={{ background: "var(--card)" }}
                >
                  <div className="flex items-center gap-2">
                    <Avatar name={a.personne?.nomComplet ?? a.nomUtilisateur} />
                    <span className="truncate">
                      {a.personne?.nomComplet ?? a.nomUtilisateur}
                    </span>
                  </div>
                </td>
                {cibles.map((c) => (
                  <td key={c.id} className="text-center px-2 py-1.5">
                    <input
                      type="checkbox"
                      checked={selections[a.idActeur]?.has(c.id) ?? false}
                      disabled={busy}
                      onChange={(e) =>
                        onChange(a.idActeur, c.id, e.target.checked)
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
