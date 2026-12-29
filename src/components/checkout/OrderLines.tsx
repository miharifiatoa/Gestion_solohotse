import { fmtMoney } from "../../services/deviseService"
import { card, danger, mono, muted, outlineBtn } from "./styles"

export interface OrderLine {
  key: string
  titre: string
  image?: string
  licence?: string | null
  prix: number
  devise: string
  erreur?: string | null
  onRemove?: () => void
}

export function OrderLines({ lines }: { lines: OrderLine[] }) {
  return (
    <ul className="space-y-3">
      {lines.map((l) => (
        <li
          key={l.key}
          className="flex items-center gap-3 p-3 rounded-lg"
          style={card}
        >
          <div className="w-14 h-10 rounded overflow-hidden bg-secondary shrink-0">
            {l.image && (
              <img
                src={l.image}
                alt=""
                loading="lazy"
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{l.titre}</p>
            {l.licence && (
              <p className="text-xs" style={muted}>
                Licence {l.licence}
              </p>
            )}
            {l.erreur && (
              <p className="text-xs" style={{ color: danger }}>
                {l.erreur}
              </p>
            )}
          </div>
          <span
            className="text-sm tabular-nums"
            style={{ ...mono, color: "var(--primary)" }}
          >
            {fmtMoney(l.prix, l.devise)}
          </span>
          {l.onRemove && (
            <button
              onClick={l.onRemove}
              aria-label={`Retirer ${l.titre}`}
              className="text-xs px-2 py-1 rounded"
              style={outlineBtn}
            >
              ✕
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}
