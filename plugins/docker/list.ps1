if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { exit 0 }
function Item($t, $d, $c) { [Console]::Out.WriteLine("$t`t$d`t$c") }
docker ps -a --format '{{.Names}} {{.State}} {{.Image}}' 2>$null | ForEach-Object {
  $name, $state, $image = $_ -split ' ', 3
  if ($name -notmatch '^[A-Za-z0-9_.][A-Za-z0-9_.-]*$') { return }
  if ($state -eq 'running') {
    Item "${name}: shell" $image "docker exec -it $name sh"
    Item "${name}: logs" $image "docker logs -f --tail 100 $name"
    Item "${name}: stop" $image "docker stop $name"
  } else {
    Item "${name}: start" "$state · $image" "docker start $name"
    Item "${name}: logs" "$state · $image" "docker logs --tail 100 $name"
  }
}
