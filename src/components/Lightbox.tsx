import { useEffect } from "react"
import type { Photo } from "../context/AppContext"

interface Props {
  photo: Photo
  onClose: () => void
  onPrev?: () => void
  onNext?: () => void
}

export default function Lightbox({ photo, onClose, onPrev, onNext }: Props) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      if (e.key === "ArrowLeft") onPrev?.()
      if (e.key === "ArrowRight") onNext?.()
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [onClose, onPrev, onNext])

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.95)" }}
      onClick={onClose}
    >
      {/* Controls */}
      <button
        onClick={onClose}
        className="absolute top-5 right-5 w-9 h-9 rounded-full flex items-center justify-center transition-colors hover:bg-white/10"
        style={{ color: "#fff" }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>

      {onPrev && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onPrev()
          }}
          className="absolute left-4 w-10 h-10 rounded-full flex items-center justify-center transition-colors hover:bg-white/10"
          style={{ color: "#fff" }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
      )}

      {onNext && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onNext()
          }}
          className="absolute right-4 w-10 h-10 rounded-full flex items-center justify-center transition-colors hover:bg-white/10"
          style={{ color: "#fff" }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      )}

      {/* Image */}
      <div
        className="relative max-w-5xl max-h-[85vh] w-full mx-16 flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="relative rounded-lg overflow-hidden w-full"
          style={{ maxHeight: "75vh" }}
        >
          <img
            src={`https://images.unsplash.com/${photo.unsplashId}?w=1200&h=900&fit=crop&auto=format`}
            alt={photo.title}
            className="w-full h-full object-contain"
            style={{ maxHeight: "75vh" }}
          />
          {/* Watermark */}
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
            style={{ opacity: 0.1 }}
          >
            <span
              className="text-8xl font-bold text-white rotate-[-30deg] tracking-widest uppercase"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              SOLOHOTSE
            </span>
          </div>
        </div>

        {/* Caption */}
        <div className="mt-4 text-center">
          <p
            className="text-lg"
            style={{ fontFamily: "var(--font-serif)", color: "#fff" }}
          >
            {photo.title}
          </p>
          <p
            className="text-sm mt-1"
            style={{ color: "rgba(255,255,255,0.5)" }}
          >
            par {photo.photographer} · {photo.category}
          </p>
        </div>
      </div>
    </div>
  )
}
