export interface AuthResponse {
  token: string
  id: number
  username: string
  role: string
}

export interface Programme {
  id: number
  nom: string
  bailleur?: string
  dateDebut?: string
  dateFin?: string
}

export interface Activite {
  id: number
  titre: string
  type: string
  date: string
  programmeId: number
  localisationId?: number
}
