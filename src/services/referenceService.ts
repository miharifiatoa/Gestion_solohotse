import api from "./api"

export type Row = Record<string, any>
export interface Api {
  list(): Promise<Row[]>
  create(parent: number | null, body: Row): Promise<Row>
  update?(id: number, body: Row): Promise<Row>
  remove?(id: number): Promise<void>
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

type Mode = "create" | "update"
type Clean = (body: Row, mode: Mode) => Row

const only = (body: Row, keys: string[]): Row =>
  Object.fromEntries(
    keys.filter((k) => body[k] !== undefined).map((k) => [k, body[k]]),
  )

const refs = (items: unknown, idKey: string): Row[] =>
  Array.isArray(items)
    ? items
        .filter(Boolean)
        .map((x: any) => ({ [idKey]: typeof x === "object" ? x[idKey] : x }))
    : []

const ref = (x: any, idKey: string) => {
  if (x === null) return null
  if (!x) return undefined
  const id = typeof x === "object" ? x[idKey] : x
  return id ? { [idKey]: Number(id) } : undefined
}

const cleanProgramme: Clean = (b) => {
  const rest = { ...b }
  delete rest.activites
  return rest
}

const cleanActivite: Clean = (b) => ({
  ...only(b, ["nomActivite", "typeActivite", "objectifActivite"]),
  groupements: refs(b.groupements, "idGroupement"),
})

const cleanAttribut: Clean = (b) =>
  only(b, [
    "nomAttribut",
    "typeDonnee",
    "requis",
    "portee",
    "typeTitre",
    "titreDate",
    "format",
    "options",
    "valeurMin",
    "valeurMax",
  ])

const cleanValeur: Clean = (b) => {
  const out: Row = only(b, ["valeur", "description"])
  for (const [k, idKey] of [
    ["beneficiaire", "idBeneficiaire"],
    ["groupement", "idGroupement"],
    ["localisation", "idLocalisation"],
  ] as const) {
    if (Object.prototype.hasOwnProperty.call(b, k)) {
      const r = ref(b[k], idKey)
      if (r !== undefined) out[k] = r
    }
  }
  return out
}

const cleanLocalisation: Clean = (b) =>
  only(b, ["nomLocalisation", "idLocalisationParent"])

const cleanPersonne: Clean = (b) =>
  only(b, ["nomComplet", "cin", "email", "telephone"])

function makeApi(
  list: string,
  create: (parent: number | null) => string,
  item?: (id: number) => string,
  clean: Clean = (b) => b,
): Api {
  return {
    list: () => data(api.get<Row[]>(list)),
    create: (parent, body) =>
      data(api.post<Row>(create(parent), clean(body, "create"))),
    ...(item && {
      update: (id: number, body: Row) =>
        data(api.put<Row>(item(id), clean(body, "update"))),
      remove: (id: number) => api.delete(item(id)).then(() => undefined),
    }),
  }
}

export const endpoints = {
  programmes: makeApi(
    "/api/programmes",
    () => "/api/programmes",
    (id) => `/api/programmes/${id}`,
    cleanProgramme,
  ),
  activites: {
    ...makeApi(
      "/api/activites",
      (p) => `/api/programmes/${p}/activites`,
      (id) => `/api/activites/${id}`,
      cleanActivite,
    ),
    linkGroupement: (activiteId: number, groupementId: number) =>
      data(
        api.post<Row>(`/api/activites/${activiteId}/groupements`, {
          idGroupement: groupementId,
        }),
      ),
  },
  attributs: makeApi(
    "/api/attribut-definitions",
    (p) => `/api/activites/${p}/attribut-definitions`,
    (id) => `/api/attribut-definitions/${id}`,
    cleanAttribut,
  ),
  valeurs: makeApi(
    "/api/valeur-attributs",
    (p) => `/api/attribut-definitions/${p}/valeur-attributs`,
    (id) => `/api/valeur-attributs/${id}`,
    cleanValeur,
  ),
  groupements: makeApi(
    "/api/groupements",
    (p) => `/api/localisations/${p}/groupements`,
    (id) => `/api/groupements/${id}`,
  ),
  beneficiaires: makeApi(
    "/api/beneficiaires",
    (p) => `/api/groupements/${p}/beneficiaires`,
    (id) => `/api/beneficiaires/${id}`,
  ),
  personnes: makeApi(
    "/api/personnes",
    () => `/api/personnes`,
    (id) => `/api/personnes/${id}`,
    cleanPersonne,
  ),
  localisations: makeApi(
    "/api/localisation",
    (p) => `/api/niveau-localisations/${p}/localisation`,
    (id) => `/api/localisation/${id}`,
    cleanLocalisation,
  ),
  niveaux: {
    list: () => data(api.get<Row[]>("/api/niveau-localisations")),
    create: (parent: number | null, body: Row) =>
      data(
        api.post<Row>("/api/niveau-localisations", {
          ...body,
          niveauParent: parent ? { idNiveau: parent } : null,
        }),
      ),
  } as Api,
}

/* ═══════════════════════════ Médias ═══════════════════════════ */

export type MediaType = "PHOTO" | "MAGAZINE" | "LIVRE" | "RAPPORT" | "DOCUMENT" | "VIDEO" | "AUDIO"
export type MediaStatut = "EN_ATTENTE" | "EN_TRAITEMENT" | "EN_ATTENTE_VALIDATION" | "PRET" | "ECHEC" | "REJETE"

/**
 * Variantes de fichier disponibles pour un média.
 *
 * - `APERCU`     : image légère pour les vignettes / fonds (visiteurs)
 * - `MINIATURE`  : vignette standard (visiteurs + admin)
 * - `WEB`        : image de qualité web (admin / fiche détaillée)
 * - `ORIGINAL`   : fichier source (admin uniquement)
 * - `COUVERTURE` : visuel de couverture éditorial (magazines, livres, rapports)
 */
export type MediaVariante = "APERCU" | "ORIGINAL" | "MINIATURE" | "WEB" | "COUVERTURE"

export interface MediaFichier {
  idFichier: number
  variante: MediaVariante
  cleObjet: string
  mimeType: string
  tailleOctets: number
  largeur?: number
  hauteur?: number
  hashSha256?: string
  blurhash?: string
}

export interface MediaLien {
  idLien?: number
  idProgramme?: number
  idActivite?: number
  idAttribut?: number
  idValeur?: number
  idBeneficiaire?: number
  idGroupement?: number
  idLocalisation?: number
  role?: string
  legende?: string
  ordre?: number
}

export interface Media {
  idCategorie: number
  idNature: number
  idMedia: number
  typeMedia: MediaType
  statut: MediaStatut
  titre?: string | null
  description?: string | null
  /** clé technique stable (idActeur) */
  idAuteur?: number | null
  /** nom affichable, résolu par jointure côté backend */
  nomAuteur?: string | null
  credit?: string | null
  texteExtrait?: string | null
  estPublic: boolean
  contientPersonne: boolean
  contientMineur: boolean
  consentement: boolean
  creeLe: string
  modifieLe?: string | null
  supprimeLe?: string | null

