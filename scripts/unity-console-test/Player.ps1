param(
    [Parameter(Mandatory)][string]$Zip,
    [ValidateSet(720,1080)][int]$Height = 1080,
    [switch]$Reduced,
    [switch]$Measure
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
$options = "-gsgCheck -screen-fullscreen 0 -screen-width $width -screen-height $Height -logFile `"$log`""
if ($Reduced) { $options += ' -gsgReduced' }
if ($Measure) { $options += ' -gsgMeasure' }
Write-Output $out
$process = Start-Process -FilePath $exe -WorkingDirectory $out -ArgumentList $options -WindowStyle Hidden -PassThru
if (!$process.WaitForExit(300000)) {
    $process.Kill()
    throw "Timeout: $log"
}
$result = Get-Content -LiteralPath $log
$result | Select-String '\[Console\]|Exception|shader is not supported|Missing Script' | ForEach-Object { $_.Line }
$expected = if ($Measure) { "\[Console\] ${width}x${Height} .*FPS" } else { '\[Console\] PASS' }
if ($process.ExitCode -ne 0 -or !($result -match $expected) -or
    ($result -match 'Exception:|Missing Script|shader is not supported|Failed to load player|Failed to capture screen shot')) {
    throw "Player-Test fehlgeschlagen: $log"
}
if ($Measure) { return }
Add-Type -AssemblyName System.Drawing
foreach ($name in '01-Start','02-Spiele','03-Modus','03-Figuren','04-Wahl','05-VS','06-Kombos','07-Kampf','10-Kampf','12-Ergebnis') {
    $shot = [Drawing.Image]::FromFile((Join-Path $out "Pruefung/$name.png"))
    try {
        if ($shot.Width -ne $width -or $shot.Height -ne $Height) { throw "$name $($shot.Width) x $($shot.Height)" }
        $colors = foreach ($x in 1..64) { foreach ($y in 1..36) { $shot.GetPixel($x*$width/65,$y*$Height/37).ToArgb() } }
        if (($colors | Sort-Object -Unique).Count -lt 5) { throw "Leeres Bild: $name" }
    } finally { $shot.Dispose() }
}
Write-Output "OK $width x $Height"
