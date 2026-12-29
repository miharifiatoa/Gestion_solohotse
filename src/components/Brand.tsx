import { useLayoutEffect, useRef, useState } from "react"

const PHRASE = ["tsy haligno ty lasa,", "mivazaho ty ho avy"] as const

const tagStyle = {
  fontFamily: "var(--font-mono)",
  letterSpacing: "0.06em",
  textTransform: "uppercase" as const,
}

/**
 * Marque SOLOHOTSE : logo + mot animé + phrase justifiée.
 * Extrait de la barre de navigation pour être réutilisé dans le modal.
 */
export default function Brand({
  showLogo = true,
  compact = false,
}: {
  showLogo?: boolean
  compact?: boolean
}) {
  const wordRef = useRef<HTMLSpanElement | null>(null)
  const m0 = useRef<HTMLSpanElement | null>(null)
  const m1 = useRef<HTMLSpanElement | null>(null)
  const [fit, setFit] = useState<{ w: number; size: number } | null>(null)

  useLayoutEffect(() => {
    const measure = () => {
      const w = wordRef.current?.offsetWidth ?? 0
      const natural = Math.max(
        m0.current?.offsetWidth ?? 0,
        m1.current?.offsetWidth ?? 0,
      )
      if (!w || !natural) return
      const size = Math.min(12, Math.max(6, (10 * w * 0.985) / natural))
      setFit((p) =>
        p && p.w === w && Math.abs(p.size - size) < 0.05 ? p : { w, size },
      )
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (wordRef.current) ro.observe(wordRef.current)
    document.fonts?.ready.then(measure).catch(() => { })
    return () => ro.disconnect()
  }, [])

  let n = 0
  const lines = PHRASE.map((line) =>
    line
      .split(" ")
      .map((word) => Array.from(word).map((ch) => ({ ch, i: n++ }))),
  )

  return (
    <span className="flex shrink-0 items-center gap-2.5 text-left">
      {showLogo && (
        <img
          src="/data/pict/logo.png"
          alt=""
          className={compact ? "h-7 w-auto" : "h-9 w-auto"}
          onError={(e) =>
            ((e.currentTarget as HTMLImageElement).style.display = "none")
          }
        />
      )}
      <span className="flex min-w-0 flex-col items-start">
        <style>{`
          @keyframes tl-wave {
            0% { opacity: 0; transform: translateY(3px); }
            7% { opacity: 1; transform: none; }
            82% { opacity: 1; transform: none; }
            92%, 100% { opacity: 0; }
          }
          .tl-ch { display: inline-block; animation: tl-wave 10s ease-in-out infinite both; }
          @media (prefers-reduced-motion: reduce) { .tl-ch { animation: none; opacity: 1; transform: none; } }
        `}</style>

        <span
          ref={wordRef}
          className="whitespace-nowrap text-[12px] leading-none tracking-[0.12em]"
          style={{ fontFamily: "var(--font-serif)", color: "var(--foreground)" }}
        >
          SOLOHOTSE
        </span>

        <span
          aria-hidden
          className="mt-0.5 block"
          style={{
            ...tagStyle,
            width: fit?.w,
            fontSize: fit?.size,
            lineHeight: 1.25,
            color: "var(--muted-foreground)",
            visibility: fit ? "visible" : "hidden",
          }}
        >
          {lines.map((words, li) => (
            <span
              key={li}
              className="block"
              style={{ textAlign: "justify", textAlignLast: "justify" }}
            >
              {words.map((chars, wi) => (
                <span key={wi}>
                  {wi > 0 && " "}
                  <span className="inline-block">
                    {chars.map(({ ch, i }) => (
                      <span
                        key={i}
                        className="tl-ch"
                        style={{ animationDelay: `${i * 60}ms` }}
                      >
                        {ch}
                      </span>
                    ))}
                  </span>
                </span>
              ))}
            </span>
          ))}
        </span>

        {[m0, m1].map((ref, k) => (
          <span
            key={k}
            ref={ref}
            aria-hidden
            className="pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap"
            style={{ ...tagStyle, fontSize: 10 }}
          >
            {PHRASE[k]}
          </span>
        ))}
      </span>
    </span>
  )
}
