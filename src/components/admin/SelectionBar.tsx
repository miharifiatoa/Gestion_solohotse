import { Icon, ghostBtn, primaryBtn } from "../mediatheque/ui"
import { Pill } from "../adminUi"

export function SelectionBar({
  count,
  onBulkPrix,
  onBulkValider,
  onBulkRejeter,
  onClear,
}: {
  count: number
  onBulkPrix?: () => void
  onBulkValider?: () => void
  onBulkRejeter?: () => void
  onClear: () => void
}) {
  if (count === 0) return null

  return (
    <div
      className="flex items-center gap-2 mb-3 p-3 rounded-lg flex-wrap"
      style={{
        background: "color-mix(in srgb, var(--primary) 12%, transparent)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        border: "1px solid color-mix(in srgb, var(--primary) 40%, transparent)",
      }}
    >
      <Pill tone="primary">{count} sélectionné(s)</Pill>
      {onBulkValider && (
        <button
          onClick={onBulkValider}
          className="px-3 py-1.5 rounded text-xs font-medium"
          style={primaryBtn}
        >
          <Icon name="check" size={13} /> Valider
        </button>
      )}
      {onBulkRejeter && (
        <button
          onClick={onBulkRejeter}
          className="px-3 py-1.5 rounded text-xs font-medium"
          style={{ ...ghostBtn, color: "#f87171" }}
        >
          <Icon name="x" size={13} /> Rejeter
        </button>
      )}
      {onBulkPrix && (
        <button
          onClick={onBulkPrix}
          className="px-3 py-1.5 rounded text-xs font-medium"
          style={primaryBtn}
        >
          <Icon name="tag" size={13} /> Attribuer un prix
        </button>
      )}
      <button
        onClick={onClear}
        className="text-xs px-2 py-1 rounded ml-auto"
        style={ghostBtn}
      >
        Désélectionner
      </button>
    </div>
  )
}
