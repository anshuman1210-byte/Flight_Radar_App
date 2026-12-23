#!/bin/bash
# Checks an adsb.lol key, then saves it to the live site. The key is never shown or written to disk.
cd "$(dirname "$0")/.." || exit 1

printf 'Paste your adsb.lol key and press Enter (nothing will appear as you paste): '
read -rs key
echo
key=$(printf '%s' "$key" | tr -d "[:space:]\"'\\\\")
if [ -z "$key" ]; then
  echo 'No key was entered. Nothing was changed.'
  exit 1
fi
echo "Received ${#key} characters. Checking the key with adsb.lol."

# The key goes to curl through standard input so it does not show up in the list of running programs.
status=$(printf 'header = "x-api-key: %s"\n' "$key" |
  curl -s -m 20 -o /dev/null -w '%{http_code}' -K - https://api.adsb.lol/v2/point/47.2/8.4/40)

case $status in
  200 | 429) echo 'adsb.lol accepts this key. Saving it to the live site.' ;;
  401 | 403)
    echo 'adsb.lol does not recognise this key. Nothing was changed.'
    echo 'Copy the whole key again, from sk-lol- to the last character, and rerun this command.'
    exit 1
    ;;
  *)
    echo "adsb.lol could not check the key (status $status). Nothing was changed. Try again in a minute."
    exit 1
    ;;
esac
printf '%s' "$key" | npx wrangler secret put ADSBLOL_API_KEY
