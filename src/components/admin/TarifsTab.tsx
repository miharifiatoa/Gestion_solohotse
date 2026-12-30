import { useEffect, useState } from "react"
import { getErrorMessage } from "../../services/api"
import {
  tarifApi,
  type TarifBase,
} from "../../services/commerceService"
import { useToast } from "../Toast"
import { useLicences } from "../../hooks/useLicences"
import { muted, primaryBtn } from "../mediatheque/ui"
import { Pill, card } from "../adminUi"
import { ErrBox, fieldGlass, mono, rowBorder, thGlass } from "./shared"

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

