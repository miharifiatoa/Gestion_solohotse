import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  useRef,
  type ReactNode,
} from "react"
import { useApp } from "../context/AppContext"
import { getErrorMessage } from "../services/api"
import { useToast } from "./Toast"
import {
  tarifApi,
  auditApi,
  type Licence,
  type TarifBase,
  type JournalAudit,
  type Row,
} from "../services/commerceService"
import { type NotificationDto } from "../services/notificationService"
import {
  type MediaSerieDto,
  type Saison,
  type MediaSerieWriteRequest,
} from "../services/mediaSerieService"
import {
  type MediaTaxonDto,
  type TaxonAxe,
} from "../services/mediaTaxonService"
import { mediaApi, type Media } from "../services/referenceService"
import { mediaAdmin, type MediaTarifDto } from "../services/mediaAdminService"
import { webPrice } from "../hooks/Usestorefront"
import { useLicences } from "../hooks/useLicences"
import { useApiError } from "../hooks/useApiError"
import { useBulkAction } from "../hooks/useBulkAction"
import { usePretsMedias } from "../hooks/usePretsMedias"

import { mediaClassificationService } from "../services/mediaClassificationService"
import { resolveMediaSrc } from "../services/mediaService"
import { fixLocalHost } from "../utils/mediaHelpers"

