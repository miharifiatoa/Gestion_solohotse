import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useApp } from "../context/AppContext"
import { profileService, type Profil, type ActeurApi } from "../services/profileService"
import { getErrorMessage } from "../services/api"
import {
  notificationService,
  type NotificationDto,
  type NotificationType,
} from "../services/notificationService"
import { acteurAccesService, type AccesEntry } from "../services/acteurAccesService"
import {
  Icon, ghostBtn, inputCls, inputStyle, muted, primaryBtn,
} from "../components/mediatheque/ui"
import { EmptyState, ErrorBanner, Pill, SearchInput, card } from "../components/adminUi"
import { useToast } from "../components/Toast"
import type { IconName } from "../components/mediatheque/config"

type TabKey = "compte" | "securite" | "acces" | "equipe" | "notifications"

const TYPE_LABELS: Record<NotificationType, string> = {
  MEDIA_SOUMIS: "Média soumis", MEDIA_VALIDE: "Média validé", MEDIA_REJETE: "Média rejeté",
  MEDIA_PRET: "Média prêt", MEDIA_ECHEC: "Échec média", MEDIA_SUPPRIME: "Média supprimé",
  SERIE_AJOUT: "Série", SYSTEME: "Système",
}
const TYPE_ICONS: Record<NotificationType, IconName> = {
  MEDIA_SOUMIS: "upload", MEDIA_VALIDE: "check", MEDIA_REJETE: "x", MEDIA_PRET: "image",
  MEDIA_ECHEC: "alert", MEDIA_SUPPRIME: "trash", SERIE_AJOUT: "book", SYSTEME: "log",
}
const ACCES_LABEL: Record<string, string> = {
  PROGRAMME: "Programmes", ACTIVITE: "Activités", LOCALISATION: "Zones",
  GROUPEMENT: "Groupements", NIVEAU: "Niveaux",
}

/* ═════════ Briques ═════════ */
function Field({ label, value, onChange, type = "text", readOnly, mono, hint }: {
  label: string; value: string; onChange?: (v: string) => void; type?: string
  readOnly?: boolean; mono?: boolean; hint?: string
}) {
  return (
    <div>
      <label className="block text-xs mb-1.5" style={muted}>{label}</label>
      <input type={type} value={value} readOnly={readOnly}
        onChange={(e) => onChange?.(e.target.value)}
        className={`${inputCls} ${readOnly ? "opacity-60 cursor-not-allowed" : ""}`}
        style={{ ...inputStyle, fontFamily: mono ? "var(--font-mono)" : undefined }} />
      {hint && <p className="text-[10px] mt-1" style={muted}>{hint}</p>}
    </div>
  )
}

