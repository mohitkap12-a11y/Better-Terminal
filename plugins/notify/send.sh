#!/bin/sh
url=$BT_SETTING_URL
case "$url" in https://*|http://*) ;; *) exit 0 ;; esac
if [ "${BT_EXIT_CODE:-0}" = 0 ]; then result="finished"; else result="failed with exit $BT_EXIT_CODE"; fi
text="Command $result after ${BT_DURATION}s"
# The *_JSON values arrive already escaped; strip their surrounding quotes to join them.
if [ "$BT_SETTING_INCLUDE_COMMAND" = true ]; then
  c=${BT_COMMAND_JSON#\"}; c=${c%\"}
  text="$text: $c"
fi
printf '{"text":"%s","content":"%s"}' "$text" "$text" |
  curl -sS -m 10 -o /dev/null -H 'Content-Type: application/json' --data-binary @- --url "$url"