import {
  Icon,
  Modal,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "./mediatheque/ui"
import {
  EmptyState,
  ErrorBanner,
  Pagination,
  Pill,
  SearchInput,
  card,
  type Tone,
} from "./adminUi"

import { RefreshButton } from "./admin/RefreshButton"
import { MediaCell } from "./admin/MediaCell"
import { FormModal } from "./admin/FormModal"
import { SelectionBar } from "./admin/SelectionBar"
import { GroupedView, useMediaImage } from "./admin/GroupedView"

import { fmtDate, fmtVal } from "../utils/formatters"
import { NOTIF_TONE, SAISON_TONE, STATUT_MEDIA_TONE } from "../utils/toneMaps"
import { fmtMoney } from "../services/deviseService"

import { ClassificationModal } from "./admin/ClassificationModal"
import { GroupementModal } from "./admin/GroupementModal"
import MediaDetailModal from "../components/MediaDetailModal"

import { useAcces } from "../hooks/useAcces"

/* ═══════════════════════════════════════════════════════════════════
   Styles locaux — transparence 60 % (glassmorphism)
   ═══════════════════════════════════════════════════════════════════ */

const thGlass: CSSProperties = {
  background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
  backdropFilter: "blur(8px)",
  WebkitBackdropFilter: "blur(8px)",
}

const panelGlass: CSSProperties = {
  background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
  backdropFilter: "blur(8px)",
  WebkitBackdropFilter: "blur(8px)",
  border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
}

const fieldGlass: CSSProperties = {
  ...inputStyle,
  background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
  backdropFilter: "blur(6px)",
  WebkitBackdropFilter: "blur(6px)",
  border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
}

const rowBorder = "1px solid color-mix(in srgb, var(--border) 60%, transparent)"

const mono = { fontFamily: "var(--font-mono)" } as const

function ErrBox({ msg }: { msg: string | null }) {
  if (!msg) return null
  return <ErrorBanner>{msg}</ErrorBanner>
}

function StatutBadge({ statut }: { statut: string }) {
  const ok = statut === "PAYEE"
  const bad = statut === "ANNULEE" || statut === "REMBOURSEE"
  const tone: Tone = ok ? "success" : bad ? "danger" : "muted"
  return <Pill tone={tone}>{statut}</Pill>
}

/* ═══════════════════════════════════════════════════════════════════
   TARIFS — Grille par type + licences
   ═══════════════════════════════════════════════════════════════════ */

export function TarifsTab() {
  const { toast } = useToast()
  const { licences } = useLicences(false)
  const [bases, setBases] = useState<TarifBase[]>([])
  const [draft, setDraft] = useState<Record<string, {
    prix: string
    devise: string
  }>>({})
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [savingType, setSavingType] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setErr(null)
    try {
      const grille = await tarifApi.grille()
      setBases(grille)
      setDraft(
        Object.fromEntries(
          grille.map((b) => [
            b.typeMedia,
            { prix: String(b.prix), devise: b.devise ?? "EUR" },
          ]),
        ),
      )
    } catch (e) {
      setErr(
        getErrorMessage(e) ||
          "Grille des prix inaccessible (permission TARIF_READ requise ?)",
      )
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    load()
  }, [])

  const save = async (type: string) => {
    const d = draft[type]
    const prix = Number(d?.prix)
    if (!d || isNaN(prix) || prix < 0) {
      toast("Prix invalide", "error")
      return
    }
    setSavingType(type)
    try {
      const upd = await tarifApi.fixerBase(type, {
        prixBase: prix,
        devise: d.devise.trim().toUpperCase() || undefined,
      })
      setBases((prev) => prev.map((b) => (b.typeMedia === type ? upd : b)))
      toast(`Prix de base ${type} mis à jour`, "success")
    } catch (e) {
      toast(getErrorMessage(e) || "Échec de la mise à jour", "error")
    } finally {
      setSavingType(null)
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <h2
          className="text-xl mb-1"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Prix de base par type de média
        </h2>
        <p className="text-xs mb-4" style={muted}>
          Appliqué quand un média n'a pas de prix propre. Le prix final dépend
          ensuite de la licence choisie.
        </p>
        <ErrBox msg={err} />
        <div className="rounded-lg overflow-hidden" style={card}>
          <table className="w-full text-sm">
            <thead>
              <tr style={thGlass}>
                {["Type", "Prix de base", "Devise", ""].map((h) => (
                  <th
                    key={h}
                    className="text-left px-4 py-2 text-xs font-medium"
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
                    colSpan={4}
                    className="px-4 py-6 text-center"
                    style={muted}
                  >
                    Chargement…
                  </td>
                </tr>
              ) : bases.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center"
                    style={muted}
                  >
                    Aucun tarif de base.
                  </td>
                </tr>
              ) : (
                bases.map((b, i) => {
                  const d = draft[b.typeMedia] ?? {
                    prix: String(b.prix),
                    devise: b.devise,
                  }
                  const dirty =
                    d.prix !== String(b.prix) || d.devise !== b.devise
                  return (
                    <tr
                      key={b.typeMedia}
                      style={{ borderTop: i > 0 ? rowBorder : undefined }}
                    >
                      <td className="px-4 py-2" style={mono}>
                        {b.typeMedia}
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={d.prix}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              [b.typeMedia]: { ...d, prix: e.target.value },
                            })
                          }
                          className="w-28 px-2 py-1 rounded text-sm outline-none"
                          style={fieldGlass}
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          maxLength={3}
                          value={d.devise}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              [b.typeMedia]: { ...d, devise: e.target.value },
                            })
                          }
                          className="w-16 px-2 py-1 rounded text-sm outline-none uppercase"
                          style={fieldGlass}
                        />
                      </td>
                      <td className="px-4 py-2 text-right">
                        <button
                          disabled={!dirty || savingType === b.typeMedia}
                          onClick={() => save(b.typeMedia)}
                          className="text-xs px-3 py-1 rounded disabled:opacity-30"
                          style={primaryBtn}
                        >
                          {savingType === b.typeMedia ? "…" : "Enregistrer"}
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2
          className="text-xl mb-1"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Licences
        </h2>
        <p className="text-xs mb-4" style={muted}>
          Définies à l'initialisation du serveur. Pour voir le prix exact d'un
          média selon une licence, utilisez « Éditer » dans l'onglet
          Médiathèque.
        </p>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {licences.map((l) => (
            <div
              key={l.code}
              className="p-4 rounded-lg"
              style={{ ...card, opacity: l.actif ? 1 : 0.5 }}
            >
              <div className="flex items-center justify-between mb-2">
                <Pill tone="primary">{l.code}</Pill>
                <span className="text-xs" style={{ ...mono, ...muted }}>
                  × {l.coefficient}
                </span>
              </div>
              <p className="font-medium text-sm">{l.libelle}</p>
              <p className="text-xs mt-1" style={muted}>
                Fichier livré : {l.variante}
                {l.exclusive ? " · exclusive" : ""}
                {l.actif ? "" : " · inactive"}
              </p>
              {l.description && (
                <p className="text-xs mt-1" style={muted}>
                  {l.description}
                </p>
              )}
            </div>
          ))}
          {!loading && licences.length === 0 && (
            <p className="text-sm" style={muted}>
              Aucune licence.
            </p>
          )}
        </div>
      </section>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   COMMANDES — Liste + confirmation paiement
   ═══════════════════════════════════════════════════════════════════ */

export function CommandesTab() {
  const { toast } = useToast()
  const {
    commandes,
    refreshCommandes,
    confirmerPaiement,
    hasPermission,
    user,
  } = useApp()
  const canPay = !user?.permissions || hasPermission("PAIEMENT_WRITE")
  const [loading, setLoading] = useState(true)
  const [refs, setRefs] = useState<Record<number, string>>({})
  const [manual, setManual] = useState({ id: "", reference: "" })
  const [busy, setBusy] = useState<number | "manual" | null>(null)

  const { acces } = useAcces()
  const visibleCommandes = useMemo(() => {
    if (!acces || acces.global) return commandes
    return commandes.filter((c) =>
      c.lignes?.some((l) =>
        acces.programmes.includes((l as any).programmeId ?? 0),
      ),
    )
  }, [commandes, acces])

  const reload = async () => {
    setLoading(true)
    await refreshCommandes()
    setLoading(false)
  }
  useEffect(() => {
    reload()
  }, [])

  const pay = async (id: number, reference: string, key: number | "manual") => {
    if (!reference.trim()) {
      toast("Référence de paiement requise", "error")
      return
    }
    setBusy(key)
    try {
      const c = await confirmerPaiement(id, reference.trim())
      toast(`Commande ${c.reference} : ${c.statut}`, "success")
      if (key === "manual") setManual({ id: "", reference: "" })
    } catch (e) {
      toast(getErrorMessage(e) || "Paiement refusé", "error")
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
            Mes commandes
          </h2>
          <RefreshButton onClick={reload} />
        </div>
        <div className="rounded-lg overflow-hidden" style={card}>
          <table className="w-full text-sm">
            <thead>
              <tr style={thGlass}>
                {["Référence", "Statut", "Montant", "Date", "Paiement"].map(
                  (h) => (
                    <th
                      key={h}
                      className="text-left px-4 py-2 text-xs font-medium"
                      style={muted}
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center"
                    style={muted}
                  >
                    Chargement…
                  </td>
                </tr>
              ) : commandes.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center"
                    style={muted}
                  >
                    Aucune commande.
                  </td>
                </tr>
              ) : (
                commandes.map((c, i) => (
                  <tr
                    key={c.idCommande}
                    style={{ borderTop: i > 0 ? rowBorder : undefined }}
                  >
                    <td className="px-4 py-2">
                      <span style={mono}>{c.reference}</span>
                      <span className="block text-xs" style={muted}>
                        #{c.idCommande}
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      <StatutBadge statut={c.statut} />
                    </td>
                    <td className="px-4 py-2" style={mono}>
                      {fmtMoney(c.montantTotal, c.devise)}
                    </td>
                    <td className="px-4 py-2 text-xs" style={muted}>
                      {fmtDate(c.creeLe)}
                    </td>
                    <td className="px-4 py-2">
                      {c.statut === "EN_ATTENTE_PAIEMENT" && canPay ? (
                        <div className="flex gap-1">
                          <input
                            placeholder="Réf. paiement"
                            value={refs[c.idCommande] ?? ""}
                            onChange={(e) =>
                              setRefs({
                                ...refs,
                                [c.idCommande]: e.target.value,
                              })
                            }
                            className="w-36 px-2 py-1 rounded text-xs outline-none"
                            style={fieldGlass}
                          />
                          <button
                            disabled={busy === c.idCommande}
                            onClick={() =>
                              pay(
                                c.idCommande,
                                refs[c.idCommande] ?? "",
                                c.idCommande,
                              )
                            }
                            className="text-xs px-2 py-1 rounded disabled:opacity-40"
                            style={primaryBtn}
                          >
                            Confirmer
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs" style={muted}>
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {canPay && (
        <section className="p-4 rounded-lg" style={card}>
          <h3 className="text-sm font-medium mb-1">
            Confirmer le paiement d'une commande client
          </h3>
          <p className="text-xs mb-3" style={muted}>
            Le backend ne liste que vos propres commandes : saisissez le numéro
            de la commande (visible chez le client) et la référence du paiement
            reçu.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="number"
              placeholder="N° commande"
              value={manual.id}
              onChange={(e) => setManual({ ...manual, id: e.target.value })}
              className="w-36 px-3 py-2 rounded text-sm outline-none"
              style={fieldGlass}
            />
            <input
              placeholder="Référence de paiement"
              value={manual.reference}
              onChange={(e) =>
                setManual({ ...manual, reference: e.target.value })
              }
              className="flex-1 min-w-[200px] px-3 py-2 rounded text-sm outline-none"
              style={fieldGlass}
            />
            <button
              disabled={busy === "manual" || !manual.id}
              onClick={() => pay(Number(manual.id), manual.reference, "manual")}
              className="px-4 py-2 rounded text-sm disabled:opacity-40"
              style={primaryBtn}
            >
              Confirmer le paiement
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   AUDIT — Journal d'audit
   ═══════════════════════════════════════════════════════════════════ */

export function AuditTab() {
  const [rows, setRows] = useState<JournalAudit[]>([])
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [filter, setFilter] = useState("")
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const size = 25

  const load = async () => {
    setLoading(true)
    setErr(null)
    try {
      const res = await auditApi.list({ page, size })
      setRows(res.content ?? [])
      setTotal(res.totalElements ?? 0)
      setTotalPages(Math.max(1, res.totalPages ?? 1))
    } catch (e) {
      setErr(
        getErrorMessage(e) ||
          "Journal inaccessible (permission AUDIT_READ requise ?)",
      )
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    load()
  }, [page])

  const f = filter.trim().toLowerCase()
  const shown = f
    ? rows.filter((r) =>
        `${r.acteur} ${r.action} ${r.entite} ${r.idEntite} ${r.details}`
          .toLowerCase()
          .includes(f),
      )
    : rows

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <SearchInput
          value={filter}
          onChange={setFilter}
          placeholder="Filtrer cette page : acteur, action, entité…"
          className="w-80"
        />
        <RefreshButton onClick={load} />
      </div>
      {err && <ErrBox msg={err} />}
      <div className="rounded-lg overflow-hidden" style={card}>
        <table className="w-full text-sm">
          <thead>
            <tr style={thGlass}>
              {["Date", "Acteur", "Action", "Entité", "Détails"].map((h) => (
                <th
                  key={h}
                  className="text-left px-3 py-2 text-xs font-medium"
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
                <td colSpan={5} className="px-4 py-6 text-center" style={muted}>
                  Chargement…
                </td>
              </tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center" style={muted}>
                  Aucune entrée.
                </td>
              </tr>
            ) : (
              shown.map((r, i) => (
                <tr
                  key={r.idLog}
                  style={{ borderTop: i > 0 ? rowBorder : undefined }}
                >
                  <td
                    className="px-3 py-2 text-xs whitespace-nowrap"
                    style={muted}
                  >
                    {fmtDate(r.creeLe)}
                  </td>
                  <td className="px-3 py-2 text-xs">{r.acteur ?? "—"}</td>
                  <td className="px-3 py-2">
                    <Pill tone="primary">{r.action}</Pill>
                  </td>
                  <td className="px-3 py-2 text-xs" style={mono}>
                    {r.entite}
                    {r.idEntite != null ? ` #${r.idEntite}` : ""}
                  </td>
                  <td
                    className="px-3 py-2 text-xs max-w-md truncate"
                    style={muted}
                    title={r.details ?? ""}
                  >
                    {r.details ?? "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={page}
        totalPages={totalPages}
        total={total}
        unit="entrée"
        onPage={setPage}
      />
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   MEDIA TARIF INSIGHTS — Simulation + historique
   ═══════════════════════════════════════════════════════════════════ */

export function MediaTarifInsights({ idMedia }: { idMedia: number }) {
  const { licences } = useLicences(true)
  const [licence, setLicence] = useState("WEB")
  const [prix, setPrix] = useState<Row | null>(null)
  const [histo, setHisto] = useState<Row[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const simuler = async () => {
    setBusy(true)
    setErr(null)
    try {
      setPrix(await tarifApi.prix(idMedia, licence))
    } catch (e) {
      setPrix(null)
      setErr(getErrorMessage(e) || "Prix indisponible (média non vendable ?)")
    } finally {
      setBusy(false)
    }
  }
  const chargerHisto = async () => {
    setBusy(true)
    setErr(null)
    try {
      setHisto(await tarifApi.historique(idMedia))
    } catch (e) {
      setErr(
        getErrorMessage(e) ||
          "Historique inaccessible (permission TARIF_READ requise ?)",
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="p-3 rounded-lg space-y-3" style={panelGlass}>
      <p
        className="text-xs font-semibold uppercase tracking-wider"
        style={muted}
      >
        Simulation & historique
      </p>
      {err && <ErrBox msg={err} />}
      <div className="flex gap-2">
        <select
          value={licence}
          onChange={(e) => setLicence(e.target.value)}
          className="flex-1 px-2 py-1.5 rounded text-xs outline-none"
          style={fieldGlass}
        >
          {(licences.length
            ? licences
            : [{ code: "WEB", libelle: "Usage web" } as Licence]
          ).map((l) => (
            <option key={l.code} value={l.code}>
              {l.code} — {l.libelle}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={simuler}
          className="text-xs px-3 py-1.5 rounded"
          style={primaryBtn}
        >
          Calculer
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={chargerHisto}
          className="text-xs px-3 py-1.5 rounded"
          style={ghostBtn}
        >
          Historique
        </button>
      </div>
      {prix && (
        <div className="text-xs space-y-0.5" style={mono}>
          {Object.entries(prix).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <span style={muted}>{k}</span>
              <span style={{ color: "var(--primary)" }}>{fmtVal(v)}</span>
            </div>
          ))}
        </div>
      )}
      {histo &&
        (histo.length === 0 ? (
          <p className="text-xs" style={muted}>
            Aucun changement de prix enregistré.
          </p>
        ) : (
          <ul className="text-xs space-y-1 max-h-40 overflow-y-auto">
            {histo.map((h, i) => (
              <li
                key={i}
                className="p-2 rounded"
                style={{
                  background:
                    "color-mix(in srgb, var(--card) 60%, transparent)",
                  ...mono,
                }}
              >
                {Object.entries(h)
                  .filter(([, v]) => v != null && typeof v !== "object")
                  .map(([k, v]) => (
                    <span key={k} className="mr-3">
                      <span style={muted}>{k}:</span>{" "}
                      {/(creeLe|date)/i.test(k)
                        ? fmtDate(String(v))
                        : String(v)}
                    </span>
                  ))}
              </li>
            ))}
          </ul>
        ))}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   NOTIFICATIONS — Inbox
   ═══════════════════════════════════════════════════════════════════ */

export function NotificationsTab({
  onNavigate,
}: {
  onNavigate?: (url: string) => void
}) {
  const { toast } = useToast()
  const {
    notifications,
    notificationsLoading,
    unreadCount,
    refreshNotifications,
    marquerNotificationLue,
    marquerToutesNotificationsLues,
  } = useApp()
  const [filterType, setFilterType] = useState<string>("")
  const [onlyUnread, setOnlyUnread] = useState(false)

  useEffect(() => {
    refreshNotifications(0, 50).catch(() => {})
  }, [refreshNotifications])

  const filtered = notifications.filter((n) => {
    if (onlyUnread && n.lue) return false
    if (filterType && n.type !== filterType) return false
    return true
  })

  const types = Array.from(new Set(notifications.map((n) => n.type))).sort()

  const openNotification = (n: NotificationDto) => {
    if (!n.lue) marquerNotificationLue(n.idNotification).catch(() => {})
    if (n.lien && onNavigate) onNavigate(n.lien)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
            Notifications
          </h2>
          {unreadCount > 0 && (
            <Pill tone="danger">{unreadCount} non lue(s)</Pill>
          )}
        </div>
        <div className="flex items-center gap-2">
          <RefreshButton
            onClick={() =>
              refreshNotifications(0, 50)
                .then(() => toast("Notifications actualisées", "success"))
                .catch(() => {})
            }
            label="Actualiser"
          />
          <button
            onClick={() =>
              marquerToutesNotificationsLues()
                .then(() => toast("Tout marqué comme lu", "success"))
                .catch(() => {})
            }
            disabled={unreadCount === 0}
            className="px-3 py-2 rounded text-xs disabled:opacity-50"
            style={primaryBtn}
          >
            Tout marquer comme lu
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className={`${inputCls} !w-auto`}
          style={fieldGlass}
        >
          <option value="">Tous types</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <label
          className="inline-flex items-center gap-2 text-xs px-3 py-2 rounded"
          style={panelGlass}
        >
          <input
            type="checkbox"
            checked={onlyUnread}
            onChange={(e) => setOnlyUnread(e.target.checked)}
          />
          Non lues seulement
        </label>
        <span className="text-xs ml-auto self-center" style={muted}>
          {filtered.length} notification(s)
        </span>
      </div>

      {notificationsLoading ? (
        <EmptyState icon="log">Chargement…</EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState icon="log">Aucune notification.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {filtered.map((n) => {
            const clickable = !!n.lien && !!onNavigate
            return (
              <li
                key={n.idNotification}
                className={`p-4 rounded-lg flex items-start gap-3 ${
                  clickable ? "cursor-pointer" : ""
                } transition-colors hover:brightness-110`}
                style={{
                  ...card,
                  opacity: n.lue ? 0.7 : 1,
                  borderLeft: n.lue ? undefined : "3px solid var(--primary)",
                }}
                role={clickable ? "button" : undefined}
                tabIndex={clickable ? 0 : undefined}
                onClick={clickable ? () => openNotification(n) : undefined}
                onKeyDown={
                  clickable
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          openNotification(n)
                        }
                      }
                    : undefined
                }
              >
                <span
                  style={{
                    color: n.lue ? "var(--muted-foreground)" : "var(--primary)",
                  }}
                >
                  <Icon name="log" size={18} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Pill tone={NOTIF_TONE[n.type] ?? "muted"}>{n.type}</Pill>
                    <span className="text-sm font-medium truncate">
                      {n.titre}
                    </span>
                  </div>
                  {n.message && (
                    <p
                      className="text-xs mt-1 whitespace-pre-line"
                      style={muted}
                    >
                      {n.message}
                    </p>
                  )}
                  <p
                    className="text-[10px] mt-1"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    {fmtDate(n.creeLe)}
                    {n.ressourceType &&
                      n.ressourceId != null &&
                      ` · ${n.ressourceType}#${n.ressourceId}`}
                  </p>
                </div>
                {!n.lue && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      marquerNotificationLue(n.idNotification).catch(() => {})
                    }}
                    className="text-xs px-2 py-1 rounded"
                    style={ghostBtn}
                    title="Marquer comme lue"
                  >
                    <Icon name="check" size={13} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   SÉRIES — Formulaire + liste + timeline
   ═══════════════════════════════════════════════════════════════════ */

function SerieFormModal({
  initial,
  onClose,
  onSaved,
}: {
  initial: MediaSerieDto | null
  onClose: () => void
  onSaved: () => void
}) {
  const { createSerie, updateSerie, createSerieFromMedia } = useApp()
  const { toast } = useToast()

  const [mode, setMode] = useState<"blank" | "from-media">("blank")
  const [sourceMedia, setSourceMedia] = useState<Media | null>(null)
  const [mediaSearch, setMediaSearch] = useState("")
  const [mediaResults, setMediaResults] = useState<Media[]>([])
  const [searching, setSearching] = useState(false)
  const [loadingGps, setLoadingGps] = useState(false)
  const [sourceGps, setSourceGps] = useState<{
    lat: number
    lon: number
  } | null>(null)

  const [form, setForm] = useState({
    titre: initial?.titre ?? "",
    description: initial?.description ?? "",
    latitude: initial?.latitude != null ? String(initial.latitude) : "",
    longitude: initial?.longitude != null ? String(initial.longitude) : "",
    rayonM: String(initial?.rayonM ?? 50),
    azimutDeg: initial?.azimutDeg != null ? String(initial.azimutDeg) : "",
    autoRattachement: initial?.autoRattachement ?? true,
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const searchMedias = async (q: string) => {
    setSearching(true)
    try {
      const res = await mediaApi.search({
        q: q || undefined,
        typeMedia: "PHOTO",
        statut: "PRET",
        page: 0,
        size: 20,
      })
      setMediaResults(res.content ?? [])
    } catch {
      setMediaResults([])
    } finally {
      setSearching(false)
    }
  }

  useEffect(() => {
    if (mode === "from-media" && !initial) searchMedias(mediaSearch)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  const selectSourceMedia = async (m: Media) => {
    setSourceMedia(m)
    setLoadingGps(true)
    setSourceGps(null)
    setErr(null)
    try {
      const full = await mediaAdmin.get(m.idMedia)
      const lat = (full as any).gpsLatitude ?? null
      const lon = (full as any).gpsLongitude ?? null
      if (lat != null && lon != null) {
        setSourceGps({ lat: Number(lat), lon: Number(lon) })
        setForm((f) => ({
          ...f,
          latitude: String(lat),
          longitude: String(lon),
          titre: f.titre || full.titre || "",
          description: f.description || full.description || "",
        }))
      } else {
        setForm((f) => ({
          ...f,
          titre: f.titre || full.titre || "",
          description: f.description || full.description || "",
        }))
        setErr(
          "Ce média n'a pas de coordonnées GPS. Saisissez-les manuellement ci-dessous.",
        )
      }
    } catch (e) {
      setErr(getErrorMessage(e) || "Impossible de charger le média.")
    } finally {
      setLoadingGps(false)
    }
  }

  const save = async () => {
    if (!form.titre.trim()) {
      setErr("Le titre est obligatoire.")
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const payload: MediaSerieWriteRequest = {
        titre: form.titre.trim(),
        description: form.description.trim() || undefined,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
        rayonM: form.rayonM ? Number(form.rayonM) : 50,
        azimutDeg: form.azimutDeg ? Number(form.azimutDeg) : null,
        autoRattachement: form.autoRattachement,
      }
      if (initial) await updateSerie(initial.idSerie, payload)
      else if (mode === "from-media" && sourceMedia)
        await createSerieFromMedia(sourceMedia.idMedia, payload)
      else {
        if (!payload.latitude || !payload.longitude) {
          setErr(
            "La latitude et la longitude sont obligatoires pour une série vierge.",
          )
          setBusy(false)
          return
        }
        await createSerie(payload)
      }
      onSaved()
      onClose()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur")
    } finally {
      setBusy(false)
    }
  }

  const isEdit = !!initial
  const isFromMedia = mode === "from-media" && !isEdit

  return (
    <FormModal
      title={
        isEdit ? `Modifier la série #${initial.idSerie}` : "Nouvelle série"
      }
      size="lg"
      err={err}
      busy={busy}
      saveLabel={isEdit ? "Enregistrer" : "Créer"}
      onClose={onClose}
      onSave={save}
    >
      {!isEdit && (
        <div className="mb-4 flex gap-1.5 p-1 rounded-md" style={panelGlass}>
          <button
            onClick={() => setMode("blank")}
            className="flex-1 px-3 py-2 rounded text-xs font-medium"
            style={
              mode === "blank"
                ? primaryBtn
                : { color: "var(--muted-foreground)" }
            }
          >
            <Icon name="plus" size={12} /> Série vierge
          </button>
          <button
            onClick={() => setMode("from-media")}
            className="flex-1 px-3 py-2 rounded text-xs font-medium"
            style={
              mode === "from-media"
                ? primaryBtn
                : { color: "var(--muted-foreground)" }
            }
          >
            <Icon name="image" size={12} /> Depuis une image
          </button>
        </div>
      )}

      {isFromMedia && (
        <div className="mb-4 p-3 rounded-lg" style={panelGlass}>
          <p
            className="text-[11px] uppercase tracking-wider mb-2"
            style={{ ...muted, fontFamily: "var(--font-mono)" }}
          >
            1 · Image de référence
          </p>
          {sourceMedia ? (
            <div
              className="flex items-center gap-3 p-2 rounded"
              style={{
                background: "color-mix(in srgb, var(--card) 60%, transparent)",
              }}
            >
              <div
                className="w-12 h-12 rounded flex items-center justify-center flex-shrink-0"
                style={{
                  background:
                    "color-mix(in srgb, var(--secondary) 60%, transparent)",
                }}
              >
                <Icon name="image" size={20} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {sourceMedia.titre ?? "Sans titre"}
                </p>
                <p
                  className="text-[10px]"
                  style={{ ...muted, fontFamily: "var(--font-mono)" }}
                >
                  #{sourceMedia.idMedia}
                  {sourceGps &&
                    ` · GPS: ${sourceGps.lat.toFixed(5)}, ${sourceGps.lon.toFixed(5)}`}
                  {!sourceGps && !loadingGps && " · GPS non disponible"}
                </p>
              </div>
              <button
                onClick={() => {
                  setSourceMedia(null)
                  setSourceGps(null)
                }}
                className="text-xs px-2 py-1 rounded"
                style={ghostBtn}
              >
                Changer
              </button>
            </div>
          ) : (
            <>
              <SearchInput
                value={mediaSearch}
                onChange={(v) => {
                  setMediaSearch(v)
                  searchMedias(v)
                }}
                placeholder="Rechercher un média (titre, auteur…)"
                className="w-full mb-2"
              />
              {searching ? (
                <p className="text-xs py-2" style={muted}>
                  Recherche…
                </p>
              ) : mediaResults.length === 0 ? (
                <p className="text-xs py-2" style={muted}>
                  Aucun média trouvé.
                </p>
              ) : (
                <ul className="space-y-1 max-h-48 overflow-y-auto">
                  {mediaResults.slice(0, 12).map((m) => (
                    <li key={m.idMedia}>
                      <button
                        onClick={() => selectSourceMedia(m)}
                        className="w-full text-left px-2 py-1.5 rounded text-xs flex items-center gap-2 transition-colors hover:brightness-110"
                        style={{
                          background:
                            "color-mix(in srgb, var(--card) 60%, transparent)",
                        }}
                      >
                        <Icon name="image" size={14} />
                        <span className="flex-1 truncate">
                          {m.titre ?? "Sans titre"}
                        </span>
                        <span
                          className="text-[10px]"
                          style={{ ...muted, fontFamily: "var(--font-mono)" }}
                        >
                          #{m.idMedia}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {loadingGps && (
            <p className="text-xs mt-2" style={muted}>
              Lecture des coordonnées GPS…
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs mb-1.5" style={muted}>
            Titre *
          </label>
          <input
            value={form.titre}
            onChange={(e) => setForm({ ...form, titre: e.target.value })}
            className={inputCls}
            style={inputStyle}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs mb-1.5" style={muted}>
            Description
          </label>
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className={`${inputCls} resize-none`}
            style={inputStyle}
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Latitude{" "}
            {!isEdit && mode === "from-media" && "(auto depuis l'image)"}
          </label>
          <input
            type="number"
            step="0.000001"
            value={form.latitude}
            onChange={(e) => setForm({ ...form, latitude: e.target.value })}
            disabled={isFromMedia && loadingGps}
            readOnly={isFromMedia && !!sourceGps}
            className={`${inputCls} ${
              isFromMedia && sourceGps ? "opacity-60" : ""
            }`}
            style={inputStyle}
            placeholder="-25.176"
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Longitude{" "}
            {!isEdit && mode === "from-media" && "(auto depuis l'image)"}
          </label>
          <input
            type="number"
            step="0.000001"
            value={form.longitude}
            onChange={(e) => setForm({ ...form, longitude: e.target.value })}
            disabled={isFromMedia && loadingGps}
            readOnly={isFromMedia && !!sourceGps}
            className={`${inputCls} ${
              isFromMedia && sourceGps ? "opacity-60" : ""
            }`}
            style={inputStyle}
            placeholder="46.089"
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Rayon (m)
          </label>
          <input
            type="number"
            min={1}
            value={form.rayonM}
            onChange={(e) => setForm({ ...form, rayonM: e.target.value })}
            className={inputCls}
            style={inputStyle}
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Azimut (°)
          </label>
          <input
            type="number"
            min={0}
            max={360}
            value={form.azimutDeg}
            onChange={(e) => setForm({ ...form, azimutDeg: e.target.value })}
            className={inputCls}
            style={inputStyle}
          />
        </div>
        <div className="sm:col-span-2 flex items-center gap-2">
          <input
            type="checkbox"
            id="autorat"
            checked={form.autoRattachement}
            onChange={(e) =>
              setForm({ ...form, autoRattachement: e.target.checked })
            }
          />
          <label htmlFor="autorat" className="text-sm">
            Rattachement automatique (GPS) des photos dans le rayon
          </label>
        </div>
      </div>
    </FormModal>
  )
}

export function SeriesTab() {
  const { toast } = useToast()
  const {
    series,
    seriesLoading,
    refreshSeries,
    deleteSerie,
    getSerieItems,
    addSerieItem,
    removeSerieItem,
  } = useApp()
  const [editing, setEditing] = useState<{
    serie: MediaSerieDto | null
  } | null>(null)
  const [viewing, setViewing] = useState<MediaSerieDto | null>(null)
  const [items, setItems] =
    useState<Record<number, Awaited<ReturnType<typeof getSerieItems>> | null>>(
      {},
    )
  const [newMedia, setNewMedia] = useState({
    idMedia: "",
    datePrise: "",
    commentaire: "",
  })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    refreshSeries().catch(() => {})
  }, [refreshSeries])

  const loadItems = async (idSerie: number) => {
    try {
      const data = await getSerieItems(idSerie)
      setItems((prev) => ({ ...prev, [idSerie]: data }))
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    }
  }

  const doDelete = async (s: MediaSerieDto) => {
    if (
      !window.confirm(`Supprimer la série « ${s.titre} » et tous ses items ?`)
    )
      return
    try {
      await deleteSerie(s.idSerie)
      toast("Série supprimée.", "success")
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    }
  }

  const doAddItem = async (s: MediaSerieDto) => {
    if (!newMedia.idMedia.trim()) {
      toast("ID média requis", "error")
      return
    }
    setBusy(true)
    try {
      await addSerieItem(s.idSerie, {
        idMedia: Number(newMedia.idMedia),
        datePrise: newMedia.datePrise || null,
        commentaire: newMedia.commentaire || undefined,
      })
      toast("Média ajouté à la série.", "success")
      setNewMedia({ idMedia: "", datePrise: "", commentaire: "" })
      await loadItems(s.idSerie)
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(false)
    }
  }

  const doRemoveItem = async (idSerie: number, idMedia: number) => {
    if (!window.confirm("Retirer ce média de la série ?")) return
    try {
      await removeSerieItem(idSerie, idMedia)
      await loadItems(idSerie)
      toast("Média retiré.", "success")
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
            Séries évolutives
          </h2>
          <Pill tone="primary">{series.length}</Pill>
        </div>
        <button
          onClick={() => setEditing({ serie: null })}
          className="px-4 py-2.5 rounded text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110"
          style={primaryBtn}
        >
          <Icon name="plus" size={15} /> Nouvelle série
        </button>
      </div>

      {seriesLoading ? (
        <EmptyState icon="chart">Chargement…</EmptyState>
      ) : series.length === 0 ? (
        <EmptyState icon="chart">
          Aucune série. Créez-en une pour suivre un même lieu dans le temps.
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {series.map((s) => (
            <div key={s.idSerie} className="p-4 rounded-lg" style={card}>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3
                      className="text-base font-medium"
                      style={{ fontFamily: "var(--font-serif)" }}
                    >
                      {s.titre}
                    </h3>
                    <Pill tone="primary">#{s.idSerie}</Pill>
                    {s.autoRattachement && <Pill tone="success">auto GPS</Pill>}
                  </div>
                  {s.description && (
                    <p className="text-xs mt-1" style={muted}>
                      {s.description}
                    </p>
                  )}
                  <p className="text-xs mt-1" style={muted}>
                    {s.latitude != null && s.longitude != null
                      ? `${s.latitude.toFixed(5)}, ${s.longitude.toFixed(5)} (±${s.rayonM} m)`
                      : "Sans coordonnées GPS"}
                    {s.azimutDeg != null ? ` · azimut ${s.azimutDeg}°` : ""}
                  </p>
                  <p
                    className="text-xs mt-0.5"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    {s.nbItems} item(s)
                    {s.debut && s.fin
                      ? ` · ${fmtDate(s.debut)} → ${fmtDate(s.fin)}`
                      : ""}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => {
                      setViewing(s)
                      loadItems(s.idSerie)
                    }}
                    className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5"
                    style={ghostBtn}
                  >
                    <Icon name="eye" size={13} /> Timeline
                  </button>
                  <button
                    onClick={() => setEditing({ serie: s })}
                    className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5"
                    style={ghostBtn}
                  >
                    <Icon name="edit" size={13} /> Éditer
                  </button>
                  <button
                    onClick={() => doDelete(s)}
                    className="px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5"
                    style={{ ...ghostBtn, color: "#f87171" }}
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>

              <div
                className="mt-3 pt-3 grid grid-cols-1 sm:grid-cols-[100px_150px_1fr_auto] gap-2"
                style={{ borderTop: rowBorder }}
              >
                <input
                  placeholder="ID média"
                  value={newMedia.idMedia}
                  onChange={(e) =>
                    setNewMedia({ ...newMedia, idMedia: e.target.value })
                  }
                  className={inputCls}
                  style={fieldGlass}
                />
                <input
                  type="datetime-local"
                  value={newMedia.datePrise}
                  onChange={(e) =>
                    setNewMedia({ ...newMedia, datePrise: e.target.value })
                  }
                  className={inputCls}
                  style={fieldGlass}
                />
                <input
                  placeholder="Commentaire"
                  value={newMedia.commentaire}
                  onChange={(e) =>
                    setNewMedia({ ...newMedia, commentaire: e.target.value })
                  }
                  className={inputCls}
                  style={fieldGlass}
                />
                <button
                  onClick={() => doAddItem(s)}
                  disabled={busy}
                  className="px-3 py-2 rounded text-xs disabled:opacity-50"
                  style={primaryBtn}
                >
                  <Icon name="plus" size={12} /> Ajouter
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <SerieFormModal
          initial={editing.serie}
          onClose={() => setEditing(null)}
          onSaved={() => refreshSeries()}
        />
      )}

      {viewing && (
        <Modal
          title={`Timeline · ${viewing.titre}`}
          size="lg"
          onClose={() => setViewing(null)}
          footer={
            <button
              onClick={() => setViewing(null)}
              className="px-4 py-2 rounded text-sm"
              style={ghostBtn}
            >
              Fermer
            </button>
          }
        >
          {!items[viewing.idSerie] ? (
            <EmptyState icon="log">Chargement…</EmptyState>
          ) : items[viewing.idSerie]!.length === 0 ? (
            <EmptyState icon="log">Aucun média dans cette série.</EmptyState>
          ) : (
            <ol
              className="relative border-l-2 ml-3 space-y-4"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--border) 60%, transparent)",
              }}
            >
              {items[viewing.idSerie]!.map((it) => (
                <li key={it.idItem} className="ml-4">
                  <span
                    className="absolute -left-2 w-4 h-4 rounded-full"
                    style={{
                      background: "var(--primary)",
                      border:
                        "2px solid color-mix(in srgb, var(--card) 60%, transparent)",
                    }}
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <Pill tone={SAISON_TONE[it.saison] ?? "muted"}>
                      {it.saisonLibelle}
                    </Pill>
                    <span
                      className="text-xs"
                      style={{ ...muted, fontFamily: "var(--font-mono)" }}
                    >
                      {it.annee} · {fmtDate(it.datePrise)}
                    </span>
                    {it.estReference && <Pill tone="warning">référence</Pill>}
                    <Pill tone={it.origine === "AUTO" ? "success" : "muted"}>
                      {it.origine}
                    </Pill>
                    <button
                      onClick={() => doRemoveItem(viewing.idSerie, it.idMedia)}
                      className="ml-auto text-xs px-2 py-1 rounded"
                      style={{ ...ghostBtn, color: "#f87171" }}
                    >
                      <Icon name="trash" size={11} />
                    </button>
                  </div>
                  <p className="text-sm mt-1">
                    Média #{it.idMedia} — {it.mediaTitre ?? "sans titre"}
                  </p>
                  {it.commentaire && (
                    <p className="text-xs mt-1" style={muted}>
                      {it.commentaire}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </Modal>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   TAXONS — Formulaire + liste
   ═══════════════════════════════════════════════════════════════════ */

function TaxonFormModal({
  initial,
  axe,
  onClose,
  onSaved,
}: {
  initial: MediaTaxonDto | null
  axe: TaxonAxe
  onClose: () => void
  onSaved: () => void
}) {
  const { createTaxon, updateTaxon } = useApp()
  const [form, setForm] = useState({
    code: initial?.code ?? "",
    libelle: initial?.libelle ?? "",
    description: initial?.description ?? "",
    ordre: String(initial?.ordre ?? 0),
    actif: initial?.actif ?? true,
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!form.code.trim() || !form.libelle.trim()) {
      setErr("Code et libellé obligatoires.")
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const payload = {
        axe,
        code: form.code.trim().toUpperCase(),
        libelle: form.libelle.trim(),
        description: form.description.trim() || undefined,
        ordre: Number(form.ordre) || 0,
        actif: form.actif,
      }
      if (initial) await updateTaxon(initial.idTaxon, payload)
      else await createTaxon(payload)
      onSaved()
      onClose()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur")
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormModal
      title={
        initial
          ? `Modifier ${initial.libelle}`
          : `Nouveau ${axe === "CATEGORIE" ? "catégorie" : "nature"}`
      }
      size="sm"
      err={err}
      busy={busy}
      saveLabel={initial ? "Enregistrer" : "Créer"}
      onClose={onClose}
      onSave={save}
    >
      <div className="space-y-3">
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Code *
          </label>
          <input
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            className={`${inputCls} uppercase`}
            style={inputStyle}
            placeholder="AGRONOMIE"
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Libellé *
          </label>
          <input
            value={form.libelle}
            onChange={(e) => setForm({ ...form, libelle: e.target.value })}
            className={inputCls}
            style={inputStyle}
            placeholder="Agronomie"
          />
        </div>
        <div>
          <label className="block text-xs mb-1.5" style={muted}>
            Description
          </label>
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className={`${inputCls} resize-none`}
            style={inputStyle}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs mb-1.5" style={muted}>
              Ordre
            </label>
            <input
              type="number"
              min={0}
              value={form.ordre}
              onChange={(e) => setForm({ ...form, ordre: e.target.value })}
              className={inputCls}
              style={inputStyle}
            />
          </div>
          <div className="flex items-end">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.actif}
                onChange={(e) => setForm({ ...form, actif: e.target.checked })}
              />
              Actif
            </label>
          </div>
        </div>
      </div>
    </FormModal>
  )
}

export function TaxonsTab() {
  const { toast } = useToast()
  const { categories, natures, taxonsLoading, refreshTaxons, deleteTaxon } =
    useApp()
  const [axe, setAxe] = useState<TaxonAxe>("CATEGORIE")
  const [editing, setEditing] = useState<{
    taxon: MediaTaxonDto | null
  } | null>(null)

  useEffect(() => {
    refreshTaxons().catch(() => {})
  }, [refreshTaxons])

  const list = axe === "CATEGORIE" ? categories : natures

  const doDelete = async (t: MediaTaxonDto) => {
    if (!window.confirm(`Supprimer « ${t.libelle} » ?`)) return
    try {
      await deleteTaxon(t.idTaxon)
      toast("Taxon supprimé.", "success")
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
            Vocabulaire contrôlé
          </h2>
          <Pill tone="primary">{list.length}</Pill>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="flex rounded overflow-hidden"
            style={{
              border:
                "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
            }}
          >
            {(["CATEGORIE", "NATURE"] as TaxonAxe[]).map((a) => (
              <button
                key={a}
                onClick={() => setAxe(a)}
                className="px-3 py-2 text-xs"
                style={
                  axe === a
                    ? primaryBtn
                    : {
                        background:
                          "color-mix(in srgb, var(--secondary) 60%, transparent)",
                        backdropFilter: "blur(6px)",
                        WebkitBackdropFilter: "blur(6px)",
                        ...muted,
                      }
                }
              >
                {a === "CATEGORIE" ? "Catégories" : "Natures"}
              </button>
            ))}
          </div>
          <button
            onClick={() => setEditing({ taxon: null })}
            className="px-4 py-2.5 rounded text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110"
            style={primaryBtn}
          >
            <Icon name="plus" size={15} /> Ajouter
          </button>
        </div>
      </div>

      {taxonsLoading ? (
        <EmptyState icon="tag">Chargement…</EmptyState>
      ) : list.length === 0 ? (
        <EmptyState icon="tag">Aucun taxon. Ajoutez-en un.</EmptyState>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {list.map((t) => (
            <div
              key={t.idTaxon}
              className="p-4 rounded-lg flex flex-col gap-2"
              style={{ ...card, opacity: t.actif ? 1 : 0.55 }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Pill tone="primary">{t.code}</Pill>
                  <p className="text-sm font-medium mt-1 truncate">
                    {t.libelle}
                  </p>
                  <p
                    className="text-[10px]"
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
                  >
                    #{t.idTaxon}
                  </p>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => setEditing({ taxon: t })}
                    className="p-1.5 rounded"
                    style={ghostBtn}
                    aria-label="Modifier"
                  >
                    <Icon name="edit" size={13} />
                  </button>
                  <button
                    onClick={() => doDelete(t)}
                    className="p-1.5 rounded"
                    style={{ ...ghostBtn, color: "#f87171" }}
                    aria-label="Supprimer"
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>
              {t.description && (
                <p className="text-xs line-clamp-2" style={muted}>
                  {t.description}
                </p>
              )}
              {!t.actif && <Pill tone="muted">inactif</Pill>}
            </div>
          ))}
        </div>
      )}

      {editing && (
        <TaxonFormModal
          initial={editing.taxon}
          axe={axe}
          onClose={() => setEditing(null)}
          onSaved={() => refreshTaxons()}
        />
      )}
    </div>
  )
}

/* ═══════════ Image de fond d'un média (cache + chargement différé) ═══════════ */

const imgCache = new Map<number, string | null>()

export function useMediaImage(idMedia: number, enabled: boolean) {
  const [url, setUrl] = useState<string | null>(imgCache.get(idMedia) ?? null)

  useEffect(() => {
    if (!enabled || imgCache.has(idMedia)) {
      if (imgCache.has(idMedia)) setUrl(imgCache.get(idMedia) ?? null)
      return
    }
    let cancelled = false
    ;(async () => {
      let found: string | null = null
      for (const variant of ["MINIATURE", "WEB"] as const) {
        try {
          const u = await resolveMediaSrc(idMedia, variant)
          if (u) {
            found = fixLocalHost(u)
            break
          }
        } catch {
          /* variante suivante */
        }
      }
      imgCache.set(idMedia, found)
      if (!cancelled) setUrl(found)
    })()
    return () => {
      cancelled = true
    }
  }, [idMedia, enabled])

  return url
}

/* ═══════════ Carte média avec l'image en arrière-plan ═══════════ */

export function MediaBgCard({
  media,
  selected,
  onToggleSelect,
  header,
  footer,
  children, // pills statut / type… // boutons d'action // titre, prix, badges…
}: {
  media: Media
  selected?: boolean
  onToggleSelect?: () => void
  header?: ReactNode
  footer?: ReactNode
  children?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  // Ne charge l'image que lorsque la carte entre dans le viewport
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true)
      return
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisible(true)
          io.disconnect()
        }
      },
      { rootMargin: "200px" },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const url = useMediaImage(media.idMedia, visible)

  return (
    <div
      ref={ref}
      id={
        `media-${media.idMedia}` // compatible avec le scroll de navigateTo()
      }
      className="relative rounded-lg overflow-hidden flex flex-col justify-between min-h-[220px] p-3 text-white"
      style={{
        backgroundColor: "color-mix(in srgb, var(--card) 60%, transparent)",
        backgroundImage: url ? `url("${url}")` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        border: selected
          ? "2px solid var(--primary)"
          : "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
      }}
    >
      {/* Voile dégradé pour la lisibilité */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background: url
            ? "linear-gradient(to top, rgba(0,0,0,.85) 0%, rgba(0,0,0,.4) 55%, rgba(0,0,0,.3) 100%)"
            : "transparent",
        }}
      />

      <div className="relative flex items-start justify-between gap-2">
        <input
          type="checkbox"
          checked={!!selected}
          onChange={onToggleSelect}
          aria-label={`Sélectionner ${media.idMedia}`}
        />
        <div className="flex flex-wrap gap-1 justify-end">{header}</div>
      </div>

      <div className="relative mt-8 space-y-2">
        {children}
        {footer && (
          <div
            className="flex flex-wrap gap-1 rounded-md p-1"
            style={{
              background: "rgba(0,0,0,.4)",
              backdropFilter: "blur(6px)",
              WebkitBackdropFilter: "blur(6px)",
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

/* ═══════════ Miniature d'aperçu (chargement différé) ═══════════ */

function MediaThumb({ media, size = 56 }: { media: Media; size?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true)
      return
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisible(true)
          io.disconnect()
        }
      },
      { rootMargin: "200px" },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const url = useMediaImage(media.idMedia, visible)

  return (
    <div
      ref={ref}
      className="rounded-md overflow-hidden flex items-center justify-center flex-shrink-0"
      style={{
        width: size,
        height: size,
        background: "color-mix(in srgb, var(--secondary) 60%, transparent)",
        border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
        color: "var(--muted-foreground)",
      }}
    >
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover"
        />
      ) : (
        <Icon name="image" size={Math.round(size / 3)} />
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   MÉDIATHÈQUE — Fusion Modération + Mise en vente + Médias
   ═══════════════════════════════════════════════════════════════════ */

type MediaFilter = "tous" | "en_attente" | "prets" | "en_vente" | "sans_prix" | "retirés" | "rejetés"
type ViewMode = "table" | "grouped"

interface MediathequeTabProps {
  onGoTab?: (tab: string) => void
}

export function MediathequeTab({ onGoTab }: MediathequeTabProps) {
  const { toast } = useToast()
  const { categories, natures, series } = useApp()

  const { medias, loading, reload } = usePretsMedias(300)
  const { err, setErr, busy, setBusy } = useApiError()
  const runBulk = useBulkAction()

  /* Filtres */
  const [filter, setFilter] = useState<MediaFilter>("tous")
  const [typeMedia, setTypeMedia] = useState<string>("")
  const [q, setQ] = useState("")
  const [filterCategorie, setFilterCategorie] = useState<number | "">("")
  const [filterNature, setFilterNature] = useState<number | "">("")

  /* Vue */
  const [viewMode, setViewMode] = useState<ViewMode>("table")

  /* Sélection */
  const [selected, setSelected] = useState<Set<number>>(new Set())

  /* Données enrichies */
  const [prixMap, setPrixMap] = useState<Record<number, MediaTarifDto | null>>(
    {},
  )
  const [classifMap, setClassifMap] = useState<Record<number, {
    idCategorie: number | null
    idNature: number | null
  }>>({})
  const [serieIdsByMedia, setSerieIdsByMedia] =
    useState<Record<number, number[]>>({})

  /* Modales */
  const [editing, setEditing] = useState<Media | null>(null)
  const [classifying, setClassifying] = useState<Media | null>(null)
  const [grouping, setGrouping] = useState<Media | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [bulkModal, setBulkModal] =
    useState<"prix" | "valider" | "rejeter" | null>(null)
  const [bulkPrix, setBulkPrix] = useState("")
  const [bulkDevise, setBulkDevise] = useState("USD")
  const [rejectMotif, setRejectMotif] = useState("")

  /* ═══════════ Chargements ═══════════ */

  /* Tarifs propres */
  useEffect(() => {
    if (medias.length === 0) return
    const prets = medias.filter((m) => m.statut === "PRET")
    if (prets.length === 0) return
    ;(async () => {
      const map: Record<number, MediaTarifDto | null> = {}
      await Promise.all(
        prets.map(async (m) => {
          try {
            const t = await mediaAdmin.getTarif(m.idMedia)
            map[m.idMedia] = t ?? null
          } catch (e: any) {
            if (e?.response?.status !== 404) {
              console.warn(`Tarif #${m.idMedia} indisponible`, e)
            }
            map[m.idMedia] = null
          }
        }),
      )
      setPrixMap(map)
    })()
  }, [medias])

  /* Classifications */
  useEffect(() => {
    if (medias.length === 0) return
    ;(async () => {
      const map: Record<number, {
        idCategorie: number | null
        idNature: number | null
      }> = {}
      await Promise.all(
        medias.map(async (m) => {
          try {
            const c = await mediaClassificationService.get(m.idMedia)
            if (c) {
              map[m.idMedia] = {
                idCategorie: c.idCategorie ?? null,
                idNature: c.idNature ?? null,
              }
            }
          } catch {
            /* silent */
          }
        }),
      )
      setClassifMap(map)
    })()
  }, [medias])

  /* Séries par média */
  useEffect(() => {
    if (medias.length === 0) return
    ;(async () => {
      const map: Record<number, number[]> = {}
      await Promise.all(
        medias.map(async (m) => {
          try {
            const items = await mediaAdmin.getSeriesForMedia(m.idMedia)
            map[m.idMedia] = (items ?? [])
              .map((i: any) => i.idSerie)
              .filter(Boolean)
          } catch {
            /* silent */
          }
        }),
      )
      setSerieIdsByMedia(map)
    })()
  }, [medias])

  /* ═══════════ Filtrage ═══════════ */

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return medias.filter((m) => {
      const t = prixMap[m.idMedia]
      const prixMedia = webPrice(m)
      const aUnPrix = t != null || prixMedia != null
      const enVente = t ? !!t.enVente : prixMedia != null

      switch (filter) {
        case "en_attente":
          if (m.statut !== "EN_ATTENTE_VALIDATION") return false
          break
        case "prets":
          if (m.statut !== "PRET") return false
          break
        case "en_vente":
          if (m.statut !== "PRET" || !enVente) return false
          break
        case "sans_prix":
          if (m.statut !== "PRET" || aUnPrix) return false
          break
        case "retirés":
          if (m.statut !== "PRET" || !t || t.enVente) return false
          break
        case "rejetés":
          if (m.statut !== "REJETE" && m.statut !== "ECHEC") return false
          break
      }

      if (typeMedia && m.typeMedia !== typeMedia) return false
      if (
        s &&
        !`${m.titre ?? ""} ${m.nomAuteur ?? ""} #${m.idMedia}`
          .toLowerCase()
          .includes(s)
      )
        return false

      if (
        filterCategorie &&
        classifMap[m.idMedia]?.idCategorie !== filterCategorie
      )
        return false
      if (filterNature && classifMap[m.idMedia]?.idNature !== filterNature)
        return false

      return true
    })
  }, [
    medias,
    prixMap,
    classifMap,
    filter,
    typeMedia,
    q,
    filterCategorie,
    filterNature,
  ])

  const counts = useMemo(() => {
    let en_attente = 0,
      prets = 0,
      en_vente = 0,
      sans_prix = 0,
      retirés = 0,
      rejetés = 0
    medias.forEach((m) => {
      if (m.statut === "EN_ATTENTE_VALIDATION") en_attente++
      else if (m.statut === "REJETE" || m.statut === "ECHEC") rejetés++
      else if (m.statut === "PRET") {
        prets++
        const t = prixMap[m.idMedia]
        const p = webPrice(m)
        if (t?.enVente) en_vente++
        else if (t && !t.enVente) retirés++
        else if (!t && p != null) en_vente++
        else sans_prix++
      }
    })
    return {
      tous: medias.length,
      en_attente,
      prets,
      en_vente,
      sans_prix,
      retirés,
      rejetés,
    }
  }, [medias, prixMap])

  /* ═══════════ Sélection ═══════════ */

  const toggleSelect = (id: number) =>
    setSelected((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const allOnPage =
    filtered.length > 0 && filtered.every((m) => selected.has(m.idMedia))
  const toggleAll = () =>
    setSelected((prev) => {
      const n = new Set(prev)
      if (allOnPage) filtered.forEach((m) => n.delete(m.idMedia))
      else filtered.forEach((m) => n.add(m.idMedia))
      return n
    })

  /* ═══════════ Actions individuelles ═══════════ */

  const valider = async (m: Media) => {
    if (
      !window.confirm(
        `Valider le média #${m.idMedia} « ${m.titre ?? "sans titre"} » ?`,
      )
    )
      return
    setBusy(m.idMedia)
    try {
      await mediaAdmin.valider(m.idMedia)
      toast(`Média #${m.idMedia} validé → pipeline démarré.`, "success")
      await reload()
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(null)
    }
  }

  const rejeter = async (m: Media) => {
    if (!window.confirm(`Rejeter le média #${m.idMedia} ?`)) return
    setBusy(m.idMedia)
    try {
      await mediaAdmin.rejeter(m.idMedia, "Rejeté par l'administrateur")
      toast(`Média #${m.idMedia} rejeté.`, "success")
      await reload()
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(null)
    }
  }

  const doRetirer = async (m: Media) => {
    if (!window.confirm(`Retirer le média #${m.idMedia} de la vente ?`)) return
    setBusy(m.idMedia)
    try {
      await tarifApi.fixer(m.idMedia, {
        prixBase: 0,
        devise: "USD",
        enVente: false,
      })
      toast(`Média #${m.idMedia} retiré de la vente.`, "success")
      await reload()
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(null)
    }
  }

  const doRetablir = async (m: Media) => {
    if (
      !window.confirm(`Rétablir le tarif du type pour le média #${m.idMedia} ?`)
    )
      return
    setBusy(m.idMedia)
    try {
      await tarifApi.retablirTarif(m.idMedia)
      toast(`Tarif du type rétabli pour #${m.idMedia}.`, "success")
      await reload()
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(null)
    }
  }

  /* ═══════════ Actions groupées ═══════════ */

  const doBulkValider = async () => {
    setBusy("bulk")
    const { ok, ko } = await runBulk(
      selected,
      async (id) => {
        await mediaAdmin.valider(id)
      },
      "validé(s)",
    )
    setBusy(null)
    setBulkModal(null)
    setSelected(new Set())
    if (ok + ko > 0) await reload()
  }

  const doBulkRejeter = async () => {
    if (!rejectMotif.trim()) {
      toast("Motif requis", "error")
      return
    }
    setBusy("bulk")
    const { ok, ko } = await runBulk(
      selected,
      async (id) => {
        await mediaAdmin.rejeter(id, rejectMotif.trim())
      },
      "rejeté(s)",
    )
    setRejectMotif("")
    setBusy(null)
    setBulkModal(null)
    setSelected(new Set())
    if (ok + ko > 0) await reload()
  }

  const doBulkPrix = async () => {
    const prix = Number(bulkPrix)
    if (!bulkPrix.trim() || isNaN(prix) || prix < 0) {
      toast("Prix invalide", "error")
      return
    }
    setBusy("bulk")
    const { ok, ko } = await runBulk(
      selected,
      async (id) => {
        await tarifApi.fixer(id, {
          prixBase: prix,
          devise: bulkDevise.trim().toUpperCase() || "USD",
          enVente: true,
        })
      },
      "mis en vente",
    )
    setBulkPrix("")
    setBusy(null)
    setBulkModal(null)
    setSelected(new Set())
    if (ok + ko > 0) await reload()
  }

  /* ═══════════ Rendu ═══════════ */

  return (
    <div>
      {err && <ErrBox msg={err} />}

      {/* ═══════════ Barre d'outils unifiée ═══════════ */}
      <div className="rounded-lg p-2.5 mb-3 space-y-2" style={panelGlass}>
        {/* Niveau 1 : recherche · compteur · actions · vue */}
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Titre, auteur, #id…"
            className="w-full sm:w-64"
          />

          <span
            className="text-xs whitespace-nowrap"
            style={{ ...mono, ...muted }}
          >
            {filtered.length} média(s)
          </span>

          <div className="flex items-center gap-2 ml-auto">
            <RefreshButton onClick={reload} />

            <button
              onClick={() => onGoTab?.("tarifs")}
              className="px-2.5 py-2 rounded text-xs inline-flex items-center gap-1.5"
              style={ghostBtn}
              title="Voir la grille & les licences"
              aria-label="Voir la grille et les licences"
            >
              <Icon name="tag" size={13} />
              <span className="hidden md:inline">Grille & licences</span>
            </button>

            <div
              className="flex rounded overflow-hidden"
              style={{
                border:
                  "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
              }}
            >
              {([
                { key: "table", label: "Tableau", icon: "grid" },
                { key: "grouped", label: "Groupé", icon: "layers" },
              ] as const).map((v) => (
                <button
                  key={v.key}
                  onClick={() => setViewMode(v.key)}
                  className="px-3 py-2 text-xs inline-flex items-center gap-1.5"
                  style={
                    viewMode === v.key
                      ? primaryBtn
                      : {
                          background:
                            "color-mix(in srgb, var(--secondary) 60%, transparent)",
                          color: "var(--muted-foreground)",
                        }
                  }
                  title={`Vue ${v.label.toLowerCase()}`}
                >
                  <Icon name={v.icon} size={12} />
                  <span className="hidden sm:inline">{v.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Niveau 2 : filtres */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as MediaFilter)}
            className={`${inputCls} !w-auto !py-1.5 text-xs`}
            style={fieldGlass}
            aria-label="Filtrer par état"
          >
            <option value="tous">Tous ({counts.tous})</option>
            <option value="en_attente">En attente ({counts.en_attente})</option>
            <option value="prets">Prêts ({counts.prets})</option>
            <option value="en_vente">En vente ({counts.en_vente})</option>
            <option value="sans_prix">Sans prix ({counts.sans_prix})</option>
            <option value="retirés">Retirés ({counts.retirés})</option>
            <option value="rejetés">Rejetés / Échec ({counts.rejetés})</option>
          </select>

          <select
            value={typeMedia}
            onChange={(e) => setTypeMedia(e.target.value)}
            className={`${inputCls} !w-auto !py-1.5 text-xs`}
            style={fieldGlass}
            aria-label="Filtrer par type"
          >
            <option value="">Tous types</option>
            {[
              "PHOTO",
              "MAGAZINE",
              "LIVRE",
              "RAPPORT",
              "DOCUMENT",
              "VIDEO",
              "AUDIO",
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>

          <select
            value={filterCategorie}
            onChange={(e) =>
              setFilterCategorie(e.target.value ? Number(e.target.value) : "")
            }
            className={`${inputCls} !w-auto !py-1.5 text-xs`}
            style={fieldGlass}
            aria-label="Filtrer par catégorie"
          >
            <option value="">Toutes catégories</option>
            {categories
              .filter((c) => c.actif)
              .map((c) => (
                <option key={c.idTaxon} value={c.idTaxon}>
                  {c.libelle}
                </option>
              ))}
          </select>

          <select
            value={filterNature}
            onChange={(e) =>
              setFilterNature(e.target.value ? Number(e.target.value) : "")
            }
            className={`${inputCls} !w-auto !py-1.5 text-xs`}
            style={fieldGlass}
            aria-label="Filtrer par nature"
          >
            <option value="">Toutes natures</option>
            {natures
              .filter((n) => n.actif)
              .map((n) => (
                <option key={n.idTaxon} value={n.idTaxon}>
                  {n.libelle}
                </option>
              ))}
          </select>

          {(filter !== "tous" ||
            typeMedia ||
            filterCategorie ||
            filterNature ||
            q) && (
            <button
              onClick={() => {
                setFilter("tous")
                setTypeMedia("")
                setFilterCategorie("")
                setFilterNature("")
                setQ("")
              }}
              className="text-xs px-2.5 py-1.5 rounded inline-flex items-center gap-1"
              style={ghostBtn}
            >
              <Icon name="x" size={11} /> Réinitialiser
            </button>
          )}
        </div>

        {/* Niveau 3 : sélection (visible seulement si des médias sont cochés) */}
        {selected.size > 0 && (
          <div
            className="pt-2"
            style={{
              borderTop:
                "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
            }}
          >
            <SelectionBar
              count={selected.size}
              onBulkValider={() => setBulkModal("valider")}
              onBulkRejeter={() => setBulkModal("rejeter")}
              onBulkPrix={() => setBulkModal("prix")}
              onClear={() => setSelected(new Set())}
            />
          </div>
        )}
      </div>

      {/* ═══════════ Vue conditionnelle ═══════════ */}
      {viewMode === "table" ? (
        /* ─────────── VUE TABLEAU ─────────── */
        <div className="rounded-lg overflow-auto max-h-[72vh]" style={card}>
          <table className="w-full text-sm border-collapse">
            <thead className="sticky top-0 z-10">
              <tr style={thGlass}>
                <th className="px-3 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={allOnPage}
                    onChange={toggleAll}
                    aria-label="Tout sélectionner"
                  />
                </th>
                {[
                  { h: "Média", cls: "" },
                  { h: "Type", cls: "" },
                  { h: "Statut", cls: "" },
                  { h: "Prix actuel", cls: "" },
                  { h: "État", cls: "" },
                  { h: "Actions", cls: "text-right" },
                ].map(({ h, cls }) => (
                  <th
                    key={h}
                    className={`text-left px-3 py-3 text-[11px] font-medium uppercase tracking-wider whitespace-nowrap ${cls}`}
                    style={{ ...muted, fontFamily: "var(--font-mono)" }}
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
                    colSpan={7}
                    className="px-4 py-10 text-center"
                    style={muted}
                  >
                    Chargement…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyState icon="tag">
                      {filter === "sans_prix"
                        ? "Tous les médias prêts ont un prix. 🎉"
                        : "Aucun média pour ce filtre."}
                    </EmptyState>
                  </td>
                </tr>
              ) : (
                filtered.map((m, i) => {
                  const t = prixMap[m.idMedia]
                  const prixMedia = webPrice(m)
                  const deviseMedia = m.devise ?? "USD"
                  const aUnPrix = t != null || prixMedia != null
                  const enVente = t ? !!t.enVente : prixMedia != null
                  const prixAffiche = t
                    ? `${Number(t.prixBase).toFixed(2)} ${t.devise}`
                    : prixMedia != null
                      ? `${Number(prixMedia).toFixed(2)} ${deviseMedia}`
                      : null
                  const origine = t
                    ? "propre"
                    : prixMedia != null
                      ? "type"
                      : null
                  const isSel = selected.has(m.idMedia)
                  const rowBusy = busy === m.idMedia
                  const stop = (e: React.SyntheticEvent) => e.stopPropagation()

                  return (
                    <tr
                      key={m.idMedia}
                      id={`media-${m.idMedia}`}
                      tabIndex={0}
                      role="button"
                      aria-label={`Voir les détails du média ${m.idMedia}`}
                      onClick={() => setDetailId(m.idMedia)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          setDetailId(m.idMedia)
                        }
                      }}
                      className="cursor-pointer transition-colors hover:brightness-125 focus:outline-none focus-visible:brightness-125"
                      style={{
                        borderTop: i > 0 ? rowBorder : undefined,
                        background: isSel
                          ? "color-mix(in srgb, var(--primary) 10%, transparent)"
                          : undefined,
                      }}
                    >
                      {/* Sélection */}
                      <td className="px-3 py-2" onClick={stop}>
                        <input
                          type="checkbox"
                          checked={isSel}
                          onChange={() => toggleSelect(m.idMedia)}
                          aria-label={`Sélectionner ${m.idMedia}`}
                        />
                      </td>

                      {/* Aperçu + titre */}
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <MediaThumb media={m} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate max-w-[260px]">
                              {m.titre ?? "Sans titre"}
                            </p>
                            <p
                              className="text-[11px] truncate max-w-[260px]"
                              style={{ ...mono, ...muted }}
                            >
                              #{m.idMedia} · {m.nomAuteur ?? "—"}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Type */}
                      <td
                        className="px-3 py-2 text-xs whitespace-nowrap"
                        style={{ ...mono, ...muted }}
                      >
                        {m.typeMedia}
                      </td>

                      {/* Statut */}
                      <td className="px-3 py-2">
                        <Pill tone={STATUT_MEDIA_TONE[m.statut] ?? "muted"}>
                          {m.statut}
                        </Pill>
                      </td>

                      {/* Prix */}
                      <td className="px-3 py-2 whitespace-nowrap">
                        {prixAffiche ? (
                          <>
                            <span className="text-xs tabular-nums" style={mono}>
                              {prixAffiche}
                            </span>
                            <span className="block text-[10px]" style={muted}>
                              prix {origine}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs" style={muted}>
                            —
                          </span>
                        )}
                      </td>

                      {/* État de vente */}
                      <td className="px-3 py-2">
                        {m.statut === "PRET" ? (
                          !aUnPrix ? (
                            <Pill tone="warning">sans prix</Pill>
                          ) : enVente ? (
                            <Pill tone="success">en vente</Pill>
                          ) : (
                            <Pill tone="muted">retiré</Pill>
                          )
                        ) : (
                          <span className="text-xs" style={muted}>
                            —
                          </span>
                        )}
                      </td>

                      {/* Actions (ne déclenchent pas l'ouverture des détails) */}
                      <td className="px-3 py-2" onClick={stop} onKeyDown={stop}>
                        <div className="flex flex-wrap gap-1 justify-end">
                          {m.statut === "EN_ATTENTE_VALIDATION" && (
                            <>
                              <button
                                onClick={() => void valider(m)}
                                disabled={rowBusy}
                                className="text-xs px-2 py-1 rounded inline-flex items-center gap-1 disabled:opacity-50"
                                style={primaryBtn}
                              >
                                <Icon name="check" size={11} /> Valider
                              </button>
                              <button
                                onClick={() => void rejeter(m)}
                                disabled={rowBusy}
                                className="text-xs px-2 py-1 rounded inline-flex items-center gap-1 disabled:opacity-50"
                                style={{ ...ghostBtn, color: "#f87171" }}
                              >
                                <Icon name="x" size={11} /> Rejeter
                              </button>
                            </>
                          )}

                          {m.statut === "PRET" && (
                            <>
                              <button
                                onClick={() => setClassifying(m)}
                                disabled={rowBusy}
                                className="text-xs px-2 py-1 rounded inline-flex items-center gap-1 disabled:opacity-50"
                                style={ghostBtn}
                              >
                                <Icon name="tag" size={11} /> Classer
                              </button>
                              <button
                                onClick={() => setGrouping(m)}
                                disabled={rowBusy}
                                className="text-xs px-2 py-1 rounded inline-flex items-center gap-1 disabled:opacity-50"
                                style={ghostBtn}
                              >
                                <Icon name="library" size={11} /> Grouper
                              </button>
                              <button
                                onClick={() => setEditing(m)}
                                disabled={rowBusy}
                                className="text-xs px-2 py-1 rounded inline-flex items-center gap-1 disabled:opacity-50"
                                style={primaryBtn}
                              >
                                <Icon name="edit" size={11} /> Prix
                              </button>
                              {enVente && (
                                <button
                                  onClick={() => void doRetirer(m)}
                                  disabled={rowBusy}
                                  className="text-xs px-2 py-1 rounded disabled:opacity-50"
                                  style={{ ...ghostBtn, color: "#f87171" }}
                                >
                                  Retirer
                                </button>
                              )}
                              {t && (
                                <button
                                  onClick={() => void doRetablir(m)}
                                  disabled={rowBusy}
                                  className="text-xs px-2 py-1 rounded disabled:opacity-50"
                                  style={ghostBtn}
                                >
                                  Rétablir
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* ─────────── VUE GROUPÉE ─────────── */
        <GroupedView
          medias={filtered}
          classifMap={classifMap}
          categories={categories}
          natures={natures}
          series={series.map((s) => ({
            idSerie: s.idSerie,
            titre: s.titre,
            nbItems: s.nbItems,
          }))}
          serieIdsByMedia={serieIdsByMedia}
          prixMap={prixMap}
          onClasser={(m) => setClassifying(m)}
          onGrouper={(m) => setGrouping(m)}
          onPrix={(m) => setEditing(m)}
          onDetails={(m) => setDetailId(m.idMedia)}
          selected={selected}
          onToggleSelect={toggleSelect}
          CardComponent={MediaBgCard}
        />
      )}

      {/* ═══════════ Modales ═══════════ */}

      {/* Prix */}
      {editing && (
        <FixerPrixModal
          media={editing}
          tarifActuel={prixMap[editing.idMedia] ?? null}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void reload()
          }}
        />
      )}

      {/* Classification */}
      {classifying && (
        <ClassificationModal
          mediaId={classifying.idMedia}
          mediaTitre={classifying.titre}
          onClose={() => setClassifying(null)}
          onSaved={() => {
            setClassifying(null)
            void reload()
          }}
        />
      )}

      {/* Groupement */}
      {grouping && (
        <GroupementModal
          mediaId={grouping.idMedia}
          mediaTitre={grouping.titre}
          onClose={() => setGrouping(null)}
          onSaved={() => {
            setGrouping(null)
            void reload()
          }}
        />
      )}

      {/* ⬇️ NOUVEAU : Détails complets */}
      {detailId != null && (
        <MediaDetailModal
          idMedia={detailId}
          onClose={() => setDetailId(null)}
        />
      )}

      {/* Modale prix en lot */}
      {bulkModal === "prix" && (
        <Modal
          title={`Attribuer un prix à ${selected.size} média(s)`}
          size="sm"
          onClose={() => setBulkModal(null)}
          footer={
            <>
              <button
                onClick={() => setBulkModal(null)}
                className="px-4 py-2 rounded text-sm"
                style={ghostBtn}
              >
                Annuler
              </button>
              <button
                onClick={() => void doBulkPrix()}
                disabled={busy === "bulk"}
                className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
                style={primaryBtn}
              >
                {busy === "bulk" ? "…" : "Appliquer"}
              </button>
            </>
          }
        >
          <p className="text-sm mb-3" style={muted}>
            Le prix sera appliqué à tous les médias sélectionnés (écrase les
            prix existants).
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1.5" style={muted}>
                Prix de base *
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={bulkPrix}
                onChange={(e) => setBulkPrix(e.target.value)}
                className={inputCls}
                style={inputStyle}
                placeholder="ex. 25"
              />
            </div>
            <div>
              <label className="block text-xs mb-1.5" style={muted}>
                Devise
              </label>
              <select
                value={bulkDevise}
                onChange={(e) => setBulkDevise(e.target.value)}
                className={inputCls}
                style={inputStyle}
              >
                <option value="EUR">EUR</option>
                <option value="USD">USD</option>
                <option value="MGA">MGA</option>
              </select>
            </div>
          </div>
        </Modal>
      )}

      {/* Modale validation en lot */}
      {bulkModal === "valider" && (
        <Modal
          title={`Valider ${selected.size} média(s)`}
          size="sm"
          onClose={() => setBulkModal(null)}
          footer={
            <>
              <button
                onClick={() => setBulkModal(null)}
                className="px-4 py-2 rounded text-sm"
                style={ghostBtn}
              >
                Annuler
              </button>
              <button
                onClick={() => void doBulkValider()}
                disabled={busy === "bulk"}
                className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
                style={primaryBtn}
              >
                {busy === "bulk" ? "…" : "Valider"}
              </button>
            </>
          }
        >
          <p className="text-sm" style={muted}>
            Les médias sélectionnés seront validés et entreront dans le pipeline
            de traitement.
          </p>
        </Modal>
      )}

      {/* Modale rejet en lot */}
      {bulkModal === "rejeter" && (
        <Modal
          title={`Rejeter ${selected.size} média(s)`}
          size="sm"
          onClose={() => setBulkModal(null)}
          footer={
            <>
              <button
                onClick={() => setBulkModal(null)}
                className="px-4 py-2 rounded text-sm"
                style={ghostBtn}
              >
                Annuler
              </button>
              <button
                onClick={() => void doBulkRejeter()}
                disabled={busy === "bulk"}
                className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
                style={{ background: "#f87171", color: "#0c0c0e" }}
              >
                {busy === "bulk" ? "…" : "Rejeter"}
              </button>
            </>
          }
        >
          <p className="text-sm mb-3" style={muted}>
            Indiquez le motif de rejet (visible par l'acteur dans sa
            notification).
          </p>
          <textarea
            rows={3}
            value={rejectMotif}
            onChange={(e) => setRejectMotif(e.target.value)}
            className={`${inputCls} resize-none`}
            style={inputStyle}
            placeholder="Ex. : qualité insuffisante, contenu inapproprié…"
          />
        </Modal>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════
   FIXER PRIX MODAL — Modale prix + insights
   ═══════════════════════════════════════════════════════════════════ */

function FixerPrixModal({
  media,
  tarifActuel,
  onClose,
  onSaved,
}: {
  media: Media
  tarifActuel: MediaTarifDto | null
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const prixInitial =
    tarifActuel?.prixBase != null
      ? String(tarifActuel.prixBase)
      : media.prix != null
        ? String(media.prix)
        : ""
  const deviseInitiale = tarifActuel?.devise ?? media.devise ?? "USD"
  const enVenteInitial = tarifActuel?.enVente ?? webPrice(media) != null

  const [prix, setPrix] = useState(prixInitial)
  const [devise, setDevise] = useState(deviseInitiale)
  const [enVente, setEnVente] = useState(enVenteInitial)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const p = Number(prix)
    if (!prix.trim() || isNaN(p) || p < 0) {
      toast("Prix invalide", "error")
      return
    }
    setBusy(true)
    try {
      await tarifApi.fixer(media.idMedia, { prixBase: p, devise, enVente })
      toast(
        `Prix média #${media.idMedia} : ${p.toFixed(2)} ${devise}`,
        "success",
      )
      onSaved()
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={`Fixer le prix · #${media.idMedia}`}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded text-sm"
            style={ghostBtn}
          >
            Annuler
          </button>
          <button
            onClick={save}
            disabled={busy}
            className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
            style={primaryBtn}
          >
            {busy ? "…" : "Enregistrer"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm" style={muted}>
          {media.titre || "Sans titre"} — {media.typeMedia}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs mb-1.5" style={muted}>
              Prix de base *
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={prix}
              onChange={(e) => setPrix(e.target.value)}
              className={inputCls}
              style={inputStyle}
              placeholder="ex. 25"
            />
          </div>
          <div>
            <label className="block text-xs mb-1.5" style={muted}>
              Devise
            </label>
            <select
              value={devise}
              onChange={(e) => setDevise(e.target.value)}
              className={inputCls}
              style={inputStyle}
            >
              <option value="EUR">EUR</option>
              <option value="USD">USD</option>
              <option value="MGA">MGA</option>
            </select>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={enVente}
            onChange={(e) => setEnVente(e.target.checked)}
          />
          En vente
        </label>
        <MediaTarifInsights idMedia={media.idMedia} />
      </div>
    </Modal>
  )
}
