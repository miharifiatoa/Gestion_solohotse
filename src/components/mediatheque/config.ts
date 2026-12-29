import type { MediaLien, MediaType } from "../../services/referenceService"

export type { MediaLien, MediaType }

export type IconName = "upload" | "image" | "video" | "audio" | "file" | "book" | "report" | "magazine" | "cart" | "library" | "help" | "check" | "x" | "eye" | "edit" | "trash" | "mic" | "camera" | "clipboard" | "alert" | "plus" | "menu" | "folder" | "chevR" | "chevL" | "dashboard" | "users" | "shield" | "chart" | "tag" | "checkCircle" | "log" | "refresh" | "search" | "lock" | "globe" | "star" | "panel" | "power" | "chevD" | "grid" | "layers"

const ext = (f: File) => (f.name.split(".").pop() ?? "").toLowerCase()
const byExt = (list: string[]) => (f: File) => list.includes(ext(f))

export interface TypeConfig {
  type: MediaType
  label: string
  /** profil de contributeur typique, affiché comme raccourci */
  profil: string
  desc: string
  icon: IconName
  accept: string
  test: (f: File) => boolean
  /** limite indicative côté interface (le backend reste la référence) */
  maxMB: number
  capture?: "environment" | "user"
  /** types « texte » : l'éditeur intégré est proposé */
  textual?: boolean
  formats: string
}

export const TYPE_CONFIGS: TypeConfig[] = [
  {
    type: "PHOTO",
    label: "Photo",
    profil: "Photographe",
    desc: "Images, reportages, séries",
    icon: "image",
    accept: "image/*",
    test: (f) => f.type.startsWith("image/"),
    maxMB: 50,
    capture: "environment",
    formats: "JPG, PNG, WEBP",
  },
  {
    type: "VIDEO",
    label: "Vidéo",
    profil: "Vidéaste",
    desc: "Reportages, interviews, rushes",
    icon: "video",
    accept: "video/*",
    test: (f) => f.type.startsWith("video/"),
    maxMB: 1024,
    capture: "environment",
    formats: "MP4, MOV, WEBM",
  },
  {
    type: "AUDIO",
    label: "Audio",
    profil: "Podcasteur",
    desc: "Podcasts, entretiens, sons",
    icon: "audio",
    accept: "audio/*",
    test: (f) => f.type.startsWith("audio/"),
    maxMB: 200,
    capture: "user",
    formats: "MP3, WAV, M4A, WEBM",
  },
  {
    type: "DOCUMENT",
    label: "Document",
    profil: "Documentaliste",
    desc: "Fiches, notes, archives",
    icon: "file",
    accept: ".pdf,.doc,.docx,.odt,.rtf,.txt,.md",
    test: byExt(["pdf", "doc", "docx", "odt", "rtf", "txt", "md"]),
    maxMB: 100,
    textual: true,
    formats: "PDF, DOCX, ODT, TXT, MD",
  },
  {
    type: "LIVRE",
    label: "Livre / article",
    profil: "Écrivain",
    desc: "Manuscrits, nouvelles, essais",
    icon: "book",
    accept: ".pdf,.epub,.doc,.docx,.odt,.md,.txt",
    test: byExt(["pdf", "epub", "doc", "docx", "odt", "md", "txt"]),
    maxMB: 100,
    textual: true,
    formats: "PDF, EPUB, DOCX, ODT, MD",
  },
  {
    type: "RAPPORT",
    label: "Rapport",
    profil: "Chercheur",
    desc: "Études, rapports de mission",
    icon: "report",
    accept: ".pdf,.doc,.docx,.odt,.xls,.xlsx,.ppt,.pptx,.md",
    test: byExt([
      "pdf",
      "doc",
      "docx",
      "odt",
      "xls",
      "xlsx",
      "ppt",
      "pptx",
      "md",
    ]),
    maxMB: 100,
    textual: true,
    formats: "PDF, DOCX, XLSX, PPTX, MD",
  },
  {
    type: "MAGAZINE",
    label: "Magazine",
    profil: "Journaliste / éditeur",
    desc: "Numéros, revues",
    icon: "magazine",
    accept: ".pdf,.epub",
    test: byExt(["pdf", "epub"]),
    maxMB: 200,
    formats: "PDF, EPUB",
  },
]

