#!/bin/bash
# Import bénéficiaires Anjabotretreke - Version avec AUTH
# Corrige le 403 Forbidden + jq error
# Usage: ./import-Anjabotretreke.sh [TOKEN]

BASE_URL="http://localhost:8080"
GROUPEMENT_ID=1

# 1. Récupère le token : arg, env, ou fichier .env.local
TOKEN="${1:-$TOKEN}"
if [ -z "$TOKEN" ]; then
  # Essaie de lire depuis .env.local ou src/services/api.ts ou localStorage dump
  if [ -f .env.local ]; then
    TOKEN=$(grep -oE 'eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+' .env.local | head -n1)
  fi
fi

if [ -z "$TOKEN" ]; then
  echo "⚠️  Pas de token fourni. Je vais essayer sans, mais tu auras 403 si l'API est protégée."
  echo "Pour fournir un token :"
  echo "  1. Ouvre ton app dans le navigateur > F12 > Application > Local Storage"
  echo "  2. Copie la valeur de 'token' ou 'accessToken'"
  echo "  3. Lance : ./import-Anjabotretreke.sh 'TON_TOKEN_ICI'"
  echo "  Ou : TOKEN='...' ./import-Anjabotretreke.sh"
  echo ""
  AUTH_HEADER=""
else
  echo "✅ Token trouvé (longueur ${#TOKEN})"
  AUTH_HEADER="-H Authorization: Bearer $TOKEN"
fi

CODES=(
"ANJABOTRETREKE.Alatsoa.F.21.507131003914"
"ANJABOTRETREKE.Alisoa.M.26.50713100395"
"ANJABOTRETREKE.Bezafe.F.41.507132003088"
"ANJABOTRETREKE.Borosa.M.61.717461006193"
"ANJABOTRETREKE.Dimasy.F.22.507132006723"
"ANJABOTRETREKE.Finidy.F.41.507132003964"
"ANJABOTRETREKE.Julia-Jombotsoa.F.20.50701202848"
"ANJABOTRETREKE.Kalikily.F.38.507052005182"
"ANJABOTRETREKE.Kazivelo.F.31.50701201899"
"ANJABOTRETREKE.Kovae.F.25.507132002849"
"ANJABOTRETREKE.Lahitsely.M.42.111031013505"
"ANJABOTRETREKE.Longondrazae.F.36.50713200309"
"ANJABOTRETREKE.Mahasitra-Mampifale.M.28.50701101998"
"ANJABOTRETREKE.Manantsoa.M.42.507131001093"
"ANJABOTRETREKE.Marie.F.52.507052005865"
"ANJABOTRETREKE.Natovoe.F.24.507132004531"
"ANJABOTRETREKE.Refizoe.M.51.507131000309"
"ANJABOTRETREKE.Remonja.M.30.50713100256"
"ANJABOTRETREKE.Rositiny.F.45.512012010038"
"ANJABOTRETREKE.Sambeve.M.57.507011006683"
"ANJABOTRETREKE.Sorontsoa.M.47.50105101426"
"ANJABOTRETREKE.Temasoa.F.21.507132006728"
"ANJABOTRETREKE.Toerantsoa.M.21.507131006714"
"ANJABOTRETREKE.Tongisoa.M.41.507131000801"
"ANJABOTRETREKE.Tovomeie.F.27.507132006514"
"ANJABOTRETREKE.Voatsatsy.F.61.507132002407"
"ANJABOTRETREKE.Zafeto.M.46.507131001097"
)

# Fonction pour créer / récupérer personne de façon robuste
get_or_create_personne() {
  local NOM="$1"
  local CIN="$2"
  local SEXE="$3"
  local AGE="$4"

  # Essaie de créer
  local RESP=$(curl -s -X POST "$BASE_URL/api/personnes" \
    -H "Content-Type: application/json" \
    $AUTH_HEADER \
    -d "{\"nomComplet\":\"$NOM\",\"cin\":\"$CIN\"}")

  # Debug
  # echo "DEBUG personne resp: $RESP"

  local ID=$(echo "$RESP" | jq -r '.idPersonne // .id // .data.idPersonne // empty' 2>/dev/null)

  if [ -n "$ID" ] && [ "$ID" != "null" ]; then
    echo "$ID"
    return
  fi

  # Si 403, on s'arrête
  if echo "$RESP" | grep -q "403\|Forbidden"; then
    echo "FORBIDDEN"
    return
  fi

  # Si déjà existe (409 ou message), on cherche par CIN via GET /api/personnes?cin=...
  # Ton API n'a peut-être pas de filtre, on essaie 2 endpoints courants
  local SEARCH_RESP=$(curl -s "$BASE_URL/api/personnes" $AUTH_HEADER)
  
  # Vérifie si c'est une liste ou un objet paginé {content: [...]} ou {data: [...]}
  local FOUND_ID=""
  FOUND_ID=$(echo "$SEARCH_RESP" | jq -r --arg CIN "$CIN" '
    if type=="array" then .[] | select(.cin==$CIN) | .idPersonne
    elif .content then .content[] | select(.cin==$CIN) | .idPersonne
    elif .data then .data[] | select(.cin==$CIN) | .idPersonne
    else empty end
  ' 2>/dev/null | head -n1)

  if [ -n "$FOUND_ID" ] && [ "$FOUND_ID" != "null" ]; then
    echo "$FOUND_ID"
  else
    echo ""
  fi
}

for CODE in "${CODES[@]}"; do
  IFS='.' read -r LOC NOM SEXE AGE CIN <<< "$CODE"
  echo "=== $CODE ==="
  echo "-> Nom: $NOM | CIN: $CIN"

  ID_PERSONNE=$(get_or_create_personne "$NOM" "$CIN" "$SEXE" "$AGE")

  if [ "$ID_PERSONNE" = "FORBIDDEN" ]; then
    echo "❌ 403 Forbidden sur /api/personnes. Ton token est manquant ou expiré."
    echo "   Réessaie avec : ./import-Anjabotretreke.sh 'TON_JWT'"
    echo "   Pour récupérer le JWT : login dans le frontend puis : localStorage.getItem('token') dans la console"
    break
  fi

  if [ -z "$ID_PERSONNE" ]; then
    echo "❌ Impossible de créer/récupérer personne pour $CIN"
    continue
  fi

  echo "-> idPersonne = $ID_PERSONNE"

  # 2. Créer bénéficiaire
  BENEF_RESP=$(curl -s -X POST "$BASE_URL/api/beneficiaires" \
    -H "Content-Type: application/json" \
    $AUTH_HEADER \
    -d "{\"codeIdentificationBeneficiaire\":\"$CODE\",\"personne\":{\"idPersonne\":$ID_PERSONNE},\"groupement\":{\"idGroupement\":$GROUPEMENT_ID}}")

  echo "-> Benef: $BENEF_RESP"
  
  # Vérifie succès
  if echo "$BENEF_RESP" | grep -q "idBeneficiaire\|codeIdentificationBeneficiaire"; then
    echo "✅ OK"
  else
    echo "⚠️ Erreur beneficiaire"
  fi
  echo ""
done

echo "Terminé"
