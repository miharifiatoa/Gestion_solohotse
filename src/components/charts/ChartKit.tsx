import { useEffect, useRef, useState } from "react"
import { css, hue, limitTop, sumGroups, type Bucket } from "../../utils/analyticsModel"

const muted = { color: "var(--muted-foreground)" }
const alert = { background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }

export interface ChartProps {
  buckets: Bucket[]
  colorKeys: string[]
  labels: Map<string, string>
  hasColor: boolean
  onOpen: (b: Bucket) => void
}

/* ═════════ Barres empilées ═════════ */
export function BarChart({ buckets, colorKeys, labels, hasColor, onOpen }: ChartProps) {
  const max = Math.max(1, ...buckets.map((b) => b.total))
  return (
    <div className="space-y-1.5">
      {buckets.map((b) => {
        const sum = sumGroups(b)
        return (
          <button key={b.key} onClick={() => onOpen(b)} className="w-full flex items-center gap-2 text-left group">
            <span className="w-44 text-xs truncate flex-shrink-0 group-hover:underline" title={b.label}>{b.label}</span>
            <span className="flex-1 h-5 rounded overflow-hidden" style={{ background: "var(--secondary)" }}>
              <span className="flex h-full rounded overflow-hidden" style={{ width: `${(b.total / max) * 100}%`, minWidth: 3 }}>
                {hasColor ? (
                  Array.from(b.groups.entries()).map(([k, v]) => (
                    <span key={k} title={`${labels.get(k) ?? k} : ${v}`}
                      style={{ width: `${(v / sum) * 100}%`, background: css(Math.max(0, colorKeys.indexOf(k))) }} />
                  ))
                ) : (
                  <span className="w-full" style={{ background: "var(--primary)" }} />
                )}
              </span>
            </span>
            <span className="w-12 text-right text-xs font-mono font-bold">{b.total}</span>
          </button>
        )
      })}
    </div>
  )
}

