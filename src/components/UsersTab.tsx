import {
  JSXElementConstructor,
  Key,
  ReactElement,
  ReactNode,
  ReactPortal,
  useMemo,
  useState,
} from "react"
import { getErrorMessage } from "../services/api"
import {
  profileService,
  type ActeurApi,
  type RoleActeur,
} from "../services/profileService"
import { useToast } from "./Toast"
import type { IconName } from "./mediatheque/config"
import {
  Icon,
  Modal,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "./mediatheque/ui"
import { UserWizardModal } from "./AdminForms"
import {
  Avatar,
  ConfirmModal,
  EmptyState,
  IconButton,
  Pagination,
  Pill,
  SearchInput,
  card,
} from "./adminUi"
import { ActeurPerimetreSection } from "./acteurs/ActeurPerimetreSection"

const PAGE_SIZE = 12
const roleOf = (a: ActeurApi): RoleActeur | null =>
  a.role ?? a.roleActeur ?? null

export default function UsersTab({
  acteurs,
  roles,
  loading,
  onReload,
}: {
  acteurs: ActeurApi[]
  roles: RoleActeur[]
  loading: boolean
  onReload: () => void
}) {
  const { toast } = useToast()
  const [q, setQ] = useState("")
  const [roleFilter, setRoleFilter] = useState(0)
  const [statut, setStatut] = useState<"all" | "actif" | "inactif">("all")
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<ActeurApi | null>(null)
  const [wizard, setWizard] = useState<{ acteur: ActeurApi | null } | null>(
    null,
  )
  const [toggling, setToggling] = useState<ActeurApi | null>(null)
  const [busy, setBusy] = useState(false)

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return acteurs.filter((a) => {
      const r = roleOf(a)
      if (roleFilter && r?.idRoleActeur !== roleFilter) return false
      if (statut === "actif" && !a.actif) return false
      if (statut === "inactif" && a.actif) return false
      if (!s) return true
      return `${a.nomUtilisateur} ${a.personne?.nomComplet ?? ""} ${a.personne?.email ?? ""} ${r?.designationRole ?? ""}`
        .toLowerCase()
        .includes(s)
    })
  }, [acteurs, q, roleFilter, statut])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const rows = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE)

  const confirmToggle = async () => {
    if (!toggling) return
    setBusy(true)
    try {
      await profileService.toggleActif(toggling.idActeur, !toggling.actif)
      toast(
        `${toggling.nomUtilisateur} : compte ${
          toggling.actif ? "désactivé" : "activé"
        }.`,
        "success",
      )
      setToggling(null)
      onReload()
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(false)
    }
  }

  const detail = (label: string, value: string, icon: IconName) => (
    <div className="p-3 rounded" style={{ background: "var(--secondary)" }}>
      <p
        className="text-[10px] uppercase tracking-wider inline-flex items-center gap-1.5"
        style={muted}
      >
        <Icon name={icon} size={12} /> {label}
      </p>
      <p className="text-sm mt-1 break-words">{value || "—"}</p>
    </div>
  )

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v)
            setPage(0)
          }}
          placeholder="Nom, e-mail, rôle…"
          className="w-72 max-w-full"
        />
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(Number(e.target.value))
            setPage(0)
          }}
          className={`${inputCls} !w-auto`}
          style={inputStyle}
          aria-label="Filtrer par rôle"
        >
          <option value={0}>Tous les rôles</option>
          {roles.map((r) => (
            <option key={r.idRoleActeur} value={r.idRoleActeur}>
              {r.designationRole}
            </option>
          ))}
        </select>
        <select
          value={statut}
          onChange={(e) => {
            setStatut(e.target.value as typeof statut)
            setPage(0)
          }}
          className={`${inputCls} !w-auto`}
          style={inputStyle}
          aria-label="Filtrer par statut"
        >
          <option value="all">Tous statuts</option>
          <option value="actif">Actifs</option>
          <option value="inactif">Inactifs</option>
        </select>
        <button
          onClick={onReload}
          className="px-3 py-2.5 rounded text-sm inline-flex items-center gap-1.5"
          style={ghostBtn}
        >
          <Icon name="refresh" size={15} /> Actualiser
        </button>
        <button
          onClick={() => setWizard({ acteur: null })}
          className="ml-auto px-4 py-2.5 rounded text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110"
          style={primaryBtn}
        >
          <Icon name="plus" size={15} /> Nouvel acteur
        </button>
      </div>

      <div className="rounded-lg overflow-x-auto" style={card}>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: "var(--secondary)" }}>
              {["Acteur", "Contact", "Rôle", "Statut", ""].map((h) => (
                <th
                  key={h}
                  className="text-left px-4 py-3 text-xs font-medium"
                  style={muted}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-10 text-center"
                  style={muted}
                >
                  Chargement…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <EmptyState icon="users">
                    Aucun acteur ne correspond à ces filtres.
                  </EmptyState>
                </td>
              </tr>
            ) : (
              rows.map((a, i) => {
                const r = roleOf(a)
                return (
                  <tr
                    key={a.idActeur}
                    style={{
                      borderTop: i > 0 ? "1px solid var(--border)" : undefined,
                    }}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar
                          name={a.personne?.nomComplet || a.nomUtilisateur}
                        />
                        <div className="min-w-0">
                          <p className="font-medium truncate">
                            {a.personne?.nomComplet || a.nomUtilisateur}
                          </p>
                          <p
                            className="text-xs"
                            style={{ ...muted, fontFamily: "var(--font-mono)" }}
                          >
                            @{a.nomUtilisateur} · #{a.idActeur}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs" style={muted}>
                      <p>{a.personne?.email || "—"}</p>
                      <p>{a.personne?.telephone || ""}</p>
                    </td>
                    <td className="px-4 py-3">
                      {r ? (
                        <Pill tone={r.isSystem ? "warning" : "primary"}>
                          {r.isSystem && <Icon name="lock" size={11} />}
                          {r.code}
                        </Pill>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Pill tone={a.actif ? "success" : "danger"}>
                        {a.actif ? "actif" : "inactif"}
                      </Pill>
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex justify-end">
                        <IconButton
                          icon="eye"
                          label="Voir"
                          onClick={() => setSelected(a)}
                        />
                        <IconButton
                          icon="edit"
                          label="Modifier"
                          onClick={() => setWizard({ acteur: a })}
                        />
                        <IconButton
                          icon="power"
                          label={a.actif ? "Désactiver" : "Activer"}
                          color={a.actif ? "#f87171" : "#4ade80"}
                          onClick={() => setToggling(a)}
                        />
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={safePage}
        totalPages={totalPages}
        total={filtered.length}
        unit="acteur"
        onPage={setPage}
      />

      {selected &&
        (() => {
          const r = roleOf(selected)
          return (
            <Modal
              title={selected.personne?.nomComplet || selected.nomUtilisateur}
              onClose={() => setSelected(null)}
              footer={
                <>
                  <button
                    onClick={() => setSelected(null)}
                    className="px-4 py-2 rounded text-sm"
                    style={ghostBtn}
                  >
                    Fermer
                  </button>
                  <button
                    onClick={() => {
                      setWizard({ acteur: selected })
                      setSelected(null)
                    }}
                    className="px-5 py-2 rounded text-sm font-medium"
                    style={primaryBtn}
                  >
                    Modifier
                  </button>
                </>
              }
            >
              <div className="grid grid-cols-2 gap-3">
                {detail("Nom d'utilisateur", selected.nomUtilisateur, "users")}
                {detail("Identifiant", `#${selected.idActeur}`, "tag")}
                {detail("E-mail", selected.personne?.email ?? "", "file")}
                {detail(
                  "Téléphone",
                  selected.personne?.telephone ?? "",
                  "file",
                )}
                {detail("CIN", selected.personne?.cin ?? "", "lock")}
                {detail(
                  "Rôle",
                  r ? `${r.designationRole} (${r.code})` : "",
                  "shield",
                )}
              </div>
              {selected.idActeur && (
                <div className="mt-4">
                  <p
                    className="text-xs uppercase tracking-wider mb-2"
                    style={muted}
                  >
                    Périmètre d'accès
                  </p>
                  <ActeurPerimetreSection
                    idActeur={selected.idActeur}
                    editable={false}
                  />
                </div>
              )}
              {r?.permissions?.length ? (
                <div className="mt-4">
                  <p
                    className="text-xs uppercase tracking-wider mb-2"
                    style={muted}
                  >
                    Permissions
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {r.permissions.map(
                      (
                        p: boolean | ReactElement<unknown, string | JSXElementConstructor<any>> | Iterable<ReactNode> | Promise<string | number | bigint | boolean | ReactPortal | ReactElement<unknown, string | JSXElementConstructor<any>> | Iterable<ReactNode> | null | undefined> | Key | null | undefined,
                      ) => (
                        <Pill key={p} tone="primary">
                          {p}
                        </Pill>
                      ),
                    )}
                  </div>
                </div>
              ) : null}
            </Modal>
          )
        })()}

      {wizard && (
        <UserWizardModal
          initial={wizard.acteur}
          roles={roles}
          onClose={() => setWizard(null)}
          onSaved={onReload}
        />
      )}

      {toggling && (
        <ConfirmModal
          title={toggling.actif ? "Désactiver le compte" : "Activer le compte"}
          message={
            <>
              Voulez-vous {toggling.actif ? "désactiver" : "activer"} le compte{" "}
              <strong>{toggling.nomUtilisateur}</strong> ?
            </>
          }
          confirmLabel={toggling.actif ? "Désactiver" : "Activer"}
          danger={toggling.actif}
          busy={busy}
          onConfirm={confirmToggle}
          onClose={() => setToggling(null)}
        />
      )}
    </div>
  )
}
