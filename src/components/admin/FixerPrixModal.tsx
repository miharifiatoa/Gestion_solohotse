import { useState } from "react"
import { getErrorMessage } from "../../services/api"
import { tarifApi } from "../../services/commerceService"
import { type Media } from "../../services/referenceService"
import { type MediaTarifDto } from "../../services/mediaAdminService"
import { useToast } from "../Toast"
import { webPrice } from "../../hooks/useStorefront"
import {
  Modal,
  ghostBtn,
  inputCls,
  inputStyle,
  muted,
  primaryBtn,
} from "../mediatheque/ui"
import { MediaTarifInsights } from "./MediaCards"

/* ═══════════════════════════════════════════════════════════════════
   FIXER PRIX MODAL — Modale prix + insights
   ═══════════════════════════════════════════════════════════════════ */

export function FixerPrixModal({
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
