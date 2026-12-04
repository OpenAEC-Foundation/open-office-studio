# Read already-loaded assembly metadata/files only. No type construction, cctor, Forms call or assembly load.
function Read-FrameworkIdentity496([long]$deadlineMs) {
 $started=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();$r=@{status='UNKNOWN';started=$started;deadline=[Math]::Min($deadlineMs,$started+1500);assemblies=@();timingPerturbation='Bounded readonly DLL hashing before input; no priming'}
 try{
  foreach($name in @('mscorlib','System.Windows.Forms')){
   if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $r.deadline){throw 'Shared actual-DLL identity deadline'}
   $found=@([AppDomain]::CurrentDomain.GetAssemblies()|Where-Object{$_.GetName().Name -ceq $name});if($found.Count -ne 1){throw 'Exactly one already-loaded target assembly required'};$assembly=$found[0];$location=$assembly.Location
   if(!$location -or ![IO.Path]::IsPathRooted($location)){throw 'Loaded assembly lacks actual rooted file location'}
   $before=Get-Item -LiteralPath $location -ErrorAction Stop;if($before.Length -le 0 -or $before.Length -gt 33554432){throw 'Bounded DLL size required'}
   $stream=[IO.File]::Open($location,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete);$hash=[Security.Cryptography.SHA256]::Create();$count=0
   try{$buffer=New-Object byte[] 65536;while($true){if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $r.deadline){throw 'Shared DLL hash deadline'};$n=$stream.Read($buffer,0,$buffer.Length);if(!$n){break};$count+=$n;if($count -gt 33554432){throw 'DLL grew beyond bound'};[void]$hash.TransformBlock($buffer,0,$n,$buffer,0)};[void]$hash.TransformFinalBlock([byte[]]@(),0,0);$digest=([BitConverter]::ToString($hash.Hash)).Replace('-','').ToLowerInvariant()}finally{$stream.Dispose();$hash.Dispose()}
   $after=Get-Item -LiteralPath $location -ErrorAction Stop;$version=[Diagnostics.FileVersionInfo]::GetVersionInfo($location)
   $r.assemblies+=,@{name=$name;fullName=$assembly.FullName;assemblyVersion=$assembly.GetName().Version.ToString();mvid=$assembly.ManifestModule.ModuleVersionId.ToString();location=$location;fileVersion=$version.FileVersion;productVersion=$version.ProductVersion;bytes=$count;sha256=$digest;fileStable=($before.Length -eq $after.Length -and $count -eq $after.Length -and $before.LastWriteTimeUtc -eq $after.LastWriteTimeUtc);beforeLength=$before.Length;afterLength=$after.Length;beforeWriteUtc=$before.LastWriteTimeUtc.ToString('o');afterWriteUtc=$after.LastWriteTimeUtc.ToString('o')}
  }
  if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge $r.deadline){throw 'Complete identity exceeded shared deadline'};$r.status='KNOWN';$r.finished=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();Assert-FrameworkIdentity496 $r
 }catch{$r.status='UNKNOWN';$r.error=$_.Exception.ToString()}
 $r.finished=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();return $r
}