/* ═════════ Anneau ═════════ */
export function Donut({ buckets, onOpen }: { buckets: Bucket[]; onOpen: (b: Bucket) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const list = limitTop(buckets, 10)
  const total = list.reduce((a, b) => a + b.total, 0) || 1
  const pt = (r: number, a: number) => [100 + r * Math.cos(a), 100 + r * Math.sin(a)]
  const arc = (a0: number, a1: number, r0: number, r1: number) => {
    const end = Math.min(a1, a0 + Math.PI * 2 - 1e-4)
    const large = +(end - a0 > Math.PI)
    const [x0, y0] = pt(r0, a0)
    const [x1, y1] = pt(r0, end)
    const [x2, y2] = pt(r1, end)
    const [x3, y3] = pt(r1, a0)
    return `M${x0} ${y0}A${r0} ${r0} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${r1} ${r1} 0 ${large} 0 ${x3} ${y3}Z`
  }
  let cursor = -Math.PI / 2
  const slices = list.map((b, i) => {
    const a0 = cursor
    cursor += (b.total / total) * Math.PI * 2
    return { b, i, a0, a1: cursor }
  })
  const active = hover == null ? null : list[hover]
  return (
    <div className="grid md:grid-cols-[280px_1fr] gap-6 items-center">
      <svg viewBox="0 0 200 200" className="w-64 h-64 mx-auto">
        {slices.map(({ b, i, a0, a1 }) => (
          <path key={b.key} d={arc(a0, a1, hover === i ? 52 : 56, hover === i ? 96 : 92)} fill={css(i)}
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
            onClick={() => b.key !== "__others" && onOpen(b)} className="cursor-pointer transition-all" />
        ))}
        <text x="100" y="96" textAnchor="middle" className="font-mono"
          style={{ fontSize: 20, fontWeight: 700, fill: "var(--foreground)" }}>{active ? active.total : total}</text>
        <text x="100" y="114" textAnchor="middle" style={{ fontSize: 8, fill: "var(--muted-foreground)" }}>
          {active ? active.label.slice(0, 22) : "total"}
        </text>
      </svg>
      <div className="space-y-1 max-h-[300px] overflow-y-auto pr-2">
        {list.map((b, i) => (
          <div key={b.key} className="flex items-center gap-2 text-xs" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: css(i) }} />
            <span className="flex-1 truncate" title={b.label}>{b.label}</span>
            <span className="font-mono font-bold">{b.total}</span>
            <span className="w-12 text-right" style={muted}>{((b.total / total) * 100).toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ═════════ Heatmap ═════════ */
export function Heatmap({ buckets, colorKeys, labels, hasColor, onOpen }: ChartProps) {
  if (!hasColor)
    return <p className="p-6 text-xs text-center" style={muted}>Choisissez une 2ᵉ dimension (« Couleur ») pour afficher la heatmap.</p>
  const rows = buckets.slice(0, 20)
  const cols = colorKeys.slice(0, 12)
  const max = Math.max(1, ...rows.flatMap((r) => cols.map((k) => r.groups.get(k) ?? 0)))
  return (
    <div className="overflow-auto">
      <div className="grid gap-1 min-w-max" style={{ gridTemplateColumns: `160px repeat(${cols.length}, 64px)` }}>
        <span />
        {cols.map((k) => (
          <span key={k} className="text-[9px] text-center truncate" style={muted} title={labels.get(k)}>
            {(labels.get(k) ?? k).slice(0, 11)}
          </span>
        ))}
        {rows.map((r) => (
          <FragmentRow key={r.key} r={r} cols={cols} max={max} labels={labels} onOpen={onOpen} />
        ))}
      </div>
      {(buckets.length > rows.length || colorKeys.length > cols.length) && (
        <p className="text-[10px] mt-2" style={muted}>
          Affiche {rows.length}/{buckets.length} lignes et {cols.length}/{colorKeys.length} colonnes (les plus fortes).
        </p>
      )}
    </div>
  )
}

function FragmentRow({ r, cols, max, labels, onOpen }: {
  r: Bucket; cols: string[]; max: number; labels: Map<string, string>; onOpen: (b: Bucket) => void
}) {
  return (
    <>
      <button onClick={() => onOpen(r)} className="text-[10px] truncate text-right pr-2 hover:underline" style={muted} title={r.label}>
        {r.label}
      </button>
      {cols.map((k) => {
        const v = r.groups.get(k) ?? 0
        const t = v / max
        return (
          <div key={k} className="h-7 rounded flex items-center justify-center text-[10px] font-mono"
            title={`${r.label} × ${labels.get(k) ?? k} : ${v}`}
            style={{
              background: v ? `color-mix(in srgb, var(--primary) ${Math.round(12 + t * 88)}%, transparent)` : "var(--secondary)",
              color: t > 0.55 ? "var(--primary-foreground)" : "var(--foreground)",
            }}>
            {v || ""}
          </div>
        )
      })}
    </>
  )
}

/* ═════════ Treemap ═════════ */
function squarify(values: number[], w: number, h: number): { x: number; y: number; w: number; h: number }[] {
  const total = values.reduce((a, b) => a + b, 0) || 1
  const areas = values.map((v) => (v / total) * w * h)
  const out: { x: number; y: number; w: number; h: number }[] = []
  let x = 0, y = 0, rw = w, rh = h, i = 0, start = 0
  let row: number[] = []
  const worst = (r: number[], side: number) => {
    const s = r.reduce((a, b) => a + b, 0)
    return Math.max((side * side * Math.max(...r)) / (s * s), (s * s) / (side * side * Math.min(...r)))
  }
  const place = (r: number[], from: number) => {
    const s = r.reduce((a, b) => a + b, 0)
    if (rw >= rh) {
      const cw = s / rh
      let cy = y
      r.forEach((a, n) => {
        const ch = a / cw
        out[from + n] = { x, y: cy, w: cw, h: ch }
        cy += ch
      })
      x += cw
      rw -= cw
    } else {
      const ch = s / rw
      let cx = x
      r.forEach((a, n) => {
        const cw = a / ch
        out[from + n] = { x: cx, y, w: cw, h: ch }
        cx += cw
      })
      y += ch
      rh -= ch
    }
  }
  while (i < areas.length) {
    const side = Math.min(rw, rh)
    const next = [...row, areas[i]]
    if (row.length === 0 || worst(next, side) <= worst(row, side)) {
      row = next
      i++
    } else {
      place(row, start)
      start = i
      row = []
    }
  }
  if (row.length) place(row, start)
  return out
}

export function Treemap({ buckets, onOpen }: { buckets: Bucket[]; onOpen: (b: Bucket) => void }) {
  const list = limitTop(buckets.filter((b) => b.total > 0), 40)
  const geo = squarify(list.map((b) => b.total), 160, 90)
  return (
    <div className="relative w-full rounded-lg overflow-hidden" style={{ aspectRatio: "16 / 9" }}>
      {list.map((b, i) => {
        const g = geo[i]
        if (!g) return null
        const show = g.w > 14 && g.h > 12
        return (
          <button key={b.key} onClick={() => b.key !== "__others" && onOpen(b)} title={`${b.label} : ${b.total}`}
            className="absolute flex flex-col items-center justify-center text-white overflow-hidden hover:brightness-110"
            style={{
              left: `${(g.x / 160) * 100}%`, top: `${(g.y / 90) * 100}%`,
              width: `${(g.w / 160) * 100}%`, height: `${(g.h / 90) * 100}%`,
              background: css(i), border: "1px solid var(--card)",
            }}>
            {show && (
              <>
                <span className="text-sm font-bold font-mono">{b.total}</span>
                <span className="text-[9px] opacity-90 px-1 text-center leading-tight line-clamp-2">{b.label}</span>
              </>
            )}
          </button>
        )
      })}
    </div>
  )
}

/* ═════════ Lignes ═════════ */
export function LineChart({ buckets, colorKeys, labels, hasColor, onOpen }: ChartProps) {
  const [hover, setHover] = useState<{ s: number; i: number } | null>(null)
  const pad = { l: 48, r: 16, t: 16, b: 60 }
  const W = 820, H = 340
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b
  const n = buckets.length
  const series = hasColor
    ? colorKeys.slice(0, 8).map((k, i) => ({ key: k, label: labels.get(k) ?? k, color: css(i), points: buckets.map((b) => b.groups.get(k) ?? 0) }))
    : [{ key: "total", label: "Total", color: "var(--primary)", points: buckets.map((b) => b.total) }]
  const max = Math.max(1, ...series.flatMap((s) => s.points))
  const X = (i: number) => pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw)
  const Y = (v: number) => pad.t + ih - (v / max) * ih
  const path = (pts: number[]) => {
    if (!pts.length) return ""
    let d = `M${X(0)} ${Y(pts[0])}`
    for (let i = 1; i < pts.length; i++) {
      const x0 = X(i - 1), y0 = Y(pts[i - 1]), x1 = X(i), y1 = Y(pts[i]), mx = (x0 + x1) / 2
      d += ` C${mx} ${y0}, ${mx} ${y1}, ${x1} ${y1}`
    }
    return d
  }
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[700px]" onMouseLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const v = Math.round(max * f), y = Y(v)
          return (
            <g key={f}>
              <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="var(--border)" strokeDasharray="2 4" />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" fontSize="9" fill="var(--muted-foreground)">{v}</text>
            </g>
          )
        })}
        {buckets.map((b, i) => (
          <text key={b.key} x={X(i)} y={H - pad.b + 16} textAnchor="end" fontSize="9" fill="var(--muted-foreground)"
            transform={`rotate(-32 ${X(i)} ${H - pad.b + 16})`}>
            {b.label.length > 20 ? b.label.slice(0, 19) + "…" : b.label}
          </text>
        ))}
        {series.map((s, si) => (
          <g key={s.key}>
            <path d={path(s.points)} fill="none" stroke={s.color} strokeWidth={2} />
            {s.points.map((v, i) => (
              <circle key={i} cx={X(i)} cy={Y(v)} r={hover?.s === si && hover?.i === i ? 5 : 3}
                fill={s.color} stroke="var(--card)" strokeWidth={1}
                onMouseEnter={() => setHover({ s: si, i })}
                style={{ cursor: "pointer" }} onClick={() => onOpen(buckets[i])} />
            ))}
          </g>
        ))}
        {hover && (() => {
          const s = series[hover.s], b = buckets[hover.i]
          const bx = Math.min(W - pad.r - 160, Math.max(pad.l, X(hover.i) - 80))
          const by = Math.max(pad.t, Y(s.points[hover.i]) - 44)
          return (
            <g style={{ pointerEvents: "none" }}>
              <rect x={bx} y={by} width={160} height={34} rx={4} fill="var(--card)" stroke="var(--border)" />
              <text x={bx + 8} y={by + 14} fontSize="10" fill="var(--muted-foreground)">{b.label.slice(0, 24)}</text>
              <text x={bx + 8} y={by + 27} fontSize="11" fill={s.color} fontWeight="700">{s.label} : {s.points[hover.i]}</text>
            </g>
          )
        })()}
      </svg>
      <div className="flex flex-wrap gap-2 mt-1">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1 text-[10px]" style={muted}>
            <span className="w-3 h-0.5" style={{ background: s.color }} /> {s.label}
          </span>
        ))}
        {hasColor && colorKeys.length > 8 && (
          <span className="text-[10px]" style={muted}>+{colorKeys.length - 8} séries non affichées</span>
        )}
      </div>
    </div>
  )
}

