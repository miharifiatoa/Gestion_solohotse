# LOT3.md — Outillage qualité : ESLint, tests unitaires, ErrorBoundary, CI (C-05, C-06)

> **Base :** `4b17d92` (tip du lot 2, PR #3 fusionnée dans `main` via `79e7235`).
> **Branche de travail :** `arena/e17a12d6-gestion-solohotse` (imposée par la plateforme, comme pour les lots 1–2). Commits **locaux uniquement — aucun push à ce stade** : pousser et ouvrir la PR restent à votre décision.
> **Règles :** aucun secret/donnée personnelle dans les diffs ou messages ; aucun `any`/`@ts-ignore` ajouté ; `strict` inchangé ; installations toujours avec `--ignore-scripts` ; **aucun changement de comportement applicatif** hors l'écran de secours du §2.3 (le lot 4 — découpage des god files et d'`AppContext` — est volontairement intact, désormais protégé par ce filet).

---

## 1. Validation complète avant lot 3

| Contrôle | Résultat |
|---|---|
| `npm run typecheck` | exit 0, 0 erreur (héritage lot 1) |
| `npm run build` | OK ; JS initial 334,22 kB (gzip 105,71), CSS 56,85 kB, three 734,25 kB à la demande |
| `npm audit` | **1 vulnérabilité haute** (`xlsx`, sans correctif npm — inchangée) |
| Tests / lint / CI | **Inexistants** : 0 fichier de test, aucun script `test`/`lint`, pas de `.github/` ; les 24 directives `eslint-disable` du code étaient inertes (constat C-05) |

## 2. Corrections du lot 3 (un commit par correction)

### 2.1 C-05 — ESLint actif (`75dfb98`)

- `eslint.config.js` (flat config) : `@eslint/js` + `typescript-eslint` recommandés, `react-hooks` (`rules-of-hooks` en **error**, `exhaustive-deps` en **warn**), `react-refresh`. Aucune règle de formattage : `oxfmt` reste le seul formateur.
- **Baseline mesurée à l'activation, puis verrouillée en `warn`** (commentée dans la config, ratchet prévu au lot 4) : **85 `no-explicit-any`** (dont le type central `Row = Record<string, any>`, C-12) et **78 `no-unused-vars`**. La CI exige 0 *erreur* ; ces warnings restent affichés à chaque passage — aucun ajout toléré dans les fichiers touchés.
- Les règles React Compiler d'`eslint-plugin-react-hooks` v7 (`immutability`, `static-components`, `use-memo`, …) sont **différées au lot 4** : les activer maintenant aurait imposé un refactoring massif des god files, explicitement hors périmètre.
- Les **13 erreurs ponctuelles** signalées sont corrigées dans le même commit, sans changement de comportement : échappements regex superflus (`cleaning.ts`, `authService.ts` — sémantique des classes de caractères inchangée), assignations mortes (`ExcelImportModal`, `ValeursImportExcel`, `excelService`), `catch {}` vides commentés (`AdminPage`, `profileService`), erreur préservée avec `cause` (`profileService`), expression ternaire inopérante convertie en `if/else` (`ActeursProjetPage`), 2 directives `eslint-disable` inefficaces retirées (`ColumnFilter`, `BackgroundContext` — le warning `exhaustive-deps` correspondant subsiste et est désormais visible).
- Résultat : `npm run lint` → **0 erreur, 199 warnings** (85 any, 78 unused, 15 exhaustive-deps, 21 react-refresh).

### 2.2 C-05 — Tests unitaires Vitest (`9b1d546`, `6c37dd4` pour le boundary)

- `vitest.config.ts` séparé de la config de build Figma (environnement Node ; `jsdom` ajouté uniquement pour le test du boundary, via docblock par fichier). Scripts `test` / `test:run`. Les tests sont **inclus dans le typecheck** (`tsconfig.json`) — ils ne peuvent pas dériver côté types.
- **66 tests, 9 fichiers, 0 réseau** (fetch et localStorage simulés) :

