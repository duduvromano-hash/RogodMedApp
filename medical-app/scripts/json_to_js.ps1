$jsonPath = "d:\AISTUDIO\word\medical-app\database.json"
$jsPath = "d:\AISTUDIO\word\medical-app\data.js"

$content = Get-Content -Path $jsonPath -Raw -Encoding UTF8
$jsContent = "window.MED_DB = " + $content + ";"

Set-Content -Path $jsPath -Value $jsContent -Encoding UTF8
Write-Host "Converted database.json to data.js successfully."
