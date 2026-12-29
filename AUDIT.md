# Audit architectural, sécurité et qualité — Gestion_solohotse (SOLOHOTSE)

> **Date :** 2026-12-29 · **Commit audité :** `efb0ad3` (« first commit », branche `arena/e17a12d6-gestion-solohotse` basée sur `efb0ad3`) · **Mode :** lecture seule du code source — aucun fichier source modifié, aucun commit, aucun push. Seul ce fichier `AUDIT.md` (hors `src/`) a été créé. Les artefacts d'installation (`node_modules/`, `dist/`) générés pendant les vérifications ont été supprimés ; `git status` est propre hormis `AUDIT.md`.
>
> **Conventions :** `[VÉRIFIÉ]` = observé directement (fichier:ligne ou sortie de commande) · `[PROBABLE]` = déduit du code, effet non mesuré en production · `[À CONFIRMER]` = impossible à trancher depuis ce dépôt (backend absent). **Aucune valeur de secret n'est reproduite** : seuls les emplacements sont indiqués.
>
> **Hypothèse de priorisation :** les placeholders du brief (but, priorités) n'étaient pas renseignés. Le but a été déduit du code (§2) et la pondération retenue est celle de l'exemple du brief : sécurité > maintenabilité > performance.

---

## 1. Résumé exécutif

1. L'application est une SPA React 19 multi-domaines (association + boutique photo) dont le backend est **absent du dépôt** : tout jugement d'autorisation serveur reste `[À CONFIRMER]`.
2. Le build Vite passe, mais le typecheck est **entièrement cassé** (TS1149 + 56 erreurs) et n'est branché nulle part (`package.json:8`).
3. Le dépôt contient des **données sensibles traquées** : état interne MinIO, licence au format JWT, script avec données personnelles en clair, 505 Mo de photos et un `.deb` de 81 Mo (`.git` = 582 Mo).
4. La session repose sur un JWT + rôles/permissions stockés en **localStorage** sans revalidation (`src/services/api.ts:10`, `src/services/authService.ts:122`).
5. Zéro test, zéro lint effectif, zéro CI : les 31 `eslint-disable` du code sont inertes car ESLint n'est ni installé ni configuré.
6. `npm audit` (au 2026-12-29) remonte **6 vulnérabilités (2 critiques, 4 élevées)**, dont Vite (dev server) et `xlsx` sans correctif.
7. Bundle initial monolithique : **1 282 kB JS (369 kB gzip)** + chunk three.js de 737 kB, aucun `React.lazy` ni `Suspense`.
8. Environ **4 950 lignes (25 fichiers) sont inatteignables** depuis `src/main.tsx`, dont 3 doublons et 2 fichiers en collision de casse.
9. Points forts réels : build reproductible côté npm, `cancelled` flags sur la plupart des effets async, pagination catalogue, `alt` présents sur 28/28 images, pas de `dangerouslySetInnerHTML`.
10. **Note : 3,5/10** — fonctionnel en surface, mais reprise risquée dès lundi : secrets/PII à purger en priorité, avant même le premier chantier de découpage.

**Les 3 risques majeurs :** (1) fuite de données personnelles/secrets internes via l'historique Git déjà publié ; (2) confiance excessive dans un état d'authentification côté client (localStorage, rôles devinés par heuristique) si le backend ne revérifie pas chaque appel ; (3) régressions silencieuses : sans typecheck, tests ni CI, chaque correction peut casser un autre domaine sans signal.

**Sous-notes justificatives :** Sécurité 2/10 (dépôt pollué + session localStorage) · Maintenabilité 3/10 (god files >3 000 lignes, ~10 % de code mort, 104 `any` explicites) · Performance 4/10 (monolithe non splitté, mais pagination et lazy-loading images présents) · Qualité/outillage 1/10 (ni test ni lint ni CI) · Fonctionnel livrable 6/10 (build vert en 1,07 s, domaine riche et cohérent fonctionnellement).

---

## 2. Vue d'ensemble

### 2.1 But déduit du code

Deux produits cohabitent dans la même SPA :

- **Gestion d'association (SOLOHOTSE)** : programmes → activités → attributs/valeurs (modèle EAV), bénéficiaires, groupements, localisations (région/district/commune/fokontany), acteurs et périmètres d'accès, imports Excel.
- **Boutique de médias** : catalogue photo, détail, panier, commandes, paiement (Stripe carte / PayPal par redirection), magazine, dépôt de médias par contributeurs, administration commerciale (tarifs, séries, taxons, audit).

### 2.2 Stack

| Couche | Technologie | Preuve |
|---|---|---|
| UI | React 19.2 + React DOM 19.2, TypeScript 5.9 (`strict: true`, `tsconfig.json:19`) | `package.json:14-15`, `tsconfig.json` |
| Build | Vite 8.2.2 (npm) / 8.0.5 (pnpm), `@vitejs/plugin-react`, Tailwind CSS v4 (`@tailwindcss/vite`) | `package.json:21-28`, `vite.config.ts:1-3` |
| État global | Contexte maison `AppContext` (1022 l.) + `EntityStore` + `BackgroundContext` — pas de Redux/Zustand applicatif ni React Query | `src/context/AppContext.tsx`, `src/context/EntityStore.tsx` |
| HTTP | axios 1.20.0, instance unique `src/services/api.ts`, `baseURL = VITE_API_URL` | `src/services/api.ts:3-7` |
| Paiement | Stripe.js / React-Stripe-JS, PayPal par redirection fournisseur | `src/config/payment.ts`, `src/hooks/usePaiement.ts:65` |
| Excel | SheetJS `xlsx@0.18.5` (parsing navigateur) | `src/services/excelService.ts:1,162` |
| 3D | three.js chargé dynamiquement (`src/components/charts/ChartKit.tsx:323`) ; `@react-three/fiber` + `drei` déclarés mais **jamais importés** | `package.json:11-12`, grep = 0 occurrence dans `src/` `[VÉRIFIÉ]` |
| Hébergement/outillage | Figma Make (plugins custom dans `vite.config.ts`, scripts `.figma/make/*`), Node 22 + pnpm 10.34.3 via `.mise.toml` | `vite.config.ts:22-27`, `.mise.toml` |
| Backend | **Hors dépôt** : API REST (`/api/...`) + MinIO (stockage médias) supposés externes | `src/services/*.ts`, `src/utils/mediaHelpers.ts:5` |

