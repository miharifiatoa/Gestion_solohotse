# LOT7.md — God files : `GpsMap`/`MediaCard` (catalogue), `CommandesTab` (admin), cluster `SrcPicker` (import Excel)

> **Base :** `15acfb4` (tip du lot 5 ; le lot 6 — `2d8daa0`…`f4b7133` — est dans la même branche et la même PR).
> **Branche de travail :** `arena/e17a12d6-gestion-solohotse` (imposée par la plateforme). Commits **locaux uniquement — aucun push à ce stade**.
> **Règles :** aucun secret/donnée personnelle ; aucun `any`/`@ts-ignore` ajouté ; `strict` inchangé ; **concept général conservé** — déplacements purs sous tests, un commit par tranche (+ correctifs d'imports orphelins prouvés par le lint).

Ce lot enchaîne sur le découpage des trois god files restants, un bloc autonome par fichier, avec la méthode éprouvée depuis le lot 4 (déplacement verbatim, ré-export ou nouvel import dans le parent, imports orphelins retirés après preuve, test de rendu par bloc extrait).

## 1. `GpsMap` hors de `CatalogPage` (`35d73c9`)

Le composant carte (iframe OpenStreetMap, aucune dépendance) part dans `src/components/catalog/GpsMap.tsx` (export nommé). Test de rendu : URL d'intégration avec marqueur et lien d'agrandissement.

## 2. `MediaCard` hors de `CatalogPage` (`1e4fb7f`, correctif `acedc22`)

- `MediaCard` (381 lignes dans le fichier d'origine, modes grille et liste) part dans `src/components/catalog/MediaCard.tsx` ; les icônes SVG `Heart`/`CartIcon` partent dans `catalog/icons.tsx` (`Heart` reste utilisé par `QuickView`, `CartIcon` n'était utilisé que par la carte).
- Les constantes de style `FOCUS`/`BTN_PRIMARY`/`BTN_OUTLINE` déménagent dans `utils/catalogMedia.ts` : elles ne dépendaient que de `FOCUS`, et la page comme la carte les partagent. Les types d'événements React `MouseEvent`/`SyntheticEvent` de la page, devenus inutilisés, sont retirés (lint revenu à la baseline).
- **Incident de frontière pris par le typecheck** : la première coupe a emporté l'interface `QuickProps` (située entre `MediaCard` et `QuickView`) dans le nouveau fichier — détectée par TS2304 + `any` implicites en cascade, restaurée dans la page avant validation (`QuickProps` est l'interface de `QuickView`, resté en place).
- Tests de rendu : mode grille (titre, clic d'aperçu → `onQuick`), mode liste, média déjà acheté.
- `CatalogPage` : 2 347 → **1 918 lignes**.

## 3. `CommandesTab` hors d'`AdminCommerceTabs` (`048e8e7`, correctif `d53e721`)

Même patron que `SeriesTab`/`TaxonsTab`/`AuditTab` : déplacement pur (211 lignes) vers `admin/CommandesTab.tsx`, ré-exporté depuis `AdminCommerceTabs` (`AdminPage` inchangée). Imports orphelins retirés du parent après preuve : `useAcces` (consommateur unique dans le fichier), puis `StatutBadge` et `fmtMoney` (consommateur unique chacun). Smoke tests avec contexte/toast/`useAcces` simulés : chargement, liste vide, affichage d'une commande. `AdminCommerceTabs` : 2 139 → **1 927 lignes** (après lot 6).

## 4. Cluster `SrcPicker`/`ColSelect`/`Preview` hors de la modale Excel (`423739f`)

- Les trois composants partent dans `src/components/excelImport/SrcPicker.tsx`, avec les tables `SEPS`/`MODES` qu'ils seuls utilisaient ; le style partagé `field` déménage dans `excelImport/styles.ts`. La modale importe `ColSelect`/`SrcPicker` en retour (7 usages externes de `ColSelect` dans la modale, inchangés).
- Six imports de la modale devenus orphelins du seul fait du déplacement sont retirés (`ReactNode`, `SHEET_COL`, `SHEET_CONST`, `sampleOf`, `shorten`, `Mode` — désormais consommés par le cluster) ; les warnings préexistants du fichier (constantes mortes `NEEDS_PARENT`/`TARGETS`…, `SearchInput`/`inputStyle` inutilisés) sont inchangés et hors périmètre.
- Tests de rendu : `Preview` (extraction nominale, cas vide `∅` hors plage — déterminés par la sémantique réelle d'`extract`), `ColSelect` (options colonnes + constantes de feuilles), `SrcPicker` (séparateur + aperçu avec échantillon).
- `ExcelImportModal` : 2 974 → **2 801 lignes**.

## 5. Résultats avant / après (lots 6 + 7, depuis `15acfb4`)

| | Avant | Après |
|---|---|---|
| `npm run typecheck` | exit 0 | **exit 0** après chaque commit |
| `npm run lint` | 0 erreur, 190 warnings | **0 erreur, 190 warnings** (inchangé : 81 any, 71 unused, 15 exhaustive-deps, 23 react-refresh) |
| `npm run test:run` | 138 tests | **171 tests** (29 fichiers, +33) |
| `npm run build` | OK, JS initial 336,86 kB | OK, JS initial **338,07 kB** |
| `npm audit` | 0 vulnérabilité | **0 vulnérabilité** |
| God files | CatalogPage 2 347 · AdminCommerceTabs 2 269 · ExcelImportModal 2 974 l. | **1 918 · 1 927 · 2 801 l.** |
| `AppContext.tsx` | 983 l. | **636 l.** (lot 6) |

## 6. Points non résolus

1. **God files restants** : `ExcelImportModal` (2 801 l. — `ColumnTreatment`, `OptionCard`, `BenefSection`, `ValuesSection`, `SheetCard`, `CardGrid`, `GoalScreen`, `PlanSummary` internes, ainsi que le composant principal qui les orchestre), `AdminCommerceTabs` (1 927 l. — `TarifsTab`, `NotificationsTab`, `MediaTarifInsights`, `MediaBgCard`/`MediaThumb`, `MediathequeTab` ~1 000 l. et `FixerPrixModal`), `CatalogPage` (1 918 l. — `QuickView`, `SeriesView`, et le composant page lui-même ~850 l.). Chaque bloc restant est extractible par la même méthode, un commit par bloc.
2. **Rotations et purge réelles** : inchangées, au propriétaire (`ROTATION.md`, journal de bord `PURGE.md` §5bis — répétition n°2 validée sur la pointe post-lot 5 ; à rejouer sur la pointe incluant ces lots).
3. **Dette transversale** : 81 `any` / `Row` (C-12), 15 warnings `exhaustive-deps` au cas par cas, constantes mortes signalées (`NEEDS_PARENT`, `PARENT_HINT`, `TARGETS`, `ICONS` dans la modale Excel ; `MediaCell` importé inutilisé dans `AdminCommerceTabs`), bug `oxfmt`, questions métier héritées et gap logos `/data/pict/` en production.

## 7. Actions manuelles à votre charge

1. **Pousser la branche et ouvrir la PR** couvrant les lots 6 + 7 (16 commits locaux depuis `15acfb4`, celui-ci inclus) — ou me demander de le faire ; vérifier la CI.
2. **Rotations serveur** (`ROTATION.md`) puis **fenêtre de purge** (`PURGE.md` §5bis, journal de bord à cocher) — répétition à refaire sur la nouvelle pointe après fusion.
3. **Tests manuels** (§8), en particulier l'import Excel réel (le cluster d'extraction a changé de fichier, pas de comportement).

## 8. Tests à faire à la main dans l'application

En plus des checklists des lots précédents (notamment session/panier du lot 6) :

- [ ] **Catalogue** : mosaïque grille et vue liste (ratios), aperçu rapide, favoris (cœur), ajout/achat depuis la carte, carte GPS dans le détail (iframe + lien), séries.
- [ ] **Administration → Commandes** : liste, confirmation de paiement par référence (bouton et saisie manuelle), messages toast, rechargement ; onglet Audit inchangé (lot 6) en contrôle.
- [ ] **Import Excel** (admin et activités) : sélection de feuille, choix de colonne avec extraction par séparateur (aperçu « Source → résultat »), modes premier/dernier/n-ième, import complet sur un fichier réel `.xlsx` et `.csv`.

---

*Fin du lot 7. Reste ensuite, sur décision : les blocs internes restants des trois god files, DTO par ressource (C-12), exécution rotations + purge par le propriétaire.*
