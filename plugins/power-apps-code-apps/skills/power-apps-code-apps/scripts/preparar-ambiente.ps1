# =====================================================================
#  Preparar a máquina (Windows) para publicar Power Apps Code Apps
#
#  O que faz, nesta ordem:
#   1. Usa o que já estiver instalado (Node.js, Git).
#   2. Se faltar, tenta instalar do jeito normal (winget).
#   3. Só se não der (sem permissão, winget ausente/bloqueado), usa versões
#      portáteis (ZIP) na pasta do usuário, sem administrador.
#   4. Testa a conexão HTTPS do Node. Se um proxy corporativo estiver
#      inspecionando o tráfego, configura, nesta ordem:
#         a) Node 22+  -> NODE_OPTIONS=--use-system-ca (preservando o que já existe)
#         b) qualquer  -> NODE_EXTRA_CA_CERTS com os certificados raiz do Windows
#         c) npm       -> cafile e, se houver proxy no Windows, proxy/https-proxy
#         d) Git       -> http.sslBackend schannel
#   5. Instala a CLI do Power Apps (pa) e confere tudo.
#
#  Como usar: COLE este conteúdo numa janela do PowerShell.
#  (Salvo como .ps1, pode ser bloqueado pela política de execução.)
#  Pode rodar de novo sem duplicar nada.
# =====================================================================

