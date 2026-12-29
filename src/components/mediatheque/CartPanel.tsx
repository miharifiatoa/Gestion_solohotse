import { fmtSize, isEditable, typeConfig, type DepotItem } from "./config"
import { Icon, ProgressBar, StatusBadge, muted, primaryBtn } from "./ui"

interface Props {
  items: DepotItem[]
  running: boolean
  onEdit: (uid: string) => void
  onPreview: (uid: string) => void
  onRemove: (uid: string) => void
  onClear: () => void
  onSend: () => void
  className?: string
}

/** Panier de dépôt : tout ce qui est prêt à être envoyé, avec statut par fichier. */
export default function CartPanel({
  items,
  running,
  onEdit,
  onPreview,
  onRemove,
  onClear,
  onSend,
  className = "",
}: Props) {
  const pending = items.filter(isEditable)
  const total = items.reduce((s, i) => s + i.file.size, 0)

  return (
    <section
      aria-label="Panier de dépôt"
      className={`rounded-lg flex flex-col ${className}`}
      style={{ background: "var(--card)", border: "1px solid var(--border)" }}
    >
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <div className="flex items-center gap-2">
          <Icon name="cart" />
          <h2 className="text-sm font-medium">Panier de dépôt</h2>
          <span
            className="text-xs px-1.5 rounded"
            style={{
              background: "var(--secondary)",
              fontFamily: "var(--font-mono)",
            }}
          >
            {items.length}
          </span>
        </div>
        {items.length > 0 && (
          <button
            onClick={onClear}
            disabled={running}
            className="text-xs disabled:opacity-40"
            style={muted}
          >
            Vider
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-sm px-4 py-10 text-center" style={muted}>
          Aucun fichier pour le moment.
          <br />
          Ajoutez des fichiers à l'étape 1.
        </p>
      ) : (
        <ul
          className="divide-y overflow-y-auto max-h-[55vh]"
          style={{ borderColor: "var(--border)" }}
        >
          {items.map((i) => {
            const cfg = typeConfig(i.typeMedia)
            const isImg = i.previewUrl && i.file.type.startsWith("image/")
            return (
              <li
                key={i.uid}
                className="px-4 py-3"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-11 h-11 rounded overflow-hidden flex items-center justify-center flex-shrink-0"
                    style={{
                      background: "var(--secondary)",
                      border: "1px solid var(--border)",
                      color: "var(--muted-foreground)",
                    }}
                  >
                    {isImg ? (
                      <img
                        src={i.previewUrl!}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Icon name={cfg.icon} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm truncate">
                      {i.titre.trim() || i.file.name}
                    </p>
                    <p className="text-xs truncate" style={muted}>
                      {cfg.label} · {fmtSize(i.file.size)}
                    </p>
                    <div className="mt-1">
                      <StatusBadge status={i.status} />
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-0.5 flex-shrink-0"
                    style={muted}
                  >
                    <button
                      className="p-1.5"
                      aria-label="Aperçu"
                      onClick={() => onPreview(i.uid)}
                    >
                      <Icon name="eye" size={16} />
                    </button>
                    <button
                      className="p-1.5 disabled:opacity-30"
                      aria-label="Modifier"
                      disabled={!isEditable(i)}
                      onClick={() => onEdit(i.uid)}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                    <button
                      className="p-1.5 disabled:opacity-30"
                      aria-label="Retirer"
                      disabled={i.status === "uploading"}
                      onClick={() => onRemove(i.uid)}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                </div>
                {i.status === "uploading" && (
                  <div className="mt-2">
                    <ProgressBar value={i.progress} />
                  </div>
                )}
                {i.erreur && (
                  <p className="text-xs mt-2" style={{ color: "#f87171" }}>
                    {i.erreur}
                  </p>
                )}
                {i.avertissement && (
                  <p className="text-xs mt-2" style={{ color: "#fbbf24" }}>
                    {i.avertissement}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <div
        className="px-4 py-3 mt-auto"
        style={{ borderTop: "1px solid var(--border)" }}
      >
        <div className="flex justify-between text-xs mb-3" style={muted}>
          <span>{pending.length} à envoyer</span>
          <span style={{ fontFamily: "var(--font-mono)" }}>
            {fmtSize(total)}
          </span>
        </div>
        <button
          onClick={onSend}
          disabled={!pending.length || running}
          className="w-full px-4 py-2.5 rounded text-sm font-medium disabled:opacity-50 hover:brightness-110"
          style={primaryBtn}
        >
          {running
            ? "Envoi en cours…"
            : `Envoyer ${pending.length || ""} ${
                pending.length > 1 ? "fichiers" : "fichier"
              }`.replace("  ", " ")}
        </button>
      </div>
    </section>
  )
}
