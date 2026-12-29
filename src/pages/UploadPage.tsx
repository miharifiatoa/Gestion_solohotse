import { useCallback, useEffect, useState } from "react"
import { useApp } from "../context/AppContext"
import { useToast } from "../components/Toast"
import MyPublications from "../components/MyPublications"
import CartPanel from "../components/mediatheque/CartPanel"
import {
  AudioRecorderModal,
  TextEditorModal,
} from "../components/mediatheque/Capture"
import {
  PROFILS,
  STEPS,
  isEditable,
  stepError,
  typeConfig,
  type MediaType,
} from "../components/mediatheque/config"
import Help from "../components/mediatheque/Help"
import {
  EditItemModal,
  PreviewModal,
} from "../components/mediatheque/ItemModals"
import {
  StepFiles,
  StepInfos,
  StepLinks,
  StepRights,
  StepSend,
} from "../components/mediatheque/Steps"
import {
  Icon,
  Modal,
  StepBar,
  ghostBtn,
  muted,
  primaryBtn,
} from "../components/mediatheque/ui"
import { useDepot } from "../components/mediatheque/useDepot"
import type { IconName } from "../components/mediatheque/config"
import { EmptyState, Pill, card } from "../components/adminUi"

type View = "depot" | "publications" | "aide"

const NAV: { key: View; label: string; icon: IconName }[] = [
  { key: "depot", label: "Nouveau dépôt", icon: "upload" },
  { key: "publications", label: "Mes publications", icon: "library" },
  { key: "aide", label: "Aide et règles", icon: "help" },
]

