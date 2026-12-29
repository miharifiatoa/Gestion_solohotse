import { PERM_GROUPS } from "../AdminForms"
import { Icon, muted } from "../mediatheque/ui"
import { card, Pill } from "../adminUi"

export function ActeurPermissionsSection({
  permissions,
  roleCode,
}: {
  permissions: string[]
  roleCode?: string
}) {
  const hasAll = permissions.includes("ALL")
  return (
    <div className="space-y-2">
      {roleCode && (
        <p className="text-xs" style={muted}>
          Rôle : <b>{roleCode}</b>
        </p>
      )}
      {PERM_GROUPS.map((g) => {
        const inGroup = g.perms.filter((p) => hasAll || permissions.includes(p))
        if (!inGroup.length) return null
        return (
          <div key={g.label} className="rounded-lg p-3" style={card}>
            <p
              className="text-xs uppercase tracking-wider mb-2 inline-flex items-center gap-1.5"
              style={muted}
            >
              <Icon name={g.icon} size={12} /> {g.label}
            </p>
            <div className="flex flex-wrap gap-1">
              {inGroup.map((p) => (
                <Pill key={p} tone="primary">
                  {p}
                </Pill>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
