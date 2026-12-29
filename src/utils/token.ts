/**
 * Présence d'un jeton d'authentification en localStorage.
 * Lecture défensive : localStorage peut lever (navigation privée, SSR).
 * Source unique depuis le lot 5 (auparavant recopiée dans AppContext,
 * useStorefront et catalogMedia).
 */
export const hasToken = () => {
  try {
    return !!localStorage.getItem("token")
  } catch {
    return false
  }
}
