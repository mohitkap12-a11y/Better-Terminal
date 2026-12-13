$url = $env:BT_SETTING_URL
if ($url -notmatch '^https?://') { exit 0 }
$result = if ($env:BT_EXIT_CODE -eq '0') { 'finished' } else { "failed with exit $env:BT_EXIT_CODE" }
$text = "Command $result after $($env:BT_DURATION)s"
if ($env:BT_SETTING_INCLUDE_COMMAND -eq 'true') { $text = "${text}: $env:BT_COMMAND" }
$body = [Text.Encoding]::UTF8.GetBytes((@{ text = $text; content = $text } | ConvertTo-Json -Compress))
Invoke-RestMethod -Uri $url -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 10 | Out-Null
