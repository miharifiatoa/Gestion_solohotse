import { Icon, ghostBtn } from "../mediatheque/ui"

export function RefreshButton({
  onClick,
  label = "Actualiser",
}: {
  onClick: () => void
  label?: string
}) {
  return (
    <button
      onClick={onClick}
      className="px-3 py-2 rounded text-xs inline-flex items-center gap-1.5"
      style={ghostBtn}
    >
      <Icon name="refresh" size={13} /> {label}
    </button>
  )
}
