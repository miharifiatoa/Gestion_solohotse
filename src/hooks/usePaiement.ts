import { useCallback, useEffect, useRef, useState } from "react"
import { getErrorMessage } from "../services/api"
import { commandeApi, type CommandeDto } from "../services/commerceService"
import {
  paiementApi,
  type FournisseurInfo,
  type FournisseurPaiement,
  type PaiementInitDto,
} from "../services/paiementService"

const POLL_MS = 4_000
const POLL_MAX_MS = 15 * 60_000

export type PayerResult = "redirect" | "carte" | "erreur"

interface Options {
  creerCommande: () => Promise<CommandeDto>
  onSettled?: (c: CommandeDto) => void
}

export function usePaiement({ creerCommande, onSettled }: Options) {
  const [fournisseurs, setFournisseurs] = useState<FournisseurInfo[] | null>(
    null,
  )
  const [commande, setCommande] = useState<CommandeDto | null>(null)
  const [init, setInit] = useState<PaiementInitDto | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [suivi, setSuivi] = useState(false)
  const [timedOut, setTimedOut] = useState(false)

  const keys = useRef(new Map<string, string>())
  const settledCb = useRef(onSettled)
  settledCb.current = onSettled
  const initRef = useRef(init)
  initRef.current = init

  useEffect(() => {
    paiementApi
      .fournisseurs()
      .then(setFournisseurs)
      .catch(() => setFournisseurs([]))
  }, [])

  const keyFor = (id: number, f: FournisseurPaiement) => {
    const k = `${id}:${f}`
    if (!keys.current.has(k)) keys.current.set(k, crypto.randomUUID())
    return keys.current.get(k)!
  }

  const payer = useCallback(
    async (f: FournisseurPaiement): Promise<PayerResult> => {
      setBusy(true)
      setErr(null)
      try {
        const c = commande ?? (await creerCommande())
        setCommande(c)
        const p = await paiementApi.initier(
          c.idCommande,
          f,
          keyFor(c.idCommande, f),
        )
        setInit(p)
        if (p.mode === "REDIRECT" && p.urlPaiement) {
          window.location.assign(p.urlPaiement)
          return "redirect"
        }
        return "carte"
      } catch (e) {
        setErr(getErrorMessage(e) || "Paiement impossible")
        return "erreur"
      } finally {
        setBusy(false)
      }
    },
    [commande, creerCommande],
  )

  /** Demande au serveur de vérifier (carte) ou de capturer (PayPal), puis relit la commande. */
  const finaliser = useCallback(
    async (
      kind: "verifier" | "capturer",
      idPaiement: number,
      idCommande: number,
    ) => {
      setBusy(true)
      setErr(null)
      try {
        const r =
          kind === "capturer"
            ? await paiementApi.capturer(idPaiement)
            : await paiementApi.verifier(idPaiement)
        if (r.statut === "ECHEC") {
          keys.current.clear()
          setInit(null) // nouvelle clé d'idempotence au prochain essai
          setErr("Le paiement n'a pas abouti. Vous pouvez réessayer.")
        }
        const c = await commandeApi.get(idCommande)
        setCommande(c)
        if (c.statut !== "EN_ATTENTE_PAIEMENT") settledCb.current?.(c)
        else if (r.statut !== "ECHEC") setSuivi(true)
        return { commande: c, statut: r.statut }
      } catch (e) {
        setErr(getErrorMessage(e) || "Vérification impossible")
        return null
      } finally {
        setBusy(false)
      }
    },
    [],
  )

  const reprendre = useCallback(async (id: number) => {
    setErr(null)
    try {
      const c = await commandeApi.get(id)
      setCommande(c)
      setSuivi(true)
      return c
    } catch (e) {
      setErr(getErrorMessage(e) || "Commande introuvable")
      return null
    }
  }, [])

  const verifierMaintenant = useCallback(async () => {
    if (!commande) return
    setTimedOut(false)
    if (initRef.current)
      await finaliser(
        "verifier",
        initRef.current.idPaiement,
        commande.idCommande,
      )
    else await reprendre(commande.idCommande)
  }, [commande, finaliser, reprendre])

  const reset = useCallback(() => {
    setCommande(null)
    setInit(null)
    setSuivi(false)
    setErr(null)
    keys.current.clear()
  }, [])

  /* Suivi : le serveur vérifie auprès de PRIPEO à chaque tour, puis on relit la commande */
  useEffect(() => {
    if (!suivi || !commande || commande.statut !== "EN_ATTENTE_PAIEMENT") return
    const t0 = Date.now()
    let stop = false
    const id = setInterval(async () => {
      if (document.hidden) return
      if (Date.now() - t0 > POLL_MAX_MS) {
        setTimedOut(true)
        clearInterval(id)
        return
      }
      try {
        if (initRef.current?.mode === "STRIPE")
          await paiementApi.verifier(initRef.current.idPaiement).catch(() => {})
        const c = await commandeApi.get(commande.idCommande)
        if (stop) return
        setCommande(c)
        if (c.statut !== "EN_ATTENTE_PAIEMENT") settledCb.current?.(c)
      } catch {
        /* prochain tour */
      }
    }, POLL_MS)
    return () => {
      stop = true
      clearInterval(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suivi, commande?.idCommande, commande?.statut])

  return {
    fournisseurs,
    commande,
    init,
    busy,
    err,
    timedOut,
    payer,
    finaliser,
    reprendre,
    verifier: verifierMaintenant,
    reset,
    demarrerSuivi: () => {
      setTimedOut(false)
      setSuivi(true)
    },
  }
}
