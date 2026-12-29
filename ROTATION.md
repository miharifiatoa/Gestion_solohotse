# ROTATION.md — Rotation des identifiants exposés dans l'historique (préparée au lot 5)

> **Statut : procédure rédigée, NON exécutée.** La rotation s'opère sur le serveur MinIO et le backend, tous deux **hors de ce dépôt** (`AUDIT.md` : backend et MinIO externes). Elle est donc à la charge du propriétaire/exploitant ; aucun identifiant ne doit être transmis à un tiers ni collé dans le dépôt. Ce document ne contient que des emplacements et des étapes — jamais de valeurs.

**Pourquoi.** L'historique Git (avant désindexation du lot 1) contient : l'état interne d'un serveur de stockage d'objets sous `data/media/` (dont des marqueurs d'identifiants d'accès) et une licence MinIO au format jeton signé sous `data/minio.license`. Tant que ces identifiants restent valides côté serveur, le risque C-01 demeure **même après la purge d'historique** : purger retire les copies du dépôt, ça ne révoque rien. La rotation est donc **prioritaire sur la purge** et indépendante d'elle.

## 1. Éléments à faire tourner

| # | Élément | Emplacement historique | Action |
|---|---|---|---|
| 1 | Identifiants d'accès MinIO (access/secret keys, comptes techniques) | `data/media/` | Créer de nouvelles clés sur le serveur, déployer, puis révoquer les anciennes |
| 2 | Licence MinIO (jeton signé) | `data/minio.license` | Renouveler/révoquer auprès de MinIO, installer la nouvelle licence sur le serveur |
| 3 | Secrets applicatifs backend liés (variables d'environnement du serveur : accès base de données, clés techniques partagées avec le stockage) | Hors dépôt (à inventorier sur le serveur) | Rotation si l'un d'eux a pu être couplé aux identifiants du §1 |
| 4 | Fichier de codes d'import | `import-codes.local.csv` (hors dépôt, ignoré par Git) | Recréer uniquement depuis la source légitime des codes — **jamais** en recopiant l'ancienne liste présente dans l'historique du script d'import |

## 2. Procédure (sur le serveur, par l'exploitant)

- [ ] **1. Inventaire.** Lister les comptes/clés MinIO existants (console d'administration MinIO) et les variables d'environnement du backend qui y pointent. Noter les anciens identifiants à révoquer — sans les recopier ici.
- [ ] **2. Créer les nouveaux identifiants.** Générer de nouvelles paires de clés MinIO (comptes techniques dédiés, permissions minimales) et, si la licence doit être remplacée, obtenir le nouveau jeton auprès de MinIO.
- [ ] **3. Déployer.** Mettre à jour la configuration du serveur MinIO (nouvelle licence le cas échéant) et les variables d'environnement du backend (nouveaux identifiants). Redémarrer les services dans une fenêtre courte annoncée.
- [ ] **4. Vérifier l'application.** Parcours complet côté navigateur : connexion, upload d'un média (envoi direct vers MinIO puis confirmation), affichage des médias existants, téléchargements. Tout doit fonctionner avec les nouveaux identifiants.
- [ ] **5. Révoquer les anciens.** Désactiver/supprimer les anciennes clés MinIO et révoquer l'ancienne licence. Contrôle négatif : une tentative avec un ancien identifiant doit échouer.
- [ ] **6. Nettoyer les copies.** Supprimer les copies locales anciennes des fichiers concernés sur les postes de l'équipe (hors dépôt), puis exécuter la purge d'historique (`PURGE.md`) le cas échéant.

## 3. Points de vigilance

- Le dépôt ne contient **aucun** secret d'infrastructure dans son arbre courant : `.env.example` ne déclare que `VITE_API_URL` (URL publique du backend). Les vrais secrets vivent sur le serveur — c'est là que se joue la rotation.
- Ne jamais commiter un `.env` réel, un nouveau jeton de licence ou un export de configuration MinIO dans le dépôt, même « temporairement ».
- Si les identifiants MinIO ont aussi servi à d'autres outils (scripts, postes terrain), les inventorier à l'étape 1 et les basculer à l'étape 3.
- La purge d'historique (`PURGE.md`, §5bis : répétition validée au lot 5) est complémentaire, pas alternative : rotation d'abord (révoque), purge ensuite (efface les copies).

---

*Coordination avec `PURGE.md` §3 : la rotation cochée ci-dessus lève le prérequis « rotation préparée » de la purge.*

## 4. Vérifications au lot 6 (2026-12-29) — arbre courant

Contrôles par noms/comptages uniquement (aucune valeur lue ni affichée) :

- Fichiers d'environnement suivis par Git : `.env.example` seul ; sa seule clé : `VITE_API_URL` (URL publique du backend, pas un secret).
- Mentions de `minio.license` dans le code suivi (hors documentation) : **0**.
- Le backend et MinIO sont hors dépôt (cf. `AUDIT.md`) : les identifiants à tourner vivent sur le serveur, pas dans Git. Hors rotations serveur, il n'y a donc aucune action « code » possible — la procédure du §2 s'exécute par l'exploitant, avec les cases du journal de bord de `PURGE.md` §5bis comme témoin d'avancement de la fenêtre.