export default function UploadPage() {
  const {
    user,
    hasPermission,
    unreadCount,
    refreshNotifications,
    notifications,
    notificationsLoading,
    marquerNotificationLue,
    marquerToutesNotificationsLues,
  } = useApp()
  const { toast } = useToast()
  const depot = useDepot()

  const [view, setView] = useState<View>("depot")
  const [step, setStep] = useState(0)
  const [kind, setKind] = useState<MediaType>("PHOTO")
  const [cartOpen, setCartOpen] = useState(false)
  const [editUid, setEditUid] = useState<string | null>(null)
  const [previewUid, setPreviewUid] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [recorderOpen, setRecorderOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  const { items } = depot
  const credit = user?.name ?? ""

  useEffect(() => {
    if (!items.some((i) => i.status === "draft" || i.status === "uploading"))
      return
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", h)
    return () => window.removeEventListener("beforeunload", h)
  }, [items])

  const handleSubmit = async () => {
    await depot.submit()
    refreshNotifications().catch(() => {})
    toast(
      "Dépôt envoyé. Un administrateur doit valider avant traitement.",
      "success",
    )
  }

  const handleFiles = useCallback(
    (files: File[]) => {
      const { added, rejected } = depot.add(files, typeConfig(kind), credit)
      if (added)
        toast(
          `${added} fichier${added > 1 ? "s" : ""} ajouté${
            added > 1 ? "s" : ""
          } au panier de dépôt.`,
        )
      rejected.slice(0, 3).forEach((r) => toast(r, "error"))
      if (rejected.length > 3)
        toast(
          `… et ${rejected.length - 3} autre(s) fichier(s) refusé(s).`,
          "error",
        )
    },
    [depot, kind, credit, toast],
  )

  if (
    !user ||
    !(hasPermission("MEDIA_WRITE") || hasPermission("MEDIA_DEPOSER"))
  ) {
    return (
      <div className="max-w-lg mx-auto px-6 py-20 text-center">
        <p
          className="text-3xl mb-3"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Accès réservé
        </p>
        <p className="text-sm" style={muted}>
          Seuls les contributeurs autorisés peuvent déposer des contenus.
        </p>
      </div>
    )
  }

  let reach = 0
  while (reach < STEPS.length - 1 && stepError(reach, items) === null) reach++
  const maxReachable = Math.max(reach, step)
  const blocking = step < STEPS.length - 1 ? stepError(step, items) : null

  const goSend = () => {
    setView("depot")
    setCartOpen(false)
    if (reach >= STEPS.length - 1) {
      setStep(STEPS.length - 1)
      setConfirmOpen(true)
    } else setStep(reach)
  }

  const resetAll = () => {
    depot.clear()
    setStep(0)
  }

  const editItem = items.find((i) => i.uid === editUid) ?? null
  const previewItem = items.find((i) => i.uid === previewUid) ?? null

  const cartProps = {
    items,
    running: depot.running,
    onEdit: setEditUid,
    onPreview: setPreviewUid,
    onRemove: depot.remove,
    onClear: depot.clear,
    onSend: goSend,
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-6">
      {/* ⬇️ En-tête compact */}
      <header className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <p
            className="text-[10px] uppercase tracking-[0.2em] mb-1"
            style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
          >
            Médiathèque
          </p>
          <h1
            className="text-2xl md:text-3xl"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            Nouveau dépôt
          </h1>
          <p className="text-sm mt-1" style={muted}>
            Les fichiers déposés seront examinés par un administrateur avant
            traitement.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* 🔔 Notifications */}
          <button
            onClick={() => setNotificationsOpen(true)}
            className="relative p-2.5 rounded inline-flex items-center gap-1.5 text-xs"
            style={ghostBtn}
            aria-label={`${unreadCount} notification(s) non lue(s)`}
          >
            <Icon name="log" size={15} />
            <span className="hidden sm:inline" style={muted}>
              Notifications
            </span>
            {unreadCount > 0 && (
              <span
                className="min-w-[16px] h-4 px-1 rounded-full text-[9px] flex items-center justify-center"
                style={{
                  background: "#f87171",
                  color: "#0c0c0e",
                  fontFamily: "var(--font-mono)",
                  fontWeight: 600,
                }}
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>

          {/* 🛒 Panier dépôt (mobile) */}
          <button
            onClick={() => setCartOpen(true)}
            className="lg:hidden relative p-2.5 rounded"
            style={ghostBtn}
            aria-label="Ouvrir le panier de dépôt"
          >
            <Icon name="cart" />
            {items.length > 0 && (
              <span
                className="absolute -top-1.5 -right-1.5 text-[10px] px-1.5 rounded-full"
                style={{ ...primaryBtn, fontFamily: "var(--font-mono)" }}
              >
                {items.length}
              </span>
            )}
          </button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[210px_minmax(0,1fr)_320px]">
        {/* Barre latérale */}
        <aside aria-label="Navigation médiathèque">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {NAV.map((n) => {
              const active = view === n.key
              return (
                <button
                  key={n.key}
                  onClick={() => setView(n.key)}
                  aria-current={active ? "page" : undefined}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded text-sm whitespace-nowrap text-left transition-colors"
                  style={{
                    background: active ? "var(--secondary)" : "transparent",
                    color: active
                      ? "var(--foreground)"
                      : "var(--muted-foreground)",
                    border: `1px solid ${
                      active ? "var(--border)" : "transparent"
                    }`,
                  }}
                >
                  <Icon name={n.icon} size={16} /> {n.label}
                </button>
              )
            })}
          </nav>

          <div className="hidden lg:block mt-6">
            <p
              className="text-[10px] uppercase tracking-wider mb-2 px-3"
              style={{ ...muted, fontFamily: "var(--font-mono)" }}
            >
              Déposer en tant que
            </p>
            <div className="flex flex-col gap-0.5">
              {PROFILS.map((p) => (
                <button
                  key={p.type}
                  onClick={() => {
                    setKind(p.type)
                    setView("depot")
                    if (step !== STEPS.length - 1) setStep(0)
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 rounded text-sm text-left"
                  style={{
                    color:
                      kind === p.type && view === "depot"
                        ? "var(--primary)"
                        : "var(--muted-foreground)",
                  }}
                >
                  <Icon name={typeConfig(p.type).icon} size={15} /> {p.label}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Zone principale */}
        <main className="min-w-0">
          {view === "publications" && <MyPublications />}
          {view === "aide" && <Help />}

          {view === "depot" && (
            <>
              <div className="rounded-lg px-4 py-3 mb-6" style={card}>
                <StepBar
                  steps={STEPS}
                  current={step}
                  maxReachable={maxReachable}
                  onGo={setStep}
                />
              </div>

              {step === 0 && (
                <StepFiles
                  kind={kind}
                  setKind={setKind}
                  onFiles={handleFiles}
                  onOpenEditor={() => setEditorOpen(true)}
                  onOpenRecorder={() => setRecorderOpen(true)}
                />
              )}
              {step === 1 && (
                <StepInfos
                  items={items}
                  update={depot.update}
                  applyToAll={depot.applyToAll}
                  onEdit={setEditUid}
                />
              )}
              {step === 2 && (
                <StepRights
                  items={items}
                  update={depot.update}
                  applyToAll={depot.applyToAll}
                />
              )}
              {step === 3 && (
                <StepLinks items={items} applyToAll={depot.applyToAll} />
              )}
              {step === 4 && (
                <StepSend
                  items={items}
                  running={depot.running}
                  onSend={() => setConfirmOpen(true)}
                  onReset={resetAll}
                  onPublications={() => setView("publications")}
                />
              )}

              {step < STEPS.length - 1 && (
                <div
                  className="flex items-center justify-between gap-4 mt-8 pt-6"
                  style={{ borderTop: "1px solid var(--border)" }}
                >
                  <button
                    onClick={() => setStep((s) => Math.max(0, s - 1))}
                    disabled={step === 0}
                    className="px-4 py-2.5 rounded text-sm inline-flex items-center gap-1.5 disabled:opacity-40"
                    style={ghostBtn}
                  >
                    <Icon name="chevL" size={16} /> Retour
                  </button>
                  <div className="flex items-center gap-4 min-w-0">
                    {blocking && (
                      <span
                        className="text-xs truncate hidden sm:block"
                        style={{ color: "#fbbf24" }}
                      >
                        {blocking}
                      </span>
                    )}
                    <button
                      onClick={() => setStep((s) => s + 1)}
                      disabled={!!blocking}
                      className="px-5 py-2.5 rounded text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-50 hover:brightness-110"
                      style={primaryBtn}
                    >
                      Continuer <Icon name="chevR" size={16} />
                    </button>
                  </div>
                </div>
              )}
              {blocking && (
                <p
                  className="text-xs mt-3 sm:hidden"
                  style={{ color: "#fbbf24" }}
                >
                  {blocking}
                </p>
              )}
            </>
          )}
        </main>

        {/* Panier (desktop) */}
        <div className="hidden lg:block">
          <div className="sticky top-6">
            <CartPanel {...cartProps} />
          </div>
        </div>
      </div>

      {/* Panier mobile */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="absolute inset-0"
            style={{ background: "rgba(0,0,0,0.6)" }}
            onClick={() => setCartOpen(false)}
          />
          <div className="relative p-3">
            <button
              onClick={() => setCartOpen(false)}
              className="absolute right-5 top-5 z-10 p-1"
              style={muted}
              aria-label="Fermer"
            >
              <Icon name="x" />
            </button>
            <CartPanel {...cartProps} />
          </div>
        </div>
      )}

      {/* Modales */}
      {editItem && (
        <EditItemModal
          key={editItem.uid}
          item={editItem}
          onClose={() => setEditUid(null)}
          onSave={depot.update}
        />
      )}
      {previewItem && (
        <PreviewModal item={previewItem} onClose={() => setPreviewUid(null)} />
      )}
      {editorOpen && (
        <TextEditorModal
          onClose={() => setEditorOpen(false)}
          onCreate={(f) => {
            const cfg = typeConfig(kind).textual
              ? typeConfig(kind)
              : typeConfig("DOCUMENT")
            const { added } = depot.add([f], cfg, credit)
            if (added) toast("Texte ajouté au panier de dépôt.")
          }}
        />
      )}
      {recorderOpen && (
        <AudioRecorderModal
          onClose={() => setRecorderOpen(false)}
          onCreate={(f) => {
            const { added } = depot.add([f], typeConfig("AUDIO"), credit)
            if (added) toast("Enregistrement ajouté au panier de dépôt.")
          }}
        />
      )}

      {/* 🔔 Panneau notifications */}
      {notificationsOpen && (
        <Modal
          title="Mes notifications"
          size="md"
          onClose={() => setNotificationsOpen(false)}
          footer={
            <>
              <button
                onClick={() =>
                  void marquerToutesNotificationsLues().catch(() => {})
                }
                disabled={unreadCount === 0}
                className="px-4 py-2 rounded text-sm disabled:opacity-50"
                style={primaryBtn}
              >
                Tout marquer comme lu
              </button>
              <button
                onClick={() => setNotificationsOpen(false)}
                className="px-4 py-2 rounded text-sm"
                style={ghostBtn}
              >
                Fermer
              </button>
            </>
          }
        >
          {notificationsLoading ? (
            <EmptyState icon="log">Chargement…</EmptyState>
          ) : notifications.length === 0 ? (
            <EmptyState icon="log">Aucune notification.</EmptyState>
          ) : (
            <ul className="space-y-2 max-h-[60vh] overflow-y-auto">
              {notifications.slice(0, 50).map((n) => (
                <li
                  key={n.idNotification}
                  className="p-3 rounded-lg flex items-start gap-3 cursor-pointer transition-colors hover:brightness-110"
                  style={{
                    ...card,
                    opacity: n.lue ? 0.65 : 1,
                    borderLeft: n.lue ? undefined : "3px solid var(--primary)",
                  }}
                  onClick={() => {
                    marquerNotificationLue(n.idNotification).catch(() => {})
                    if (n.lien) {
                      const url = new URL(n.lien, window.location.origin)
                      const tab = url.searchParams.get("tab")
                      if (tab === "media" || tab === "notifications") {
                        setView("publications")
                        setNotificationsOpen(false)
                      }
                    }
                  }}
                >
                  <span
                    style={{
                      color: n.lue
                        ? "var(--muted-foreground)"
                        : "var(--primary)",
                    }}
                  >
                    <Icon name="log" size={16} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{n.titre}</p>
                    {n.message && (
                      <p
                        className="text-xs mt-0.5 whitespace-pre-line"
                        style={muted}
                      >
                        {n.message}
                      </p>
                    )}
                    <p
                      className="text-[10px] mt-1"
                      style={{ ...muted, fontFamily: "var(--font-mono)" }}
                    >
                      {new Date(n.creeLe).toLocaleString("fr-FR")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {/* Confirmation d'envoi */}
      {confirmOpen && (
        <Modal
          title="Confirmer l'envoi"
          size="sm"
          onClose={() => setConfirmOpen(false)}
          footer={
            <>
              <button
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded text-sm"
                style={ghostBtn}
              >
                Annuler
              </button>
              <button
                onClick={() => {
                  setConfirmOpen(false)
                  setStep(STEPS.length - 1)
                  void handleSubmit()
                }}
                className="px-5 py-2 rounded text-sm font-medium"
                style={primaryBtn}
              >
                Envoyer
              </button>
            </>
          }
        >
          <div className="space-y-3 text-sm">
            <p>
              <strong>{items.filter(isEditable).length} fichier(s)</strong> vont
              être envoyés vers la médiathèque.
            </p>
            <div
              className="p-3 rounded"
              style={{
                background: "rgba(232,201,126,0.1)",
                border: "1px solid rgba(232,201,126,0.3)",
              }}
            >
              <p
                className="inline-flex items-center gap-1.5 font-semibold"
                style={{ color: "var(--primary)" }}
              >
                <Icon name="shield" size={14} /> Validation administrateur
                requise
              </p>
              <p className="text-xs mt-1.5" style={muted}>
                Après l'envoi, vos fichiers seront stockés mais{" "}
                <strong>aucun traitement automatique</strong> ne sera lancé. Un
                administrateur doit <strong>valider chaque média</strong>. Vous
                recevrez une <strong>notification</strong> dès que la validation
                ou un rejet aura eu lieu.
              </p>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