export const typeConfig = (t: MediaType): TypeConfig =>
  TYPE_CONFIGS.find((c) => c.type === t) ?? TYPE_CONFIGS[0]

export const CATEGORIES = [
  "Agronomie",
  "Socio-culturel",
  "Biodiversité du Sud",
  "Autre",
]
export const LANGUES = [
  { code: "fr", label: "Français" },
  { code: "mg", label: "Malagasy" },
  { code: "en", label: "English" },
]

export type DepotStatus = "draft" | "uploading" | "done" | "error"

export interface DepotItem {
  uid: string
  file: File
  previewUrl: string | null
  typeMedia: MediaType
  titre: string
  description: string
  credit: string
  categorie: string
  langue: string
  motsCles: string[]
  contientPersonne: boolean
  contientMineur: boolean
  consentement: boolean
  /** visible publiquement une fois validé par un administrateur */
  estPublic: boolean
  liens: MediaLien[]
  status: DepotStatus
  progress: number
  erreur?: string
  avertissement?: string
  idMedia?: number
}

export const STEPS = [
  { key: "files", label: "Fichiers" },
  { key: "infos", label: "Informations" },
  { key: "rights", label: "Droits" },
  { key: "links", label: "Rattachement" },
  { key: "send", label: "Envoi" },
] as const

export const isEditable = (i: DepotItem) =>
  i.status === "draft" || i.status === "error"

export const uid = () =>
  Math.random().toString(36).slice(2) + Date.now().toString(36)

export function fmtSize(n: number): string {
  if (n < 1024) return `${n} o`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} Ko`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} Mo`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} Go`
}

export function newItem(
  file: File,
  cfg: TypeConfig,
  credit: string,
): DepotItem {
  const isMedia = /^(image|video|audio)\//.test(file.type)
  return {
    uid: uid(),
    file,
    previewUrl: isMedia ? URL.createObjectURL(file) : null,
    typeMedia: cfg.type,
    titre: file.name
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim(),
    description: "",
    credit,
    categorie: CATEGORIES[0],
    langue: "fr",
    motsCles: [],
    contientPersonne: false,
    contientMineur: false,
    consentement: false,
    estPublic: false,
    liens: [],
    status: "draft",
    progress: 0,
  }
}

/** Message bloquant pour passer l'étape `step` (null = on peut continuer). */
export function stepError(step: number, items: DepotItem[]): string | null {
  const editable = items.filter(isEditable)
  if (step === 0)
    return editable.length
      ? null
      : "Ajoutez au moins un fichier au panier de dépôt."
  if (step === 1) {
    const bad = editable.find(
      (i) => i.titre.trim().length < 3 || !i.description.trim(),
    )
    return bad
      ? `Titre (3 caractères min.) et description requis pour « ${bad.file.name} ».`
      : null
  }
  if (step === 2) {
    const bad = editable.find(
      (i) => (i.contientPersonne || i.contientMineur) && !i.consentement,
    )
    return bad
      ? `Le consentement est requis pour « ${bad.file.name} » (personnes identifiables).`
      : null
  }
  return null
}

/** Raccourcis de profil (barre latérale). */
export const PROFILS: { label: string; type: MediaType }[] = [
  { label: "Photographe", type: "PHOTO" },
  { label: "Vidéaste", type: "VIDEO" },
  { label: "Podcasteur", type: "AUDIO" },
  { label: "Écrivain", type: "LIVRE" },
  { label: "Chercheur", type: "RAPPORT" },
  { label: "Journaliste", type: "MAGAZINE" },
  { label: "Documentaliste", type: "DOCUMENT" },
]