/* ═════════ Barres 3D (three.js, chargé à la demande) ═════════ */
type ThreeNS = typeof import("three")

export function ThreeBars({ buckets, colorKeys, labels, hasColor }: Omit<ChartProps, "onOpen">) {
  const host = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    let cleanup: (() => void) | undefined
    ;(async () => {
      let THREE: ThreeNS
      try {
        THREE = await import("three")
      } catch {
        if (!cancelled) setFailed(true)
        return
      }
      const el = host.current
      if (cancelled || !el) return

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.setSize(el.clientWidth, 420)
      el.innerHTML = ""
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(35, el.clientWidth / 420, 0.1, 200)
      let dist = 15
      const place = () => {
        camera.position.set(0, dist * 0.55, dist)
        camera.lookAt(0, 1.5, 0)
      }
      place()
      scene.add(new THREE.AmbientLight(0xffffff, 0.75))
      const dir = new THREE.DirectionalLight(0xffffff, 0.9)
      dir.position.set(5, 10, 6)
      scene.add(dir)

      const count = Math.min(buckets.length, 36)
      const cols = Math.ceil(Math.sqrt(count)) || 1
      const rows = Math.ceil(count / cols) || 1
      const gap = 1.4
      scene.add(new THREE.GridHelper(Math.max(cols, rows) * gap + 2, Math.max(cols, rows) + 2, 0x888888, 0x444444))

      const group = new THREE.Group()
      const meshes: import("three").Mesh[] = []
      const max = Math.max(1, ...buckets.slice(0, count).map((b) => b.total))
      buckets.slice(0, count).forEach((b, i) => {
        const x = ((i % cols) - (cols - 1) / 2) * gap
        const z = (Math.floor(i / cols) - (rows - 1) / 2) * gap
        const h = (b.total / max) * 5 + 0.1
        const parts: [string, number][] = hasColor ? Array.from(b.groups.entries()) : [["_", b.total]]
        const sum = parts.reduce((a, [, v]) => a + v, 0) || 1
        let y = 0
        parts.forEach(([k, v]) => {
          const ph = Math.max((v / sum) * h, 0.02)
          const idx = hasColor ? Math.max(0, colorKeys.indexOf(k)) : i
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.9, ph, 0.9),
            new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hue(idx) / 360, 0.65, 0.52), roughness: 0.5, metalness: 0.1 }),
          )
          mesh.position.set(x, y + ph / 2, z)
          mesh.userData = { text: `${b.label}${hasColor ? ` · ${labels.get(k) ?? k}` : ""} : ${v}` }
          group.add(mesh)
          meshes.push(mesh)
          y += ph
        })
      })
      scene.add(group)

      const ray = new THREE.Raycaster()
      const pointer = new THREE.Vector2()
      const canvas = renderer.domElement
      let dragging = false, auto = true, lx = 0, ly = 0, raf = 0
      const onDown = (e: PointerEvent) => { dragging = true; auto = false; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId) }
      const onUp = (e: PointerEvent) => { dragging = false; try { canvas.releasePointerCapture(e.pointerId) } catch { /* déjà relâché */ } }
      const onMove = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect()
        if (dragging) {
          group.rotation.y += (e.clientX - lx) * 0.01
          group.rotation.x = Math.max(-0.5, Math.min(0.8, group.rotation.x + (e.clientY - ly) * 0.005))
          lx = e.clientX
          ly = e.clientY
          setTip(null)
          return
        }
        pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
        ray.setFromCamera(pointer, camera)
        const hit = ray.intersectObjects(meshes, false)[0]
        setTip(hit ? { x: e.clientX - r.left, y: e.clientY - r.top, text: String(hit.object.userData.text) } : null)
      }
      const onLeave = () => setTip(null)
      const onWheel = (e: WheelEvent) => {
        e.preventDefault()
        dist = Math.max(7, Math.min(35, dist + e.deltaY * 0.01))
        place()
      }
      canvas.addEventListener("pointerdown", onDown)
      canvas.addEventListener("pointerup", onUp)
      canvas.addEventListener("pointermove", onMove)
      canvas.addEventListener("pointerleave", onLeave)
      canvas.addEventListener("wheel", onWheel, { passive: false })

      const ro = new ResizeObserver(() => {
        const w = el.clientWidth
        renderer.setSize(w, 420)
        camera.aspect = w / 420
        camera.updateProjectionMatrix()
      })
      ro.observe(el)

      const tick = () => {
        raf = requestAnimationFrame(tick)
        if (auto) group.rotation.y += 0.004
        renderer.render(scene, camera)
      }
      tick()

      cleanup = () => {
        cancelAnimationFrame(raf)
        ro.disconnect()
        canvas.removeEventListener("pointerdown", onDown)
        canvas.removeEventListener("pointerup", onUp)
        canvas.removeEventListener("pointermove", onMove)
        canvas.removeEventListener("pointerleave", onLeave)
        canvas.removeEventListener("wheel", onWheel)
        meshes.forEach((m) => {
          m.geometry.dispose()
          const mat = m.material
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
          else mat.dispose()
        })
        renderer.dispose()
        el.innerHTML = ""
      }
    })()

    return () => {
      cancelled = true
      cleanup?.()
    }
  }, [buckets, colorKeys, labels, hasColor])

  if (failed)
    return (
      <p className="p-8 text-xs text-center" style={muted}>
        Three.js est introuvable : <code>npm i three</code>, puis rechargez. Utilisez « Barres » en attendant.
      </p>
    )
  return (
    <div className="relative">
      <div ref={host} className="w-full rounded-xl overflow-hidden" style={{ height: 420, background: "var(--secondary)" }} />
      {tip && (
        <div className="absolute pointer-events-none text-[11px] px-2 py-1 rounded shadow"
          style={{ left: tip.x + 12, top: tip.y + 12, ...alert }}>{tip.text}</div>
      )}
      <p className="text-[10px] mt-1" style={muted}>
        Glisser pour pivoter · molette pour zoomer · survol pour le détail ({Math.min(buckets.length, 36)} barres max).
      </p>
    </div>
  )
}

