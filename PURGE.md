# PURGE.md — Réécriture d'historique pour retirer les données sensibles

> **Statut : exécutée le 2026-12-30** (répétition n°3 + force-push, voir « Exécution réelle » au §5bis). Réserve consignée au journal : les rotations d'identifiants et la recréation de `import-codes.local.csv` hors dépôt restaient à exécuter au moment du push — elles demeurent dues en priorité.
>
> Contexte : l'audit `AUDIT.md` (constat C-01) et le lot 1 ont retiré du *suivi courant* les éléments ci-dessous (`git rm --cached`, fichiers conservés sur le disque du propriétaire), mais ils **restent présents dans l'historique Git** (commit `efb0ad3` et suivants) tant que le nettoyage ci-dessous n'est pas exécuté.

## 1. Éléments à purger de l'historique

| Emplacement | Nature | Action historique |
|---|---|---|
| `data/media/` (état interne d'un serveur de stockage d'objets) | Métadonnées internes dont des marqueurs d'identifiants d'accès — à traiter comme des secrets | Purge complète + **rotation** des identifiants concernés |
| `data/minio.license` | Licence au format jeton signé | Purge + révocation/renouvellement auprès de l'éditeur |
| `data/pict/` (hors les 2 logos conservés), `data/css/` | Photos et polices volumineuses sans usage par le code | Purge ; à héberger ensuite hors Git (stockage objet) si besoin métier |
| `data/pict/fiche technique solohotse sept 26.docx` et documents internes | Documents internes | Purge |
| `aistor_20260919170525.0.0_amd64.deb` (81 Mo) | Binaire d'installation | Purge |
| `index.html.1` | Sauvegarde d'une page web tierce | Purge |
| Ancienne liste codée en dur dans `import-Anjabotretreke.sh` (notifications de bénéficiaires avec identifiants nationaux) | **Données personnelles** | Purge ; le script lit désormais un fichier externe ignoré par Git (`import-codes.local.csv`) |

> Règle pendant toute la procédure : ne jamais afficher une valeur de secret ni une donnée personnelle dans les commandes, logs ou messages. Vérifier l'absence par **comptages** (nombre d'occurrences), pas par extraction de contenu.

## 2. Risques identifiés