& {   # bloco único: colado no terminal, roda inteiro e pode parar com 'return'

$preferirPortatil = $false   # $true = pula o winget e vai direto para os portáteis
$instalarGit      = $true    # a Microsoft lista o Git como pré-requisito

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Test-Cmd($c) { [bool](Get-Command $c -ErrorAction SilentlyContinue) }

function Reset-PathFromRegistry {
    $m = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $u = [Environment]::GetEnvironmentVariable("Path", "User")
    $env:Path = "$m;$u"
}

# Compara caminho por caminho (não por substring), para não confundir
# C:\Users\x\node com C:\Users\x\node-v22.
function Add-UserPath($dir) {
    $norm = $dir.TrimEnd('\')
    $cur = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($null -eq $cur) { $cur = "" }
    $found = $false
    foreach ($p in ($cur -split ';')) {
        if ($p -and ($p.TrimEnd('\') -ieq $norm)) { $found = $true }
    }
    if (-not $found) {
        if ($cur.Trim() -eq "") { $novo = $dir } else { $novo = "$dir;$cur" }
        [Environment]::SetEnvironmentVariable("Path", $novo, "User")
    }
    $inSession = $false
    foreach ($p in ($env:Path -split ';')) {
        if ($p -and ($p.TrimEnd('\') -ieq $norm)) { $inSession = $true }
    }
    if (-not $inSession) { $env:Path = "$dir;$env:Path" }
}

# Acrescenta uma flag ao NODE_OPTIONS sem apagar o que a pessoa já tinha
# (ex.: --max-old-space-size). Este era um bug da versão anterior deste script.
function Add-NodeOption($flag) {
    $cur = [Environment]::GetEnvironmentVariable("NODE_OPTIONS", "User")
    if ($null -eq $cur) { $cur = "" }
    if ($cur -like "*$flag*") {
        $novo = $cur.Trim()
    } elseif ($cur.Trim() -eq "") {
        $novo = $flag
    } else {
        $novo = ($cur.Trim() + " " + $flag)
        Write-Host "  (NODE_OPTIONS já tinha '$($cur.Trim())'; acrescentando, não substituindo)"
    }
    [Environment]::SetEnvironmentVariable("NODE_OPTIONS", $novo, "User")
    $env:NODE_OPTIONS = $novo
}

function Get-FileSafe($url, $destino, $descricao) {
    try {
        Write-Host "Baixando $descricao..."
        Invoke-WebRequest $url -OutFile $destino -UseBasicParsing -ErrorAction Stop
        return $true
    } catch {
        Write-Host "ERRO ao baixar $descricao : $($_.Exception.Message)"
        Write-Host "  Pode ser proxy, VPN ou bloqueio de rede. Instale manualmente ou fale com a TI."
        return $false
    }
}

function Install-ViaWinget($id, $comando) {
    if ($preferirPortatil -or -not (Test-Cmd winget)) { return $false }
    Write-Host "Tentando instalar $id pelo winget (pode pedir permissão)..."
    try {
        winget install --id $id -e --accept-source-agreements --accept-package-agreements
    } catch {
        Write-Host "  winget falhou: $($_.Exception.Message)"
    }
    Reset-PathFromRegistry
    return (Test-Cmd $comando)
}

# Exporta os certificados raiz e intermediários do Windows para um PEM único.
# É o que o Node precisa quando não tem --use-system-ca.
function Export-WindowsCaPem($caminho) {
    try {
        $sb = New-Object System.Text.StringBuilder
        $n = 0
        $lojas = @("Cert:\LocalMachine\Root", "Cert:\CurrentUser\Root", "Cert:\LocalMachine\CA", "Cert:\CurrentUser\CA")
        foreach ($loja in $lojas) {
            $certs = Get-ChildItem $loja -ErrorAction SilentlyContinue
            foreach ($c in $certs) {
                $b64 = [Convert]::ToBase64String($c.RawData, [Base64FormattingOptions]::InsertLineBreaks)
                [void]$sb.AppendLine("-----BEGIN CERTIFICATE-----")
                [void]$sb.AppendLine($b64)
                [void]$sb.AppendLine("-----END CERTIFICATE-----")
                $n++
            }
        }
        if ($n -eq 0) { return $false }
        [IO.File]::WriteAllText($caminho, $sb.ToString(), (New-Object System.Text.UTF8Encoding $false))
        Write-Host "  $n certificados do Windows exportados para $caminho"
        return $true
    } catch {
        Write-Host "  Não foi possível exportar os certificados: $($_.Exception.Message)"
        return $false
    }
}

function Test-NodeHttps {
    $js = "fetch('https://login.microsoftonline.com/common/v2.0/.well-known/openid-configuration')" +
          ".then(()=>process.exit(0)).catch(e=>{console.error((e.cause&&e.cause.code)||e.message);process.exit(1)})"
    node -e $js 2>&1 | Out-Null
    return ($LASTEXITCODE -eq 0)
}

# ---------- 1. Node.js ----------
if (Test-Cmd node) {
    Write-Host "Node.js já instalado: $(node -v)"
} elseif (-not (Install-ViaWinget "OpenJS.NodeJS.LTS" "node")) {
    Write-Host "Usando Node.js portátil (ZIP)..."
    $nodeDir = Join-Path $env:USERPROFILE "node"
    if (-not (Test-Path (Join-Path $nodeDir "node.exe"))) {
        try {
            $idx = Invoke-RestMethod "https://nodejs.org/dist/index.json" -UseBasicParsing -ErrorAction Stop
            $ver = ($idx | Where-Object { $_.lts } | Select-Object -First 1).version
        } catch {
            Write-Host "ERRO: não consegui consultar as versões do Node ($($_.Exception.Message))."
            Write-Host "  Instale o Node.js LTS manualmente em https://nodejs.org e rode isto de novo."
            return
        }
        $zip = Join-Path $env:TEMP "node-$ver-win-x64.zip"
        $tmp = Join-Path $env:TEMP "node-extract"
        if (-not (Get-FileSafe "https://nodejs.org/dist/$ver/node-$ver-win-x64.zip" $zip "Node $ver")) { return }
        try {
            if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
            Write-Host "Descompactando (pode levar alguns minutos)..."
            Expand-Archive $zip -DestinationPath $tmp -Force -ErrorAction Stop
            if (Test-Path $nodeDir) { Remove-Item $nodeDir -Recurse -Force }
            Move-Item (Join-Path $tmp "node-$ver-win-x64") $nodeDir -ErrorAction Stop
        } catch {
            Write-Host "ERRO ao preparar o Node portátil: $($_.Exception.Message)"
            return
        } finally {
            Remove-Item $zip -Force -ErrorAction SilentlyContinue
            Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
    Add-UserPath $nodeDir
}

if (-not (Test-Cmd node)) {
    Write-Host "ERRO: Node.js indisponível. Se apareceu 'acesso negado', a execução está bloqueada (fale com a TI)."
    return
}

$nodeMajor = 0
try { $nodeMajor = [int]((node -v).TrimStart("v").Split(".")[0]) } catch { }
if ($nodeMajor -lt 22) {
    Write-Host "AVISO: Node $(node -v) é antigo. Recomendado: LTS atual (22+)."
    Write-Host "  Atenção: a flag --use-system-ca não existe antes da 22; aqui será usado NODE_EXTRA_CA_CERTS."
}

# Pasta das CLIs globais do npm no PATH (o instalador oficial já faz; o portátil não)
try {
    $npmPrefix = (npm.cmd config get prefix 2>$null)
    if ($npmPrefix) {
        $npmPrefix = ($npmPrefix | Select-Object -Last 1).ToString().Trim()
        if ($npmPrefix -and (Test-Path $npmPrefix)) { Add-UserPath $npmPrefix }
    }
} catch {
    Write-Host "AVISO: não consegui ler o prefix do npm; siga e confira o PATH no final."
}

# ---------- 2. Git ----------
if ($instalarGit) {
    if (Test-Cmd git) {
        Write-Host "Git já instalado: $(git --version)"
    } elseif (-not (Install-ViaWinget "Git.Git" "git")) {
        Write-Host "Usando Git portátil (MinGit)..."
        $gitDir = Join-Path $env:USERPROFILE "git"
        if (-not (Test-Path (Join-Path $gitDir "cmd\git.exe"))) {
            $asset = $null
            try {
                $rel = Invoke-RestMethod "https://api.github.com/repos/git-for-windows/git/releases/latest" `
                        -Headers @{ "User-Agent" = "powershell" } -UseBasicParsing -ErrorAction Stop
                $asset = $rel.assets | Where-Object { $_.name -match '^MinGit-[\d.]+-64-bit\.zip$' } | Select-Object -First 1
            } catch {
                Write-Host "AVISO: não consegui consultar o GitHub ($($_.Exception.Message))."
                Write-Host "  O Git é opcional para publicar. Instale depois em https://git-scm.com se precisar."
            }
            if ($asset) {
                $zip = Join-Path $env:TEMP $asset.name
                if (Get-FileSafe $asset.browser_download_url $zip $asset.name) {
                    try {
                        if (Test-Path $gitDir) { Remove-Item $gitDir -Recurse -Force }
                        Expand-Archive $zip -DestinationPath $gitDir -Force -ErrorAction Stop
                        Add-UserPath (Join-Path $gitDir "cmd")
                    } catch {
                        Write-Host "AVISO: falha ao extrair o MinGit: $($_.Exception.Message)"
                    } finally {
                        Remove-Item $zip -Force -ErrorAction SilentlyContinue
                    }
                }
            }
        } else {
            Add-UserPath (Join-Path $gitDir "cmd")
        }
    }
}

# ---------- 3. Proxy corporativo (só se necessário) ----------
$pemPath = Join-Path $env:USERPROFILE ".power-apps-ca.pem"
$conexaoOk = Test-NodeHttps

if ($conexaoOk) {
    Write-Host "Conexão HTTPS do Node: OK (nenhum ajuste de certificado necessário)."
} else {
    Write-Host "O Node não conseguiu conexão HTTPS. Investigando proxy com inspeção de certificado..."

    # (a) Node 22+: usar a loja de certificados do Windows
    if ($nodeMajor -ge 22) {
        Write-Host "Tentando --use-system-ca..."
        $antes = $env:NODE_OPTIONS
        if ([string]::IsNullOrEmpty($antes)) { $env:NODE_OPTIONS = "--use-system-ca" }
        else { $env:NODE_OPTIONS = "$antes --use-system-ca" }
        if (Test-NodeHttps) {
            Write-Host "Resolvido com --use-system-ca. Gravando para o usuário."
            $env:NODE_OPTIONS = $antes
            Add-NodeOption "--use-system-ca"
            $conexaoOk = $true
        } else {
            $env:NODE_OPTIONS = $antes
        }
    }

    # (b) Qualquer versão: exportar os certificados do Windows e apontar NODE_EXTRA_CA_CERTS
    if (-not $conexaoOk) {
        Write-Host "Tentando NODE_EXTRA_CA_CERTS com os certificados do Windows..."
        if (Export-WindowsCaPem $pemPath) {
            $antesCa = $env:NODE_EXTRA_CA_CERTS
            $env:NODE_EXTRA_CA_CERTS = $pemPath
            if (Test-NodeHttps) {
                Write-Host "Resolvido com NODE_EXTRA_CA_CERTS. Gravando para o usuário."
                [Environment]::SetEnvironmentVariable("NODE_EXTRA_CA_CERTS", $pemPath, "User")
                $conexaoOk = $true
            } else {
                $env:NODE_EXTRA_CA_CERTS = $antesCa
            }
        }
    }

    if ($conexaoOk) {
        # (c) npm tem configuração PRÓPRIA: a do Node não serve para o "npm install".
        Write-Host "Configurando o npm (ele não usa a configuração do Node)..."
        if (Test-Path $pemPath) {
            npm.cmd config set cafile $pemPath 2>&1 | Out-Null
        }
        try {
            $ie = Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings" -ErrorAction Stop
            if ($ie.ProxyEnable -eq 1 -and $ie.ProxyServer) {
                $px = $ie.ProxyServer
                if ($px -notlike "http*") { $px = "http://$px" }
                Write-Host "  Proxy do Windows detectado ($px); gravando no npm."
                npm.cmd config set proxy $px 2>&1 | Out-Null
                npm.cmd config set https-proxy $px 2>&1 | Out-Null
            }
        } catch { }

        # (d) Git
        if (Test-Cmd git) { git config --global http.sslBackend schannel }
    } else {
        Write-Host "AVISO: ainda sem conexão. Pode ser bloqueio de rede/VPN ou proxy que exige autenticação."
        Write-Host "  Veja a seção de erros do guia (§7.1 e §9) e, se preciso, fale com a TI."
    }
}

# ---------- 4. CLI do Power Apps ----------
Write-Host "`nInstalando a CLI do Power Apps..."
npm.cmd install --global "@microsoft/power-apps-cli"
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERRO: 'npm install --global' falhou."
    Write-Host "  Causas comuns: proxy sem configuração NO NPM (npm config set proxy/https-proxy/cafile),"
    Write-Host "  ou sem permissão de escrita na pasta global (npm config get prefix)."
    Write-Host "  Veja o guia §7.1."
}

# ---------- 5. Conferência ----------
Write-Host "`n--- Conferência (abra um terminal novo se algo não for encontrado) ---"
node -v
npm.cmd -v
if ($instalarGit -and (Test-Cmd git)) { git --version } elseif ($instalarGit) { Write-Host "git: não encontrado (opcional para publicar)" }
if (Test-Cmd pa.cmd) { pa.cmd --version } else { Write-Host "pa: não encontrado - abra um terminal NOVO e rode 'pa.cmd --version'" }

Write-Host "`nPróximos passos: 'pa.cmd auth login' e depois 'pa.cmd auth status' para conferir a conta."
Write-Host "Pré-requisitos que dependem do administrador: code apps ativados no ambiente, papel de"
Write-Host "criador (Environment Maker), licença para quem usa e permissões nas fontes de dados."
}
