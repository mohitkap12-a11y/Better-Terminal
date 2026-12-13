Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Sort-Object LocalPort, OwningProcess -Unique | ForEach-Object {
    $id = [int]$_.OwningProcess
    if ($id -le 4) { return }
    $name = (Get-Process -Id $id -ErrorAction SilentlyContinue).ProcessName
    [Console]::Out.WriteLine(":$($_.LocalPort) $name`tpid $id · stop it`tStop-Process -Id $id")
  }
