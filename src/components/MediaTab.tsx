import { useCallback, useEffect, useMemo, useState } from "react"
import { getErrorMessage } from "../services/api"
import { tarifApi } from "../services/commerceService"
import { mediaAdmin, type MediaPatch } from "../services/mediaAdminService"
import { mediaClassificationService } from "../services/mediaClassificationService"
import { fmtMoney } from "../services/deviseService"
import type {
  Media,
  MediaLien,
  MediaStatut,
  MediaType,
} from "../services/referenceService"
import { useToast } from "./Toast"
import { useApp } from "../context/AppContext"
import { MediaTarifInsights } from "./AdminCommerceTabs"
import { typeConfig } from "./mediatheque/config"
import {
  Field,
  Icon,
  Modal,
  Switch,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "./mediatheque/ui"
import MediaDetailModal from "./MediaDetailModal"
import {
  ClassificationBadges,
  ConfirmModal,
  EmptyState,
  ErrorBanner,
  IconButton,
  Pagination,
  Pill,
  SearchInput,
  card,
  type ClassificationLite,
  type Tone,
} from "./adminUi"

/* ───────────── Constantes ───────────── */
const STATUTS: MediaStatut[] = [
  "EN_ATTENTE",
  "EN_ATTENTE_VALIDATION",
  "EN_TRAITEMENT",
  "PRET",
  "ECHEC",
  "REJETE",
]
const TYPES: MediaType[] = [
  "PHOTO",
  "MAGAZINE",
  "LIVRE",
  "RAPPORT",
  "DOCUMENT",
  "VIDEO",
  "AUDIO",
]
const STATUT_TONE: Record<MediaStatut, Tone> = {
  EN_ATTENTE: "warning",
  EN_ATTENTE_VALIDATION: "warning",
  EN_TRAITEMENT: "primary",
  PRET: "success",
  ECHEC: "danger",
  REJETE: "danger",
}
const SIZE = 20
const DEFAULT_DEVISE = "USD"

const formatDate = (iso: string) => {
  try {
    return new Date(iso).toLocaleDateString("fr-FR")
  } catch {
    return iso
  }
}

type SignedVariante = Parameters<typeof mediaAdmin.signedUrl>[1]
function useMediaSrc(m: Media) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    const f = m.fichiers.find((x) => x.variante === "WEB") ?? m.fichiers[0]
    if (f)
      mediaAdmin
        .signedUrl(m.idMedia, f.variante as SignedVariante)
        .then(setSrc)
        .catch(() => setSrc(null))
  }, [m.idMedia, m.fichiers])
  return src
}

