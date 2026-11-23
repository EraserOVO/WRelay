$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$webRoot = Join-Path $root "panel/web"
$sourceFiles = Get-ChildItem -LiteralPath $webRoot -File | Where-Object { $_.Extension -in ".html", ".js" }
$source = ($sourceFiles | ForEach-Object { [System.IO.File]::ReadAllText($_.FullName) }) -join "`n"
$characters = [System.Collections.Generic.SortedSet[string]]::new([System.StringComparer]::Ordinal)
foreach ($match in [regex]::Matches($source, "[\u3400-\u9FFF]")) {
    [void]$characters.Add($match.Value)
}

$mapping = [ordered]@{}
foreach ($character in $characters) {
    $converted = [Microsoft.VisualBasic.Strings]::StrConv(
        $character,
        [Microsoft.VisualBasic.VbStrConv]::TraditionalChinese
    )
    if ($converted -cne $character) { $mapping[$character] = $converted }
}

$json = ConvertTo-Json -InputObject $mapping -Compress
$content = "window.WRELAY_TRADITIONAL_MAP = $json;`n"
$output = Join-Path $webRoot "traditional-map.js"
[System.IO.File]::WriteAllText($output, $content, [System.Text.UTF8Encoding]::new($false))
Write-Output ("Wrote {0} character mappings to {1}" -f $mapping.Count, $output)
