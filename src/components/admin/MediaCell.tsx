import type { Media } from "../../services/referenceService"
import { muted } from "../mediatheque/ui"

export function MediaCell({ media }: { media: Media }) {
  return (
    <div>
      <p className="text-sm truncate max-w-xs">{media.titre || "—"}</p>
      <p
        className="text-xs"
        style={{ ...muted, fontFamily: "var(--font-mono)" }}
      >
        #{media.idMedia} · {media.nomAuteur ?? "—"}
      </p>
    </div>
  )
}
