import { fmtMoney } from "../services/deviseService"

interface Props {
  count: number
  authors: number
  categories: number
  min: number | null
  devise: string | null
  loading?: boolean
}

export default function CatalogStats({
  count,
  authors,
  categories,
  min,
  devise,
  loading,
}: Props) {
  const items: [string, string][] = [
    ["En vente", loading ? "…" : count.toString()],
    ["Auteurs", loading ? "…" : authors.toString()],
    ["Catégories", loading ? "…" : categories.toString()],
    ["Dès", loading || min == null ? "—" : fmtMoney(min, devise)],
  ]

  return (
    <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
      {items.map(([label, value], i) => (
        <div key={label} className="flex items-baseline gap-1">
          {i > 0 && (
            <span className="hidden sm:inline text-border mr-3">·</span>
          )}
          <dt className="text-muted-foreground font-mono uppercase tracking-wider text-[10px]">
            {label}
          </dt>
          <dd className="font-mono tabular-nums text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
