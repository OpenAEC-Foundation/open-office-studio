param([Parameter(Mandatory)][string]$HtmlFile,[Parameter(Mandatory)][string]$Receipt)
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted'){throw 'Only isolated hosted CI'}
Add-Type -AssemblyName System.Windows.Forms
$html=[IO.File]::ReadAllText($HtmlFile,[Text.Encoding]::UTF8)
$data=New-Object Windows.Forms.DataObject
$data.SetText('BOLD ITALIC tail',[Windows.Forms.TextDataFormat]::UnicodeText)
$data.SetData([Windows.Forms.DataFormats]::Html,$html)
[Windows.Forms.Clipboard]::SetDataObject($data,$true)
$read=[Windows.Forms.Clipboard]::GetDataObject()
$plain=$read.GetData([Windows.Forms.DataFormats]::UnicodeText)
$actual=$read.GetData([Windows.Forms.DataFormats]::Html)
if($plain -cne 'BOLD ITALIC tail' -or $actual -cne $html){throw 'Actual OS clipboard readback differs'}
@{plain=$plain;html=$actual;formats=@($read.GetFormats($false));observedAt=[DateTime]::UtcNow.ToString('o');realWindowsClipboard=$true} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $Receipt -Encoding utf8
