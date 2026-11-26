#!/usr/bin/env bash
# Nasazení backendu do skladů – volá workflow .github/workflows/nasadit-backend.yml (ne ručně).
# Vstup (proměnné prostředí): CLASPRC_JSON, SKLADY_JSON (secrets), VSTUP_SKLAD (kód nebo „vse“), VSTUP_ZKOUSKA (true/false).
# Sklady postupně: clasp push --force → clasp deploy --deploymentId (nová verze ve stávajícím nasazení = stejná URL).
# Když sklad selže, pokračuje dalším; na konci selže s přehledem skladů, které zůstaly na staré verzi.
# Bezpečnost: scriptId, deploymentId a tokeny se maskují (::add-mask::) a nikdy se záměrně nevypisují.
set -uo pipefail

SOUHRN="${GITHUB_STEP_SUMMARY:-/dev/null}"

konec_chybou() {
  echo "::error::$1"
  echo "❌ $1" >> "$SOUHRN"
  exit 1
}

command -v jq >/dev/null || konec_chybou "Na runneru chybí jq."
command -v clasp >/dev/null || konec_chybou "Na runneru chybí clasp."

# --- Vstupy ---
SKLAD="${VSTUP_SKLAD:-}"
SKLAD="${SKLAD,,}"
if [[ ! "$SKLAD" =~ ^[a-z0-9-]{1,20}$ ]]; then
  konec_chybou "Neplatný kód skladu – zadej kód z config.js (malá písmena, číslice, pomlčka) nebo „vse“."
fi
ZKOUSKA=true
[[ "${VSTUP_ZKOUSKA:-true}" == "false" ]] && ZKOUSKA=false

[[ -n "${CLASPRC_JSON:-}" ]] || konec_chybou "Chybí Secret CLASPRC_JSON (README → Nasazení backendu → Jednorázové přihlášení clasp)."
[[ -n "${SKLADY_JSON:-}" ]] || konec_chybou "Chybí Secret SKLADY_JSON (README → Nasazení backendu → Seznam skladů)."

# --- Maskování: všechny delší texty z přihlášení a ID ze seznamu skladů se v logu zobrazí jako *** ---
if ! jq -e 'type == "object"' >/dev/null 2>&1 <<< "$CLASPRC_JSON"; then
  konec_chybou "Secret CLASPRC_JSON není platný JSON – vlož celý obsah souboru ~/.clasprc.json."
fi
while IFS= read -r hodnota; do
  [[ -n "$hodnota" ]] && echo "::add-mask::$hodnota"
done < <(jq -r '[.. | strings | select(length >= 8)] | unique | .[]' <<< "$CLASPRC_JSON")

if ! jq -e 'type == "array" and length > 0 and all(.[]; (.kod | type == "string") and (.scriptId | type == "string")
    and (.deploymentId | type == "string") and (.scriptId | length > 10) and (.deploymentId | length > 10))' \
    >/dev/null 2>&1 <<< "$SKLADY_JSON"; then
  konec_chybou "Secret SKLADY_JSON musí být pole [{\"kod\": \"cs2\", \"scriptId\": \"…\", \"deploymentId\": \"…\"}] (README)."
fi
while IFS= read -r hodnota; do
  [[ -n "$hodnota" ]] && echo "::add-mask::$hodnota"
done < <(jq -r '.[] | .scriptId, .deploymentId' <<< "$SKLADY_JSON")

# --- Přihlášení clasp (soubor jen pro tento běh, čitelný jen pro uživatele runneru) ---
umask 077
printf '%s' "$CLASPRC_JSON" > "$HOME/.clasprc.json"
trap 'rm -f "$HOME/.clasprc.json" .clasp.json' EXIT

# --- Výběr skladů ---
if [[ "$SKLAD" == "vse" ]]; then
  VYBER=$(jq -c '.[]' <<< "$SKLADY_JSON")
else
  VYBER=$(jq -c --arg k "$SKLAD" '.[] | select((.kod | ascii_downcase) == $k)' <<< "$SKLADY_JSON")
  [[ -n "$VYBER" ]] || konec_chybou "Sklad „$SKLAD“ není v SKLADY_JSON. Známé sklady: $(jq -r '[.[].kod] | join(", ")' <<< "$SKLADY_JSON")."
fi

VERZE=$(grep -oP "VERZE = '\K[^']+" web/js/verze.js || echo "?")
POPIS="Aplikace CS $VERZE ($(git rev-parse --short HEAD 2>/dev/null || echo '?'))"
SOUBORU=$(find apps-script -maxdepth 1 -type f \( -name '*.gs' -o -name 'appsscript.json' \) | wc -l)

