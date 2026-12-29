src/
├── services/ (API)
│   ├── api.ts -> axios instance
│   ├── referenceService.ts -> endpoints CRUD avec cleanValeur, cleanActivite...
│   ├── excelService.ts -> parser XLSX que je t'ai fait
│   └── activityService.ts, authService.ts...
├── context/
│   ├── AppContext.tsx -> user, role, auth
│   └── EntityStore.tsx -> LE COEUR: store global de toutes les entités
├── config/
│   ├── entities.ts -> MANAGE_KEYS = ["programmes","activites"...], ENTITY_LABEL
│   └── resources.ts -> DEFS: définition de chaque ressource (colonnes, fields, api, idKey)
├── components/
│   ├── ResourcePanel.tsx -> affiche une ressource en mode arbre / groupe
│   ├── EavEditor.tsx -> Valeurs par bénéficiaire (partiel)
│   ├── EntityModal.tsx / EntityForm.tsx -> CRUD modal
│   └── ...
├── pages/
│   └── ActivitiesPage.tsx -> ton dashboard principal
└── utils/
    ├── relations.ts -> parentLocId, parentNiveauId, rel.programmeOfActivite() etc
    └── data.ts -> exportCsv, fmtDate, pick


    Flux de données :
api.ts → referenceService.ts → EntityStore.tsx charge tout en data.programmes, data.activites, data.beneficiaires... → ActivitiesPage.tsx et ResourcePanel.tsx consomment via useEntityStore()



