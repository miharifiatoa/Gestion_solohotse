import { useEffect, useState, type KeyboardEvent } from "react"
import { valueField } from "../../config/resources"
import { inputStyle } from "../mediatheque/ui"

export function ValueInput({
  type,
  value,
  onChange,
  onEnter,
  onEsc,
  autoFocus,
  className = "w-36",
}: {
  type?: string
  value: string
  onChange: (v: string) => void
  onEnter?: () => void
  onEsc?: () => void
  autoFocus?: boolean
  className?: string
}) {
  const f = valueField(type)
  const cls = "px-2 py-1 rounded text-xs outline-none"
  const kd = (e: KeyboardEvent) => {
    if (e.key === "Enter") onEnter?.()
    if (e.key === "Escape") onEsc?.()
  }
  if (f.type === "select") {
    return (
      <select
        value={value}
        autoFocus={autoFocus}
        onKeyDown={kd}
        onChange={(e) => onChange(e.target.value)}
        className={`${cls} ${className}`}
        style={inputStyle}
      >
        <option value="">— Choisir —</option>
        {(f.options ?? []).map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    )
  }
  return (
    <input
      type={f.type ?? "text"}
      step={f.type === "number" ? "any" : undefined}
      placeholder={f.placeholder ?? "Valeur"}
      value={value}
      autoFocus={autoFocus}
      onKeyDown={kd}
      onChange={(e) => onChange(e.target.value)}
      className={`${cls} ${className}`}
      style={inputStyle}
    />
  )
}

export function AttrNameInput({
  value,
  disabled,
  onCommit,
}: {
  value: string
  disabled?: boolean
  onCommit: (v: string) => void
}) {
  const [text, setText] = useState(value)
  useEffect(() => {
    setText(value)
  }, [value])
  const commit = () => {
    const v = text.trim()
    if (v && v !== value) onCommit(v)
    else setText(value)
  }
  return (
    <input
      disabled={disabled}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur()
        if (e.key === "Escape") setText(value)
      }}
      className="flex-1 min-w-[150px] px-2 py-1 rounded text-xs outline-none"
      style={inputStyle}
    />
  )
}
