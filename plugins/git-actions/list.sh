#!/bin/sh
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0
item() { printf '%s\t%s\t%s\n' "$1" "$2" "$3"; }
current=$(git symbolic-ref --quiet --short HEAD 2>/dev/null)
item Status "git" "git status"
item Pull "git" "git pull"
item Push "git" "git push"
item Fetch "git" "git fetch --all --prune"
git for-each-ref --sort=-committerdate --format='%(refname:short)' refs/heads 2>/dev/null | while IFS= read -r b; do
  [ "$b" = "$current" ] && continue
  case "$b" in ''|-*|*[!A-Za-z0-9_./-]*) continue ;; esac
  item "Switch to $b" "branch" "git switch $b"
done
