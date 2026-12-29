import type { Perimetre } from "../../context/AppContext"
import { Icon, muted } from "../mediatheque/ui"
import { card, Pill } from "../adminUi"

export function PerimetreResume({
  perimetre,
}: {
  perimetre: Perimetre | null
}) {
  if (!perimetre) return null
  if (perimetre.global) {
    return (
      <div className="p-3 rounded-lg flex items-center gap-2" style={card}>
        <Icon name="globe" size={16} />
        <span className="text-sm">
          Accès <b>global</b> — toutes les données
        </span>
      </div>
    )
  }
  const items: [string, number, any][] = [
    ["Programmes", perimetre.programmes.length, "folder"],
    ["Activités", perimetre.activites.length, "clipboard"],
    ["Localisations", perimetre.localisations.length, "globe"],
    ["Groupements", perimetre.groupements.length, "users"],
  ]
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
      {items.map(([label, n, icon]) => (
        <div
          key={label}
          className="p-3 rounded-lg flex items-center gap-2"
          style={card}
        >
          <Icon name={icon} size={16} />
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider" style={muted}>
              {label}
            </p>
            <p
              className="text-lg font-mono"
              style={{ color: "var(--primary)" }}
            >
              {n}
            </p>
          </div>
        </div>
      ))}
      {perimetre.programmes.length === 0 &&
        perimetre.localisations.length === 0 &&
        perimetre.groupements.length === 0 && (
          <div className="col-span-2 md:col-span-4 text-xs" style={muted}>
            <Pill tone="warning">Aucun périmètre défini</Pill> — contactez un
            administrateur.
          </div>
        )}
    </div>
  )
}
