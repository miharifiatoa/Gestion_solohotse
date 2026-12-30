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

# Les codes vivent dans un fichier externe ignoré par Git (données personnelles).
# Format attendu : un code par ligne "LIEU.Nom.Sexe.Age.Numero" ;
# les lignes vides et les commentaires (#) sont ignorés.
IMPORT_CODES_FILE="${IMPORT_CODES_FILE:-./import-codes.local.csv}"
if [ ! -f "$IMPORT_CODES_FILE" ]; then
  echo "Fichier de codes introuvable : $IMPORT_CODES_FILE"
  echo "Créez-le (format : LIEU.Nom.Sexe.Age.Numero, un par ligne) puis relancez."
  exit 1
fi
CODES=()
while IFS= read -r code_line || [ -n "$code_line" ]; do
  code_line="${code_line%$'\r'}"
  code_line="${code_line#"${code_line%%[![:space:]]*}"}"
  code_line="${code_line%"${code_line##*[![:space:]]}"}"
  [ -z "$code_line" ] && continue
  case "$code_line" in \#*) continue ;; esac
  CODES+=("$code_line")
done < "$IMPORT_CODES_FILE"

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
