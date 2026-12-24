param([Parameter(Mandatory)][string]$Player, [Parameter(Mandatory)][string]$Name)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path $PSScriptRoot
$assets = Join-Path $Player 'GSGConsole_Data/StreamingAssets/Console'
New-Item $assets -ItemType Directory -Force | Out-Null
# Windows Imaging Component converts the original web artwork for Unity's PNG loader.
foreach ($art in 'valley','island','golden-kombat','kart-adventure','tricky-tracks') {
    $source = Join-Path $root "src/assets/expedition/$art.webp"
    $image = [Windows.Media.Imaging.BitmapDecoder]::Create([uri]$source, 'PreservePixelFormat', 'OnLoad')
    $png = New-Object Windows.Media.Imaging.PngBitmapEncoder
    $png.Frames.Add($image.Frames[0])
    $stream = [IO.File]::Create((Join-Path $assets "$art.png"))
    try { $png.Save($stream) } finally { $stream.Dispose() }
}
Copy-Item -LiteralPath (Join-Path $root 'docs/minigames/console-start.txt') -Destination (Join-Path $Player 'START.txt')
$dest = Split-Path $Player
$zip = Join-Path $dest "$Name.zip"
$archive = [IO.Compression.ZipFile]::Open($zip, 'Create')
try {
    foreach ($file in (Get-ChildItem -LiteralPath $Player -Recurse -File)) {
        $path = $file.FullName.Substring($Player.Length + 1).Replace('\','/')
        if ($path -match 'BackUpThisFolder|DoNotShip|BurstDebugInformation|\.pdb$|\.mdb$') { continue }
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, "GSGConsole/$path", 'Fastest') | Out-Null
    }
} finally { $archive.Dispose() }
Write-Output $zip
