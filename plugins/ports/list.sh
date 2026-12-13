#!/bin/sh
# One line per listening port: "port pid name".
listening() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP -sTCP:LISTEN -Fpcn 2>/dev/null | awk '
      /^p/ { pid = substr($0, 2) }
      /^c/ { name = substr($0, 2); gsub(/[^A-Za-z0-9_. -]/, "", name) }
      /^n/ { port = $0; sub(/.*:/, "", port); print port, pid, name }'
  elif command -v ss >/dev/null 2>&1; then
    ss -Hltnp 2>/dev/null | awk '{
      port = $4; sub(/.*:/, "", port)
      if (match($0, /pid=[0-9]+/)) {
        pid = substr($0, RSTART + 4, RLENGTH - 4)
        name = ""; if (match($0, /\(\("[^"]*"/)) name = substr($0, RSTART + 3, RLENGTH - 4)
        gsub(/[^A-Za-z0-9_. -]/, "", name)
        print port, pid, name
      } }'
  fi
}
listening | sort -n | awk '!seen[$1 " " $2]++' | while read -r port pid name; do
  case "$port$pid" in ''|*[!0-9]*) continue ;; esac
  printf ':%s %s\tpid %s · stop it\tkill %s\n' "$port" "$name" "$pid" "$pid"
done