| Fichier | Tests | Couvre |
|---|---|---|
| `src/utils/cleaning.test.ts` | 17 | CIN, `kindOf`, nettoyages nom/tél/email/valeurs, `autoCode`, détection de colonnes |
| `src/utils/relations.test.ts` | 10 | `idOf`/parents, descendances, `buildRelations` sur fixtures du domaine |
| `src/services/deviseService.test.ts` | 9 | formatage, conversion, repli taux statiques si l'API est indisponible, devise utilisateur |
| `src/utils/data.test.ts` | 7 | `pick`, `fmtDate`, `periodStatus` (horloge simulée) |
| `src/utils/zones.test.ts` | 7 | `levelsOf`, `chainOf` (dont garde anti-cycle), `zonesOfGroupement` |
| `src/utils/formatters.test.ts` | 5 | `fmtDate`, `fmtVal` |
| `src/utils/mediaHelpers.test.ts` | 5 | `photoSrc`, `fixLocalHost` (hôte simulé) |
| `src/utils/profil.test.ts` | 3 | `profilOf`, `canUpload` |
| `src/components/ErrorBoundary.test.tsx` | 3 | rendu normal, secours sur plantage, retry qui récupère (jsdom) |

### 2.3 LOT2.md §4.5 — ErrorBoundary autour des pages paresseuses (`6c37dd4`)

`src/components/ErrorBoundary.tsx` enveloppe le `Suspense` dans `<main>`, avec `key={page}` : naviguer ailleurs réinitialise le boundary, et navbar/footer restent utilisables. En cas d'échec de chargement d'un chunk (ex. ancien index en cache après déploiement), le bouton « Réessayer » **recharge la page** — `React.lazy` conservant le rejet en cache, une simple réinitialisation ne suffirait pas ; pour une erreur de rendu, il réinitialise le boundary. Le message affiché est générique (aucun détail d'erreur exposé à l'utilisateur) ; le détail va en `console.error`. Coût : **+1,1 kB** sur le bundle initial.

### 2.4 C-06 — Lockfile unique (`421564c`)

Décision : **npm est le gestionnaire canonique**. `pnpm-lock.yaml` est supprimé : il était incomplet (axios, three, xlsx, stripe absents — C-06) et jamais régénéré, alors que `package-lock.json` a été maintenu à travers les audits des lots 1 à 3. L'installation se fait désormais en figé (`npm ci`). L'étape d'installation Figma Make utilise `pnpm install --no-frozen-lockfile` (`.figma/make/install`) et régénère donc ce dont elle a besoin ; le fichier supprimé reste récupérable depuis `4b17d92` si vous préférez trancher pour pnpm — dans ce cas, régénérez-le depuis le `package.json` actuel sur un poste pnpm et ce commit sera à réviser (§5).

### 2.5 C-05 — CI GitHub Actions (`.github/workflows/ci.yml`, `05fb609`)

Un job unique, node 22, cache npm : `npm ci --ignore-scripts` → `typecheck` → `lint` → `test:run` → `build` → `npm audit`. Le seuil d'audit est **`critical`** tant que la vulnérabilité haute `xlsx` (sans correctif npm, décision du propriétaire) n'est pas résolue : la CI reste verte sur le connu et bloquante sur toute nouvelle vulnérabilité critique. À remonter à `high` dès la migration de `xlsx` décidée.

## 3. Résultats avant / après

| Commande | Avant lot 3 | Après lot 3 |
|---|---|---|
| `npm run typecheck` | exit 0 | **exit 0** (tests inclus) |
| `npm run lint` | n'existe pas | **exit 0 — 0 erreur, 199 warnings** de dette suivie |
| `npm run test:run` | n'existe pas | **66/66 tests passent** (9 fichiers, ~1,5 s) |
| `npm run build` | OK ; JS initial 334,22 kB (105,71 gzip), CSS 56,85 kB | OK ; JS initial **335,35 kB (106,11 gzip)** (+1,1 kB = ErrorBoundary), CSS 57,14 kB ; chunks inchangés (three 734,25 kB, chunk partagé admin 527,26 kB) |
| `npm audit` | 1 haute (`xlsx`) | **1 haute** (`xlsx`, inchangée ; 0 critique — seuil CI vert) |
| Code source | 129 fichiers, 42 811 lignes | **139 fichiers, 43 688 lignes** (+9 tests, +1 composant, +877 lignes) |
| CI | aucune | `.github/workflows/ci.yml` — **simulée intégralement en salle blanche** (copie fraîche du dépôt + `npm ci` figé + les 6 étapes vertes) ; premier passage réel à confirmer sur GitHub à l'ouverture de la PR |