1. **Divergence des clones** : après réécriture + force-push, tous les clones existants deviennent incompatibles (re-clonage complet obligatoire). Les travaux non poussés sur d'autres postes seront perdus s'ils ne sont pas sauvegardés avant.
2. **Données déjà diffusées** : le dépôt a été publié sur GitHub ; d'éventuelles copies externes (forks, clones, caches) ne sont pas effaçables par la seule réécriture. GitHub peut purger ses caches et références pendantes sur demande au support, mais cela ne garantit pas l'éradication totale.
3. **Intégrité des références** : la branche de session a été fusionnée dans `main` (PR #1, commit de fusion `0166deb`) ; la réécriture réécrira aussi ces commits et invalidera les liens PR/mentions utilisant les anciens SHA.
4. **Taille** : le pack actuel (~582 Mio) doit chuter drastiquement ; prévoir l'espace disque pour la copie neuve et les sauvegardes.
5. **Disponibilité** : pendant la fenêtre de purge, geler les pushes (annoncer la plage horaire aux contributeurs) pour éviter des commits orphelins à réinjecter.
6. **Aspects juridiques** : la présence passée de données personnelles dans un dépôt public peut déclencher des obligations d'information ; cette procédure ne remplace pas un avis juridique.

## 3. Coordination requise (avant exécution)

- [ ] Accord explicite du propriétaire sur la fenêtre et le force-push.
- [ ] Inventaire des contributeurs/clones à prévenir (« ne plus pousser, re-cloner après purge »).
- [ ] Sauvegarde complète du dépôt actuel (miroir Git + les fichiers locaux non suivis conservés sur disque, hors Git).
- [ ] Rotation préparée : nouveaux identifiants du serveur de stockage, nouvelle licence, le cas échéant mots de passe applicatifs liés.
- [ ] Fichier externe `import-codes.local.csv` recréé hors dépôt à partir de la source légitime des codes (ne pas recopier depuis l'ancien historique Git).
- [ ] Décision sur l'hébergement durable des photos/librairies retirées (stockage objet, Git LFS réellement activé ou dépôt de données séparé).

## 4. Procédure (à exécuter seulement après le §3)

Prérequis : `git filter-repo` installé, dépôt cloné en miroir neuf, aucune copie de travail ouverte.

```bash
# 1) Cloner un miroir complet (pas un clone shallow)
git clone --mirror <url-du-depot> purge-work.git && cd purge-work.git

# 2) Purger les chemins volumineux / sensibles de tout l'historique
git filter-repo --path data/media --path data/minio.license \
  --path data/css --path aistor_20260919170525.0.0_amd64.deb \
  --path index.html.1 --invert-paths --force

# 3) Purger les photos non conservées (garder les 2 logos référencés,
#    listés dans .gitignore via leurs exceptions)
git filter-repo --path data/pict/agri --path data/pict/niebe --path data/pict/ose \
  --invert-paths --force
#    ... puis, pour chaque fichier restant de data/pict hors logos,
#    ajouter son chemin exact à --path et relancer en adaptant la commande.

# 4) Retirer l'ancienne liste du script d'import de l'historique :
#    la version antérieure au lot 1 la contient ; la réécriture des blobs
#    concernés se fait par remplacement de contenu — préparer un fichier
#    de remplacements HORS dépôt et ne jamais l'afficher :
git filter-repo --replace-text <fichier-de-remplacements-hors-depot> --force

# 5) Expirer les reflogs et compacter
git reflog expire --expire=now --all && git gc --prune=now --aggressive

# 6) Vérifications par comptages uniquement (aucune valeur affichée)
git rev-list --objects --all | grep -c "data/media"   # attendu : 0
git rev-list --objects --all | grep -c "\.deb"        # attendu : 0
#    (rechercher l'ancien contenu du script uniquement par comptage
#     d'occurrences dans les blobs — procédure validée avec le propriétaire)

# 7) Publication (force-push explicite, après accord)
git push --force --mirror origin
```

## 5. Après la purge

1. Demander au support GitHub la purge des caches/références pendantes liées aux anciens commits.
2. Faire re-cloner l'ensemble des contributeurs ; interdire la réutilisation des anciens clones pour pousser.
3. Appliquer les rotations d'identifiants et revérifier les accès du serveur de stockage et de l'application.
4. Vérifier la taille du nouveau dépôt et l'absence des chemins purgés (`git ls-files`, `git count-objects -vH`).
5. Conserver la sauvegarde §3 hors ligne le temps d'une validation complète, puis la détruire selon la politique de conservation applicable.
6. Reprendre le cours normal : `.gitignore` du lot 1 empêche toute réintroduction des chemins purgés (les deux logos conservés restent les seules exceptions).

## 5bis. Répétition effectuée au lot 5 (2026-12-29) — procédure validée, toujours NON poussée

La procédure a été exécutée **en bac à sable** sur un clone miroir neuf du dépôt GitHub (`git clone --mirror`), avec `git filter-repo`, en trois passages — sans aucun force-push. Aucun contenu sensible n'a été lu ni affiché : vérifications par comptages uniquement.

**Écarts assumés par rapport au §4** : au lieu de `--replace-text` sur l'ancien script d'import, `import-Anjabotretreke.sh` a été retiré de toute l'historique (`--invert-paths`), puis sa version courante (sûre, post-lot 1) a été restaurée par un commit ordinaire au sommet. Le contenu n'a jamais eu à être inspecté pour préparer un remplacement.

**Résultats mesurés :**

| Contrôle | Avant | Après |
|---|---|---|
| Taille du pack Git | 582,11 Mio | **1,04 Mio** |
| Objets `data/media` / `data/css` / `minio.license` / `.deb` / `index.html.1` / script d'import | présents | **0** (chacun) |
| `data/pict` dans l'historique | photos, documents internes, logos divers | **uniquement les 2 logos conservés** |
| Commits | 41 | 40 (un commit vidé par la réécriture a été éliminé) |
| Arbre du sommet réécrit vs `origin/main` | — | **identique** (même hash d'arbre `dd61e3e…`) |
| Gates sur un clone de l'historique réécrit | — | typecheck 0 erreur, tests 112/112 (suite pré-lot 5), build OK |

**Piège relevé pendant la répétition** : les fichiers aux noms à espaces (« fiche technique… .docx », « logo SOLOHOTSE officiel.jpg ») sont tronqués si on énumère les chemins par `awk` sur le champ après le hash — le second a failli échapper au premier passage. Énumérer en ne coupant qu'au **premier** espace, puis vérifier par `git log --name-only`.

**Reste à la charge du propriétaire avant exécution réelle** (§3 inchangée) : rotations (`ROTATION.md`), sauvegarde miroir complète hors de l'environnement de l'agent, inventaire des clones/contributeurs et fenêtre de gel des pushes, recréation de `import-codes.local.csv` hors dépôt, décision d'hébergement des photos retirées. Après fusion du lot 5, répéter exactement la même procédure sur la nouvelle pointe (le script restauré sera alors celui du lot 5) : force-push du miroir, demande de purge au support GitHub, re-clonage de tous les contributeurs.

**Répétition n°2 (post-lot 5, 2026-12-29, pointe `5082392`)** : même procédure complète refaite sur un miroir neuf — pack 582,15 Mio → **1,07 Mio**, 49 → 48 commits, tous les comptages sensibles à 0, arbre du sommet réécrit **identique** à `origin/main` (`87b17ac…`), et gates verts sur le clone réécrit avec la suite du lot 5 (typecheck 0, **tests 138/138**, build OK). Trois passages `filter-repo` (dont le fichier au nom à espaces, dès le départ cette fois). La fenêtre de purge est donc **techniquement prête à lancer** : il ne reste que les cases de coordination du §3, toutes à la charge du propriétaire (voir le journal de bord ci-dessous). Rappel d'ordre : rotations d'abord (`ROTATION.md`), purge ensuite.

**Exécution réelle (2026-12-30, pointe `e0ee694`, post-lot 8)** : répétition n°3 complète sur miroir neuf depuis GitHub, dans l'ordre du §5bis (3 passages `filter-repo`, restauration du script courant en commit séparé avec son mode exécutable, expiration des reflogs + gc). Résultats mesurés : pack **582,26 Mio → 1,16 Mio** ; comptages sensibles tous à **0** (`data/media`, `data/css`, `data/minio.license`, `.deb`, `index.html.1`, ancien script) ; seuls subsistent sous `data/` les 2 logos conservés ; arbre du sommet réécrit **identique** à l'ancien `origin/main` (`addc2917…`) ; gates sur clone réécrit : typecheck 0, lint 0 erreur/184 warnings, **216/216 tests**, build OK. **Force-push exécuté le 2026-12-30** : `main` `e0ee694` → `a84faf3`, branche de session `9971fd5` → `609bcb0` (même restauration du script appliquée aux deux branches) ; vérifié sur clone neuf du distant (pack ~1,5 Mio, comptages à 0, arbre identique). Les refs `refs/pull/*` (8 PR) pointent encore vers les anciens commits : purge des caches et références pendantes **à demander au support GitHub** par le propriétaire.

### Journal de bord de la fenêtre (à compléter par le propriétaire)

- [x] Sauvegarde miroir complète + contributeurs/clones prévenus (gel des pushes, re-clonage après purge) — *confirmés par le propriétaire le 2026-12-30*
- [ ] Rotations serveur (`ROTATION.md` §2) — ***non exécutées au moment du push, sur décision explicite du propriétaire*** : les anciens identifiants restent **valides** tant qu'ils ne sont pas révoqués (la purge ne révoque rien) ; à exécuter en priorité
- [ ] `import-codes.local.csv` recréé hors dépôt + destination des photos/librairies retirées — *non réglés au moment du push, à la charge du propriétaire*
- [x] Fenêtre exécutée le **2026-12-30**
- [x] Exécution : 3 passages `filter-repo` sur miroir neuf, restauration du script courant (même blob, même mode), comptages à 0, force-push des branches `main` et branche de session
- [ ] Après publication : demande de purge au support GitHub (refs `pull/*` et caches des anciens commits, dont `e0ee694` et `9971fd5`), re-clonage de tous les contributeurs à faire confirmer, contrôle `git ls-files` / taille du pack

## 6. Alternative minimale (si la réécriture complète est refusée)

Si le propriétaire refuse la réécriture : les fichiers ne sont plus suivis et le dépôt redevient léger pour les nouveaux clones **sur la base des nouveaux commits**, mais l'historique `efb0ad3` continuera de contenir les photos, le binaire de 81 Mo, les métadonnées internes et la liste de données personnelles. Cette alternative **ne** supprime pas le risque C-01 ; elle doit être assumée explicitement et documentée.
