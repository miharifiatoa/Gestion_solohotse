import { useState } from "react"
import type { RoleActeur } from "../services/profileService"
import { Icon, Modal, ghostBtn, muted, primaryBtn } from "./mediatheque/ui"
import {
  PERM_GROUPS,
  PermissionCheckboxes,
  RoleWizardModal,
} from "./AdminForms"
import { EmptyState, Pill, card } from "./adminUi"

export default function RolesTab({
  roles,
  onReload,
}: {
  roles: RoleActeur[]
  onReload: () => void
}) {
  const [wizard, setWizard] = useState<{ role: RoleActeur | null } | null>(null)
  const [viewing, setViewing] = useState<RoleActeur | null>(null)

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <p className="text-sm" style={muted}>
          {roles.length} rôle{roles.length !== 1 ? "s" : ""}
        </p>
        <button
          onClick={() => setWizard({ role: null })}
          className="px-4 py-2.5 rounded text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110"
          style={primaryBtn}
        >
          <Icon name="plus" size={15} /> Nouveau rôle
        </button>
      </div>

      {roles.length === 0 ? (
        <EmptyState icon="shield">Aucun rôle.</EmptyState>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {roles.map((r) => {
            const hasAll = r.permissions?.includes("ALL")
            return (
              <div
                key={r.idRoleActeur}
                className="p-4 rounded-lg flex flex-col"
                style={card}
              >
                <div className="flex justify-between items-start mb-2 gap-2">
                  <Pill tone="primary">{r.code}</Pill>
                  {r.isSystem ? (
                    <Pill tone="warning">
                      <Icon name="lock" size={11} /> système
                    </Pill>
                  ) : (
                    <span className="text-xs" style={muted}>
                      niveau {r.niveauHierarchique}
                    </span>
                  )}
                </div>
                <p className="font-medium">{r.designationRole}</p>
                <p className="text-xs mt-1 line-clamp-2" style={muted}>
                  {r.description || "—"}
                </p>

                <div className="mt-3 space-y-1.5 flex-1">
                  {PERM_GROUPS.map((g) => {
                    const inGroup = g.perms.filter(
                      (p) => hasAll || r.permissions?.includes(p),
                    )
                    if (!inGroup.length) return null
                    return (
                      <div
                        key={g.label}
                        className="text-[11px] flex items-start gap-1.5"
                        style={muted}
                      >
                        <span className="mt-0.5">
                          <Icon name={g.icon} size={12} />
                        </span>
                        <span>
                          <span className="font-semibold">{g.label} :</span>{" "}
                          <span style={{ color: "var(--primary)" }}>
                            {inGroup.length > 3
                              ? `${inGroup.length} droits`
                              : inGroup.join(", ")}
                          </span>
                        </span>
                      </div>
                    )
                  })}
                </div>

                <p className="text-xs mt-3" style={muted}>
                  {r.accesGlobal
                    ? "Accès global"
                    : `${r.localisationIds?.length ?? 0} localisation(s)`}
                  {r.includeChildren ? " · inclut les enfants" : ""}
                </p>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => setViewing(r)}
                    className="text-xs px-2 py-1.5 rounded flex-1 inline-flex items-center justify-center gap-1.5"
                    style={ghostBtn}
                  >
                    <Icon name="eye" size={14} /> Permissions
                  </button>
                  {!r.isSystem && (
                    <button
                      onClick={() => setWizard({ role: r })}
                      className="text-xs px-2 py-1.5 rounded flex-1 inline-flex items-center justify-center gap-1.5"
                      style={primaryBtn}
                    >
                      <Icon name="edit" size={14} /> Éditer
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {viewing && (
        <Modal
          title={`${viewing.code} — ${viewing.designationRole}`}
          size="lg"
          onClose={() => setViewing(null)}
          footer={
            <>
              <button
                onClick={() => setViewing(null)}
                className="px-4 py-2 rounded text-sm"
                style={ghostBtn}
              >
                Fermer
              </button>
              {!viewing.isSystem && (
                <button
                  onClick={() => {
                    setWizard({ role: viewing })
                    setViewing(null)
                  }}
                  className="px-5 py-2 rounded text-sm font-medium"
                  style={primaryBtn}
                >
                  Modifier
                </button>
              )}
            </>
          }
        >
          <p className="text-sm mb-3" style={muted}>
            {viewing.description || "Aucune description."}
          </p>
          <div className="flex flex-wrap gap-2 mb-4">
            <Pill tone={viewing.accesGlobal ? "warning" : "muted"}>
              {viewing.accesGlobal ? "accès global" : "accès limité"}
            </Pill>
            {viewing.includeChildren && <Pill>inclut les enfants</Pill>}
            {viewing.isSystem && (
              <Pill tone="warning">
                <Icon name="lock" size={11} /> système
              </Pill>
            )}
            <Pill>niveau {viewing.niveauHierarchique}</Pill>
          </div>
          <PermissionCheckboxes
            selected={viewing.permissions ?? []}
            onToggle={() => {}}
            disabled
          />
        </Modal>
      )}

      {wizard && (
        <RoleWizardModal
          initial={wizard.role}
          onClose={() => setWizard(null)}
          onSaved={onReload}
        />
      )}
    </div>
  )
}