/* ═══════════════════════════ Édition ═══════════════════════════ */
function MediaEditModal({
  media,
  onClose,
  onSaved,
}: {
  media: Media
  onClose: () => void
  onSaved: () => void
}) {
  const { categories, natures } = useApp()
  const initialPrix = media.prix != null ? String(media.prix) : ""
  const [form, setForm] = useState<MediaPatch>({
    titre: media.titre ?? "",
    description: media.description ?? "",
    credit: media.credit ?? "",
    estPublic: media.estPublic,
    contientPersonne: media.contientPersonne,
    contientMineur: media.contientMineur,
    consentement: media.consentement,
  })
  const [prix, setPrix] = useState(initialPrix)
  const [devise, setDevise] = useState(media.devise ?? DEFAULT_DEVISE)
  const [enVente, setEnVente] = useState(true)
  const [classif, setClassif] = useState<{
    idCategorie: string
    idNature: string
    langue: string
    motsCles: string
  }>({ idCategorie: "", idNature: "", langue: "fr", motsCles: "" })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const src = useMediaSrc(media)

  useEffect(() => {
    mediaClassificationService
      .get(media.idMedia)
      .then((c) => {
        if (!c) return
        setClassif({
          idCategorie: c.idCategorie ? String(c.idCategorie) : "",
          idNature: c.idNature ? String(c.idNature) : "",
          langue: c.langue ?? "fr",
          motsCles: (c.motsCles ?? []).join(", "),
        })
      })
      .catch(() => {})
  }, [media.idMedia])

  const revenirAuTarifType = async () => {
    setBusy(true)
    setErr(null)
    try {
      await mediaAdmin.retablirTarif(media.idMedia)
      onSaved()
      onClose()
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur")
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    const prixNum = Number(prix)
    if (
      prix.trim() &&
      (Number.isNaN(prixNum) || prixNum < 0 || prixNum > 500000000)
    ) {
      setErr("Prix invalide.")
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await mediaAdmin.update(media.idMedia, form)
    } catch (e) {
      setErr(
        `Informations non enregistrées : ${getErrorMessage(e) || "erreur"}`,
      )
      setBusy(false)
      return
    }
    if (prix.trim() && (prix.trim() !== initialPrix || !enVente)) {
      try {
        await tarifApi.fixer(media.idMedia, {
          prixBase: prixNum,
          devise: devise.trim().toUpperCase() || undefined,
          enVente,
        })
      } catch (e) {
        setErr(
          `Informations enregistrées, mais le prix a échoué : ${getErrorMessage(e) || "erreur"}`,
        )
        setBusy(false)
        onSaved()
        return
      }
    }
    const mots = classif.motsCles
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
    if (
      classif.idCategorie ||
      classif.idNature ||
      classif.langue ||
      mots.length > 0
    ) {
      try {
        await mediaClassificationService.upsert(media.idMedia, {
          idCategorie: classif.idCategorie ? Number(classif.idCategorie) : null,
          idNature: classif.idNature ? Number(classif.idNature) : null,
          langue: classif.langue || null,
          motsCles: mots,
          idMedia: 0,
          categorieLibelle: null,
          natureLibelle: null,
        })
      } catch (e) {
        setErr(
          `Informations enregistrées, mais la classification a échoué : ${getErrorMessage(e) || "erreur"}`,
        )
        setBusy(false)
        onSaved()
        return
      }
    }
    setBusy(false)
    onSaved()
    onClose()
  }

  return (
    <Modal
      title={`Éditer le média #${media.idMedia}`}
      size="lg"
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-3">
          {src ? (
            <img src={src} alt="" className="w-full rounded-lg" />
          ) : (
            <div
              className="aspect-[4/3] rounded-lg flex items-center justify-center"
              style={{
                background: "var(--secondary)",
                color: "var(--muted-foreground)",
              }}
            >
              <Icon name={typeConfig(media.typeMedia).icon} size={36} />
            </div>
          )}
          <MediaTarifInsights idMedia={media.idMedia} />
        </div>
        <div className="space-y-3">
          {err && <ErrorBanner>{err}</ErrorBanner>}
          <Field label="Titre">
            <input
              value={form.titre ?? ""}
              onChange={(e) => setForm({ ...form, titre: e.target.value })}
              className={inputCls}
              style={inputStyle}
            />
          </Field>
          <Field label="Description">
            <textarea
              rows={3}
              value={form.description ?? ""}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className={`${inputCls} resize-none`}
              style={inputStyle}
            />
          </Field>
          <Field label="Crédit">
            <input
              value={form.credit ?? ""}
              onChange={(e) => setForm({ ...form, credit: e.target.value })}
              className={inputCls}
              style={inputStyle}
            />
          </Field>
          <Field
            label="Prix de base"
            hint={`Vide = tarif du type ${media.typeMedia}. Devise par défaut : ${DEFAULT_DEVISE}.`}
          >
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                step="0.01"
                value={prix}
                onChange={(e) => setPrix(e.target.value)}
                placeholder="ex. 25"
                className={inputCls}
                style={inputStyle}
              />
              <input
                maxLength={3}
                value={devise}
                onChange={(e) => setDevise(e.target.value)}
                className={`${inputCls} uppercase`}
                style={inputStyle}
              />
            </div>
            <button
              type="button"
              onClick={() => void revenirAuTarifType()}
              disabled={busy}
              className="text-xs underline mt-2 disabled:opacity-50"
              style={{ color: "var(--primary)" }}
            >
              Revenir au tarif du type
            </button>
          </Field>
          <Switch checked={enVente} onChange={setEnVente} label="En vente" />
          <div
            className="grid grid-cols-2 gap-x-4"
            style={{ borderTop: "1px solid var(--border)" }}
          >
            <Switch
              checked={!!form.estPublic}
              onChange={(v) => setForm({ ...form, estPublic: v })}
              label="Public"
            />
            <Switch
              checked={!!form.contientPersonne}
              onChange={(v) => setForm({ ...form, contientPersonne: v })}
              label="Personne"
            />
            <Switch
              checked={!!form.contientMineur}
              onChange={(v) => setForm({ ...form, contientMineur: v })}
              label="Mineur"
            />
            <Switch
              checked={!!form.consentement}
              onChange={(v) => setForm({ ...form, consentement: v })}
              label="Consentement"
            />
          </div>

          <div
            className="pt-3 space-y-3"
            style={{ borderTop: "1px solid var(--border)" }}
          >
            <p
              className="text-[11px] uppercase tracking-wider"
              style={{ ...muted, fontFamily: "var(--font-mono)" }}
            >
              Classification
            </p>
            <Field label="Catégorie" hint="Domaine thématique.">
              <select
                value={classif.idCategorie}
                onChange={(e) =>
                  setClassif({ ...classif, idCategorie: e.target.value })
                }
                className={inputCls}
                style={inputStyle}
              >
                <option value="">— Non classé —</option>
                {categories.map((c) => (
                  <option key={c.idTaxon} value={c.idTaxon}>
                    {c.libelle}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nature" hint="Ce que montre le média.">
              <select
                value={classif.idNature}
                onChange={(e) =>
                  setClassif({ ...classif, idNature: e.target.value })
                }
                className={inputCls}
                style={inputStyle}
              >
                <option value="">— Non classé —</option>
                {natures.map((n) => (
                  <option key={n.idTaxon} value={n.idTaxon}>
                    {n.libelle}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Langue">
              <select
                value={classif.langue}
                onChange={(e) =>
                  setClassif({ ...classif, langue: e.target.value })
                }
                className={inputCls}
                style={inputStyle}
              >
                <option value="fr">Français</option>
                <option value="mg">Malagasy</option>
                <option value="en">English</option>
              </select>
            </Field>
            <Field label="Mots-clés" hint="Séparés par des virgules.">
              <input
                value={classif.motsCles}
                onChange={(e) =>
                  setClassif({ ...classif, motsCles: e.target.value })
                }
                className={inputCls}
                style={inputStyle}
                placeholder="riz, saison sèche, irrigation"
              />
            </Field>
          </div>
        </div>
      </div>
    </Modal>
  )
}

/* ═══════════════════════════ Sélection (bulk) ═══════════════════════════ */
type Bulk = "VALIDER" | "REJETER" | "DELETE"

function SelectionPanel({
  items,
  busy,
  onRemove,
  onClear,
  onBulk,
  className = "",
}: {
  items: Media[]
  busy: boolean
  onRemove: (id: number) => void
  onClear: () => void
  onBulk: (a: Bulk) => void
  className?: string
}) {
  return (
    <section
      aria-label="Sélection"
      className={`rounded-lg flex flex-col ${className}`}
      style={card}
    >
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <div className="flex items-center gap-2">
          <Icon name="checkCircle" />
          <h2 className="text-sm font-medium">Sélection</h2>
          <span
            className="text-xs px-1.5 rounded"
            style={{
              background: "var(--secondary)",
              fontFamily: "var(--font-mono)",
            }}
          >
            {items.length}
          </span>
        </div>
        {items.length > 0 && (
          <button
            onClick={onClear}
            disabled={busy}
            className="text-xs disabled:opacity-40"
            style={muted}
          >
            Vider
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-sm px-4 py-8 text-center" style={muted}>
          Cochez des médias pour les traiter en lot.
        </p>
      ) : (
        <ul
          className="divide-y overflow-y-auto max-h-[40vh]"
          style={{ borderColor: "var(--border)" }}
        >
          {items.map((m) => (
            <li
              key={m.idMedia}
              className="px-4 py-2.5 flex items-center gap-3"
              style={{ borderColor: "var(--border)" }}
            >
              <span style={muted}>
                <Icon name={typeConfig(m.typeMedia).icon} size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm truncate">
                  {m.titre || `Média #${m.idMedia}`}
                </p>
                <Pill tone={STATUT_TONE[m.statut]}>{m.statut}</Pill>
              </div>
              <IconButton
                icon="x"
                label="Retirer"
                onClick={() => onRemove(m.idMedia)}
                disabled={busy}
              />
            </li>
          ))}
        </ul>
      )}
      <div
        className="px-4 py-3 mt-auto space-y-2"
        style={{ borderTop: "1px solid var(--border)" }}
      >
        <button
          onClick={() => onBulk("VALIDER")}
          disabled={!items.length || busy}
          className="w-full px-3 py-2 rounded text-sm font-medium disabled:opacity-50"
          style={primaryBtn}
        >
          Valider la sélection
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onBulk("REJETER")}
            disabled={!items.length || busy}
            className="px-3 py-2 rounded text-sm disabled:opacity-50"
            style={{ ...ghostBtn, color: "#f87171" }}
          >
            Rejeter
          </button>
          <button
            onClick={() => onBulk("DELETE")}
            disabled={!items.length || busy}
            className="px-3 py-2 rounded text-sm disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            style={{ ...ghostBtn, color: "#f87171" }}
          >
            <Icon name="trash" size={14} /> Supprimer
          </button>
        </div>
      </div>
    </section>
  )
}

/* ═══════════════════════════ Onglet ═══════════════════════════ */
export default function MediaTab({
  onNewDeposit,
}: {
  onNewDeposit: () => void
}) {
  const { toast } = useToast()
  const {
    validerMedia,
    rejeterMedia,
    categories,
    natures,
    getClassificationsMany,
  } = useApp()
  const [medias, setMedias] = useState<Media[]>([])
  const [classifications, setClassifications] =
    useState<Record<string, ClassificationLite>>({})
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [q, setQ] = useState("")
  const [statut, setStatut] = useState<MediaStatut | "">("")
  const [typeMedia, setTypeMedia] = useState<MediaType | "">("")
  const [idCategorie, setIdCategorie] = useState<string>("")
  const [idNature, setIdNature] = useState<string>("")
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [editing, setEditing] = useState<Media | null>(null)
  const [viewing, setViewing] = useState<Media | null>(null)
  const [deleting, setDeleting] = useState<Media | null>(null)
  const [picked, setPicked] = useState<Map<number, Media>>(new Map())
  const [bulk, setBulk] = useState<Bulk | null>(null)
  const [busy, setBusy] = useState(false)
  const [validating, setValidating] = useState<Media | null>(null)
  const [rejecting, setRejecting] = useState<Media | null>(null)
  const [motif, setMotif] = useState("")
  const [commentaire, setCommentaire] = useState("")

  const reload = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      const res = await mediaAdmin.search({
        q: q || undefined,
        statut: statut || undefined,
        typeMedia: typeMedia || undefined,
        page,
        size: SIZE,
      })
      setMedias(res.content)
      setTotal(res.totalElements)

      const ids = res.content.map((m) => m.idMedia)
      if (ids.length > 0) {
        try {
          const all = await getClassificationsMany(ids)
          const map: Record<string, ClassificationLite> = {}
          Object.entries(all).forEach(([id, c]) => {
            map[id] = {
              categorieLibelle: c.categorieLibelle,
              natureLibelle: c.natureLibelle,
              langue: c.langue,
              motsCles: c.motsCles,
            }
          })
          setClassifications(map)
        } catch {
          setClassifications({})
        }
      }
    } catch (e) {
      setErr(getErrorMessage(e) || "Erreur de chargement")
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, statut, typeMedia, q])

  useEffect(() => {
    void reload()
  }, [reload])

  const filtered = useMemo(() => {
    return medias.filter((m) => {
      const c = classifications[String(m.idMedia)]
      if (
        idCategorie &&
        c?.categorieLibelle !==
          categories.find((x) => String(x.idTaxon) === idCategorie)?.libelle
      )
        return false
      if (
        idNature &&
        c?.natureLibelle !==
          natures.find((x) => String(x.idTaxon) === idNature)?.libelle
      )
        return false
      return true
    })
  }, [medias, classifications, idCategorie, idNature, categories, natures])

  const togglePick = (m: Media) =>
    setPicked((p) => {
      const n = new Map(p)
      if (n.has(m.idMedia)) n.delete(m.idMedia)
      else n.set(m.idMedia, m)
      return n
    })
  const allOnPage =
    filtered.length > 0 && filtered.every((m) => picked.has(m.idMedia))
  const toggleAll = () =>
    setPicked((p) => {
      const n = new Map(p)
      if (allOnPage) filtered.forEach((m) => n.delete(m.idMedia))
      else filtered.forEach((m) => n.set(m.idMedia, m))
      return n
    })

  const removeOne = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await mediaAdmin.remove(deleting.idMedia)
      toast("Média supprimé.", "success")
      setDeleting(null)
      void reload()
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(false)
    }
  }

  const doValider = async () => {
    if (!validating) return
    setBusy(true)
    try {
      await validerMedia(validating.idMedia, commentaire || undefined)
      toast(`Média #${validating.idMedia} validé. Pipeline lancé.`, "success")
      setValidating(null)
      setCommentaire("")
      void reload()
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(false)
    }
  }

  const doRejeter = async () => {
    if (!rejecting) return
    setBusy(true)
    try {
      await rejeterMedia(rejecting.idMedia, motif || undefined)
      toast(`Média #${rejecting.idMedia} rejeté.`, "success")
      setRejecting(null)
      setMotif("")
      void reload()
    } catch (e) {
      toast(`Échec : ${getErrorMessage(e)}`, "error")
    } finally {
      setBusy(false)
    }
  }

  const runBulk = async () => {
    if (!bulk) return
    setBusy(true)
    let ok = 0,
      ko = 0
    for (const m of picked.values()) {
      try {
        if (bulk === "DELETE") await mediaAdmin.remove(m.idMedia)
        else if (bulk === "VALIDER") await validerMedia(m.idMedia)
        else await rejeterMedia(m.idMedia)
        ok++
      } catch {
        ko++
      }
    }
    toast(
      `${ok} média(s) traité(s)${ko ? `, ${ko} en échec` : ""}.`,
      ko ? "error" : "success",
    )
    setBusy(false)
    setBulk(null)
    setPicked(new Map())
    void reload()
  }

  const totalPages = Math.max(1, Math.ceil(total / SIZE))
  const BULK_TEXT: Record<Bulk, string> = {
    VALIDER: "valider",
    REJETER: "rejeter",
    DELETE: "supprimer définitivement",
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2 mb-4 items-center">
          <SearchInput
            value={q}
            onChange={setQ}
            onEnter={() => {
              setPage(0)
              void reload()
            }}
            placeholder="Titre, auteur…"
            className="w-64 max-w-full"
          />
          <select
            value={statut}
            onChange={(e) => {
              setStatut(e.target.value as MediaStatut | "")
              setPage(0)
            }}
            className={`${inputCls} !w-auto`}
            style={inputStyle}
            aria-label="Statut"
          >
            <option value="">Tous statuts</option>
            {STATUTS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            value={typeMedia}
            onChange={(e) => {
              setTypeMedia(e.target.value as MediaType | "")
              setPage(0)
            }}
            className={`${inputCls} !w-auto`}
            style={inputStyle}
            aria-label="Type"
          >
            <option value="">Tous types</option>
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select
            value={idCategorie}
            onChange={(e) => setIdCategorie(e.target.value)}
            className={`${inputCls} !w-auto`}
            style={inputStyle}
            aria-label="Catégorie"
          >
            <option value="">Toutes catégories</option>
            {categories.map((c) => (
              <option key={c.idTaxon} value={c.idTaxon}>
                {c.libelle}
              </option>
            ))}
          </select>
          <select
            value={idNature}
            onChange={(e) => setIdNature(e.target.value)}
            className={`${inputCls} !w-auto`}
            style={inputStyle}
            aria-label="Nature"
          >
            <option value="">Toutes natures</option>
            {natures.map((n) => (
              <option key={n.idTaxon} value={n.idTaxon}>
                {n.libelle}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              setPage(0)
              void reload()
            }}
            className="px-3 py-2.5 rounded text-sm inline-flex items-center gap-1.5"
            style={ghostBtn}
          >
            <Icon name="refresh" size={15} /> Filtrer
          </button>
          <button
            onClick={onNewDeposit}
            className="ml-auto px-4 py-2.5 rounded text-sm font-medium inline-flex items-center gap-1.5 hover:brightness-110"
            style={primaryBtn}
          >
            <Icon name="upload" size={15} /> Nouveau dépôt
          </button>
        </div>

        {err && (
          <div className="mb-3">
            <ErrorBanner>{err}</ErrorBanner>
          </div>
        )}

        <div className="rounded-lg overflow-x-auto" style={card}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: "var(--secondary)" }}>
                <th className="px-3 py-3 w-8">
                  <input
                    type="checkbox"
                    checked={allOnPage}
                    onChange={toggleAll}
                    aria-label="Tout sélectionner"
                  />
                </th>
                {[
                  "Média",
                  "Classification",
                  "Statut",
                  "Prix",
                  "Auteur",
                  "Date",
                  "",
                ].map((h) => (
                  <th
                    key={h}
                    className="text-left px-3 py-3 text-xs font-medium"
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
                    colSpan={8}
                    className="px-4 py-10 text-center"
                    style={muted}
                  >
                    Chargement…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState icon="image">Aucun média.</EmptyState>
                  </td>
                </tr>
              ) : (
                filtered.map((m, i) => (
                  <tr
                    key={m.idMedia}
                    style={{
                      borderTop: i > 0 ? "1px solid var(--border)" : undefined,
                      background: picked.has(m.idMedia)
                        ? "rgba(232,201,126,0.05)"
                        : undefined,
                    }}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={picked.has(m.idMedia)}
                        onChange={() => togglePick(m)}
                        aria-label={`Sélectionner ${m.idMedia}`}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span style={muted}>
                          <Icon name={typeConfig(m.typeMedia).icon} size={18} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate max-w-xs">{m.titre || "—"}</p>
                          <p
                            className="text-xs"
                            style={{ ...muted, fontFamily: "var(--font-mono)" }}
                          >
                            #{m.idMedia} · {m.typeMedia}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <ClassificationBadges
                        classification={classifications[String(m.idMedia)]}
                        maxMotsCles={2}
                      />
                      {!classifications[String(m.idMedia)] && (
                        <span className="text-[10px]" style={muted}>
                          —
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <Pill tone={STATUT_TONE[m.statut]}>{m.statut}</Pill>
                    </td>
                    <td
                      className="px-3 py-2 text-xs"
                      style={{
                        fontFamily: "var(--font-mono)",
                        color: m.prix
                          ? "var(--primary)"
                          : "var(--muted-foreground)",
                      }}
                    >
                      {m.prix != null
                        ? fmtMoney(m.prix, m.devise)
                        : "Non vendable"}
                    </td>
                    <td className="px-3 py-2 text-xs" style={muted}>
                      {m.nomAuteur ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-xs" style={muted}>
                      {formatDate(m.creeLe)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end">
                        <IconButton
                          icon="eye"
                          label="Voir"
                          onClick={() => setViewing(m)}
                        />
                        <IconButton
                          icon="edit"
                          label="Éditer"
                          onClick={() => setEditing(m)}
                        />
                        {m.statut === "EN_ATTENTE_VALIDATION" ? (
                          <>
                            <IconButton
                              icon="checkCircle"
                              label="Valider"
                              color="#4ade80"
                              onClick={() => setValidating(m)}
                            />
                            <IconButton
                              icon="x"
                              label="Rejeter"
                              color="#f87171"
                              onClick={() => setRejecting(m)}
                            />
                          </>
                        ) : m.statut !== "PRET" ? (
                          <IconButton
                            icon="checkCircle"
                            label="Publier"
                            color="#4ade80"
                            onClick={async () => {
                              try {
                                await mediaAdmin.changerStatut(
                                  m.idMedia,
                                  "PRET",
                                )
                                toast(`Statut → PRET`, "success")
                                void reload()
                              } catch (e) {
                                toast(`Échec : ${getErrorMessage(e)}`, "error")
                              }
                            }}
                          />
                        ) : (
                          <IconButton
                            icon="x"
                            label="Rejeter"
                            color="#f87171"
                            onClick={() => setRejecting(m)}
                          />
                        )}
                        <IconButton
                          icon="trash"
                          label="Supprimer"
                          color="#f87171"
                          onClick={() => setDeleting(m)}
                        />
                      </div>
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
          unit="média"
          onPage={setPage}
        />
      </div>

      <div className="xl:sticky xl:top-0 xl:self-start">
        <SelectionPanel
          items={[...picked.values()]}
          busy={busy}
          onRemove={(id) =>
            setPicked((p) => {
              const n = new Map(p)
              n.delete(id)
              return n
            })
          }
          onClear={() => setPicked(new Map())}
          onBulk={setBulk}
        />
      </div>

      {editing && (
        <MediaEditModal
          media={editing}
          onClose={() => setEditing(null)}
          onSaved={() => void reload()}
        />
      )}
      {viewing && (
        <MediaDetailModal
          idMedia={viewing.idMedia}
          onClose={() => setViewing(null)}
        />
      )}

      {deleting && (
        <ConfirmModal
          title="Supprimer le média"
          danger
          busy={busy}
          confirmLabel="Supprimer"
          onConfirm={() => void removeOne()}
          onClose={() => setDeleting(null)}
          message={
            <>
              Supprimer le média #{deleting.idMedia} «{" "}
              {deleting.titre ?? "sans titre"} » ? Cette action est définitive.
            </>
          }
        />
      )}
      {bulk && (
        <ConfirmModal
          title="Traitement par lot"
          danger={bulk !== "VALIDER"}
          busy={busy}
          confirmLabel="Confirmer"
          onConfirm={() => void runBulk()}
          onClose={() => setBulk(null)}
          message={
            <>
              Voulez-vous {BULK_TEXT[bulk]} {picked.size} média(s) ?
            </>
          }
        />
      )}

      {validating && (
        <Modal
          title={`Valider le média #${validating.idMedia}`}
          size="sm"
          onClose={() => {
            setValidating(null)
            setCommentaire("")
          }}
          footer={
            <>
              <button
                onClick={() => {
                  setValidating(null)
                  setCommentaire("")
                }}
                className="px-4 py-2 rounded text-sm"
                style={ghostBtn}
              >
                Annuler
              </button>
              <button
                onClick={() => void doValider()}
                disabled={busy}
                className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
                style={primaryBtn}
              >
                {busy ? "…" : "Valider"}
              </button>
            </>
          }
        >
          <p className="text-sm mb-3">
            Le pipeline (hash, antivirus, EXIF, variantes, classification
            automatique…) sera lancé.
          </p>
          <Field label="Commentaire (optionnel)">
            <textarea
              rows={2}
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
              className={`${inputCls} resize-none`}
              style={inputStyle}
            />
          </Field>
        </Modal>
      )}

      {rejecting && (
        <Modal
          title={`Rejeter le média #${rejecting.idMedia}`}
          size="sm"
          onClose={() => {
            setRejecting(null)
            setMotif("")
          }}
          footer={
            <>
              <button
                onClick={() => {
                  setRejecting(null)
                  setMotif("")
                }}
                className="px-4 py-2 rounded text-sm"
                style={ghostBtn}
              >
                Annuler
              </button>
              <button
                onClick={() => void doRejeter()}
                disabled={busy}
                className="px-5 py-2 rounded text-sm font-medium disabled:opacity-50"
                style={{ background: "#f87171", color: "#0c0c0e" }}
              >
                {busy ? "…" : "Rejeter"}
              </button>
            </>
          }
        >
          <p className="text-sm mb-3">
            L'auteur recevra une notification avec votre motif.
          </p>
          <Field label="Motif (recommandé)">
            <textarea
              rows={3}
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              className={`${inputCls} resize-none`}
              style={inputStyle}
              placeholder="ex. Photo floue, merci de reprendre."
            />
          </Field>
        </Modal>
      )}
    </div>
  )
}