{
  if $ZKOUSKA; then echo "## Nasazení backendu – ZKOUŠKA (nic se nenahrálo)"; else echo "## Nasazení backendu"; fi
  echo
  echo "Kód: **$POPIS**, $SOUBORU souborů z \`apps-script/\`. Sklady: **$SKLAD**."
  echo
  echo "| Sklad | Výsledek |"
  echo "|---|---|"
} >> "$SOUHRN"

echo "Nasazuji: $POPIS ($SOUBORU souborů), sklady: $SKLAD, zkouška: $ZKOUSKA"

SELHALO=()
while IFS= read -r radek; do
  KOD=$(jq -r '.kod' <<< "$radek")
  SCRIPT_ID=$(jq -r '.scriptId' <<< "$radek")
  DEPLOYMENT_ID=$(jq -r '.deploymentId' <<< "$radek")
  echo "::group::Sklad $KOD"

  # clasp 2.4.2 čte projekt z .clasp.json v aktuální složce; kód je v apps-script/.
  jq -n --arg s "$SCRIPT_ID" '{scriptId: $s, rootDir: "apps-script"}' > .clasp.json

  if $ZKOUSKA; then
    # Jen čtení: ověří přihlášení, přístup ke skriptu a že nasazení s deploymentId existuje.
    if VYSTUP=$(clasp deployments 2>&1) && grep -qF -- "$DEPLOYMENT_ID" <<< "$VYSTUP"; then
      echo "Zkouška $KOD: přístup v pořádku, nasazení nalezeno."
      echo "Ostře by proběhlo: clasp push --force ($SOUBORU souborů) → clasp deploy --deploymentId *** --description \"$POPIS\""
      echo "| $KOD | ✅ zkouška: přístup ověřen, nasazení nalezeno – ostře by se nahrál kód a vytvořila nová verze |" >> "$SOUHRN"
    else
      echo "$VYSTUP"
      echo "::error::Zkouška $KOD: přístup ke skriptu nebo nasazení se nepodařilo ověřit (výpis výše)."
      echo "| $KOD | ❌ zkouška: přístup nebo nasazení nenalezeno (viz log) |" >> "$SOUHRN"
      SELHALO+=("$KOD")
    fi
    echo "::endgroup::"
    continue
  fi

  if ! VYSTUP=$(clasp push --force 2>&1) || ! grep -q "Pushed" <<< "$VYSTUP"; then
    echo "$VYSTUP"
    echo "::error::Sklad $KOD: nahrání kódu (clasp push) selhalo – sklad zůstal na staré verzi."
    echo "| $KOD | ❌ nahrání kódu selhalo – **zůstal na staré verzi** |" >> "$SOUHRN"
    SELHALO+=("$KOD")
    echo "::endgroup::"
    continue
  fi
  echo "$VYSTUP"

  if ! VYSTUP=$(clasp deploy --deploymentId "$DEPLOYMENT_ID" --description "$POPIS" 2>&1) || ! grep -q "@[0-9]" <<< "$VYSTUP"; then
    echo "$VYSTUP"
    echo "::error::Sklad $KOD: kód nahrán, ale nová verze nasazení (clasp deploy) selhala – webová aplikace běží na staré verzi."
    echo "| $KOD | ❌ kód nahrán, nasazení selhalo – **webová aplikace běží na staré verzi** |" >> "$SOUHRN"
    SELHALO+=("$KOD")
    echo "::endgroup::"
    continue
  fi
  echo "$VYSTUP"
  VERZE_SKRIPTU=$(grep -oP "@\K[0-9]+" <<< "$VYSTUP" | tail -n 1)
  echo "| $KOD | ✅ nasazeno – verze Apps Scriptu ${VERZE_SKRIPTU:-?}, stejná URL |" >> "$SOUHRN"
  echo "::endgroup::"
done <<< "$VYBER"

if (( ${#SELHALO[@]} )); then
  {
    echo
    echo "**Na staré verzi zůstaly sklady: ${SELHALO[*]}.** Postup při chybě: README → Nasazení backendu → Když nasazení selže."
  } >> "$SOUHRN"
  echo "::error::Na staré verzi zůstaly sklady: ${SELHALO[*]}"
  exit 1
fi
echo >> "$SOUHRN"
if $ZKOUSKA; then
  echo "Zkouška v pořádku. Ostré nasazení: spusť workflow znovu s vypnutou volbou „Zkouška“." >> "$SOUHRN"
else
  echo "Hotovo. V tabulce skladu spusť **Aplikace CS → Založit / doplnit listy (setup)**, pokud verze přidala listy nebo sloupce." >> "$SOUHRN"
fi
