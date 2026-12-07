# Equivalente Windows do dev.sh: liga API + worker (backend) e o servidor de dev do
# Vite (frontend) numa janela só e abre o frontend no navegador padrão.
# Ctrl+C (ou fechar esta janela) derruba os três processos.
#
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\dev.ps1
#
# Diferença para o dev.sh: o encerramento é forçado (taskkill), então um job em voo
# no worker não volta para a fila na hora — o próximo start do worker recicla os
# jobs órfãos (`reciclar_jobs_orfaos`).
$ErrorActionPreference = 'Stop'

$Raiz = Split-Path -Parent $PSScriptRoot
$UrlFrontend = 'http://localhost:5173'
$Processos = @()

# Sem isto o Python do Windows usa cp1252 quando a saída é redirecionada e o log de
# título com símbolo (★, ♪) vira "Logging error".
$env:PYTHONUTF8 = '1'

# A pasta pode ser compartilhada com o Linux (dual-boot): o .venv de lá não serve no
# Windows e o `uv` o recriaria, então o ambiente do Windows mora em outra pasta.
$env:UV_PROJECT_ENVIRONMENT = '.venv-windows'

function Resolver-Executavel([string]$Nome) {
    $comando = Get-Command $Nome -ErrorAction SilentlyContinue
    if (-not $comando) {
        throw "'$Nome' não encontrado no PATH. Instale: uv (winget install astral-sh.uv), Node.js LTS e ffmpeg."
    }
    return $comando.Source
}

function Iniciar-Processo([string]$Titulo, [string]$Executavel, [string[]]$Argumentos, [string]$Pasta) {
    Write-Host "== $Titulo =="
    return Start-Process -FilePath $Executavel -ArgumentList $Argumentos `
        -WorkingDirectory $Pasta -NoNewWindow -PassThru
}

function Esperar-Url([string]$Url, [int]$Tentativas = 60) {
    for ($i = 0; $i -lt $Tentativas; $i++) {
        try {
            Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2 | Out-Null
            return $true
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    return $false
}

$uv = Resolver-Executavel 'uv'
$npm = Resolver-Executavel 'npm.cmd'
Resolver-Executavel 'ffmpeg' | Out-Null

# Sincroniza as dependências do frontend com este SO (binários nativos do rollup,
# esbuild e lightningcss são por plataforma). Sai rápido quando já está em dia.
Write-Host '== Dependências do frontend =='
Push-Location (Join-Path $Raiz 'frontend')
try { & $npm install --no-audit --no-fund } finally { Pop-Location }
Write-Host '== Dependências do backend =='
Push-Location (Join-Path $Raiz 'backend')
try {
    & $uv sync
    # Cria o banco (e a pasta) na primeira vez e aplica migrações novas depois de um pull.
    Write-Host '== Migrações do banco =='
    # `python -m alembic` e não o `alembic.exe`: a política de Controle de Aplicativo do
    # Windows bloqueia os launchers .exe do venv (erro 4551), mas libera o python.exe.
    & $uv run python -m alembic upgrade head
    if ($LASTEXITCODE -ne 0) { throw 'alembic upgrade head falhou (veja o erro acima).' }
} finally { Pop-Location }

try {
    $Processos += Iniciar-Processo 'API (http://127.0.0.1:8000)' $uv @('run', 'python', '-m', 'api') (Join-Path $Raiz 'backend')
    $Processos += Iniciar-Processo 'Worker' $uv @('run', 'python', '-m', 'worker') (Join-Path $Raiz 'backend')
    $Processos += Iniciar-Processo 'Frontend (vite dev)' $npm @('run', 'dev') (Join-Path $Raiz 'frontend')

    if (Esperar-Url $UrlFrontend) {
        Write-Host "== Abrindo $UrlFrontend =="
        # O WebGPU do player precisa de Chrome/Edge atualizado no navegador padrão.
        Start-Process $UrlFrontend
    } else {
        Write-Warning 'Frontend não respondeu em 30s — não abri o navegador.'
    }

    Wait-Process -Id ($Processos | ForEach-Object { $_.Id })
} finally {
    Write-Host "`nEncerrando..."
    foreach ($processo in $Processos) {
        if (-not $processo.HasExited) {
            # /T derruba a árvore (uv → python, npm → node).
            & taskkill.exe /T /F /PID $processo.Id 2>&1 | Out-Null
        }
    }
}
