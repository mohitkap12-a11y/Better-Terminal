if (-not (Get-Command git -ErrorAction SilentlyContinue)) { exit 0 }
git rev-parse --is-inside-work-tree *> $null
if ($LASTEXITCODE -ne 0) { exit 0 }
function Item($t, $d, $c) { [Console]::Out.WriteLine("$t`t$d`t$c") }
$current = git symbolic-ref --quiet --short HEAD 2>$null
Item 'Status' 'git' 'git status'
Item 'Pull' 'git' 'git pull'
Item 'Push' 'git' 'git push'
Item 'Fetch' 'git' 'git fetch --all --prune'
git for-each-ref --sort=-committerdate --format='%(refname:short)' refs/heads 2>$null | ForEach-Object {
  if ($_ -ne $current -and $_ -match '^[A-Za-z0-9_./][A-Za-z0-9_./-]*$') { Item "Switch to $_" 'branch' "git switch $_" }
}
