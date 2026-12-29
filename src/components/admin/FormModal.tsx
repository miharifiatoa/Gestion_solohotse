import type { ReactNode } from "react"
import { Modal, ghostBtn, primaryBtn } from "../mediatheque/ui"
import { ErrorBanner } from "../adminUi"

export function FormModal({
  title,
  size = "sm",
  err,
  busy,
  saveLabel = "Enregistrer",
  onClose,
  onSave,
  children,
  footer,
}: {
  title: string
  size?: "sm" | "md" | "lg"
  err?: string | null
  busy?: boolean
  saveLabel?: string
  onClose: () => void
  onSave?: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <Modal
      title={title}
      size={size}
      onClose={onClose}
      footer={
        footer ?? (
          <>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded text-sm"
              style={ghostBtn}
            >
              Annuler
            </button>
            {onSave && (
              <button
                onClick={onSave}
                disabled={busy}
                className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
                style={primaryBtn}
              >
                {busy ? "…" : saveLabel}
              </button>
            )}
          </>
        )
      }
    >
      {err && (
        <div className="mb-3">
          <ErrorBanner>{err}</ErrorBanner>
        </div>
      )}
      {children}
    </Modal>
  )
}
