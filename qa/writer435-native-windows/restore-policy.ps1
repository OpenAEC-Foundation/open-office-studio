param([Parameter(Mandatory)][string]$StateFile)
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted'){throw 'Only isolated hosted CI'}
if(-not (Test-Path -LiteralPath $StateFile)){throw 'Missing original policy receipt'}
$saved=Get-Content -LiteralPath $StateFile -Raw | ConvertFrom-Json
& ./scripts/runtime-webview2-ci.ps1 -Phase Restore -StateFile $StateFile
$key='HKLM:\Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
$name='open-office-studio.exe'
$actual=Get-ItemProperty -LiteralPath $key -Name $name -ErrorAction SilentlyContinue
if($saved.existed){
 if($null -eq $actual -or $actual.$name -cne $saved.value -or (Get-Item -LiteralPath $key).GetValueKind($name).ToString() -cne $saved.kind){throw 'Original policy readback differs'}
}elseif($null -ne $actual){throw 'Owned debug override remains'}
