import axios from "axios"

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  headers: { "Content-Type": "application/json" },
})

// JWT automatique
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token")
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Token expiré ou invalide : on déconnecte
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token")
      localStorage.removeItem("user")
      window.dispatchEvent(new Event("auth:logout"))
    }
    return Promise.reject(error)
  },
)

// Message d'erreur lisible pour l'UI
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const d = error.response?.data
    if (typeof d === "string" && d) return d
    return d?.message ?? error.message
  }
  if (error instanceof Error) return error.message
  return "Erreur inattendue"
}

export default api
