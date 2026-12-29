import type { ActeurApi } from "../../services/profileService"
import { Avatar, Pill, card } from "../adminUi"
import { Icon, muted } from "../mediatheque/ui"

export function ActeurCard({
  acteur,
  onOpen,
}: {
  acteur: ActeurApi
  onOpen: () => void
}) {
  const r = acteur.role ?? acteur.roleActeur
  return (
    <button
      onClick={onOpen}
      className="w-full text-left p-4 rounded-lg hover:brightness-110 transition"
      style={card}
    >
      <div className="flex items-center gap-3">
        <Avatar name={acteur.personne?.nomComplet ?? acteur.nomUtilisateur} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium truncate">
            {acteur.personne?.nomComplet ?? acteur.nomUtilisateur}
          </p>
          <p
            className="text-[11px] truncate"
            style={{ ...muted, fontFamily: "var(--font-mono)" }}
          >
            @{acteur.nomUtilisateur}
          </p>
        </div>
        {r && <Pill tone={r.isSystem ? "warning" : "primary"}>{r.code}</Pill>}
      </div>
      <p
        className="text-xs mt-2 inline-flex items-center gap-1"
        style={{ color: "var(--primary)" }}
      >
        Ouvrir la fiche <Icon name="chevR" size={12} />
      </p>
    </button>
  )
}
