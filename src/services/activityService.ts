import api from "./api"
import type { Activite } from "../types"

export const activityService = {
  list: () => api.get<Activite[]>("/api/activites").then((r) => r.data),
  get: (id: number) =>
    api.get<Activite>(`/api/activites/${id}`).then((r) => r.data),
  create: (a: Partial<Activite>) =>
    api.post<Activite>("/api/activites", a).then((r) => r.data),
  update: (id: number, a: Partial<Activite>) =>
    api.put<Activite>(`/api/activites/${id}`, a).then((r) => r.data),
  remove: (id: number) => api.delete(`/api/activites/${id}`),
}
