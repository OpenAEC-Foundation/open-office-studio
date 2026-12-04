$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
# Compile declarations only. Do not invoke ANY declared user32/kernel32/native method here.
$parsed=@();foreach($name in @('native-saveas.ps1','win32-lane.ps1','dpi-policy.ps1','dpi-policy.test.ps1','dpi-scope.ps1','dpi-preflight.ps1','dpi-declarations.check.ps1','process-dpi-policy.ps1','framework-identity.ps1','process-dpi-policy.test.ps1','canonical-policy.ps1','canonical-policy.test.ps1','canonical-dpi.ps1')){
 $path=Join-Path $PSScriptRoot $name;$tokens=$null;$errors=$null
 [Management.Automation.Language.Parser]::ParseFile($path,[ref]$tokens,[ref]$errors)|Out-Null
 if($errors.Count){throw ($errors|ForEach-Object Message|Out-String)};$parsed+=,$name
}
$compiled=@();foreach($name in @('native-saveas.ps1','win32-lane.ps1','dpi-scope.ps1','canonical-dpi.ps1')){
 $source=[IO.File]::ReadAllText((Join-Path $PSScriptRoot $name));$blocks=[regex]::Matches($source,"(?s)Add-Type @'\r?\n(.*?)\r?\n'@")
 if($blocks.Count -ne 1){throw 'Exactly one native declaration block required'}
 Add-Type -TypeDefinition $blocks[0].Groups[1].Value;$compiled+=,$name
}
@{passed=$true;nativeApisInvoked=$false;classesCompiled=$compiled;parsed=$parsed;powerShell=$PSVersionTable.PSVersion.ToString();frameworkAssembly=[object].Assembly.FullName;x64=[IntPtr]::Size -eq 8;limits='Declaration compilation and PS parsing only. No PInvoke/DPI API/window/app/input execution; Windows trust/runtime baseline remains untested'}|ConvertTo-Json -Depth 10
