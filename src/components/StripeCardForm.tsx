import { useMemo, useState } from "react"
import { loadStripe } from "@stripe/stripe-js"
import {
  CardElement,
  Elements,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js"
import type { PaiementInitDto } from "../services/paiementService"
import { card, danger, muted, outlineBtn, primaryBtn } from "./checkout/styles"

interface Props {
  init: PaiementInitDto
  total: string
  nom: string
  email: string
  onPaid: () => Promise<void>
  onCancel: () => void
}

function Form({ init, total, nom, email, onPaid, onCancel }: Props) {
  const stripe = useStripe()
  const elements = useElements()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const pay = async () => {
    const el = elements?.getElement(CardElement)
    if (!stripe || !el || !init.clientSecret) return
    setBusy(true)
    setErr(null)
    const { error, paymentIntent } = await stripe.confirmCardPayment(
      init.clientSecret,
      {
        payment_method: { card: el, billing_details: { name: nom, email } },
      },
    )
    if (error) {
      setErr(error.message ?? "Paiement refusé")
      setBusy(false)
      return
    }
    if (
      paymentIntent &&
      ["succeeded", "processing"].includes(paymentIntent.status)
    )
      await onPaid()
    setBusy(false)
  }

  return (
    <div className="max-w-md mx-auto px-6 py-12 space-y-4">
      <h1 className="text-2xl" style={{ fontFamily: "var(--font-serif)" }}>
        Paiement par carte
      </h1>
      <div className="p-4 rounded-lg" style={card}>
        <CardElement
          options={{
            hidePostalCode: true,
            style: { base: { fontSize: "16px" } },
          }}
        />
      </div>
      {err && (
        <p className="text-xs" role="alert" style={{ color: danger }}>
          {err}
        </p>
      )}
      <p className="text-xs" style={muted}>
        Les données de carte sont saisies chez Stripe et n'atteignent jamais
        notre serveur.
      </p>
      <div className="flex gap-3">
        <button
          onClick={onCancel}
          disabled={busy}
          className="px-4 py-2.5 rounded text-sm"
          style={outlineBtn}
        >
          Retour
        </button>
        <button
          onClick={pay}
          disabled={busy || !stripe}
          className="flex-1 py-2.5 rounded text-sm font-medium disabled:opacity-50"
          style={primaryBtn}
        >
          {busy ? "…" : `Payer ${total}`}
        </button>
      </div>
    </div>
  )
}

export function StripeCardForm(props: Props) {
  const { publishableKey, stripeAccount } = props.init
  const stripePromise = useMemo(
    () =>
      publishableKey
        ? loadStripe(
            publishableKey,
            stripeAccount ? { stripeAccount } : undefined,
          )
        : null,
    [publishableKey, stripeAccount],
  )
  if (!stripePromise)
    return (
      <p className="p-8 text-sm" style={muted}>
        Paiement par carte momentanément indisponible.
      </p>
    )
  return (
    <Elements stripe={stripePromise}>
      <Form {...props} />
    </Elements>
  )
}
