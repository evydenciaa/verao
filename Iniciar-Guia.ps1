param([switch]$Preparar,[int]$Porta=4321)
Set-Location -LiteralPath $PSScriptRoot
$ErrorActionPreference = 'Stop'
if ($env:NVM_HOME -and (Test-Path -LiteralPath "$env:NVM_HOME\v24.20.0\node.exe")) {
 $env:Path = "$env:NVM_HOME\v24.20.0;$env:Path"
}
$env:PORT = "$Porta"
if (-not (Test-Path -LiteralPath 'node_modules/tsx')) {
 pnpm install --frozen-lockfile
 if ($LASTEXITCODE -ne 0) { throw 'Falha ao preparar dependências.' }
}
if ($Preparar -or -not (Test-Path -LiteralPath "$HOME/.verao-sc/latest.json")) {
 & node --import tsx packages/cli/guide.ts prepare
 if ($LASTEXITCODE -ne 0) { throw 'Confira os avisos da edição.' }
}
& node --import tsx packages/cli/guide.ts preview
