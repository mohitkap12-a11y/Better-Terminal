#!/bin/sh
command -v docker >/dev/null 2>&1 || exit 0
item() { printf '%s\t%s\t%s\n' "$1" "$2" "$3"; }
docker ps -a --format '{{.Names}} {{.State}} {{.Image}}' 2>/dev/null | while read -r name state image; do
  case "$name" in ''|-*|*[!A-Za-z0-9_.-]*) continue ;; esac
  if [ "$state" = running ]; then
    item "$name: shell" "$image" "docker exec -it $name sh"
    item "$name: logs" "$image" "docker logs -f --tail 100 $name"
    item "$name: stop" "$image" "docker stop $name"
  else
    item "$name: start" "$state · $image" "docker start $name"
    item "$name: logs" "$state · $image" "docker logs --tail 100 $name"
  fi
done
