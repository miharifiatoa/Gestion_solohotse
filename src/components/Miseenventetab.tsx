import { Fragment, useCallback, useEffect, useMemo, useState } from "react"
import { useApp } from "../context/AppContext"
import { useToast } from "./Toast"
import { getErrorMessage } from "../services/api"
import { mediaAdmin } from "../services/mediaAdminService"
import type { Media } from "../services/referenceService"
import { resolveMediaSrc } from "../services/mediaService"
import type { MediaClassificationDto } from "../services/mediaClassificationService"
import type { MediaTaxonDto } from "../services/mediaTaxonService"
import { MediaTarifInsights } from "./AdminCommerceTabs"
import {
  ClassificationBadges,
  EmptyState,
  ErrorBanner,
  Pagination,
  Pill,
  SearchInput,
  card,
} from "./adminUi"
import {
  Icon,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "./mediatheque/ui"
import { fmtMoney } from "../services/deviseService"

const SIZE = 25
const LANGUES = [
  { v: "fr", l: "Français" },
  { v: "mg", l: "Malagasy" },
  { v: "en", l: "English" },
]
type Filter = "all" | "classer" | "tarifer" | "complet"

/* ═══════════════════════════ Éditeur d'une ligne ═══════════════════════════ */
interface EditorProps {
  media: Media
  cls: MediaClassificationDto | undefined
  categories: MediaTaxonDto[]
  natures: MediaTaxonDto[]
  onChanged: (id: number) => Promise<void>
}

function RowEditor({
  media,
  cls,
  categories,
  natures,
  onChanged,
}: EditorProps) {
  const { toast } = useToast()
  const { upsertClassification } = useApp()
  const [f, setF] = useState({
    cat: cls?.idCategorie != null ? String(cls.idCategorie) : "",
    nat: cls?.idNature != null ? String(cls.idNature) : "",
    langue: cls?.langue ?? "",
    mots: (cls?.motsCles ?? []).join(", "),
  })
  const [p, setP] = useState({
    prix: media.prix != null ? String(media.prix) : "",
    devise: media.devise ?? "EUR",
    enVente: media.prix != null,
  })
  const [busy, setBusy] = useState<"cls" | "tarif" | "reset" | null>(null)

  const saveCls = async () => {
    setBusy("cls")
    try {
      await upsertClassification(media.idMedia, {
        idCategorie: f.cat ? Number(f.cat) : null,
        idNature: f.nat ? Number(f.nat) : null,
        langue: f.langue || null,
        motsCles: f.mots
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      })
      toast("Classement enregistré.", "success")
      await onChanged(media.idMedia)
    } catch (e) {
      toast(getErrorMessage(e) || "Échec du classement", "error")
    } finally {
      setBusy(null)
    }
  }

  const saveTarif = async () => {
    const prix = Number(p.prix)
    if (p.enVente && (p.prix.trim() === "" || Number.isNaN(prix) || prix < 0)) {
      toast("Prix invalide.", "error")
      return
    }
    setBusy("tarif")
    try {
      await mediaAdmin.setPrix(
        media.idMedia,
        Number.isNaN(prix) ? 0 : prix,
        p.devise.trim().toUpperCase() || "EUR",
        p.enVente,
      )
      toast(
        p.enVente
          ? "Prix enregistré — média en vente."
          : "Média retiré de la vente.",
        "success",
      )
      await onChanged(media.idMedia)
    } catch (e) {
      toast(getErrorMessage(e) || "Échec de la tarification", "error")
    } finally {
      setBusy(null)
    }
  }

  const resetTarif = async () => {
    setBusy("reset")
    try {
      await mediaAdmin.retablirTarif(media.idMedia)
      toast("Le média reprend le tarif de son type.", "success")
      await onChanged(media.idMedia)
    } catch (e) {
      toast(getErrorMessage(e) || "Échec", "error")
    } finally {
      setBusy(null)
    }
  }

  return (
    <div
      className="grid gap-6 p-4 lg:grid-cols-2"
      style={{ background: "var(--secondary)" }}
    >
      {/* Classement */}
      <div className="space-y-3">
        <p
          className="text-xs font-semibold uppercase tracking-wider"
          style={muted}
        >
          1 · Classement
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs" style={muted}>
            Catégorie
            <select
              value={f.cat}
              onChange={(e) => setF({ ...f, cat: e.target.value })}
              className={`${inputCls} mt-1`}
              style={inputStyle}
            >
              <option value="">— non classée —</option>
              {categories.map((t) => (
                <option key={t.idTaxon} value={t.idTaxon}>
                  {t.libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs" style={muted}>
            Nature
            <select
              value={f.nat}
              onChange={(e) => setF({ ...f, nat: e.target.value })}
              className={`${inputCls} mt-1`}
              style={inputStyle}
            >
              <option value="">— aucune —</option>
              {natures.map((t) => (
                <option key={t.idTaxon} value={t.idTaxon}>
                  {t.libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs" style={muted}>
            Langue
            <select
              value={f.langue}
              onChange={(e) => setF({ ...f, langue: e.target.value })}
              className={`${inputCls} mt-1`}
              style={inputStyle}
            >
              <option value="">—</option>
              {LANGUES.map((l) => (
                <option key={l.v} value={l.v}>
                  {l.l}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs" style={muted}>
            Mots-clés (séparés par des virgules)
            <input
              value={f.mots}
              onChange={(e) => setF({ ...f, mots: e.target.value })}
              className={`${inputCls} mt-1`}
              style={inputStyle}
              placeholder="sécheresse, Androy, élevage"
            />
          </label>
        </div>
        <button
          onClick={saveCls}
          disabled={busy !== null}
          className="rounded px-4 py-2 text-xs font-medium disabled:opacity-50"
          style={primaryBtn}
        >
          {busy === "cls" ? "…" : "Enregistrer le classement"}
        </button>
      </div>

      {/* Tarification */}
      <div className="space-y-3">
        <p
          className="text-xs font-semibold uppercase tracking-wider"
          style={muted}
        >
          2 · Tarification
        </p>
        <div className="grid grid-cols-[1fr_90px] gap-3">
          <label className="text-xs" style={muted}>
            Prix de base
            <input
              type="number"
              min={0}
              step="0.01"
              value={p.prix}
              onChange={(e) => setP({ ...p, prix: e.target.value })}
              className={`${inputCls} mt-1`}
              style={inputStyle}
            />
          </label>
          <label className="text-xs" style={muted}>
            Devise
            <select
              value={p.devise}
              onChange={(e) => setP({ ...p, devise: e.target.value })}
              className={inputCls}
              style={inputStyle}
            >
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="MGA">MGA</option>
            </select>
          </label>
        </div>
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={p.enVente}
            onChange={(e) => setP({ ...p, enVente: e.target.checked })}
          />
          En vente dans le catalogue
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={saveTarif}
            disabled={busy !== null}
            className="rounded px-4 py-2 text-xs font-medium disabled:opacity-50"
            style={primaryBtn}
          >
            {busy === "tarif" ? "…" : "Enregistrer le prix"}
          </button>
          <button
            onClick={resetTarif}
            disabled={busy !== null}
            className="rounded px-3 py-2 text-xs disabled:opacity-50"
            style={ghostBtn}
          >
            Reprendre le tarif du type
          </button>
        </div>
        <MediaTarifInsights idMedia={media.idMedia} />
      </div>
    </div>
  )
}

/* ═══════════════════════════ Onglet ═══════════════════════════ */
export default function MiseEnVenteTab({
  onGoTab,
}: {
  onGoTab?: (tab: string) => void
}) {
  const { toast } = useToast()
  const {
    categories,
    natures,
    refreshTaxons,
    getClassificationsMany,
    getClassification,
    upsertClassification,
  } = useApp()

  const [rows, setRows] = useState<Media[]>([])
  const [cls, setCls] = useState<Record<string, MediaClassificationDto>>({})
  const [thumbs, setThumbs] = useState<Record<number, string>>({})
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [q, setQ] = useState("")
  const [qApplied, setQApplied] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [bulk, setBulk] = useState({
    cat: "",
    nat: "",
    prix: "",
    devise: "EUR",
  })
  const [bulkBusy, setBulkBusy] = useState(false)

  const cats = useMemo(() => categories.filter((t) => t.actif), [categories])
  const nats = useMemo(() => natures.filter((t) => t.actif), [natures])

  useEffect(() => {
    refreshTaxons().catch(() => {})
  }, [refreshTaxons])

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      const res: any = await mediaAdmin.search({
        q: qApplied || undefined,
        typeMedia: "PHOTO",
        statut: "PRET",
        page,
        size: SIZE,
      })
      const items: Media[] = res.content ?? []
      setRows(items)
      setTotal(res.totalElements ?? items.length)
      setTotalPages(
        Math.max(
          1,
          res.totalPages ?? (items.length < SIZE ? page + 1 : page + 2),
        ),
      )
      setSelected(new Set())
      setOpenId(null)

      if (items.length) {
        getClassificationsMany(items.map((m) => m.idMedia))
          .then((r) => setCls((p) => ({ ...p, ...r })))
          .catch(() => {})
        items.forEach(async (m) => {
          const u = await resolveMediaSrc(m.idMedia, "MINIATURE").catch(() =>
            resolveMediaSrc(m.idMedia, "WEB").catch(() => ""),
          )
          if (u) setThumbs((p) => ({ ...p, [m.idMedia]: u }))
        })
      }
    } catch (e) {
      setErr(getErrorMessage(e) || "Médias inaccessibles.")
    } finally {
      setLoading(false)
    }
  }, [page, qApplied, getClassificationsMany])

  useEffect(() => {
    load()
  }, [load])

  /** Recharge un seul média + sa classification après une écriture. */
  const refreshOne = async (id: number) => {
    const [m, c] = await Promise.all([
      mediaAdmin.get(id),
      getClassification(id),
    ])
    setRows((prev) => prev.map((x) => (x.idMedia === id ? m : x)))
    if (c) setCls((prev) => ({ ...prev, [String(id)]: c }))
  }

  /* ── Statut de préparation ── */
  const isClassified = (m: Media) => cls[String(m.idMedia)]?.idCategorie != null
  const isPriced = (m: Media) => m.prix != null

  const counts = useMemo(
    () => ({
      classer: rows.filter((m) => !isClassified(m)).length,
      tarifer: rows.filter((m) => !isPriced(m)).length,
      complet: rows.filter((m) => isClassified(m) && isPriced(m)).length,
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }),
    [rows, cls],
  )

  const shown = useMemo(
    () =>
      rows.filter((m) => {
        if (filter === "classer") return !isClassified(m)
        if (filter === "tarifer") return !isPriced(m)
        if (filter === "complet") return isClassified(m) && isPriced(m)
        return true
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }),
    [rows, cls, filter],
  )

  /* ── Sélection + actions groupées ── */
  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  const allShownSelected =
    shown.length > 0 && shown.every((m) => selected.has(m.idMedia))
  const toggleAll = () =>
    setSelected(
      allShownSelected ? new Set() : new Set(shown.map((m) => m.idMedia)),
    )

  const applyBulk = async () => {
    const wantsCls = !!(bulk.cat || bulk.nat)
    const prix = bulk.prix.trim() === "" ? null : Number(bulk.prix)
    if (!wantsCls && prix == null) {
      toast("Choisissez une catégorie, une nature ou un prix.", "error")
      return
    }
    if (prix != null && (Number.isNaN(prix) || prix < 0)) {
      toast("Prix invalide.", "error")
      return
    }

    setBulkBusy(true)
    let ok = 0,
      ko = 0
    for (const id of selected) {
      try {
        if (wantsCls) {
          const cur = cls[String(id)]
          // upsert remplace la fiche : on conserve ce qui n'est pas modifié
          await upsertClassification(id, {
            idCategorie: bulk.cat
              ? Number(bulk.cat)
              : (cur?.idCategorie ?? null),
            idNature: bulk.nat ? Number(bulk.nat) : (cur?.idNature ?? null),
            langue: cur?.langue ?? null,
            motsCles: cur?.motsCles ?? [],
          })
        }
        if (prix != null)
          await mediaAdmin.setPrix(
            id,
            prix,
            bulk.devise.trim().toUpperCase() || "EUR",
            true,
          )
        await refreshOne(id)
        ok++
      } catch {
        ko++
      }
    }
    setBulkBusy(false)
    toast(
      `${ok} média(s) mis à jour${ko ? `, ${ko} échec(s)` : ""}.`,
      ko ? "error" : "success",
    )
    if (!ko) {
      setSelected(new Set())
      setBulk({ ...bulk, cat: "", nat: "", prix: "" })
    }
  }

  const FILTERS: { key: Filter; label: string; n?: number }[] = [
    { key: "all", label: "Tous", n: rows.length },
    { key: "classer", label: "À classer", n: counts.classer },
    { key: "tarifer", label: "À tarifer", n: counts.tarifer },
    { key: "complet", label: "Prêts à vendre", n: counts.complet },
  ]

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl" style={{ fontFamily: "var(--font-serif)" }}>
          Mise en vente
        </h2>
        <p className="mt-1 text-xs" style={muted}>
          Médias validés (statut PRET). Classez-les (catégorie, nature, langue,
          mots-clés) puis fixez leur prix : seuls les médias tarifés
          apparaissent dans le catalogue et peuvent entrer dans un panier.
        </p>
      </div>

      {cats.length === 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg p-3 text-sm"
          style={{
            background: "rgba(251,191,36,0.1)",
            border: "1px solid rgba(251,191,36,0.3)",
          }}
        >
          <span>
            Aucune catégorie active : créez d'abord le vocabulaire de
            classement.
          </span>
          {onGoTab && (
            <button
              onClick={() => onGoTab("taxons")}
              className="rounded px-3 py-1.5 text-xs"
              style={primaryBtn}
            >
              Ouvrir les taxons
            </button>
          )}
        </div>
      )}

      {/* Recherche + filtres */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={q}
          onChange={setQ}
          onEnter={() => {
            setPage(0)
            setQApplied(q.trim())
          }}
          placeholder="Rechercher un titre, un auteur…"
          className="w-72"
        />
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((x) => (
            <button
              key={x.key}
              onClick={() => setFilter(x.key)}
              aria-pressed={filter === x.key}
              className="rounded px-3 py-2 text-xs transition-colors"
              style={
                filter === x.key
                  ? primaryBtn
                  : {
                      background: "var(--secondary)",
                      border: "1px solid var(--border)",
                      ...muted,
                    }
              }
            >
              {x.label}{" "}
              <span style={{ fontFamily: "var(--font-mono)", opacity: 0.75 }}>
                {x.n}
              </span>
            </button>
          ))}
        </div>
        <span className="ml-auto text-[11px]" style={muted}>
          Compteurs : page courante
        </span>
      </div>

      {err && <ErrorBanner>{err}</ErrorBanner>}

      {/* Actions groupées */}
      {selected.size > 0 && (
        <div
          className="flex flex-wrap items-end gap-3 rounded-lg p-3"
          style={{ ...card, borderColor: "var(--primary)" }}
        >
          <p className="text-sm font-medium">{selected.size} sélectionné(s)</p>
          <label className="text-xs" style={muted}>
            Catégorie
            <select
              value={bulk.cat}
              onChange={(e) => setBulk({ ...bulk, cat: e.target.value })}
              className={`${inputCls} mt-1 !w-44`}
              style={inputStyle}
            >
              <option value="">inchangée</option>
              {cats.map((t) => (
                <option key={t.idTaxon} value={t.idTaxon}>
                  {t.libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs" style={muted}>
            Nature
            <select
              value={bulk.nat}
              onChange={(e) => setBulk({ ...bulk, nat: e.target.value })}
              className={`${inputCls} mt-1 !w-44`}
              style={inputStyle}
            >
              <option value="">inchangée</option>
              {nats.map((t) => (
                <option key={t.idTaxon} value={t.idTaxon}>
                  {t.libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs" style={muted}>
            Prix (mise en vente)
            <div className="mt-1 flex gap-1">
              <input
                type="number"
                min={0}
                step="0.01"
                value={bulk.prix}
                onChange={(e) => setBulk({ ...bulk, prix: e.target.value })}
                className={`${inputCls} !w-28`}
                style={inputStyle}
                placeholder="inchangé"
              />
              <input
                maxLength={3}
                value={bulk.devise}
                onChange={(e) => setBulk({ ...bulk, devise: e.target.value })}
                className={`${inputCls} !w-16 uppercase`}
                style={inputStyle}
              />
            </div>
          </label>
          <button
            onClick={applyBulk}
            disabled={bulkBusy}
            className="rounded px-4 py-2 text-xs font-medium disabled:opacity-50"
            style={primaryBtn}
          >
            {bulkBusy ? "Application…" : `Appliquer à ${selected.size}`}
          </button>
          <button
            onClick={() => setSelected(new Set())}
            className="rounded px-3 py-2 text-xs"
            style={ghostBtn}
          >
            Annuler
          </button>
        </div>
      )}

      {/* Liste */}
      <div className="overflow-hidden rounded-lg" style={card}>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: "var(--secondary)" }}>
              <th className="w-10 px-3 py-2">
                <input
                  type="checkbox"
                  checked={allShownSelected}
                  onChange={toggleAll}
                  aria-label="Tout sélectionner"
                />
              </th>
              {["Média", "Classement", "Prix", "État", ""].map((h) => (
                <th
                  key={h}
                  className="px-3 py-2 text-left text-xs font-medium"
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
                <td colSpan={6} className="px-4 py-8 text-center" style={muted}>
                  Chargement…
                </td>
              </tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <EmptyState icon="tag">
                    Aucun média dans cette sélection.
                  </EmptyState>
                </td>
              </tr>
            ) : (
              shown.map((m) => {
                const c = cls[String(m.idMedia)]
                const open = openId === m.idMedia
                const classified = isClassified(m)
                const priced = isPriced(m)
                return (
                  <Fragment key={m.idMedia}>
                    <tr style={{ borderTop: "1px solid var(--border)" }}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selected.has(m.idMedia)}
                          onChange={() => toggle(m.idMedia)}
                          aria-label={`Sélectionner ${m.titre ?? m.idMedia}`}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-16 shrink-0 overflow-hidden rounded bg-secondary">
                            {thumbs[m.idMedia] ? (
                              <img
                                src={thumbs[m.idMedia]}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-[220px] truncate">
                              {m.titre ?? "Sans titre"}
                            </p>
                            <p
                              className="text-xs"
                              style={{
                                ...muted,
                                fontFamily: "var(--font-mono)",
                              }}
                            >
                              #{m.idMedia} · {m.nomAuteur ?? "—"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        {c ? (
                          <ClassificationBadges
                            classification={c}
                            maxMotsCles={2}
                          />
                        ) : (
                          <span className="text-xs" style={muted}>
                            —
                          </span>
                        )}
                      </td>
                      <td
                        className="px-3 py-2"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {priced ? (
                          fmtMoney(m.prix, m.devise)
                        ) : (
                          <span style={muted}>—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          <Pill tone={classified ? "success" : "warning"}>
                            {classified ? "classé" : "à classer"}
                          </Pill>
                          <Pill tone={priced ? "success" : "warning"}>
                            {priced ? "en vente" : "à tarifer"}
                          </Pill>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => setOpenId(open ? null : m.idMedia)}
                          aria-expanded={open}
                          className="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs"
                          style={ghostBtn}
                        >
                          <Icon name="edit" size={13} />{" "}
                          {open ? "Fermer" : "Éditer"}
                        </button>
                      </td>
                    </tr>
                    {open && (
                      <tr style={{ borderTop: "1px solid var(--border)" }}>
                        <td colSpan={6} className="p-0">
                          <RowEditor
                            key={`${m.idMedia}-${m.prix}-${c?.idCategorie ?? ""}-${c?.idNature ?? ""}`}
                            media={m}
                            cls={c}
                            categories={cats}
                            natures={nats}
                            onChanged={refreshOne}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        page={page}
        totalPages={totalPages}
        total={total}
        unit="média"
        onPage={setPage}
      />
    </div>
  )
}
