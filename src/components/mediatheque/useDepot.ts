import { useCallback, useEffect, useRef, useState } from "react"
import { getErrorMessage } from "../../services/api"
import { uploadMedia } from "../../services/mediaService"
import { mediaApi } from "../../services/referenceService"
import {
  fmtSize,
  isEditable,
  newItem,
  type DepotItem,
  type TypeConfig,
} from "./config"

const sig = (f: File) => `${f.name}|${f.size}|${f.lastModified}`

function extractId(r: unknown): number | undefined {
  if (typeof r === "number") return r
  if (r && typeof r === "object") {
    const o = r as Record<string, unknown>
    const v = o.idMedia ?? o.id
    if (typeof v === "number") return v
  }
  return undefined
}

/** État du panier de dépôt + envoi (2 fichiers en parallèle). */
export function useDepot() {
  const [items, setItems] = useState<DepotItem[]>([])
  const [running, setRunning] = useState(false)
  const itemsRef = useRef(items)
  itemsRef.current = items

  // libère les aperçus à la sortie de la page
  useEffect(
    () => () => {
      itemsRef.current.forEach((i) => {
        if (i.previewUrl) URL.revokeObjectURL(i.previewUrl)
      })
    },
    [],
  )

  const update = useCallback((uid: string, patch: Partial<DepotItem>) => {
    setItems((prev) =>
      prev.map((i) => (i.uid === uid ? { ...i, ...patch } : i)),
    )
  }, [])

  const add = useCallback((files: File[], cfg: TypeConfig, credit: string) => {
    const rejected: string[] = []
    const fresh: DepotItem[] = []
    const seen = new Set(itemsRef.current.map((i) => sig(i.file)))
    for (const f of files) {
      if (!cfg.test(f)) {
        rejected.push(
          `« ${f.name} » : format non supporté pour « ${cfg.label} » (${cfg.formats}).`,
        )
        continue
      }
      if (f.size === 0) {
        rejected.push(`« ${f.name} » est vide.`)
        continue
      }
      if (f.size > cfg.maxMB * 1024 * 1024) {
        rejected.push(
          `« ${f.name} » dépasse ${cfg.maxMB} Mo (${fmtSize(f.size)}).`,
        )
        continue
      }
      const s = sig(f)
      if (seen.has(s)) {
        rejected.push(`« ${f.name} » est déjà dans le panier.`)
        continue
      }
      seen.add(s)
      fresh.push(newItem(f, cfg, credit))
    }
    if (fresh.length) setItems((prev) => [...prev, ...fresh])
    return { added: fresh.length, rejected }
  }, [])

  const remove = useCallback((uid: string) => {
    setItems((prev) => {
      const it = prev.find((i) => i.uid === uid)
      if (!it || it.status === "uploading") return prev
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl)
      return prev.filter((i) => i.uid !== uid)
    })
  }, [])

  /** Applique un même changement à tous les fichiers encore modifiables. */
  const applyToAll = useCallback((patch: Partial<DepotItem>) => {
    setItems((prev) =>
      prev.map((i) => (isEditable(i) ? { ...i, ...patch } : i)),
    )
  }, [])

  /** Vide le panier (envoyés ou non, hors envois en cours). */
  const clear = useCallback(() => {
    setItems((prev) => {
      prev.forEach((i) => {
        if (i.status !== "uploading" && i.previewUrl)
          URL.revokeObjectURL(i.previewUrl)
      })
      return prev.filter((i) => i.status === "uploading")
    })
  }, [])

  const uploadOne = useCallback(
    async (uid: string) => {
      const it = itemsRef.current.find((i) => i.uid === uid)
      if (!it) return
      update(uid, {
        status: "uploading",
        progress: 0,
        erreur: undefined,
        avertissement: undefined,
      })
      try {
        // Les champs au-delà de titre/description ne sont enregistrés que si le backend les accepte (voir LISEZ-MOI).
        const meta = {
          titre: it.titre.trim(),
          description: it.description.trim(),
          typeMedia: it.typeMedia,
          credit: it.credit.trim() || undefined,
          categorie: it.categorie,
          langue: it.langue,
          motsCles: it.motsCles,
          contientPersonne: it.contientPersonne,
          contientMineur: it.contientMineur,
          consentement: it.consentement,
          estPublic: it.estPublic,
        } as Parameters<typeof uploadMedia>[2]
        const onProgress = ((p: number) =>
          update(uid, { progress: p })) as Parameters<typeof uploadMedia>[1]

        const res: unknown = await uploadMedia(it.file, onProgress, meta)
        const idMedia = extractId(res)

        let avertissement: string | undefined
        if (it.liens.length) {
          if (!idMedia) {
            avertissement =
              "Rattachement non appliqué (identifiant du média non retourné par l'envoi)."
          } else {
            try {
              for (const l of it.liens) await mediaApi.lier(idMedia, l)
            } catch (e) {
              avertissement = `Rattachement non enregistré : ${getErrorMessage(e)}`
            }
          }
        }
        update(uid, { status: "done", progress: 100, idMedia, avertissement })
      } catch (e) {
        update(uid, {
          status: "error",
          erreur: getErrorMessage(e) || "Échec de l'envoi",
        })
      }
    },
    [update],
  )

  const submit = useCallback(async () => {
    const queue = itemsRef.current.filter(isEditable).map((i) => i.uid)
    if (!queue.length) return
    setRunning(true)
    const worker = async () => {
      for (let uid = queue.shift(); uid; uid = queue.shift())
        await uploadOne(uid)
    }
    await Promise.all([worker(), worker()])
    setRunning(false)
  }, [uploadOne])

  return { items, running, add, update, remove, applyToAll, clear, submit }
}