### 2.3 Cartographie (Phase 1)

- `src/` : 154 fichiers TS/TSX/CSS, **47 715 lignes** (dont ~4 950 inatteignables, §4-C09). Top : `AdminCommerceTabs.tsx` 3 316 l., `ExcelImportModal.tsx` 3 155 l., `CatalogPage.tsx` 2 432 l., `MonEspacePage.tsx` 1 356 l., `MediaTab.tsx` 1 197 l. (mort), `EntityModal.tsx` 1 174 l.
- Entrée : `index.html` → `src/main.tsx:8` (`React.StrictMode`) → `src/App.tsx`. Routage maison par état `page` (`src/context/AppContext.tsx:318`), rendu conditionnel (`src/App.tsx:147-165`) ; seuls quelques paramètres vivent dans l'URL (`?tab=`, `?commande=`, filtres catalogue via `src/config/pages.ts`).
- Variables d'environnement : une seule côté app, `VITE_API_URL` (`src/services/api.ts:4`, `src/services/profileService.ts:70`), **sans `.env.example` ni défaut** ; côté outillage : `PORT`, `FIGMA_DEV_SERVER_HOST`, `FIGMA_PUBLIC_URL` (`vite.config.ts:14-15,35-42`).
- CI/CD : **aucune** (pas de `.github/`). Déploiement = `.figma/make/deploy` (`pnpm run build` + `figma make deploy --build-dir dist`).
- Historique Git : **1 seul commit visible** (`git rev-list --count HEAD` = 1, dépôt *grafted*/*shallow*, `.git/shallow` présent), auteur unique, 2026-12-29. L'analyse « fichiers les plus modifiés / contributeurs » demandée en Phase 1 est donc **impossible** `[À CONFIRMER]` — l'historique réel n'est pas dans ce clone.
- Documentation : pas de `README.md` ; `readme.txt` (29 l., notes internes de structure), `AGENTS.md` (41 l., boilerplate Figma Make), `CLAUDE.md` (1 l., `@AGENTS.md`).

### 2.4 Schéma d'architecture et de flux

```mermaid
flowchart LR
    subgraph Navigateur["Navigateur — SPA React 19 (ce dépôt)"]
        APP["App.tsx<br/>page state + modales auth"]
        CTX["AppContext.tsx (1022 l.)<br/>user · panier · commandes<br/>notifs · taxons · séries"]
        ES["EntityStore.tsx<br/>9 listes entières en mémoire"]
        SVC["services/*.ts (19 fichiers)<br/>api.ts (axios + JWT)"]
        BG["BackgroundContext<br/>diaporama de fond"]
        APP --> CTX --> SVC
        APP --> ES --> SVC
        APP --> BG --> SVC
    end
    LS[("localStorage<br/>token · user · sh_cart…")]
    CTX -.-> LS
    SVC -->|"VITE_API_URL (non documentée)"| API["API REST externe<br/>/api/auth · /api/media · /api/panier<br/>/api/commandes · /api/paiements"]
    API --> DB[("Base de données<br/>(hors dépôt)")]
    API --> MINIO[("MinIO<br/>médias + URLs signées")]
    SVC -->|"Stripe Elements / redirection PayPal"| STRIPE["Stripe / PayPal"]
    ES -->|"programmes, activités, EAV,<br/>bénéficiaires, localisations…"| PAGES["ActivitiesPage · MonEspacePage<br/>AdminPage · ResourcePanel"]
```

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant SPA as SPA (AppContext)
    participant API as API externe
    U->>SPA: login (EquipeAuthModal)
    SPA->>API: POST /api/auth/login
    API-->>SPA: token + rôle + permissions + accès
    SPA->>localStorage: token, user (permissions, périmètre)
    SPA->>API: GET /api/acteurs/:id/acces/effectif
    U->>SPA: ajout au panier
    SPA->>API: POST /api/panier/lignes (ou état local si anonyme)
    U->>SPA: payer (carte ou PayPal)
    SPA->>API: POST /api/commandes → POST /api/paiements/:id/initier
    alt Carte (Stripe)
        SPA->>API: POST verifier (polling borné 15 min)
    else Redirection fournisseur
        SPA->>SPA: window.location.assign(urlPaiement)
    end
    API-->>SPA: commande PAYEE → panier resynchronisé
```

---

## 3. Résultats des commandes exécutées

Environnement sandbox isolé (Node 22.22.3, npm 10.9.8 ; pnpm absent de l'environnement). Aucun appel à une API de production (pas de `VITE_API_URL` définie localement), aucun exécutable du dépôt lancé (le `.deb` et les scripts n'ont pas été exécutés).

| # | Commande | Résultat `[VÉRIFIÉ]` |
|---|---|---|
| 1 | `git log --oneline` / `git rev-list --count HEAD` | 1 commit `efb0ad3` grafted ; `.git` = 582 Mo (`git count-objects`) |
| 2 | `npm ci --ignore-scripts --no-audit --no-fund` | OK : 154 paquets en 6 s (scripts désactivés comme exigé) |
| 3 | `npx tsc --noEmit` | **Échec (exit 2)** : `TS1149` collision de casse `MiseEnVenteTab.tsx` / `Miseenventetab.tsx` — bloque tout le programme |
| 4 | `tsc` sur copie `/tmp` sans le fichier-fragment (source intacte) | **56 erreurs supplémentaires** (détail §4-C02) |
| 5 | `npm run build` (= `vite build`, `package.json:8`) | **OK en 1,07 s**, malgré le typecheck rouge. JS principal 1 282,47 kB (gzip 368,52 kB), chunk three 736,58 kB (gzip 186,86 kB), CSS 58,74 kB. Warnings : `__dirname` et import JSON sans attribut dans `vite.config.ts:6,31` ; « chunks > 500 kB » |
| 6 | `npx oxfmt --check` | **58 fichiers non formatés** sur 154 |
| 7 | `npm audit --json` | **6 vulnérabilités : 2 critiques, 4 élevées** (0 modérée/basse au compteur npm) — détail §4-C03 |
| 8 | `npm run dev -- --port 5199` (smoke test, timeout) | Serveur prêt en 301 ms ; mêmes warnings Vite que le build |
| 9 | Tests / lint / couverture | **Impossible à exécuter : ils n'existent pas** (0 fichier `*.test.*`/`*.spec.*`, aucun script `test`/`lint`/`typecheck` dans `package.json:7-12`, aucune config ESLint/Vitest/Jest) |
| 10 | Graphe d'imports Python depuis `src/main.tsx` | 127 fichiers TS/TSX atteignables sur 153 ; **25 fichiers inatteignables (~4 950 l.)**, vérifiés par grep pour les principaux (§4-C09) |
| 11 | `grep` sécurité (patifs secrets, `dangerouslySetInnerHTML`, `AbortController`, `React.lazy`) | 0 `dangerouslySetInnerHTML`, 0 `AbortController`, 0 `lazy/Suspense/ErrorBoundary`, 0 `React.memo` composant ; `innerHTML` uniquement en vidage (`ChartKit.tsx:334,445`) |
| 12 | Scan secrets (mots-clés, valeurs masquées) | Emplacements §4-C01 uniquement ; aucune valeur reproduite dans ce rapport |

Non exécuté et pourquoi : E2E/Lighthouse (pas de navigateur ni de backend joignable dans le sandbox) ; `pnpm install` (pnpm absent ; analyse du lockfile par inspection, §4-C06) ; tests backend (backend absent du dépôt).

---

## 4. Constats (par sévérité décroissante)

### Critiques

#### C-01 — Données sensibles et volumineuses traquées dans Git `[VÉRIFIÉ existence · À CONFIRMER exploitabilité]`

**Preuve.** `data/` = 505 Mo trackés sur 589 Mo de dépôt (194 fichiers) : photos `data/pict/agri|niebe|ose/` (jusqu'à 6,7 Mo/pièce), état interne MinIO `data/media/.minio.sys/config/config.json/xl.meta` (contient les marqueurs `credential`/`password`/`root`/`MINIO` d'après scan binaire — valeurs non inspectées) et `data/minio.license:1` (jeton au format JWT, 500 octets — valeur non reproduite), binaire `aistor_20260919170525.0.0_amd64.deb` de 81 Mo à la racine, et `import-Anjabotretreke.sh:36-62` qui contient en clair une liste de noms + numéros d'identification personnelle (CIN) de bénéficiaires, avec un `BASE_URL="http://localhost:8080"` (`import-Anjabotretreke.sh:6`). `.gitattributes` annonce Git LFS (146 l.) mais les fichiers sont de vrais binaires (en-tête PNG vérifié sur `data/pict/logo.png`), donc LFS n'a jamais été appliqué. Le pack Git pèse 581,79 MiB (`git count-objects -vH`).

**Impact concret.** Fuite de données personnelles (les CIN sont des identifiants nationaux) déjà publiée sur GitHub ; credentials internes MinIO à considérer compromis jusqu'à preuve contraire ; clone de 589 Mo et historique impossible à purger sans réécriture ; risque de dépassement des limites GitHub (fichier > 50 Mio signalé).

**Correction proposée.**

```gitignore
# racine — à ajouter
data/
*.deb
.env*
```

Puis : (1) rotation des credentials MinIO et révocation de la licence concernée ; (2) purge de l'historique (`git filter-repo`) incluant les CIN du script (remplacés par un CSV hors dépôt, chiffré) ; (3) photos vers stockage objet/LFS réel, dépôt ramené au seul code ; (4) information des personnes concernées selon obligations applicables.

**Effort : L** (rotation + réécriture d'historique + coordination GitHub).

#### C-02 — Typecheck intégralement cassé et absent du pipeline `[VÉRIFIÉ]`

**Preuve.** `npx tsc --noEmit` → `error TS1149: File name '…/Miseenventetab.tsx' differs from already included file name '…/MiseEnVenteTab.tsx' only in casing`. Le fichier `src/components/MiseEnVenteTab.tsx:1` est un fragment JSX orphelin commençant par `;<div …>` sans import ni export. Sur copie temporaire sans ce fichier : **56 erreurs**, dont `src/components/StripeCardForm.tsx:10` (imports nommés depuis `../index.css`, module sans exports TS), `src/components/Purchasestab.tsx:7` (`Cannot find module '../hooks/useStorefront'` — le fichier réel est `src/hooks/Usestorefront.ts`), `src/components/AdminCommerceTabs.tsx:66` (`Import declaration conflicts with local declaration of 'useMediaImage'`), `src/components/AdminCommerceTabs.tsx:2458` (`tarifApi.retablirTarif` absent du service importé, alors qu'il existe dans `src/services/mediaAdminService.ts:78`), `src/pages/PhotoDetailPage.tsx:288` (`setPage("photographer")` hors union `Page`). Le script build est `"build": "vite build"` (`package.json:8`) : esbuild transpile sans vérifier les types, donc le build reste vert.

**Impact concret.** `strict: true` (`tsconfig.json:19`) est décoratif : toute erreur de type, d'import ou de casse (critique sur Linux/CI alors que le poste de dev semble Windows/macOS) passe en production.

**Correction proposée.**

```json
// package.json
"scripts": {
  "build": "tsc --noEmit && vite build",
  "typecheck": "tsc --noEmit"
}
```

Supprimer le fragment `MiseEnVenteTab.tsx` (ou le renommer proprement, §C-09), corriger les 56 erreurs par vagues (les codes `IconName` « layers/chevD » invalides et les collisions `useMediaImage` sont mécaniques).

**Effort : M** (S pour brancher et débloquer la casse, M pour solder les 56 erreurs).

### Élevés

#### C-03 — Dépendances vulnérables au 2026-12-29 `[VÉRIFIÉ à date d'audit]`

**Preuve.** `npm audit --json` après `npm ci` : **2 critiques, 4 élevées**. Détail : `vite@8.2.2` critique (GHSA-p4f5-76q4-ffq7, RCE du serveur de dev exposé réseau) + 6 advisories haute/modérée ; `axios@1.20.0` directe haute (GHSA-6746-99mh-37fc, prototype pollution via unsubscribe) ; `xlsx@0.18.5` haute sans correctif publié (GHSA-4r6h-8v6p-xvw6 prototype pollution, GHSA-5pgg-2g8v-p4x9 ReDoS) alors qu'elle parse des fichiers utilisateur (`src/services/excelService.ts:162`) ; transitives `cross-spawn` critique, `follow-redirects` et `source-map-js` hautes. `fixAvailable: true` pour toutes sauf `xlsx`.

**Impact concret.** Le serveur dev Vite (`vite.config.ts:35` force `0.0.0.0`) est la surface la plus critique en poste de développement ; `xlsx` est exposée à tout import Excel alimenté par un tiers.

**Correction.** `npm update vite axios` (ou pnpm équivalent) + audit en CI ; pour `xlsx`, migrer vers une distribution corrigée/maintenue de SheetJS (tarball officiel) ou parser Excel côté serveur, en attendant limiter taille/nombre de lignes lues.

**Effort : S** (montées de versions) à **M** (remplacement `xlsx`).

#### C-04 — Session et autorisations côté client fragiles `[VÉRIFIÉ stockage · À CONFIRMER enforcement serveur]`

**Preuve.** Le JWT est lu/écrit en `localStorage` (`src/services/api.ts:10-11`, `src/services/authService.ts:122-123`) junto aux permissions et au périmètre d'accès (`user`/`sh_user` synchronisés dans `src/context/AppContext.tsx:466-470`). Au démarrage, l'utilisateur est relu depuis le stockage sans appel de revalidation : `authService.me()` (`src/services/authService.ts:145`) et `restore()` (ligne 155) n'ont **aucun appelant** (grep = seules définitions). Les gardes d'UI acceptent le rôle générique de repli : `resolveRole` retourne `"actor"` (`src/services/authService.ts:92`) pour tout profil non reconnu, et ce rôle passe les gardes `AdminPage` (`src/pages/AdminPage.tsx:190-204` : `["admin","admin_sys","admin-sys","actor"]`) et `ActivitiesPage` (`src/pages/ActivitiesPage.tsx:634-635`). `AdminPage.tsx:210` définit `can = (...perms) => !user?.permissions || …` : un `user` restauré sans champ `permissions` voit les onglets « fail-open » côté UI. L'événement `auth:logout` émis sur 401 (`src/services/api.ts:22`) n'a **aucun listener** (grep négatif) ; le logout est implémenté deux fois différemment (`authService.ts:151-153` partiel vs `Navbar.tsx:293-299` exhaustif).

**Impact concret.** Tout XSS ou extension de navigateur lit le JWT ; un utilisateur qui édite son `localStorage` s'affiche l'UI admin complète. L'impact réel dépend entièrement du backend (absent du dépôt) : si chaque endpoint revérifie rôle/périmètre, le risque se limite à l'exposition du token ; sinon, élévation de privilèges directe.

**Correction proposée.** Access token en cookie `HttpOnly; Secure; SameSite` (ou à défaut rotation courte + refresh token séparé), revalidation `/api/auth/me` au démarrage, suppression des rôles devinés côté client (le serveur est source de vérité), un seul `logout()` centralisé qui purge toutes les clés `sh_*`, et brancher enfin le listener `auth:logout`. En attendant, ne jamais considérer les gardes UI comme une barrière.

**Effort : L** (dépend du backend) ; **S** pour centraliser logout + revalidation.

#### C-05 — Aucun test, aucun lint effectif, aucune CI `[VÉRIFIÉ]`

**Preuve.** 0 fichier de test sous `src/` ; `package.json:7-12` ne déclare que `dev/build/preview/format` ; aucune config ESLint/Prettier/Vitest/Jest/Playwright ; pas de `.github/`. Les 31 commentaires `// eslint-disable-next-line react-hooks/exhaustive-deps` (ex. `src/hooks/useFetch.ts:19`, `src/pages/CatalogPage.tsx:1249,1388,1700`) sont donc inertes. `npx oxfmt --check` : 58 fichiers non formatés.

**Impact.** Chaque refactoring des god files (§C-08) se fait sans filet ; les erreurs de hooks (dépendances d'effets) ne sont jamais signalées.

**Correction.** Ajouter ESLint (`react-hooks` inclus) + un script `lint`, Vitest sur les utilitaires purs (`relations.ts`, `cleaning.ts`, `deviseService.ts`) et les services, puis une CI unique : install figé → `typecheck` → `lint` → `test` → `build` → `npm audit`.

**Effort : M**.

#### C-06 — Deux lockfiles divergents, installation non reproductible `[VÉRIFIÉ]`

**Preuve.** `package-lock.json` (2 910 l., installe vite 8.2.2 / axios 1.20.0) coexiste avec `pnpm-lock.yaml` (907 l.) dont les *importers* ne déclarent que react/react-dom + devDeps : **axios, three, xlsx, stripe, drei, fiber y sont absents** (grep = 0 occurrence chacun). Or l'outillage Figma installe via `pnpm install --prefer-offline --no-frozen-lockfile` (`.figma/make/install`) — donc non figé et potentiellement différent du poste npm. `.mise.toml` épingle pourtant pnpm 10.34.3.

**Impact.** Deux développeurs (ou le dev et la CI future) n'installent pas le même arbre ; l'audit C-03 dépend du gestionnaire choisi.

**Correction.** Choisir un seul gestionnaire (celui qu'il déploiera), supprimer l'autre lockfile, passer l'installation en `--frozen-lockfile` et épingler les versions majeures sensibles.

**Effort : S**.

### Moyens

#### C-07 — Bundle monolithique, zéro code-splitting applicatif `[VÉRIFIÉ]`

**Preuve.** Build : `index-*.js` 1 282,47 kB (368,52 kB gzip), `three.module-*.js` 736,58 kB (186,86 kB gzip), CSS 58,74 kB. Grep : 0 `React.lazy`, 0 `Suspense`, 0 `React.memo` de composant. Toutes les pages sont importées statiquement (`src/App.tsx:3-16`), y compris l'admin et les imports Excel, pour un visiteur arrivant sur la landing. `@react-three/fiber` et `@react-three/drei` sont déclarés (`package.json:11-12`) mais jamais importés ; three.js n'est consommé que par `ChartKit.tsx:323` (`await import("three")`) — seul vrai split, déjà en place.

**Impact.** Le visiteur anonyme télécharge l'admin, Stripe et SheetJS avant de voir la landing ; temps d'interactivité pénalisé, surtout sur connexion mobile malgache réelle du public cible `[PROBABLE]`.

**Correction.**

```tsx
// src/App.tsx
const AdminPage = lazy(() => import("./pages/AdminPage"))
const UploadPage = lazy(() => import("./pages/UploadPage"))
// … + <Suspense fallback={…}> autour du rendu conditionnel
```

Retirer `drei`/`fiber` des dépendances tant qu'aucune scène ne les utilise.

**Effort : M**.

#### C-08 — God files et store monolithique non mémoïsé `[VÉRIFIÉ]`

**Preuve.** `src/context/AppContext.tsx` (1 022 l.) concentre page, panier, commandes, notifications, taxons, séries, classifications, magazine et périmètres ; son objet de retour (`src/context/AppContext.tsx:917`) est un littéral neuf à chaque rendu, passé tel quel à `AppContext.Provider` (`src/App.tsx:124`) : tout consommateur `useApp()` re-rend à chaque changement d'état du store, y compris un tick de polling notifications (`AppContext.tsx:874`, 60 s). `AdminCommerceTabs.tsx` : 3 316 l., 69 `useState`, 14 `useEffect`. `CatalogPage.tsx` : 2 432 l., 35 `useState`, 20 `useEffect`. `ExcelImportModal.tsx` : 3 155 l.

**Impact.** Re-rendus en cascade difficiles à optimiser pontuellement ; revues de code quasi impossibles sur ces fichiers ; risque de régression croisé catalogue/admin/panier.

**Correction.** Découper `AppContext` en contextes par domaine (session, panier/commandes, catalogue) avec `useMemo` sur la valeur ; extraire de `CatalogPage`/`AdminCommerceTabs` les hooks déjà amorcés (`usePaiement`, `useEavTable`) en ciblant d'abord les sous-blocs les plus volumineux (éditeurs de tarifs, import Excel).

**Effort : L** (par tranches : S/M pour mémoïser la valeur du contexte).

#### C-09 — ~4 950 lignes de code mort et doublons à collision de casse `[VÉRIFIÉ graphe · PROBABLE intention]`

**Preuve.** Graphe d'imports depuis `src/main.tsx` : 25 fichiers TS/TSX jamais atteints (~4 950 l.), dont `MediaTab.tsx` (1 197 l.), `Miseenventetab.tsx` (797 l.), `ExcelImportModal` n'y est pas mais `importExcel.ts` (369 l.), `useMonEspaceData.ts` (314 l.), `clientNavBar.tsx` (292 l.), `Config.tsx` (250 l.), `Purchasestab.tsx` (210 l.), `useFetch.ts`, `activityService.ts`, `mediaRelationService.ts`, `panierApi.ts` (simple ré-export de compat), `types/index.ts`, `utils/roles.ts`. Doublons vérifiés par hash/diff : `mediatheque/Config.tsx` ≡ `mediatheque/config.ts` (md5 identique `033cba1…`, seuls les imports `./config` sont utilisés) ; deux `StripeCardForm.tsx` (118 l. chacun, seul l'import change — celui de `src/components/StripeCardForm.tsx:10` importe depuis `../index.css` et est cassé) ; `MiseEnVenteTab.tsx` (fragment, §C-02) vs `Miseenventetab.tsx` (797 l.) — casse différente, fichiers différents.

**Impact.** Le typecheck échoue sur du code jamais exécuté ; deux « vérités » coexistent pour les mêmes écrans ; un correctif appliqué à la mauvaise copie n'a aucun effet.

**Correction.** Inventaire validé avec l'équipe, suppression des inatteignables (ou branche `wip/` si un retour est prévu), renommage `Usestorefront.ts` → `useStorefront.ts` aligné sur son import `Purchasestab.tsx:7` si le fichier est conservé.

**Effort : M** (validation métier incluse).

#### C-10 — Chargement de données sans annulation ni cache, volumétrie côté client `[VÉRIFIÉ absence · PROBABLE impact]`

**Preuve.** Aucun `AbortController` dans `src/` (grep = 0) : les requêtes ne sont jamais annulées, seulement ignorées via des flags `cancelled` (bonne pratique présente dans beaucoup d'effets, ex. `CatalogPage.tsx:1298`). `EntityStore` charge les 9 entités en entier en parallèle (`src/context/EntityStore.tsx:72-88`, aucun paramètre de pagination dans `referenceService.ts:88`). Le catalogue boucle séquentiellement jusqu'à 10 pages × 100 médias (`CatalogPage.tsx:1304-1309`, constantes lignes 31-32) puis filtre en mémoire. Résolution d'URLs signées en N+1 : `BackgroundContext.tsx:80` lance jusqu'à 60 résolutions parallèles (×2 variantes) ; `AdminPage.tsx:109-148` réimplémente la même logique de fond au lieu de réutiliser le contexte. Le polling notifications (60 s, `AppContext.tsx:874-881`) ne vérifie pas `document.hidden`, contrairement au diaporama (`BackgroundContext.tsx:137-140`).

**Impact.** Bande passante et charge backend proportionnelles au catalogue plutôt qu'à l'écran ; réponses tardives ignorées mais toujours facturées réseau/serveur.

**Correction.** Propager un `AbortSignal` dans `api.ts` et les services ; paginer/filtrer les listes `EntityStore` côté serveur (ou charger à la demande par écran) ; batcher les URLs signées (endpoint multiple) ; pause du polling quand `document.hidden`.

**Effort : M**.

#### C-11 — Routage maison hors URL `[VÉRIFIÉ]`

**Preuve.** La « page » est un `useState<Page>("home")` (`AppContext.tsx:318`) rendu par conditionnels (`App.tsx:147-165`) : aucun path, donc refresh = retour landing, boutons navigateur inopérants pour la navigation principale, liens partageables inexistants hors filtres catalogue/onglet admin. La branche `"favorites"` de l'union `Page` (`App.tsx:23`) n'a aucun rendu (grep `page === "favorites"` = 0). `PhotoDetailPage.tsx:288` appelle `setPage("photographer")`, valeur hors union (erreur TS confirmée §C-02) — action « voir l'auteur » donc sans destination.

**Impact.** SEO nul (cohérent avec `robots.noindex` du site Figma), support (« je t'envoie le lien ») impossible, analytics par page aveugle.

**Correction.** Adopter un routeur léger (ou une machine à états synchronisée sur `history` via l'existant `src/utils/nav.ts`) : paths `/catalogue`, `/media/:id`, `/admin?tab=`, `/espace`, avec restauration au refresh.

**Effort : M**.

#### C-12 — Typage permissif malgré `strict` `[VÉRIFIÉ]`

**Preuve.** Le type central du domaine est `Row = Record<string, any>` (`src/services/referenceService.ts:3`, dupliqué `src/services/commerceService.ts:5`) ; **104 occurrences** de `any` explicites (`: any`, `as any`, `any[]`) dans `src/`. 39 `key={i|idx|index}` sur des listes dynamiques (ex. lignes Excel `ExcelImportModal.tsx:2680`), 31 `eslint-disable` inertes (§C-05), 0 `@ts-ignore` (point positif). Le type `Page` est importé en type-only depuis `App.tsx` par `Footer.tsx:2`, `Navbar.tsx:4`, `AppContext.tsx:1` — cycle de type seulement (`[PROBABLE]` sans risque runtime, mais couplage inutile).

**Impact.** Les contrats API ne sont pas vérifiés : un renommage backend casse silencieusement les écrans (les 56 erreurs §C-02 en sont l'illustration).

**Correction.** Définir les DTO par ressource dans `src/types/` (en réutilisant les signatures déjà présentes dans les services), interdire `any` en lint sur le nouveau code, déplacer `Page` dans `src/types/navigation.ts` pour casser le cycle.

**Effort : L** global ; **S** par domaine au fil des touches.

#### C-13 — Erreurs réseau silencieuses pour l'utilisateur `[VÉRIFIÉ]`

**Preuve.** 254 `catch` dans `src/`. Plusieurs n'informent que la console : taxons/séries/notifications/commandes (`AppContext.tsx:606,652,684,721` en `console.warn`), rechargement acteurs/rôles (`AdminPage.tsx:179` en `console.error` sans bannière). L'utilisateur voit alors une liste vide indistinguable d'un « aucun élément ». Contrepoint : `Toast`, `ErrorBanner` et `EmptyState` existent (`src/components/Toast.tsx`, `src/components/adminUi.tsx`) et sont utilisés ailleurs — le problème est l'incohérence, pas l'absence d'outils.

**Impact.** Support (« ça ne charge pas ») sans diagnostic ; perte de commandes potentielles si une erreur panier est avalée au mauvais endroit.

**Correction.** Centraliser : tout échec de chargement initial → `ErrorBanner` + bouton Réessayer ; tout échec de mutation → `toast`; réserver `console.warn` au non-bloquant déjà dégradé proprement.

**Effort : S**.

#### C-14 — Dépendances tierces externes et dette a11y/i18n `[VÉRIFIÉ]`

**Preuve.** Polices Google Fonts en `@import` bloquant (`src/index.css:1`) ; avatars générés chez `ui-avatars.com` avec le nom en clair dans l'URL (`src/services/authService.ts:105`) ; repli images Unsplash (`src/utils/mediaHelpers.ts:49`) et photo Unsplash codée en dur (`src/pages/MagazinePage.tsx:73`) ; les URLs MinIO renvoyées en `127.0.0.1` sont réécrites vers l'hôte de la page (`src/utils/mediaHelpers.ts:8-19`) — `[À CONFIRMER]` vis-à-vis de la signature des URLs présignées. Côté a11y : `<html>` sans `lang` (`index.html:2`), liens d'évitement désactivés (`.figma/make/site.json` : `addBypassLinks: false`), 19 `window.confirm` natifs. Aucun framework i18n : toutes les chaînes UI sont en français codé en dur (`Intl` n'est utilisé que pour dates/monnaies, `src/services/deviseService.ts:138,177`). Points forts à ne pas confondre : 28/28 `<img>` portent un `alt` (comptage multi-lignes), 155 occurrences `aria-*`, `prefers-reduced-motion` géré en partie (`src/index.css:69-74`, `BackgroundContext.tsx:124`).

**Impact.** Vie privée (nom envoyé à un tiers à chaque avatar), mise en page dépendante de services externes, lecteurs d'écran mal informés de la langue, confirmations destructives non stylées/non testables.

**Correction.** Héberger les polices (ou subset) localement, générer les avatars côté serveur, retirer les replis Unsplash des chemins de production, `lang="fr"` sur `<html>`, remplacer les `window.confirm` par la modale maison.

**Effort : M**.

#### C-15 — Exploitation et documentation insuffisantes `[VÉRIFIÉ]`

**Preuve.** Pas de `README.md` ni de `.env.example` alors que `VITE_API_URL` conditionne tout le runtime (`src/services/api.ts:4`) : sans elle, axios émet des URLs relatives et l'app échoue silencieusement. Déploiement uniquement via Figma Make (`.figma/make/deploy`) ; `vite.config.ts` fait 12 280 octets, dont l'essentiel de plugins Figma (configuration de site, rejeu d'erreurs, kit stories) avec warnings de dépréciation au build (§3-5) et sourcemaps inline en mode développement (`vite.config.ts:17-20`). `AGENTS.md` décrit un environnement Figma générique plutôt que ce produit.

**Impact.** Reprise par un tiers = rétro-ingénierie ; risque de verrouillage fournisseur pour le déploiement ; impossible de reproduire un build « propre » hors Figma sans élaguer la config.

**Correction.** `README.md` (prérequis, `VITE_API_URL`, commandes, architecture en 1 page), `.env.example`, extraire la config Figma derrière une condition d'environnement ou un fichier séparé, documenter l'hébergeur cible du `dist/`.

**Effort : M** (S pour README + `.env.example`).

---

## 5. Points forts à conserver

1. **Build production vert** et rapide (1,07 s) malgré la dette : Vite + Tailwind v4 bien exploités.
2. **Couche services par domaine** (`src/services/*`, 19 fichiers) avec instance axios unique et intercepteur 401 central (`src/services/api.ts:8-25`).
3. **Annulation logique des effets** par flag `cancelled` généralisée (catalogue, fonds, médias) — en attendant de vrais `AbortSignal` (§C-10).
4. **Pagination catalogue** : pages serveur de 100 bornées à 10, rendu progressif par tranches de 24 (`CatalogPage.tsx:30-32,2358`), `loading="lazy"` sur les images.
5. **Accessibilité de base soignée** : `alt` sur 28/28 images, `aria-*` présents, `prefers-reduced-motion` respecté sur les animations de fond.
6. **Paiement** : clé d'idempotence par commande/provision (`crypto.randomUUID()`, `usePaiement.ts`), polling borné (15 min max), Stripe Elements côté client (les données de carte ne transitent pas par le serveur applicatif affiché), aucun `dangerouslySetInnerHTML` dans tout le code.
7. **three.js déjà en chunk séparé** via `import()` dynamique (`ChartKit.tsx:323`) : le pattern de split existe, il suffit de l'étendre (§C-07).
8. **Outillage présent** : `strict: true`, oxfmt configuré, `.gitignore` couvrant `.env*`/`dist`/`node_modules`, `.mise.toml` épinglant Node/pnpm.
9. **Composants transverses réutilisables** : `Toast`, `ErrorBanner`, `EmptyState`, `adminUi` — base saine pour §C-13.

---

## 6. Plan d'action

### Gains rapides (semaine 1, effort S)

- Purger le dépôt : suspendre toute nouvelle diffusion, `.gitignore` §C-01, planifier rotation MinIO + réécriture d'historique ; sortir les CIN du script d'import (fichier externe chiffré).
- Monter `vite`/`axios` (C-03) et choisir **un seul lockfile** en `--frozen-lockfile` (C-06).
- Brancher `"typecheck": "tsc --noEmit"` + supprimer `MiseEnVenteTab.tsx`, corriger l'import `useStorefront` et brancher le typecheck au build (C-02, première vague).
- `README.md` + `.env.example` + `lang="fr"` (C-14/C-15) ; mémoïser la valeur `AppContext` (C-08, tranche S).
- Brancher un listener `auth:logout` et unifier le logout (C-04, tranche S) ; bannières d'erreur sur les chargements initiaux (C-13).

### Court terme (2-4 semaines, M)

- CI : install figé → typecheck → lint (avec `react-hooks`) → tests unitaires des utilitaires → build → audit (C-05) ; solder les 56 erreurs restantes (C-02).
- Code-splitting par page + suppression `drei`/`fiber` inutilisés (C-07) ; `AbortSignal` propagé dans `api.ts`/services et pause du polling si onglet caché (C-10).
- Inventaire et suppression du code mort validé métier (C-09) ; routage URL réel (C-11).
- Revalidation de session par `/api/auth/me` au démarrage (C-04) ; remplacer les `window.confirm` destructifs par des modales (C-14).

### Moyen terme (1-3 mois, L)

- Purge complète de l'historique Git + migration photos vers stockage objet (C-01) ; session en cookie `HttpOnly` côté backend (C-04).
- Découpage `AppContext` par domaine et des god files (`AdminCommerceTabs`, `ExcelImportModal`, `CatalogPage`) en hooks/composants testés (C-08) ; DTO typés par ressource remplaçant `Row` (C-12).
- Pagination/filtrage serveur pour `EntityStore` et le catalogue ; endpoints batchés d'URLs signées (C-10).
- Remplacement de `xlsx` par une voie maintenue (C-03) ; hébergement local des polices et avatars (C-14) ; sortie de la config Figma du chemin de build critique (C-15).

---

## 7. Zones non analysées et questions pour l'équipe

**Non analysé (impossible depuis ce dépôt, `[À CONFIRMER]` partout) :** le backend (autorisations réelles, validation, CORS, rate-limit de l'OTP, webhooks de paiement, règles de tarification) ; la configuration MinIO de production et la validité des URLs signées réécrites (`mediaHelpers.ts`) ; les performances réelles (volumes de bénéficiaires/médias, réseau des utilisateurs) ; le comportement navigateur (aucun E2E/lighthouse n'a pu tourner sans backend) ; l'historique Git réel (clone *grafted* à 1 commit) ; le contenu des photos et documents `data/` (métadonnées de taille uniquement, aucune image ouverte) ; l'exploitabilité fine des fichiers MinIO internes (scan par mots-clés seulement, aucun secret lu ni reproduit).

**Contre-vérification (Phase 4) — faux positifs écartés après relecture :** `innerHTML` dans `ChartKit.tsx:334,445` ne fait que vider le conteneur (aucune injection de données) ; les `<img>` sans `alt` apparents en grep ligne-à-ligne ont tous un `alt` en ligne suivante (28/28) ; le chunk three.js (737 kB) est séparé du bundle principal et chargé à la demande ; les cycles d'imports `App ↔ Footer/Navbar/AppContext` sont en `import type` uniquement (§C-12), sans risque runtime avéré ; les `console.log` verbeux sont dans `useMonEspaceData.ts`, fichier mort (§C-09) — nuisance de dépôt, pas de production.

**Questions pour l'équipe (par ordre de blocage) :**

1. Le backend est-il versionné ailleurs ? Peut-on auditer ses contrôles d'autorisation (§C-04) et la signature des URLs MinIO (§C-14) ?
2. Les credentials MinIO et la licence présents dans `data/` sont-ils encore valides ? Qui peut les révoquer/renouveler ?
3. Les données personnelles du script d'import (`import-Anjabotretreke.sh`) ont-elles fait l'objet d'une information des bénéficiaires ? Quelle est la durée de conservation prévue ?
4. Quel est le gestionnaire de paquets canonique (npm ou pnpm) et l'hébergeur de production du `dist/` (§C-06/C-15) ?
5. Figma Make reste-t-il la cible de déploiement, ou faut-il préparer une sortie (§C-15) ?
6. Les écrans inatteignables (§C-09 : `MediaTab`, `Miseenventetab`, `Purchasestab`…) sont-ils abandonnés ou en attente de branchement ?
7. `drei`/`fiber` et les graphiques 3D ont-ils un usage prévu, ou peuvent-ils être retirés (§C-07) ?
8. Quels volumes réels (bénéficiaires, médias, commandes) dimensionnent les conversations de pagination (§C-10) ?
9. Stripe seul, ou PayPal/Wise aussi en production ? Les textes de `src/config/payment.ts` reflètent-ils les comptes réels ?
10. Y a-t-il une exigence d'accessibilité (RGAA ou équivalent) et des langues UI attendues au-delà du français (§C-14) ?

---

*Fin de l'audit. Aucun fichier source n'a été modifié pendant cette mission ; `AUDIT.md` est le seul ajout, non commité, conformément à la règle de lecture seule.*
