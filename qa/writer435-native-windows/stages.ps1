$ErrorActionPreference='Stop'
pnpm install --frozen-lockfile
if($LASTEXITCODE -ne 0){throw 'Dependency install failed'}
node --test qa/writer435-native-windows/contracts.test.mjs
if($LASTEXITCODE -ne 0){throw 'Public contract checks failed'}
./qa/writer435-native-windows/input-layout.test.ps1
if(-not $?){throw 'Native input ABI/fixture pure checks failed'}
node qa/writer435-native-windows/main.mjs
if($LASTEXITCODE -ne 0){throw 'Native case failed'}