Chaque commit a été validé par `npm run typecheck` ; build OK en fin de lot. Le warning Vite « chunk > 500 kB » subsiste uniquement sur les chunks à la demande (inchangé).

## 4. Points non résolus (lots suivants)

1. **Dette lint en warnings (199)** : `any` (85, cible C-12/DTO du lot 4), variables inutilisées (78), `exhaustive-deps` (15 — à traiter au cas par cas pendant le lot 4, jamais en ajoutant les dépendances mécaniquement), `react-refresh` (21, exports mixtes des contextes). Ratchet : passer `no-explicit-any`/`no-unused-vars` en `error` quand les compteurs approcheront zéro ; les règles React Compiler v7 s'activeront avec le découpage.
2. **God files et `AppContext`** : intacts (lot 4) — c'est désormais le chantier protégé : lint + tests + CI en place, chunk admin partagé de 527 kB toujours non splitté (split `ExcelImportModal` possible au lot 4).
3. **`xlsx` haute** : inchangée, décision du propriétaire (LOT1.md §C) ; le seuil CI `critical` est une mesure d'attente documentée, pas un acquittement.
4. **Purge d'historique : toujours non exécutée** (`PURGE.md`), rotations MinIO/licence à la charge du propriétaire.
5. **Pas de couverture (coverage) ni d'E2E** : volontairement non ajoutés à ce lot — `@vitest/coverage` et Playwright se justifieront quand les tests de composants/hooks du lot 4 arriveront ; le backend n'est pas dans ce dépôt, aucun E2E n'est possible ici.
6. **Questions métier héritées** : inchangées (clic auteur page détail, « Recalculer tous les prix », logos `/data/pict/` hors `dist/`) ; `.mise.toml` épingle toujours pnpm (outil Figma) — sans effet sur le dépôt npm.

## 5. Actions manuelles à votre charge

1. **Pousser la branche et ouvrir la PR** quand vous serez prêt (6 commits locaux : `75dfb98`, `9b1d546`, `6c37dd4`, `421564c`, `05fb609`, plus celui-ci) — ou me demander de le faire ; **vérifier que le premier run CI GitHub est vert** (la salle blanche locale a simulé toutes les étapes, mais seul GitHub validera le YAML et l'environnement réels).
2. **Entériner ou inverser la décision npm** (§2.4) : si pnpm doit rester canonique pour Figma, régénérez `pnpm-lock.yaml` depuis le `package.json` actuel ; sinon la suppression est définitive.
3. Les actions des lots 1–2 restent dues : créer `import-codes.local.csv`, exécuter `PURGE.md` + rotations, décider du sort de `xlsx`.

## 6. Tests à faire à la main

- [ ] `npm ci --ignore-scripts && npm run typecheck && npm run lint && npm run test:run && npm run build` sur un poste propre : tout doit passer (lint : 0 erreur, warnings attendus).
- [ ] Navigation complète inchangée (le boundary est invisible en fonctionnement normal) ; checklist du lot 2 toujours applicable.
- [ ] Boundary : DevTools → réseau « Hors ligne » → naviguer vers une page non encore chargée (ex. Administration) → le message « Une erreur est survenue » + bouton « Réessayer » doit apparaître dans `<main>`, navbar/footer vivants ; retour en ligne, « Réessayer » recharge la page et l'affiche.
- [ ] Regex retouchées : import Excel avec dates `12/03/2024`, numéros de téléphone et normalisation de rôles (ex. « Responsable suivi-evaluation ») — les tests `cleaning` couvrent ces cas, contrôle visuel rapide recommandé.

---

*Fin du lot 3. Lot 4 suggéré : découpage des god files et d'`AppContext` par domaine, sous la protection du filet mis en place ici (lint + tests + CI), avec extinction progressive des 199 warnings.*
