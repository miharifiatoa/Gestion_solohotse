# LOT6.md — Rotations/purge : fenêtre prête (répétition n°2) ; découpage `AppContext` par domaines terminé ; `AuditTab` extrait

> **Base :** `15acfb4` (tip du lot 5, fusionné par la PR #6 — merge `5082392` dans `main`).
> **Branche de travail :** `arena/e17a12d6-gestion-solohotse` (imposée par la plateforme). Commits **locaux uniquement — aucun push à ce stade**.
> **Règles :** aucun secret/donnée personnelle affiché (comptages et emplacements uniquement) ; aucun `any`/`@ts-ignore` ajouté ; `strict` inchangé ; **concept général conservé** : routeur par état, API d'`AppContext`, écrans et séquence de synchronisation utilisateur inchangés. Un commit par tranche, gates complets après chacune.

**Portée demandée pour ce lot** : lancer les rotations et la fenêtre de purge, puis enchaîner sur la suite du découpage (`AppContext` panier/auth, god files restants). Les deux premiers points butent sur des actions **serveur et de coordination** qui ne peuvent pas s'exécuter depuis le dépôt — le §1 dit exactement ce qui a été fait, ce qui attend le propriétaire, et pourquoi. Le découpage, lui, est exécuté au §3–§4.

---

## 1. Rotations — vérifiées prêtes, exécution serveur au propriétaire (`ROTATION.md` §4, commit `2d8daa0`)

- **Non exécutées ici, et ce n'est pas un choix de périmètre** : les identifiants à tourner vivent sur le serveur MinIO et dans la configuration du backend, tous deux hors dépôt (`AUDIT.md`). L'agent n'a aucun accès serveur et ne doit jamais recevoir d'identifiant. La procédure complète (inventaire → créer → déployer → vérifier → révoquer) est dans `ROTATION.md` §2, avec ses cases à cocher.
- Vérifications refaites au lot 6 (noms/comptages uniquement) : seul `.env.example` est suivi par Git, sa seule clé est `VITE_API_URL` ; **0** mention de `minio.license` dans le code suivi hors documentation. Il n'y a donc aucune action « code » de rotation possible — uniquement l'action serveur du propriétaire, **en premier** (purger ne révoque rien).

## 2. Purge — répétition n°2 sur la pointe post-lot 5, fenêtre prête à lancer (`PURGE.md` §5bis, commit `2d8daa0`)

Même procédure complète rejouée sur un miroir neuf de la pointe `5082392`, **sans aucun force-push** :

| Contrôle | Avant | Après |
|---|---|---|
| Pack Git | 582,15 Mio | **1,07 Mio** |
| Objets `data/media`, `data/css`, `minio.license`, `.deb`, `index.html.1`, ancien script | présents | **0 chacun** |
| `data/pict` dans l'historique | photos/documents internes | **les 2 logos conservés seuls** |
| Commits | 49 | 48 (un commit vidé éliminé) |
| Arbre du sommet réécrit vs `origin/main` | — | **identique** (`87b17ac…`) |
| Gates sur clone réécrit (suite du lot 5) | — | typecheck 0, **tests 138/138**, build OK |

**La fenêtre n'a pas été « lancée » au sens force-push**, pour deux raisons consignées dans `PURGE.md` : ses prérequis §3 restent à la charge du propriétaire (rotations faites, sauvegarde miroir complète, contributeurs prévenus avec gel des pushes, `import-codes.local.csv` recréé hors dépôt, destination des photos décidée) — un journal de bord à cocher a été ajouté en §5bis pour suivre exactement ces cases ; et la réécriture doit partir d'une fenêtre coordonnée, pas d'un geste isolé. Dès que les cases sont cochées, la séquence est la répétition n°2 ci-dessus, mot pour mot.

## 3. Découpage `AppContext` terminé par domaines (`d73ff3a`…`58c520e`)

Extraction incrémentale en quatre tranches, corps déplacés tels quels, `AppContextType`/`useAppState` inchangés, séquence de l'effet de synchronisation utilisateur préservée à l'identique (même ordre : panier → commandes → notifications → taxons/séries, même garde `syncedFor`) :

- **Auth/périmètre** (`d73ff3a`, correctif `dfd0fbe`) : `useAuthState` possède utilisateur (persisté), permissions, périmètre effectif et les quatre gardes `canAccess*`. Les helpers `LS_*`/`readJSON`/`writeJSON` déménagent dans `appStateStorage.ts`, partagés par les sous-hooks. Le correctif ajoute `setUser` aux dépendances du `useMemo` final (exigé par le lint depuis que le setter vient d'un hook ; identité stable, aucun effet).
- **Commandes** (`45fbcfb`) : `useCommandesState(applyPanier)` — liste, passage de commande, confirmation, dérivé `orders`, `resetCommandes` pour la déconnexion. L'injection d'`applyPanier` conserve le couplage historique (passer une commande recharge le panier serveur).
- **Magazine** (`daa7d66`) : `useMagazineState` — panier magazine persisté, commandes magazine, quatre actions, aucun couplage inter-domaines.
- **Panier** (`58c520e`) : `usePanierState(setPage)` — panier local/serveur, opérations, totaux dérivés, persistance, `ligneToItem`, et les deux ramifications de la synchronisation (`clearServerLines` à la déconnexion, `syncLocalToServer` à la connexion) exposées telles quelles ; l'orchestration reste dans `AppContext`. `setPage` est injecté pour l'achat immédiat (seul écart de signature, identité stable).

Restent dans `AppContext` (636 l.) : navigation et requêtes par page, photos/avis/favoris/photographe sélectionné, photos de profil, les délégations sans état (classification, validation média), l'effet de synchronisation orchestrateur, et le `useMemo` final. Uniquement de la plomberie : les domaines métier ont tous leur hook.

22 tests de caractérisation ajoutés (auth 4, commandes 5, magazine 3, panier 6, + existants) — services et `localStorage` simulés, aucun réseau.

## 4. God file — `AuditTab` extrait d'`AdminCommerceTabs` (`091a632`, correctif `8662465`)

Déplacement pur (129 lignes) vers `admin/AuditTab.tsx`, ré-exporté depuis `AdminCommerceTabs` (`AdminPage` inchangée) ; imports `auditApi`/`JournalAudit`/`Pagination` devenus orphelins retirés du parent après preuve par grep. Smoke tests : chargement, page vide, affichage d'une entrée, erreur du service. `AdminCommerceTabs` : 2 269 → **2 139 lignes**.

## 5. Résultats avant / après

| | Avant lot 6 | Après lot 6 |
|---|---|---|
| `npm run typecheck` | exit 0 | **exit 0** après chaque commit |
| `npm run lint` | 0 erreur, 190 warnings | **0 erreur, 190 warnings** (inchangé : 81 any, 71 unused, 15 exhaustive-deps, 23 react-refresh ; `AppContext.tsx` et ses sous-hooks : 0 warning) |
| `npm run test:run` | 138 tests | **160 tests** (25 fichiers, +22) |
| `npm run build` | OK, JS initial 336,86 kB | OK, JS initial **338,07 kB** (+0,4 % : micro-copies des hooks extraits) |
| `npm audit` | 0 vulnérabilité | **0 vulnérabilité** |
| `AppContext.tsx` | 983 l. | **636 l.** (sous-hooks : auth 99, commandes 80, magazine 46, panier 273, notifications 83, taxons/séries 167, stockage 30) |
| Historique Git distant | 582 Mio, données sensibles présentes | **Inchangé** (répétition locale uniquement — voir §2) |

## 6. Points non résolus

1. **Rotations et purge réelles** : inchangées, au propriétaire (`ROTATION.md`, journal de bord `PURGE.md` §5bis). Aucun force-push n'a été fait.
2. **God files restants** : `ExcelImportModal` (2 974 l. — sous-composants `ColSelect`/`Preview`/`SrcPicker`/`ColumnTreatment`/`OptionCard`/`BenefSection`/`ValuesSection`/`SheetCard`/`CardGrid`/`GoalScreen`/`PlanSummary` internes, extractibles par props fermées), `CatalogPage` (2 347 l. — `MediaCard`, `GpsMap`, `QuickView`, `SeriesView` internes), `AdminCommerceTabs` (2 139 l. — `TarifsTab`, `CommandesTab`, `NotificationsTab`, `MediaTarifInsights`, `MediathequeTab` et `FixerPrixModal` ; `MediathequeTab` seul fait ~1 000 lignes).
3. **Dette transversale inchangée** : 81 `any` / `Row` (C-12, chantier par ressource), 15 warnings `exhaustive-deps` au cas par cas (dont celui d'`AuditTab`, déplacé avec son bloc), code mort résiduel signalé aux lots précédents, bug `oxfmt` (ne toujours pas lancer `npm run format` sans relire le diff), questions métier héritées et gap logos `/data/pict/` en production.
4. **Reste d'`AppContext`** (636 l.) : délégations classification/validation sans état et petits états (photos, avis, favoris) — extraction possible mais à faible valeur ; l'important est que chaque domaine métier a désormais son hook testable.

## 7. Actions manuelles à votre charge

1. **Rotations serveur** (`ROTATION.md`) — en premier, avant toute purge.
2. **Fenêtre de purge** : cocher le journal de bord de `PURGE.md` §5bis (sauvegarde miroir, contributeurs prévenus, CSV recréé, hébergement des photos), fixer la fenêtre, puis exécuter la séquence répétée au §2 et le force-push du miroir ; demander la purge des caches à GitHub ; faire re-cloner tout le monde.
3. **Pousser la branche et ouvrir la PR du lot 6** quand vous serez prêt (8 commits locaux + celui-ci), ou me demander de le faire ; vérifier la CI.
4. **Valider les parcours sensibles** (§8) — le panier et la session ont changé de structure interne (pas de comportement), un tour complet reste nécessaire avant production.

## 8. Tests à faire à la main dans l'application

En plus des checklists des lots précédents (toujours applicables, notamment l'import Excel réel du lot 5) :

- [ ] **Session complète** : connexion visiteur → compte avec panier local pré-rempli (fusion serveur), déconnexion (panier serveur vidé de l'affichage, notifications/commandes effacées), reconnexion.
- [ ] **Panier** : ajout connecté et visiteur, retrait, changement de licence (connecté : retrait + ré-ajout côté serveur), vidage complet connecté, **achat immédiat** depuis une fiche (doit ouvrir le paiement), totaux et devise affichés.
- [ ] **Commandes** : passage de commande puis retour au panier (rechargé), confirmation de paiement, badge « acheté » sur les médias payés.
- [ ] **Magazine** : ajout/retrait au panier magazine, rechargement de page (persistance), commande magazine.
- [ ] **Administration** : onglet Audit (chargement, filtre texte, pagination, message si permission `AUDIT_READ` absente), puis retour aux autres onglets.
- [ ] **Permissions/périmètre** : un compte limité (programmes restreints) voit ses accès correctement filtrés après rechargement.

---

*Fin du lot 6. Ensuite, sur décision : exécution rotations + purge par le propriétaire ; extraction des sous-composants internes des trois god files restants (un bloc par commit, méthode éprouvée) ; DTO par ressource (C-12).*
