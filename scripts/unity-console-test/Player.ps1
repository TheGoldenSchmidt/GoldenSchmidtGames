param(
    [Parameter(Mandatory)][string]$Zip,
    [ValidateSet(720,1080)][int]$Height = 1080,
    [switch]$Reduced
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = (Resolve-Path -LiteralPath $Zip).Path
$out = Join-Path (Split-Path $archive) ("Test " + $Height + " " + [guid]::NewGuid().ToString('N').Substring(0,6))
[IO.Compression.ZipFile]::ExtractToDirectory($archive, $out)
$player = Join-Path $out 'GSGConsole'
$exe = Join-Path $player 'GSGConsole.exe'
$log = Join-Path $out 'Player.log'
$width = [int]($Height * 16 / 9)
$options = "-batchmode -gsgCheck -screen-fullscreen 0 -screen-width $width -screen-height $Height -logFile `"$log`""
if ($Reduced) { $options += ' -gsgReduced' }
Write-Output $out
$process = Start-Process -FilePath $exe -WorkingDirectory $out -ArgumentList $options -WindowStyle Hidden -PassThru
if (!$process.WaitForExit(300000)) {
    $process.Kill()
    throw "Timeout: $log"
}
$result = Get-Content -LiteralPath $log
$result | Select-String '\[Console\]|Exception|shader is not supported|Missing Script' | ForEach-Object { $_.Line }
if ($process.ExitCode -ne 0 -or !($result -match '\[Console\] PASS') -or
    ($result -match 'Exception:|Missing Script|shader is not supported|Failed to load player')) {
    throw "Player-Test fehlgeschlagen: $log"
}
Write-Output "OK $width x $Height"