  /* ⬇️ Prix (dénormalisés côté backend pour le catalogue) */
  /** prix effectif (override média ou tarif_base), null si non vendable */
  prix?: number | null
  devise?: string | null
  /** prix de base avant coefficient licence */
  prixBaseAffiche?: number | null
  /** prix pour la licence WEB (prix public) */
  prixWebAffiche?: number | null
  /** date de dernière résolution du prix */
  prixMisAJourLe?: string | null

  gpsLatitude?: number | null
  gpsLongitude?: number | null
  appareil?: string | null
  datePrise?: string | null
  largeur?: number | null
  hauteur?: number | null
  nombrePages?: number | null

  fichiers: MediaFichier[]
  liens: MediaLien[]
}

export interface PrepareUploadRes {
  idMedia: number
  objectKey: string
  uploadUrl: string
  expiresIn: number
}

const normalizeMedia = (m: Media): Media => ({
  ...m,
  fichiers: m.fichiers ?? [],
  liens: m.liens ?? [],
})

export const mediaApi = {
  list: (params = {}) => api.get("/api/media", { params }).then((r) => r.data),

  prepare: (body: {
    filename: string
    mime: string
    taille: number
    titre?: string
    description?: string
  }) => data(api.post<PrepareUploadRes>("/api/media/uploads", body)),

  confirm: (idMedia: number) =>
    api.post(`/api/media/${idMedia}/confirm`).then(() => undefined),

  signedUrl: (idMedia: number | string, variante: MediaVariante = "WEB") =>
    data(
      api.get<string>(`/api/media/${idMedia}/url`, { params: { variante } }),
    ),

  lier: (idMedia: number, lien: MediaLien) =>
    data(api.post<MediaLien>(`/api/media/${idMedia}/liens`, lien)),

  liens: (idMedia: number) =>
    data(api.get<MediaLien[]>(`/api/media/${idMedia}/liens`)),

  get: (id: number) => data(api.get<Media>(`/api/media/${id}`)),

  remove: (idMedia: number) =>
    api.delete(`/api/media/${idMedia}`).then(() => undefined),

  search: (params: {
    q?: string
    typeMedia?: MediaType
    statut?: MediaStatut
    idEntite?: number
    typeEntite?: string
    page?: number
    size?: number
  }) =>
    data(
      api.get<{ content: Media[]; totalElements: number }>(
        "/api/search/medias",
        { params },
      ),
    ).then((res) => ({
      ...res,
      content: (res.content ?? []).map(normalizeMedia),
    })),
}
