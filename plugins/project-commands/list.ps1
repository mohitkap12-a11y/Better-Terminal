# Prints: title <TAB> detail <TAB> command. Names are filtered so a project file cannot inject shell syntax.
function Safe($n) { $n -match '^[A-Za-z0-9_.:@/][A-Za-z0-9_.:@/-]*$' }
function Item($t, $d, $c) { [Console]::Out.WriteLine("$t`t$d`t$c") }

if (Test-Path package.json) {
  $pm = 'npm'
  if (Test-Path yarn.lock) { $pm = 'yarn' }
  if (Test-Path pnpm-lock.yaml) { $pm = 'pnpm' }
  if ((Test-Path bun.lockb) -or (Test-Path bun.lock)) { $pm = 'bun' }
  try {
    $scripts = (Get-Content package.json -Raw | ConvertFrom-Json).scripts
    if ($scripts) { foreach ($n in $scripts.PSObject.Properties.Name) { if (Safe $n) { Item $n "$pm script" "$pm run $n" } } }
  } catch { }
}
$make = 'GNUmakefile', 'makefile', 'Makefile' | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($make) {
  Get-Content $make | ForEach-Object { if ($_ -match '^([A-Za-z0-9_][A-Za-z0-9_./-]*)\s*:($|[^=])') { $Matches[1] } } |
    Select-Object -Unique | ForEach-Object { if (Safe $_) { Item $_ 'make target' "make $_" } }
}
if (Test-Path Cargo.toml) { foreach ($c in 'build', 'run', 'test') { Item "cargo $c" 'Rust' "cargo $c" } }
if (Test-Path go.mod) { Item 'go build' 'Go' 'go build ./...'; Item 'go test' 'Go' 'go test ./...' }
if (Test-Path Package.swift) { foreach ($c in 'build', 'run', 'test') { Item "swift $c" 'Swift package' "swift $c" } }
