import { useEffect, useState } from "react"
import api, { getErrorMessage } from "../services/api"
import {
  profileService,
  type ActeurApi,
  type ActeurCreatePayload,
  type RoleActeur,
} from "../services/profileService"
import {
  acteurAccesService,
  type AccesWriteRequest,
} from "../services/acteurAccesService"
import type { IconName } from "./mediatheque/config"
import {
  Field,
  Icon,
  Modal,
  StepBar,
  Switch,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "./mediatheque/ui"
import { ErrorBanner, Pill } from "./adminUi"
import PerimetreEditor from "./acteurs/PerimetreEditor"
import { ActeurPerimetreSection } from "./acteurs/ActeurPerimetreSection"

/* ═════════════ Permissions ═════════════ */
export const PERMISSIONS = [
  "ALL",
  "PROGRAMME_READ",
  "PROGRAMME_WRITE",
  "ACTIVITE_READ",
  "ACTIVITE_WRITE",
  "BENEFICIAIRE_READ",
  "BENEFICIAIRE_WRITE",
  "GROUPEMENT_READ",
  "GROUPEMENT_WRITE",
  "LOCALISATION_READ",
  "LOCALISATION_WRITE",
  "VALEUR_READ",
  "VALEUR_WRITE",
  "ATTRIBUT_READ",
  "ATTRIBUT_WRITE",
  "MEDIA_READ",
  "MEDIA_WRITE",
  "LICENCE_READ",
  "LICENCE_WRITE",
  "COMMANDE_READ",
  "COMMANDE_WRITE",
  "TARIF_READ",
  "TARIF_WRITE",
  "PAIEMENT_WRITE",
  "IMPORT_EXCEL",
  "EXPORT_CSV",
  "ANALYTICS_READ",
  "AUDIT_READ",
  "ACTEUR_READ",
  "ACTEUR_WRITE",
  "ROLE_WRITE",
  "NOTIFICATION_READ",
  "NOTIFICATION_WRITE",
] as const
export type Permission = typeof PERMISSIONS[number]

export const PERM_GROUPS: {
  label: string
  icon: IconName
  perms: Permission[]
}[] = [
  { label: "Global", icon: "star", perms: ["ALL"] },
  {
    label: "Programmes / Activités",
    icon: "folder",
    perms: [
      "PROGRAMME_READ",
      "PROGRAMME_WRITE",
      "ACTIVITE_READ",
      "ACTIVITE_WRITE",
    ],
  },
  {
    label: "Données terrain",
    icon: "globe",
    perms: [
      "BENEFICIAIRE_READ",
      "BENEFICIAIRE_WRITE",
      "GROUPEMENT_READ",
      "GROUPEMENT_WRITE",
      "LOCALISATION_READ",
      "LOCALISATION_WRITE",
    ],
  },
  {
    label: "Valeurs et attributs",
    icon: "tag",
    perms: ["VALEUR_READ", "VALEUR_WRITE", "ATTRIBUT_READ", "ATTRIBUT_WRITE"],
  },
  {
    label: "Import / Export",
    icon: "chart",
    perms: ["IMPORT_EXCEL", "EXPORT_CSV", "ANALYTICS_READ"],
  },
  {
    label: "Vitrine : médias et licences",
    icon: "image",
    perms: ["MEDIA_READ", "MEDIA_WRITE", "LICENCE_READ", "LICENCE_WRITE"],
  },
  {
    label: "Vitrine : boutique",
    icon: "cart",
    perms: [
      "TARIF_READ",
      "TARIF_WRITE",
      "COMMANDE_READ",
      "COMMANDE_WRITE",
      "PAIEMENT_WRITE",
    ],
  },
  {
    label: "Administration",
    icon: "shield",
    perms: [
      "AUDIT_READ",
      "ACTEUR_READ",
      "ACTEUR_WRITE",
      "ROLE_WRITE",
      "NOTIFICATION_READ",
      "NOTIFICATION_WRITE",
    ],
  },
]

export function PermissionCheckboxes({
  selected,
  onToggle,
  disabled = false,
}: {
  selected: string[]
  onToggle: (p: string) => void
  disabled?: boolean
}) {
  const hasAll = selected.includes("ALL")
  return (
    <div className="space-y-3">
      {PERM_GROUPS.map((g) => (
        <div
          key={g.label}
          className="rounded-lg p-3"
          style={{
            background: "var(--secondary)",
            border: "1px solid var(--border)",
          }}
        >
          <div className="flex items-center justify-between mb-2">
            <p
              className="text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2"
              style={muted}
            >
              <Icon name={g.icon} size={14} /> {g.label}
            </p>
            {g.perms.length > 1 && !disabled && (
              <button
                type="button"
                onClick={() =>
                  g.perms.forEach((p) => {
                    if (!selected.includes(p)) onToggle(p)
                  })
                }
                className="text-[10px] px-1.5 py-0.5 rounded"
                style={ghostBtn}
              >
                Tout cocher
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {g.perms.map((p) => {
              const checked = hasAll || selected.includes(p)
              return (
                <label
                  key={p}
                  className="flex items-center gap-2 px-2 py-1.5 rounded text-xs cursor-pointer"
                  style={{
                    background: checked ? "var(--card)" : "transparent",
                    border: `1px solid ${
                      checked ? "var(--primary)" : "var(--border)"
                    }`,
                    opacity: disabled && !checked ? 0.5 : 1,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled || (hasAll && p !== "ALL")}
                    onChange={() => onToggle(p)}
                  />
                  <span
                    className={p === "ALL" ? "font-bold" : ""}
                    style={{
                      fontFamily: "var(--font-mono)",
                      color: checked ? "var(--primary)" : "var(--foreground)",
                    }}
                  >
                    {p}
                  </span>
                </label>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/* ═════════════ Assistant « Acteur » (3 étapes) ═════════════ */
const USER_STEPS = [
  { key: "identity", label: "Identité" },
  { key: "access", label: "Compte et rôle" },
  { key: "scope", label: "Niveau d'intervention" },
] as const

export function UserWizardModal({
  initial,
  roles,
  onClose,
  onSaved,
}: {
  initial: ActeurApi | null
  roles: RoleActeur[]
  onClose: () => void
  onSaved: () => void
}) {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({
    nomComplet: initial?.personne?.nomComplet ?? "",
    email: initial?.personne?.email ?? "",
    telephone: initial?.personne?.telephone ?? "",
    cin: initial?.personne?.cin ?? "",
    nomUtilisateur: initial?.nomUtilisateur ?? "",
    motDePasse: "",
    idRoleActeur:
      initial?.role?.idRoleActeur ??
      initial?.roleActeur?.idRoleActeur ??
      roles[0]?.idRoleActeur ??
      0,
    actif: initial?.actif ?? true,
    acces: [] as AccesWriteRequest[],
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // En modification : évite d'écraser le périmètre si son chargement a échoué.
  const [accesLoaded, setAccesLoaded] = useState(!initial)
  const set = <K extends keyof typeof form>(k: K, v: typeof form[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  /* Modification : charge le périmètre propre de l'acteur (hors héritage du rôle) */
  useEffect(() => {
    if (!initial) return
    let cancelled = false
    acteurAccesService
      .list(initial.idActeur)
      .then((l) => {
        if (cancelled) return
        setForm((f) => ({
          ...f,
          acces: l
            .filter((e) => e.source !== "ROLE")
            .map((e) => ({
              typeAcces: e.typeAcces,
              idCible: e.idCible,
              inclureEnfants: e.inclureEnfants,
            })),
        }))
        setAccesLoaded(true)
      })
      .catch((e) => {
        if (!cancelled) setErr(getErrorMessage(e))
      })
    return () => {
      cancelled = true
    }
  }, [initial])

  const selectedRole = roles.find(
    (r) => r.idRoleActeur === Number(form.idRoleActeur),
  )
  const roleIsGlobal =
    !!selectedRole?.accesGlobal ||
    ((selectedRole?.permissions ?? []) as string[]).includes("ALL")

  const stepError = (s: number): string | null => {
    if (s === 0) {
      if (!form.nomComplet.trim()) return "Le nom complet est obligatoire."
      if (form.email.trim() && !EMAIL_RE.test(form.email.trim()))
        return "Adresse e-mail invalide."
    }
    if (s === 1) {
      if (!form.nomUtilisateur.trim())
        return "Le nom d'utilisateur est obligatoire."
      if (!initial && form.motDePasse.length < 8)
        return "Mot de passe : 8 caractères minimum."
      if (!form.idRoleActeur) return "Choisissez un rôle."
    }
    if (s === 2 && !roleIsGlobal) {
      if (!form.acces.some((a) => a.typeAcces === "PROGRAMME"))
        return "Sélectionnez au moins un programme."
      if (!form.acces.some((a) => a.typeAcces === "LOCALISATION"))
        return "Sélectionnez au moins une localisation."
    }
    return null
  }
  const blocking = stepError(step)
  let maxReachable = 0
  while (
    maxReachable < USER_STEPS.length - 1 &&
    stepError(maxReachable) === null
  )
    maxReachable++

  const submit = async () => {
    setBusy(true)
    setErr(null)
    const personne = {
      nomComplet: form.nomComplet.trim(),
      email: form.email.trim() || null,
      telephone: form.telephone.trim() || null,
      cin: form.cin.trim() || null,
    }
    try {
      if (initial) {
        await profileService.updateActeur(initial.idActeur, {
          actif: form.actif,
          idRoleActeur: Number(form.idRoleActeur),
          personne,
        })
        if (accesLoaded)
          await acteurAccesService.replace(initial.idActeur, form.acces)
      } else {
        const payload: ActeurCreatePayload = {
          nomUtilisateur: form.nomUtilisateur.trim(),
          motDePasse: form.motDePasse,
          actif: form.actif,
          idRoleActeur: Number(form.idRoleActeur),
          personne,
          accesInitiaux: form.acces,
        }
        await profileService.createActeur(payload) // (le payload n'est pas écrit dans la console : il contient le mot de passe)
      }
      onSaved()
      onClose()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur serveur")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={initial ? `Modifier ${initial.nomUtilisateur}` : "Nouvel acteur"}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded text-sm"
            style={ghostBtn}
          >
            Annuler
          </button>
          {step > 0 && (
            <button
              onClick={() => setStep(step - 1)}
              className="px-4 py-2 rounded text-sm"
              style={ghostBtn}
            >
              Retour
            </button>
          )}
          {step < USER_STEPS.length - 1 ? (
            <button
              onClick={() => setStep(step + 1)}
              disabled={!!blocking}
              className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
              style={primaryBtn}
            >
              Continuer
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={!!blocking || busy}
              className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
              style={primaryBtn}
            >
              {busy ? "…" : initial ? "Enregistrer" : "Créer l'acteur"}
            </button>
          )}
        </>
      }
    >
      <div className="mb-5">
        <StepBar
          steps={USER_STEPS}
          current={step}
          maxReachable={maxReachable}
          onGo={setStep}
        />
      </div>
      {err && (
        <div className="mb-4">
          <ErrorBanner>{err}</ErrorBanner>
        </div>
      )}

      {step === 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <Field label="Nom complet *">
              <input
                value={form.nomComplet}
                onChange={(e) => set("nomComplet", e.target.value)}
                className={inputCls}
                style={inputStyle}
              />
            </Field>
          </div>
          <Field label="E-mail">
            <input
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              className={inputCls}
              style={inputStyle}
            />
          </Field>
          <Field label="Téléphone">
            <input
              value={form.telephone}
              onChange={(e) => set("telephone", e.target.value)}
              className={inputCls}
              style={inputStyle}
            />
          </Field>
          <Field label="CIN">
            <input
              value={form.cin}
              onChange={(e) => set("cin", e.target.value)}
              className={inputCls}
              style={{ ...inputStyle, fontFamily: "var(--font-mono)" }}
            />
          </Field>
        </div>
      )}

      {step === 1 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Nom d'utilisateur *">
            <input
              value={form.nomUtilisateur}
              onChange={(e) => set("nomUtilisateur", e.target.value)}
              disabled={!!initial}
              className={`${inputCls} disabled:opacity-50`}
              style={inputStyle}
            />
          </Field>
          {!initial && (
            <Field label="Mot de passe *" hint="8 caractères minimum.">
              <input
                type="password"
                value={form.motDePasse}
                onChange={(e) => set("motDePasse", e.target.value)}
                className={inputCls}
                style={inputStyle}
              />
            </Field>
          )}
          <div className="sm:col-span-2">
            <Field label="Rôle *">
              <select
                value={form.idRoleActeur}
                onChange={(e) => set("idRoleActeur", Number(e.target.value))}
                className={inputCls}
                style={inputStyle}
              >
                <option value={0}>— Choisir un rôle —</option>
                {roles.map((r) => (
                  <option key={r.idRoleActeur} value={r.idRoleActeur}>
                    {r.code} — {r.designationRole}
                    {r.isSystem ? " (système)" : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Switch
              checked={form.actif}
              onChange={(v: any) => set("actif", v)}
              label="Compte actif"
              desc="Un compte inactif ne peut plus se connecter."
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <p className="text-xs" style={muted}>
            Définissez où et sur quoi cet acteur intervient.
            {roleIsGlobal &&
              " Le rôle choisi a un accès global : ce périmètre est facultatif."}
          </p>
          <PerimetreEditor
            value={form.acces}
            onChange={(v) => set("acces", v)}
          />
          {initial && (
            <div>
              <p
                className="text-[10px] uppercase tracking-wider mb-1.5"
                style={muted}
              >
                Hérité du rôle (lecture seule)
              </p>
              <ActeurPerimetreSection
                idActeur={initial.idActeur}
                editable={false}
              />
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

/* ═════════════ Assistant « Rôle » (3 étapes) ═════════════ */
const ROLE_STEPS = [
  { key: "infos", label: "Informations" },
  { key: "perms", label: "Permissions" },
  { key: "recap", label: "Récapitulatif" },
] as const

export function RoleWizardModal({
  initial,
  onClose,
  onSaved,
}: {
  initial: RoleActeur | null
  onClose: () => void
  onSaved: () => void
}) {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({
    code: initial?.code ?? "",
    designationRole: initial?.designationRole ?? "",
    description: initial?.description ?? "",
    accesGlobal: initial?.accesGlobal ?? false,
    includeChildren: initial?.includeChildren ?? true,
    niveauHierarchique: initial?.niveauHierarchique ?? 1,
    permissions: (initial?.permissions ?? []) as string[],
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = <K extends keyof typeof form>(k: K, v: typeof form[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  const togglePerm = (p: string) =>
    setForm((f) => {
      if (p === "ALL")
        return {
          ...f,
          permissions: f.permissions.includes("ALL") ? [] : ["ALL"],
        }
      const without = f.permissions.filter((x) => x !== "ALL")
      return {
        ...f,
        permissions: without.includes(p)
          ? without.filter((x) => x !== p)
          : [...without, p],
      }
    })

  const stepError = (s: number): string | null => {
    if (s === 0 && (!form.code.trim() || !form.designationRole.trim()))
      return "Code et désignation obligatoires."
    if (s === 1 && form.permissions.length === 0)
      return "Sélectionnez au moins une permission."
    return null
  }
  const blocking = step < 2 ? stepError(step) : null
  let maxReachable = 0
  while (
    maxReachable < ROLE_STEPS.length - 1 &&
    stepError(maxReachable) === null
  )
    maxReachable++

  const submit = async () => {
    setBusy(true)
    setErr(null)
    const body = {
      code: form.code.trim().toUpperCase(),
      designationRole: form.designationRole.trim(),
      description: form.description.trim() || null,
      accesGlobal: form.accesGlobal,
      includeChildren: form.includeChildren,
      niveauHierarchique: Number(form.niveauHierarchique),
      permissions: form.permissions,
    }
    try {
      if (initial)
        await api.put(`/api/role-acteurs/${initial.idRoleActeur}`, body)
      else await api.post("/api/role-acteurs", { ...body, isSystem: false })
      onSaved()
      onClose()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={initial ? `Modifier le rôle ${initial.code}` : "Nouveau rôle"}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded text-sm"
            style={ghostBtn}
          >
            Annuler
          </button>
          {step > 0 && (
            <button
              onClick={() => setStep(step - 1)}
              className="px-4 py-2 rounded text-sm"
              style={ghostBtn}
            >
              Retour
            </button>
          )}
          {step < ROLE_STEPS.length - 1 ? (
            <button
              onClick={() => setStep(step + 1)}
              disabled={!!blocking}
              className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
              style={primaryBtn}
            >
              Continuer
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={busy}
              className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
              style={primaryBtn}
            >
              {busy ? "…" : initial ? "Enregistrer le rôle" : "Créer le rôle"}
            </button>
          )}
        </>
      }
    >
      <div className="mb-5">
        <StepBar
          steps={ROLE_STEPS}
          current={step}
          maxReachable={maxReachable}
          onGo={setStep}
        />
      </div>
      {err && (
        <div className="mb-4">
          <ErrorBanner>{err}</ErrorBanner>
        </div>
      )}

      {step === 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Code *" hint="Ex. ACTEUR_DIANA">
            <input
              value={form.code}
              onChange={(e) => set("code", e.target.value)}
              disabled={!!initial?.isSystem}
              className={`${inputCls} disabled:opacity-50`}
              style={inputStyle}
            />
          </Field>
          <Field label="Désignation *" hint="Ex. Acteur Diana">
            <input
              value={form.designationRole}
              onChange={(e) => set("designationRole", e.target.value)}
              className={inputCls}
              style={inputStyle}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Description">
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                className={`${inputCls} resize-none`}
                style={inputStyle}
              />
            </Field>
          </div>
          <Field
            label="Niveau hiérarchique"
            hint="0 = super admin, 100 = terrain."
          >
            <input
              type="number"
              value={form.niveauHierarchique}
              onChange={(e) =>
                set("niveauHierarchique", Number(e.target.value))
              }
              className={inputCls}
              style={inputStyle}
            />
          </Field>
          <div>
            <Switch
              checked={form.accesGlobal}
              onChange={(v: any) => set("accesGlobal", v)}
              label="Accès global"
              desc="Voit toutes les données."
            />
            <Switch
              checked={form.includeChildren}
              onChange={(v: any) => set("includeChildren", v)}
              label="Inclure les enfants"
              desc="Une région inclut ses districts."
            />
          </div>
        </div>
      )}

      {step === 1 && (
        <div>
          <p
            className="text-xs font-semibold mb-3 uppercase tracking-wider"
            style={muted}
          >
            Permissions ({form.permissions.length})
            {form.permissions.includes("ALL") && " — ALL = tous les droits"}
          </p>
          <PermissionCheckboxes
            selected={form.permissions}
            onToggle={togglePerm}
          />
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div
              className="p-3 rounded"
              style={{ background: "var(--secondary)" }}
            >
              <p className="text-[10px] uppercase" style={muted}>
                Code
              </p>
              <p style={{ fontFamily: "var(--font-mono)" }}>
                {form.code.trim().toUpperCase()}
              </p>
            </div>
            <div
              className="p-3 rounded"
              style={{ background: "var(--secondary)" }}
            >
              <p className="text-[10px] uppercase" style={muted}>
                Désignation
              </p>
              <p>{form.designationRole}</p>
            </div>
            <div
              className="p-3 rounded"
              style={{ background: "var(--secondary)" }}
            >
              <p className="text-[10px] uppercase" style={muted}>
                Niveau
              </p>
              <p>{form.niveauHierarchique}</p>
            </div>
            <div
              className="p-3 rounded flex flex-wrap gap-1.5 items-center"
              style={{ background: "var(--secondary)" }}
            >
              <Pill tone={form.accesGlobal ? "warning" : "muted"}>
                {form.accesGlobal ? "accès global" : "accès limité"}
              </Pill>
              {form.includeChildren && <Pill>inclut les enfants</Pill>}
            </div>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wider mb-2" style={muted}>
              {form.permissions.length} permission(s)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {form.permissions.map((p) => (
                <Pill key={p} tone="primary">
                  {p}
                </Pill>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
