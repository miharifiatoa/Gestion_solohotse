import { PROVIDER_META } from "../../config/payment"
import type {
  FournisseurInfo,
  FournisseurPaiement,
} from "../../services/paiementService"
import { card, muted } from "./styles"

interface Props {
  fournisseurs: FournisseurInfo[] | null
  value: FournisseurPaiement | null
  onChange: (v: FournisseurPaiement) => void
  disabled?: boolean
}

export function ProviderPicker({
  fournisseurs,
  value,
  onChange,
  disabled,
}: Props) {
  if (fournisseurs == null)
    return (
      <p className="text-sm" style={muted}>
        Chargement…
      </p>
    )

  const actifs = fournisseurs.filter((f) => f.actif)
  if (actifs.length === 0) {
    return (
      <p className="text-sm p-3 rounded" style={{ ...card, ...muted }}>
        Le paiement en ligne sera bientôt disponible. Votre panier est conservé.
      </p>
    )
  }

  return (
    <div role="radiogroup" aria-label="Moyen de paiement" className="space-y-2">
      {actifs.map((f) => {
        const meta = PROVIDER_META[f.code] ?? { titre: f.libelle, aide: "" }
        const checked = value === f.code
        return (
          <label
            key={f.code}
            className="flex items-start gap-3 p-3 rounded-lg cursor-pointer"
            style={{
              ...card,
              borderColor: checked ? "var(--primary)" : "var(--border)",
            }}
          >
            <input
              type="radio"
              name="fournisseur"
              className="mt-1"
              checked={checked}
              disabled={disabled}
              onChange={() => onChange(f.code)}
            />
            <span>
              <span className="block text-sm font-medium">{meta.titre}</span>
              {meta.aide && (
                <span className="block text-xs mt-0.5" style={muted}>
                  {meta.aide}
                </span>
              )}
            </span>
          </label>
        )
      })}
    </div>
  )
}