function Panel({ title, subtitle, children, right }: {
  title: string; subtitle?: string; children: ReactNode; right?: ReactNode
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl leading-tight" style={{ fontFamily: "var(--font-serif)" }}>{title}</h2>
          {subtitle && <p className="text-xs mt-0.5" style={muted}>{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  )
}

function Stat({ icon, label, value, tone }: { icon: IconName; label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="p-3 rounded-xl" style={card}>
      <span className="text-[10px] uppercase tracking-wider inline-flex items-center gap-1.5" style={muted}>
        <Icon name={icon} size={12} /> {label}
      </span>
      <span className="block text-xl mt-1" style={{ fontFamily: "var(--font-mono)", color: tone ?? "var(--primary)" }}>
        {typeof value === "number" ? value.toLocaleString("fr-FR") : value}
      </span>
    </div>
  )
}

/** Règles et force d'un mot de passe */
function pwdRules(p: string) {
  const rules = [
    { ok: p.length >= 8, label: "8 caractères minimum" },
    { ok: /[A-Z]/.test(p) && /[a-z]/.test(p), label: "Majuscule et minuscule" },
    { ok: /\d/.test(p), label: "Un chiffre" },
    { ok: /[^A-Za-z0-9]/.test(p), label: "Un symbole (recommandé)" },
  ]
  return { rules, score: rules.filter((r) => r.ok).length }
}

/* ═════════ Page ═════════ */
export default function ProfilePage() {
  const {
    user, setUser, hasPermission, unreadCount, refreshNotifications,
    acces, refreshAcces, orders, magazineOrders, setPage, setSelectedActeurId,
  } = useApp()
  const { toast } = useToast()

  const isBackendUser = !!user?.id
  const isProjet = !/photograph|client/i.test(String(user?.role ?? ""))
  const canNotify = hasPermission("NOTIFICATION_WRITE")
  const canSeeEquipe = hasPermission("ACTEUR_READ")
  const canSeeNotifs = !isProjet || hasPermission("NOTIFICATION_READ")

  const TABS: { key: TabKey; label: string; icon: IconName; visible: boolean; badge?: number }[] = [
    { key: "compte", label: "Mon compte", icon: "users", visible: true },
    { key: "securite", label: "Sécurité", icon: "lock", visible: isBackendUser },
    { key: "acces", label: "Mes accès", icon: "globe", visible: isProjet && isBackendUser },
    { key: "equipe", label: "Équipe", icon: "users", visible: canSeeEquipe },
    { key: "notifications", label: "Notifications", icon: "log", visible: isBackendUser && canSeeNotifs, badge: unreadCount },
  ]
  const tabs = TABS.filter((t) => t.visible)
  const [tab, setTab] = useState<TabKey>("compte")
  const active: TabKey = tabs.some((t) => t.key === tab) ? tab : "compte"
  const [collapsed, setCollapsed] = useState(false)

  /* ── Compte ── */
  const [profil, setProfil] = useState<Profil | null>(null)
  const [form, setForm] = useState({ nomComplet: "", email: "", telephone: "" })
  const [loading, setLoading] = useState(isBackendUser)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isBackendUser) return
    profileService.get()
      .then((p) => {
        setProfil(p)
        setForm({ nomComplet: p.nomComplet ?? "", email: p.email ?? "", telephone: p.telephone ?? "" })
      })
      .catch((e) => setError(getErrorMessage(e)))
      .finally(() => setLoading(false))
  }, [isBackendUser])

  const dirty = !!profil && (
    form.nomComplet !== (profil.nomComplet ?? "") ||
    form.email !== (profil.email ?? "") ||
    form.telephone !== (profil.telephone ?? ""))

  const handleSave = async () => {
    if (!form.nomComplet.trim()) return setError("Le nom complet est obligatoire.")
    setSaving(true); setError(null)
    try {
      const p = await profileService.update(form)
      setProfil(p)
      setUser({ ...user!, name: p.nomComplet || p.nomUtilisateur, email: p.email ?? "" })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (e) { setError(getErrorMessage(e)) } finally { setSaving(false) }
  }

  /* ── Mot de passe ── */
  const [pwd, setPwd] = useState({ ancien: "", nouveau: "", confirm: "" })
  const [pwdSaving, setPwdSaving] = useState(false)
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const strength = pwdRules(pwd.nouveau)
  const strengthColor = ["#f87171", "#f87171", "#fbbf24", "#34d399", "#34d399"][strength.score]

  const handlePassword = async () => {
    if (!pwd.ancien) return setPwdMsg({ ok: false, text: "Saisissez votre mot de passe actuel." })
    if (pwd.nouveau.length < 8) return setPwdMsg({ ok: false, text: "8 caractères minimum." })
    if (pwd.nouveau !== pwd.confirm) return setPwdMsg({ ok: false, text: "Les mots de passe ne correspondent pas." })
    setPwdSaving(true); setPwdMsg(null)
    try {
      await profileService.changePassword(pwd.ancien, pwd.nouveau)
      setPwd({ ancien: "", nouveau: "", confirm: "" })
      setPwdMsg({ ok: true, text: "Mot de passe modifié." })
      setUser({ ...user!, isFirstLogin: false })
    } catch (e) { setPwdMsg({ ok: false, text: getErrorMessage(e) }) } finally { setPwdSaving(false) }
  }

  /* ── Accès (chargé à l'ouverture de l'onglet) ── */
  const [entries, setEntries] = useState<AccesEntry[] | null>(null)
  const [accErr, setAccErr] = useState<string | null>(null)
  useEffect(() => {
    if (active !== "acces" || !user?.id || entries) return
    Promise.all([
      acteurAccesService.list(user.id),
      acteurAccesService.roleAcces(user.id).catch(() => [] as AccesEntry[]),
      refreshAcces().catch(() => {}),
    ])
      .then(([own, role]) => setEntries([...role, ...own]))
      .catch((e) => setAccErr(getErrorMessage(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, user?.id])

  const accesGroups = useMemo(() => {
    const m = new Map<string, AccesEntry[]>()
    ;(entries ?? []).forEach((e) => m.set(e.typeAcces, [...(m.get(e.typeAcces) ?? []), e]))
    return Array.from(m.entries())
  }, [entries])

  /* ── Équipe ── */
  const [equipe, setEquipe] = useState<ActeurApi[] | null>(null)
  const [eq, setEq] = useState("")
  useEffect(() => {
    if (active !== "equipe" || equipe) return
    profileService.listActeurs()
      .then((a) => setEquipe(a.filter((x) => x.idActeur !== user?.id)))
      .catch(() => setEquipe([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  const equipeFiltered = useMemo(() => {
    const q = eq.toLowerCase().trim()
    return (equipe ?? []).filter((a) =>
      !q || `${a.nomUtilisateur} ${a.personne?.nomComplet ?? ""} ${a.personne?.email ?? ""} ${(a.role ?? a.roleActeur)?.designationRole ?? ""}`
        .toLowerCase().includes(q))
  }, [equipe, eq])

  const openActeur = (id: number) => { setSelectedActeurId(id); setPage("acteurDetail") }

  /* ── Notifications ── */
  const [notifs, setNotifs] = useState<NotificationDto[] | null>(null)
  const [nFilter, setNFilter] = useState<"all" | "unread">("all")
  const [showCreate, setShowCreate] = useState(false)
  const [nForm, setNForm] = useState<{ type: NotificationType; audience: "ADMIN" | "TOUS"; titre: string; message: string }>(
    { type: "SYSTEME", audience: "TOUS", titre: "", message: "" })
  const [nSending, setNSending] = useState(false)

  const loadNotifs = () =>
    notificationService.inbox(0, 50).then((p) => setNotifs(p.content ?? [])).catch(() => setNotifs([]))
  useEffect(() => {
    if (active === "notifications" && !notifs) void loadNotifs()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  const nonLues = (notifs ?? []).filter((n) => !n.lue).length
  const shownNotifs = (notifs ?? []).filter((n) => nFilter === "all" || !n.lue)

  const marquerLue = async (id: number) => {
    try {
      await notificationService.marquerLue(id)
      setNotifs((p) => (p ?? []).map((n) => (n.idNotification === id ? { ...n, lue: true } : n)))
      void refreshNotifications(0, 50)
    } catch (e) { toast(getErrorMessage(e), "error") }
  }
  const marquerToutes = async () => {
    try {
      await notificationService.marquerToutesLues()
      setNotifs((p) => (p ?? []).map((n) => ({ ...n, lue: true })))
      void refreshNotifications(0, 50)
      toast("Toutes les notifications sont lues.", "success")
    } catch (e) { toast(getErrorMessage(e), "error") }
  }
  const envoyer = async () => {
    if (!nForm.titre.trim()) return toast("Le titre est obligatoire.", "error")
    setNSending(true)
    try {
      await notificationService.create({ ...nForm, titre: nForm.titre.trim(), message: nForm.message.trim() || null })
      setNForm({ type: "SYSTEME", audience: "TOUS", titre: "", message: "" })
      setShowCreate(false)
      await loadNotifs()
      void refreshNotifications(0, 50)
      toast("Notification envoyée.", "success")
    } catch (e) { toast(getErrorMessage(e), "error") } finally { setNSending(false) }
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-6 py-20 text-center">
        <p className="text-3xl mb-3" style={{ fontFamily: "var(--font-serif)" }}>Non connecté</p>
        <p className="text-sm" style={muted}>Veuillez vous connecter pour accéder à votre profil.</p>
      </div>
    )
  }

  const totalAchats = orders.length + magazineOrders.length
  const nomAffiche = profil?.nomComplet || user.name

  /* ═════════ Rendu ═════════ */
  return (
    <div className="flex overflow-hidden" style={{ height: "calc(100dvh - var(--nav-h, 64px))" }}>
      {/* ── Barre latérale fixe ── */}
      <aside className={`flex-shrink-0 border-r flex flex-col h-full overflow-hidden transition-all duration-300 ${collapsed ? "w-[64px]" : "w-[260px] lg:w-[290px]"}`}
        style={{ background: "var(--card)", borderColor: "var(--border)" }}>
        <div className="p-4 border-b flex items-center gap-3" style={{ borderColor: "var(--border)" }}>
          <img src={user.avatar} alt="" className="w-11 h-11 rounded-full object-cover flex-shrink-0"
            style={{ border: "2px solid var(--primary)" }} />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate">{nomAffiche}</p>
              <p className="text-[10px] uppercase tracking-wider truncate" style={{ ...muted, fontFamily: "var(--font-mono)" }}>
                {user.roleCode || user.role}
              </p>
            </div>
          )}
          <button onClick={() => setCollapsed(!collapsed)} className="w-7 h-7 rounded flex items-center justify-center flex-shrink-0"
            style={{ background: "var(--secondary)", border: "1px solid var(--border)" }}
            aria-label={collapsed ? "Déplier" : "Replier"}>
            <Icon name={collapsed ? "chevR" : "chevL"} size={14} />
          </button>
        </div>

        <nav className="px-2 py-3 space-y-0.5" aria-label="Navigation du profil">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} title={collapsed ? t.label : undefined}
              aria-current={active === t.key ? "page" : undefined}
              className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center gap-3 transition-colors hover:brightness-125 ${collapsed ? "justify-center" : ""}`}
              style={{
                background: active === t.key ? "var(--secondary)" : "transparent",
                color: active === t.key ? "var(--foreground)" : "var(--muted-foreground)",
                borderLeft: `2px solid ${active === t.key ? "var(--primary)" : "transparent"}`,
              }}>
              <Icon name={t.icon} size={16} />
              {!collapsed && <span className="flex-1 truncate">{t.label}</span>}
              {!collapsed && !!t.badge && t.badge > 0 && <Pill tone="danger">{t.badge > 99 ? "99+" : t.badge}</Pill>}
            </button>
          ))}
        </nav>

        {!collapsed && (
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 border-t" style={{ borderColor: "var(--border)" }}>
            <div className="flex flex-wrap gap-1">
              <Pill tone={profil?.actif === false ? "danger" : "success"}>{profil?.actif === false ? "inactif" : "actif"}</Pill>
              {isProjet && isBackendUser && <Pill>{acces?.global ? "accès global" : "périmètre limité"}</Pill>}
              {user.isFirstLogin && <Pill tone="warning">première connexion</Pill>}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="p-2 rounded-lg text-center" style={{ background: "var(--secondary)" }}>
                <span className="block text-base" style={{ fontFamily: "var(--font-mono)", color: "var(--primary)" }}>{(user.permissions ?? []).length}</span>
                <span className="text-[10px]" style={muted}>permissions</span>
              </div>
              <div className="p-2 rounded-lg text-center" style={{ background: "var(--secondary)" }}>
                <span className="block text-base" style={{ fontFamily: "var(--font-mono)", color: "var(--primary)" }}>{totalAchats}</span>
                <span className="text-[10px]" style={muted}>achats</span>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* ── Contenu ── */}
      <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden" style={{ background: "var(--background)" }}>
        <div className="max-w-4xl mx-auto px-5 md:px-8 py-6 space-y-6">
          {user.isFirstLogin && active !== "securite" && isBackendUser && (
            <div className="p-3 rounded-lg flex items-center gap-3 flex-wrap"
              style={{ background: "rgba(251,191,36,0.1)", border: "1px solid rgba(251,191,36,0.35)" }}>
              <Icon name="alert" size={16} />
              <p className="text-sm flex-1">Première connexion : changez votre mot de passe.</p>
              <button onClick={() => setTab("securite")} className="px-3 py-1.5 rounded text-xs" style={primaryBtn}>Changer maintenant</button>
            </div>
          )}

          {/* ═══ Compte ═══ */}
          {active === "compte" && (
            <Panel title="Mon compte" subtitle="Vos informations personnelles">
              <div className="p-5 rounded-xl space-y-4" style={card}>
                {!isBackendUser ? (
                  <>
                    <p className="text-sm" style={muted}>Compte de démonstration : informations non modifiables.</p>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <Field label="Nom complet" value={user.name} readOnly />
                      <Field label="Adresse e-mail" value={user.email} readOnly />
                    </div>
                  </>
                ) : loading ? (
                  <p className="text-sm" style={muted}>Chargement…</p>
                ) : (
                  <>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <Field label="Nom d'utilisateur" value={profil?.nomUtilisateur ?? ""} readOnly mono />
                      <Field label="Rôle" value={profil?.role ?? ""} readOnly />
                      <Field label="Nom complet *" value={form.nomComplet} onChange={(v) => setForm({ ...form, nomComplet: v })} />
                      <Field label="Adresse e-mail" type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })}
                        hint="Utilisée pour réinitialiser votre mot de passe." />
                      <Field label="Téléphone" value={form.telephone} onChange={(v) => setForm({ ...form, telephone: v })} />
                      <Field label="CIN" value={profil?.cin ?? ""} readOnly mono />
                    </div>
                    {error && <ErrorBanner>{error}</ErrorBanner>}
                    <div className="flex items-center gap-2">
                      <button onClick={handleSave} disabled={saving || !dirty}
                        className="px-5 py-2.5 rounded text-sm font-medium hover:brightness-110 disabled:opacity-50" style={primaryBtn}>
                        {saving ? "Enregistrement…" : saved ? "Enregistré ✓" : "Sauvegarder"}
                      </button>
                      {dirty && (
                        <button onClick={() => profil && setForm({ nomComplet: profil.nomComplet ?? "", email: profil.email ?? "", telephone: profil.telephone ?? "" })}
                          className="px-3 py-2.5 rounded text-sm" style={ghostBtn}>Annuler</button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </Panel>
          )}

          {/* ═══ Sécurité ═══ */}
          {active === "securite" && (
            <Panel title="Sécurité" subtitle="Choisissez un mot de passe que vous n'utilisez nulle part ailleurs">
              <div className="p-5 rounded-xl space-y-4 max-w-xl" style={card}>
                <Field label="Mot de passe actuel" type="password" value={pwd.ancien} onChange={(v) => setPwd({ ...pwd, ancien: v })} />
                <Field label="Nouveau mot de passe" type="password" value={pwd.nouveau} onChange={(v) => setPwd({ ...pwd, nouveau: v })} />
                {pwd.nouveau && (
                  <div className="space-y-1.5">
                    <div className="flex gap-1">
                      {[1, 2, 3, 4].map((i) => (
                        <span key={i} className="h-1 flex-1 rounded-full"
                          style={{ background: i <= strength.score ? strengthColor : "var(--secondary)" }} />
                      ))}
                    </div>
                    <ul className="grid sm:grid-cols-2 gap-x-3 text-[11px]">
                      {strength.rules.map((r) => (
                        <li key={r.label} style={{ color: r.ok ? "#34d399" : "var(--muted-foreground)" }}>
                          {r.ok ? "✓" : "○"} {r.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <Field label="Confirmer" type="password" value={pwd.confirm} onChange={(v) => setPwd({ ...pwd, confirm: v })}
                  hint={pwd.confirm && pwd.confirm !== pwd.nouveau ? "Les mots de passe ne correspondent pas." : undefined} />
                {pwdMsg && <p className="text-sm" style={{ color: pwdMsg.ok ? "#4ade80" : "#f87171" }}>{pwdMsg.text}</p>}
                <button onClick={handlePassword} disabled={pwdSaving}
                  className="px-5 py-2.5 rounded text-sm font-medium hover:brightness-110 disabled:opacity-60" style={primaryBtn}>
                  {pwdSaving ? "Modification…" : "Changer le mot de passe"}
                </button>
              </div>
            </Panel>
          )}

          {/* ═══ Accès ═══ */}
          {active === "acces" && (
            <Panel title="Mes accès"
              subtitle={acces?.global ? "Accès global : toutes les données du projet." : "Programmes et zones qui vous sont accordés"}
              right={<button onClick={() => { setEntries(null); void refreshAcces() }} className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5" style={ghostBtn}>
                <Icon name="refresh" size={12} /> Actualiser</button>}>
              {accErr && <ErrorBanner>{accErr}</ErrorBanner>}
              {acces?.global ? (
                <div className="p-5 rounded-xl flex items-center gap-3" style={card}>
                  <Icon name="globe" size={20} />
                  <p className="text-sm">Votre rôle donne accès à <b>tous les programmes, zones et groupements</b>.</p>
                </div>
              ) : !entries ? (
                <EmptyState icon="globe">Chargement du périmètre…</EmptyState>
              ) : accesGroups.length === 0 ? (
                <EmptyState icon="globe">Aucun accès assigné. Un administrateur doit vous affecter un programme ou une localisation.</EmptyState>
              ) : (
                <div className="grid md:grid-cols-2 gap-3">
                  {accesGroups.map(([type, list]) => (
                    <div key={type} className="p-4 rounded-xl space-y-2" style={card}>
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-wider" style={muted}>{ACCES_LABEL[type] ?? type}</p>
                        <Pill tone="primary">{list.length}</Pill>
                      </div>
                      <ul className="space-y-1 max-h-48 overflow-y-auto">
                        {list.map((e, i) => (
                          <li key={`${e.idCible}-${i}`} className="flex items-center gap-2 text-sm">
                            <span className="flex-1 truncate">{e.libelle ?? `#${e.idCible}`}</span>
                            {e.inclureEnfants && <Pill>+ sous-zones</Pill>}
                            <Pill tone={e.source === "ROLE" ? "muted" : "primary"}>{e.source === "ROLE" ? "rôle" : "perso"}</Pill>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
              <div className="p-4 rounded-xl" style={card}>
                <p className="text-xs uppercase tracking-wider mb-2" style={muted}>Mes permissions ({(user.permissions ?? []).length})</p>
                <div className="flex flex-wrap gap-1.5">
                  {(user.permissions ?? []).map((p) => <Pill key={p} tone="primary">{p}</Pill>)}
                </div>
              </div>
            </Panel>
          )}

          {/* ═══ Équipe ═══ */}
          {active === "equipe" && (
            <Panel title="Équipe" subtitle={`${equipeFiltered.length} acteur(s)`}>
              <SearchInput value={eq} onChange={setEq} placeholder="Nom, e-mail, rôle…" className="max-w-sm" />
              {!equipe ? <EmptyState icon="users">Chargement…</EmptyState>
                : equipeFiltered.length === 0 ? <EmptyState icon="users">Aucun collègue trouvé.</EmptyState>
                : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {equipeFiltered.map((a) => {
                      const r = a.role ?? a.roleActeur
                      const nom = a.personne?.nomComplet || a.nomUtilisateur
                      return (
                        <button key={a.idActeur} onClick={() => openActeur(a.idActeur)}
                          className="flex items-center gap-2.5 p-3 rounded-xl text-left hover:brightness-110" style={card}>
                          <img src={`https://ui-avatars.com/api/?name=${encodeURIComponent(nom)}&background=random`} alt=""
                            className="w-9 h-9 rounded-full flex-shrink-0" style={{ border: "1px solid var(--border)" }} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium truncate">{nom}</span>
                            <span className="block text-[11px] truncate" style={muted}>{r?.designationRole ?? "Sans rôle"}</span>
                          </span>
                          <Pill tone={a.actif === false ? "muted" : "primary"}>{a.actif === false ? "inactif" : "actif"}</Pill>
                        </button>
                      )
                    })}
                  </div>
                )}
            </Panel>
          )}

          {/* ═══ Notifications ═══ */}
          {active === "notifications" && (
            <Panel title="Notifications" subtitle={nonLues ? `${nonLues} non lue(s) sur ${notifs?.length ?? 0}` : `${notifs?.length ?? 0} notification(s)`}
              right={
                <div className="flex gap-1.5">
                  <button onClick={() => void loadNotifs()} className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5" style={ghostBtn}>
                    <Icon name="refresh" size={12} /> Actualiser</button>
                  <button onClick={marquerToutes} disabled={!nonLues} className="px-3 py-1.5 rounded text-xs disabled:opacity-50" style={primaryBtn}>
                    Tout marquer comme lu</button>
                </div>
              }>
              <div className="flex items-center gap-1.5 flex-wrap">
                {(["all", "unread"] as const).map((f) => (
                  <button key={f} onClick={() => setNFilter(f)} className="px-3 py-1 rounded-full text-xs"
                    style={nFilter === f ? primaryBtn : ghostBtn}>{f === "all" ? "Toutes" : `Non lues (${nonLues})`}</button>
                ))}
                <div className="flex-1" />
                {canNotify && (
                  <button onClick={() => setShowCreate((s) => !s)} className="px-3 py-1 rounded-full text-xs inline-flex items-center gap-1" style={ghostBtn}>
                    <Icon name={showCreate ? "x" : "plus"} size={12} /> {showCreate ? "Fermer" : "Nouvelle notification"}
                  </button>
                )}
              </div>

              {canNotify && showCreate && (
                <div className="p-4 rounded-xl space-y-3" style={card}>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs mb-1.5" style={muted}>Type</label>
                      <select value={nForm.type} onChange={(e) => setNForm({ ...nForm, type: e.target.value as NotificationType })} className={inputCls} style={inputStyle}>
                        {(Object.keys(TYPE_LABELS) as NotificationType[]).map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs mb-1.5" style={muted}>Audience</label>
                      <select value={nForm.audience} onChange={(e) => setNForm({ ...nForm, audience: e.target.value as "ADMIN" | "TOUS" })} className={inputCls} style={inputStyle}>
                        <option value="ADMIN">Administrateurs</option>
                        <option value="TOUS">Tout le monde</option>
                      </select>
                    </div>
                    <Field label="Titre *" value={nForm.titre} onChange={(v) => setNForm({ ...nForm, titre: v })} />
                  </div>
                  <textarea value={nForm.message} onChange={(e) => setNForm({ ...nForm, message: e.target.value })} rows={2}
                    placeholder="Message (optionnel)" className={inputCls} style={inputStyle} />
                  <button onClick={envoyer} disabled={nSending} className="px-5 py-2.5 rounded text-sm font-medium disabled:opacity-60" style={primaryBtn}>
                    {nSending ? "Envoi…" : "Envoyer"}
                  </button>
                </div>
              )}

              {!notifs ? <EmptyState icon="log">Chargement…</EmptyState>
                : shownNotifs.length === 0 ? <EmptyState icon="log">{nFilter === "unread" ? "Tout est lu." : "Aucune notification."}</EmptyState>
                : (
                  <ul className="space-y-2">
                    {shownNotifs.map((n) => (
                      <li key={n.idNotification} onClick={() => !n.lue && void marquerLue(n.idNotification)}
                        className="p-3 rounded-lg flex items-start gap-3 cursor-pointer hover:brightness-110"
                        style={{ ...card, opacity: n.lue ? 0.65 : 1, borderLeft: n.lue ? undefined : "3px solid var(--primary)" }}>
                        <span style={{ color: n.lue ? "var(--muted-foreground)" : "var(--primary)" }}>
                          <Icon name={TYPE_ICONS[n.type] ?? "log"} size={18} />
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-medium truncate">{n.titre}</p>
                            <Pill tone="muted">{TYPE_LABELS[n.type] ?? n.type}</Pill>
                          </div>
                          {n.message && <p className="text-xs mt-1 whitespace-pre-line" style={muted}>{n.message}</p>}
                          <p className="text-[10px] mt-1" style={{ ...muted, fontFamily: "var(--font-mono)" }}>
                            {new Date(n.creeLe).toLocaleString("fr-FR")}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
            </Panel>
          )}
        </div>
      </main>
    </div>
  )
}