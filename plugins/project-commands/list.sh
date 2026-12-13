#!/bin/sh
# Prints: title <TAB> detail <TAB> command. Names are filtered so a project file cannot inject shell syntax.
safe() { case "$1" in ''|-*|*[!A-Za-z0-9_.:@/-]*) return 1 ;; esac; }
item() { printf '%s\t%s\t%s\n' "$1" "$2" "$3"; }

if [ -f package.json ]; then
  pm=npm
  [ -f yarn.lock ] && pm=yarn
  [ -f pnpm-lock.yaml ] && pm=pnpm
  { [ -f bun.lockb ] || [ -f bun.lock ]; } && pm=bun
  # The keys of the top-level "scripts" object, read with a small JSON string scanner.
  awk '
    { s = s $0 "\n" }
    END {
      n = length(s); depth = 0; inside = 0
      for (i = 1; i <= n; i++) {
        c = substr(s, i, 1)
        if (c == "\"") {
          t = ""
          for (i++; i <= n; i++) {
            c = substr(s, i, 1)
            if (c == "\\") { t = t c substr(s, i + 1, 1); i++; continue }
            if (c == "\"") break
            t = t c
          }
          j = i + 1
          while (j <= n && substr(s, j, 1) ~ /[ \t\r\n]/) j++
          if (substr(s, j, 1) == ":") {
            if (depth == 1) last = t
            else if (inside && depth == 2) print t
          }
        } else if (c == "{" || c == "[") {
          depth++
          if (c == "{" && depth == 2 && last == "scripts") inside = 1
        } else if (c == "}" || c == "]") {
          if (inside && depth == 2) exit
          depth--
        }
      }
    }' package.json | while IFS= read -r name; do
    safe "$name" && item "$name" "$pm script" "$pm run $name"
  done
fi
for f in GNUmakefile makefile Makefile; do
  [ -f "$f" ] || continue
  sed -n 's/^\([A-Za-z0-9_][A-Za-z0-9_./-]*\)[[:space:]]*:\([^=].*\)\{0,1\}$/\1/p' "$f" | awk '!seen[$0]++' | while IFS= read -r name; do
    safe "$name" && item "$name" "make target" "make $name"
  done
  break
done
if [ -f Cargo.toml ]; then for c in build run test; do item "cargo $c" "Rust" "cargo $c"; done; fi
if [ -f go.mod ]; then item "go build" "Go" "go build ./..."; item "go test" "Go" "go test ./..."; fi
if [ -f Package.swift ]; then for c in build run test; do item "swift $c" "Swift package" "swift $c"; done; fi
exit 0
