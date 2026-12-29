import type { Tone } from "../components/adminUi"
import type { Saison } from "../services/mediaSerieService"

export const STATUT_MEDIA_TONE: Record<string, Tone> = {
  EN_ATTENTE_VALIDATION: "warning",
  EN_TRAITEMENT: "primary",
  PRET: "success",
  ECHEC: "danger",
  REJETE: "danger",
}

export const NOTIF_TONE: Record<string, Tone> = {
  MEDIA_SOUMIS: "warning",
  MEDIA_VALIDE: "primary",
  MEDIA_PRET: "success",
  MEDIA_REJETE: "danger",
  MEDIA_ECHEC: "danger",
  MEDIA_SUPPRIME: "muted",
  SERIE_AJOUT: "primary",
  SYSTEME: "muted",
}

export const SAISON_TONE: Record<Saison, Tone> = {
  PLUIES: "primary",
  SECHE: "warning",
}
