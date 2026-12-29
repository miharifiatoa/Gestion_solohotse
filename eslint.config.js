import js from "@eslint/js"
import globals from "globals"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import tseslint from "typescript-eslint"

// ESLint (flat config) — lot 3 (C-05).
// Volontairement sans règles de formattage : `oxfmt` reste le seul formateur.
// Les règles React Compiler d'`eslint-plugin-react-hooks` v7 (`immutability`,
// `static-components`, `use-memo`, …) sont activées en amont ; elles restent
// désactivées ici le temps du lot 4 (découpage des god files), pour ne pas
// transformer l'activation du lint en refactoring massif hors périmètre.
// Seules les règles historiques `rules-of-hooks` / `exhaustive-deps` sont
// actives dès ce lot — ce sont celles que les 23 `eslint-disable` existants
// visaient sans effet.
export default tseslint.config(
  { ignores: ["dist/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      // Dette héritée mesurée à l'activation (lot 3) : 85 `any` explicites
      // (le type central `Row = Record<string, any>` compris) et 78 variables
      // inutilisées. En `warn` le temps du lot 4 (C-12 : DTO par ressource,
      // découpage des god files) — chaque occurrence reste affichée par le
      // lint, mais la CI ne bloque pas sur l'existant. À repasser en `error`
      // quand les compteurs seront à zéro (ratchet, aucun ajout toléré).
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": "warn",
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
    },
  },
  {
    files: ["**/*.config.{js,ts}"],
    languageOptions: {
      globals: globals.node,
    },
  },
)
