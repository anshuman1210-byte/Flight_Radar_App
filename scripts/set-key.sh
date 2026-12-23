#!/bin/bash
# Checks an adsb.lol key, then saves it to the live site. The key is never shown or written to disk.
cd "$(dirname "$0")/.." || exit 1

if [ "$1" = '--copied' ]; then
  key=$(pbpaste)
else
  printf 'Paste your adsb.lol key and press Enter (nothing will appear as you paste): '
  read -rs key
  echo
fi
key=$(printf '%s' "$key" | tr -d "[:space:]\"'\\\\")
# The clipboard could hold anything, such as a password, so never send it anywhere unless it looks like a key.
if [ "$1" = '--copied' ] && ! [[ $key =~ ^sk-lol-[A-Za-z0-9_-]{20,}$ ]]; then
  echo 'What you last copied is not a full adsb.lol key, which starts with sk-lol-. Nothing was changed.'
  echo 'Copy the whole key, then run this command again.'
  exit 1
fi
if [ -z "$key" ]; then
  echo 'No key was entered. Nothing was changed.'
  exit 1
fi
echo "Received ${#key} characters. Checking the key with adsb.lol."

# The key goes to curl through standard input so it does not show up in the list of running programs.
reply=$(printf 'header = "x-api-key: %s"\n' "$key" |
  curl -s -m 20 -o /dev/null -w '%{http_code} %header{x-ratelimit-limit}' -K - https://api.adsb.lol/v2/point/47.2/8.4/40)
status=${reply%% *}

# Anonymous keys have 500 requests a day. They work from this computer, but not from Cloudflare.
if [[ $reply == *'500;w=86400'* ]]; then
  echo 'This is an anonymous key, which adsb.lol does not allow on Cloudflare. Nothing was changed.'
  echo 'Use the key you requested at https://www.adsb.lol/request instead.'
  exit 1
fi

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