/* ═════════ Tableau croisé ═════════ */
export function PivotTable({ buckets, colorKeys, labels, hasColor, onOpen }: ChartProps) {
  if (!hasColor) return <p className="p-6 text-xs text-center" style={muted}>Choisissez une 2ᵉ dimension pour le tableau croisé.</p>
  const cols = colorKeys.slice(0, 12)
  const colTotal = (k: string) => buckets.reduce((s, b) => s + (b.groups.get(k) ?? 0), 0)
  const th = { background: "var(--secondary)", borderBottom: "1px solid var(--border)" }
  return (
    <div className="overflow-auto max-h-[520px]">
      <table className="w-full text-[11px] border-separate border-spacing-0">
        <thead>
          <tr>
            <th className="sticky top-0 left-0 z-20 p-2 text-left" style={th}>Ligne</th>
            {cols.map((k) => (
              <th key={k} className="sticky top-0 z-10 p-2 text-right whitespace-nowrap" style={th} title={labels.get(k)}>
                {(labels.get(k) ?? k).slice(0, 16)}
              </th>
            ))}
            <th className="sticky top-0 z-10 p-2 text-right" style={th}>Total</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((b) => (
            <tr key={b.key} className="hover:bg-[var(--secondary)]/40">
              <td className="sticky left-0 z-[5] p-2" style={{ background: "var(--card)", borderBottom: "1px solid var(--border)" }}>
                <button onClick={() => onOpen(b)} className="hover:underline text-left truncate max-w-[220px] block" title={b.label}>{b.label}</button>
              </td>
              {cols.map((k) => {
                const v = b.groups.get(k) ?? 0
                return <td key={k} className="p-2 text-right font-mono" style={{ borderBottom: "1px solid var(--border)", ...(v ? {} : muted) }}>{v || "·"}</td>
              })}
              <td className="p-2 text-right font-mono font-bold" style={{ borderBottom: "1px solid var(--border)", color: "var(--primary)" }}>{b.total}</td>
            </tr>
          ))}
          <tr>
            <td className="sticky left-0 p-2 font-semibold" style={{ background: "var(--card)" }}>Total par colonne</td>
            {cols.map((k) => <td key={k} className="p-2 text-right font-mono font-semibold">{colTotal(k)}</td>)}
            <td />
          </tr>
        </tbody>
      </table>
      {colorKeys.length > cols.length && <p className="text-[10px] mt-1" style={muted}>{cols.length}/{colorKeys.length} colonnes affichées.</p>}
    </div>
  )
}