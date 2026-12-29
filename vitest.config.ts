import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

// Tests unitaires (lot 3, C-05) : environnement Node, aucun DOM — seuls les
// utilitaires purs et services sans rendu sont couverts ici. La config de
// build Figma (vite.config.ts) n'est volontairement pas réutilisée : elle ne
// concerne que le bundle applicatif.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
  },
})
