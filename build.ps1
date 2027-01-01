# Builds one upload ZIP per portal: .\build.ps1
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
node tools/loop.test.js
if ($LASTEXITCODE) { throw 'Tests failed' }
node tools/progress.test.js
if ($LASTEXITCODE) { throw 'Tests failed' }
node tools/portal.test.js
if ($LASTEXITCODE) { throw 'Tests failed' }
$sdks = @{
  crazygames = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'
  poki       = 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js'
}
foreach ($name in $sdks.Keys) {
  $out = "dist/$name"
  if (Test-Path $out) { Remove-Item $out -Recurse -Force }
  New-Item -ItemType Directory -Force $out | Out-Null
  Copy-Item src/* $out
  $html = [IO.File]::ReadAllText("$PSScriptRoot/src/index.html").Replace('<!--PORTAL-->', "<script src=`"$($sdks[$name])`"></script>")
  [IO.File]::WriteAllText("$PSScriptRoot/$out/index.html", $html)
  Compress-Archive "$out/*" "dist/wooloop-$name.zip" -Force
}
Get-ChildItem dist/*.zip | Select-Object Name, Length
