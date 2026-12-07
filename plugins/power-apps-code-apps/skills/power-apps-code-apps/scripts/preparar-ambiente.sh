#!/usr/bin/env bash
# =====================================================================
#  Preparar a máquina (macOS / Linux) para publicar Power Apps Code Apps
#
#  Mesma ordem do script do Windows:
#   1. Usa o que já estiver instalado (Node.js, Git).
#   2. Se faltar, tenta o gerenciador de pacotes (brew, apt, dnf, pacman).
#   3. Se não der (sem sudo, sem gerenciador), orienta nvm na pasta do usuário.
#   4. Testa a conexão HTTPS do Node e, se falhar, explica o que ajustar
#      (Node, npm e Git são TRÊS configurações independentes).
#   5. Instala a CLI do Power Apps (pa) e confere tudo.
#
#  Como usar:  bash preparar-ambiente.sh
#  Pode rodar de novo sem duplicar nada. Não usa sudo sem avisar.
# =====================================================================
set -u

INSTALAR_GIT=1

tem() { command -v "$1" >/dev/null 2>&1; }

gerenciador() {
  if tem brew;   then echo brew;   return; fi
  if tem apt-get;then echo apt;    return; fi
  if tem dnf;    then echo dnf;    return; fi
  if tem pacman; then echo pacman; return; fi
  echo nenhum
}

instalar() { # instalar <pacote>
  local pm; pm="$(gerenciador)"
  case "$pm" in
    brew)   echo "Instalando $1 com brew..."; brew install "$1" ;;
    apt)    echo "Instalando $1 com apt (pode pedir sua senha)..."; sudo apt-get update -qq && sudo apt-get install -y "$1" ;;
    dnf)    echo "Instalando $1 com dnf (pode pedir sua senha)..."; sudo dnf install -y "$1" ;;
    pacman) echo "Instalando $1 com pacman (pode pedir sua senha)..."; sudo pacman -S --noconfirm "$1" ;;
    *)      echo "Nenhum gerenciador de pacotes encontrado."; return 1 ;;
  esac
}

testar_https() {
  node -e "fetch('https://login.microsoftonline.com/common/v2.0/.well-known/openid-configuration').then(()=>process.exit(0)).catch(e=>{console.error((e.cause&&e.cause.code)||e.message);process.exit(1)})" >/dev/null 2>&1
}

# ---------- 1. Node.js ----------
if tem node; then
  echo "Node.js já instalado: $(node -v)"
else
  instalar node || instalar nodejs || true
  if ! tem node; then
    echo "ERRO: Node.js não pôde ser instalado pelo gerenciador de pacotes."
    echo "  Sem permissão de administrador, instale na sua pasta com o nvm:"
    echo "    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh | bash"
    echo "    exec \$SHELL -l && nvm install --lts"
    echo "  Depois rode este script de novo."
    exit 1
  fi
fi

NODE_MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
if [ "${NODE_MAJOR:-0}" -lt 22 ] 2>/dev/null; then
  echo "AVISO: Node $(node -v) é antigo. Recomendado: LTS atual (22+)."
  echo "  A flag --use-system-ca não existe antes da 22; nesse caso use NODE_EXTRA_CA_CERTS."
fi

# ---------- 2. Git ----------
if [ "$INSTALAR_GIT" -eq 1 ]; then
  if tem git; then
    echo "Git já instalado: $(git --version)"
  else
    instalar git || echo "AVISO: Git não instalado (opcional para publicar; necessário para versionar)."
  fi
fi

# ---------- 3. Proxy corporativo (só se necessário) ----------
if testar_https; then
  echo "Conexão HTTPS do Node: OK (nenhum ajuste de certificado necessário)."
else
  echo "O Node não conseguiu conexão HTTPS — provável proxy com inspeção de certificado."
  RESOLVIDO=0
  if [ "${NODE_MAJOR:-0}" -ge 22 ] 2>/dev/null; then
    echo "Tentando --use-system-ca..."
    if NODE_OPTIONS="${NODE_OPTIONS:-} --use-system-ca" testar_https; then
      echo "Resolvido com --use-system-ca."
      echo
      echo "  Acrescente ao seu ~/.zshrc ou ~/.bashrc (SEM apagar o que já existir):"
      echo "    export NODE_OPTIONS=\"\${NODE_OPTIONS:-} --use-system-ca\""
      RESOLVIDO=1
    fi
  fi
  if [ "$RESOLVIDO" -eq 0 ]; then
    echo
    echo "Não resolvi automaticamente. Peça à TI o certificado raiz do proxy em PEM e configure os TRÊS:"
    echo "  1) Node:  export NODE_EXTRA_CA_CERTS=/caminho/raiz.pem"
    echo "  2) npm :  npm config set cafile /caminho/raiz.pem"
    echo "            npm config set proxy http://proxy:porta"
    echo "            npm config set https-proxy http://proxy:porta"
    echo "  3) Git :  git config --global http.sslCAInfo /caminho/raiz.pem"
    echo
    echo "O npm tem configuração PRÓPRIA: a do Node não serve para o 'npm install'."
    echo "Evite 'npm config set strict-ssl false' — desliga a verificação do certificado."
  fi
fi

# ---------- 4. CLI do Power Apps ----------
echo
echo "Instalando a CLI do Power Apps..."
if ! npm install --global @microsoft/power-apps-cli; then
  echo "ERRO: 'npm install --global' falhou."
  echo "  Se for permissão, mude a pasta global em vez de usar sudo:"
  echo "    mkdir -p \"\$HOME/.npm-global\" && npm config set prefix \"\$HOME/.npm-global\""
  echo "    export PATH=\"\$HOME/.npm-global/bin:\$PATH\"   # acrescente ao ~/.zshrc ou ~/.bashrc"
  echo "  Se for proxy, veja a seção acima (npm tem config própria)."
fi

# ---------- 5. Conferência ----------
echo
echo "--- Conferência (abra um terminal novo se algo não for encontrado) ---"
node -v
npm -v
if tem git; then git --version; else echo "git: não encontrado (opcional para publicar)"; fi
if tem pa; then pa --version; else echo "pa: não encontrado — abra um terminal NOVO e rode 'pa --version'"; fi

echo
echo "Próximos passos: 'pa auth login' e depois 'pa auth status' para conferir a conta."
echo "Pré-requisitos que dependem do administrador: code apps ativados no ambiente, papel de"
echo "criador (Environment Maker), licença para quem usa e permissões nas fontes de dados."
