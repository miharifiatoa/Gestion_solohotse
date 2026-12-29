import {
  mediaApi,
  type MediaVariante,
  type PrepareUploadRes,
} from "./referenceService"

/**
 * Upload en 3 étapes :
 *  1. POST /api/media/uploads       → URL PUT signée
 *  2. PUT  <uploadUrl>              → envoi direct du fichier vers MinIO
 *  3. POST /api/media/{id}/confirm  → vérifie MinIO + Tika
 *
 * ⚠️ Depuis le nouveau workflow :
 *   - à l'étape 3, le média passe en EN_ATTENTE_VALIDATION (PAS de traitement lancé)
 *   - une notification est envoyée aux administrateurs
 *   - un admin doit appeler mediaAdmin.valider(id) ou mediaAdmin.rejeter(id, motif)
 *   - c'est SEULEMENT après valider() que le pipeline (hash, antivirus, EXIF,
 *     variantes, blurhash…) est enfilé et que le média devient PRET.
 */
export async function uploadMedia(
  file: File,
  onProgress?: (percent: number) => void,
  meta?: { titre?: string; description?: string },
): Promise<PrepareUploadRes> {
  const prep = await mediaApi.prepare({
    filename: file.name,
    mime: file.type || "application/octet-stream",
    taille: file.size,
    titre: meta?.titre,
    description: meta?.description,
  })

  // 2) PUT direct vers MinIO
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", prep.uploadUrl, true)
    xhr.setRequestHeader(
      "Content-Type",
      file.type || "application/octet-stream",
    )
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100))
      }
    }
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`PUT MinIO ${xhr.status}`))
    xhr.onerror = () =>
      reject(new Error("Erreur réseau lors de l'upload MinIO"))
    xhr.send(file)
  })

  // 3) Confirmer — passe en EN_ATTENTE_VALIDATION + notifie les admins
  await mediaApi.confirm(prep.idMedia)
  return prep
}

/** Récupère l'URL signée et l'utilise directement comme `src` <img> */
export async function resolveMediaSrc(
  idMedia: number | string,
  variante: MediaVariante = "WEB",
): Promise<string> {
  return mediaApi.signedUrl(idMedia, variante)
}
