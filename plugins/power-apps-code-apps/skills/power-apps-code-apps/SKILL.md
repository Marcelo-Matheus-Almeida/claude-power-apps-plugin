---
name: power-apps-code-apps
description: Adapt and publish existing web apps (HTML/JS, React, Vue, any static front-end) as Power Apps Code Apps using the npm-based Power Apps CLI (pa), Vite, Dataverse, SQL, SharePoint and Office 365 connectors — including preparing the machine (Node.js, Git, CLI, corporate proxy certificates). Use whenever someone wants to publish, migrate, host, or adapt a site, web page, dashboard, or tool to Power Apps; mentions code apps, pa app init, pa app run, pa app push, pa auth, power.config.json, dataSourcesInfo, or reading Dataverse/SQL/SharePoint from JavaScript; or hits errors like fetch failed, Environment not found, vite is not recognized, or npx.ps1 blocked, even if they never say code app. Adapta e publica sites no Power Apps (code apps).
---

# Power Apps Code Apps — adaptar e publicar web apps

Roteiro para transformar um web app em code app e publicá-lo. O detalhe de cada fase está em
`references/guia-completo.md`; a lista de comandos da CLI está em `references/cli-pa.md`.
Leia a seção indicada quando chegar nela.

**Responda e escreva a interface no idioma da pessoa.** O código dos assets usa identificadores em
inglês de propósito, para servir a qualquer projeto; não traduza nomes de função ou de variável.

## Princípio: não presuma nada

Cada pessoa tem uma máquina, uma rede e um ambiente diferentes. **Pergunte ou verifique**:
sistema operacional, o que já está instalado, se pode instalar programas, se há proxy corporativo,
qual o **ID do ambiente** do Power Platform, **onde estão os dados hoje** (Dataverse, SQL,
SharePoint, Excel, API própria) e se há restrições de ferramentas (ex.: não poder usar Python).
Nunca reutilize IDs, nomes de tabela ou configurações de exemplos.

**Versões mudam.** Antes de fixar dependências, confirme o que está atual:
`npm view @microsoft/power-apps version`, idem para `@microsoft/power-apps-cli` e
`@microsoft/power-apps-vite`. Se um comando falhar, confira
https://learn.microsoft.com/power-apps/developer/code-apps/reference/cli

## Fluxo de trabalho

### 0. Preparar a máquina (guia §7.1)

Verifique primeiro: `node -v`, `npm -v`, `git --version`, `pa --version`. Depois, nesta ordem:

1. **Instalação normal:** instaladores oficiais ou gerenciador de pacotes
   (Windows `winget install OpenJS.NodeJS.LTS` / `Git.Git`; macOS `brew install node git`).
2. **Portáteis, só se a instalação normal não for possível:** Node em ZIP e MinGit na pasta do usuário,
   com as pastas (e a pasta global do npm) no PATH do usuário.
3. CLI: `npm install --global @microsoft/power-apps-cli`.
4. **Proxy, só se falhar** (`fetch failed`, erro de certificado): guia §7.1 — ajuste Node, **npm** e Git.
   O passo que mais falha atrás de proxy é o `npm install --global`, e ele precisa da config do npm,
   não só da do Node.

Scripts prontos para **colar** no terminal: `scripts/preparar-ambiente.ps1` (Windows) e
`scripts/preparar-ambiente.sh` (macOS/Linux). Eles usam o que já existe, tentam o gerenciador de
pacotes, caem para portáteis, testam a conexão e só mexem em certificado se precisar.

Pré-requisitos de acesso, que só o administrador resolve: code apps ativados no ambiente, papel de
criador, licença para quem usa (guia §1), permissões nas tabelas/fontes de dados.

### 1. Diagnóstico, antes de mudar código (guia §2)

Procure no projeto e mostre à pessoa uma tabela "o que o app usa → para onde vai":
`fetch`/`axios`, `localhost`/portas, back-end próprio, login próprio, dados embutidos,
CDNs/Google Fonts, rotas por caminho, `localStorage`, scripts que publicam `window.X`.

Regra que decide tudo: **code app é só front-end estático**, e **os arquivos publicados ficam num
endereço público sem restrição por IP**. Back-end vira Dataverse, Power Automate ou conector; dado
sensível nunca vai no pacote. Se o app depende da máquina local (arquivos em disco, scripts locais,
ponte em `localhost`), diga isso claramente antes de começar.

### 2. Estrutura (guia §3–§5)

- **React/Vue/TS:** mantenha o projeto e o plugin do framework; só acrescente `powerApps()` ao Vite.
  Use `assets/template-react/` como referência. É o caminho mais comum e mais bem suportado.
- **HTML/JS puro ou código legado:** use `assets/template/` — `src/main.js` expõe `window.powerApps`
  e carrega o app por **import dinâmico**, depois de tudo pronto. Não é preciso reescrever em React.
- Renomeie `gitignore.txt` para `.gitignore`. **Versione** `power.config.json` e `.power/`;
  se o repositório for público, lembre que eles contêm o ID do ambiente.

### 3. Dados (guia §6)

Pergunte **onde os dados estão hoje** e escolha a fonte antes de escrever código:

```powershell
pa.cmd app add data-source --connector dataverse --table NOME_LOGICO          # Dataverse
pa.cmd app add data-source --connector shared_sql --connection-id ID --table TABELA
pa.cmd app add data-source --connector shared_sharepointonline --connection-id ID --dataset SITE --table LISTA
pa.cmd app add data-source --connector shared_office365users --as action      # dados do usuário
```

- **Excel Online não é suportado** (nem Business, nem OneDrive). Quem tem a base em Excel precisa
  primeiro levá-la para Dataverse, SQL ou uma lista do SharePoint. Diga isso cedo.
- Dataverse: o cliente sai de `getClient(dataSourcesInfo)`, com
  `retrieveMultipleRecordsAsync`, `createRecordAsync`, `updateRecordAsync`, `deleteRecordAsync`,
  `uploadFileToRecord`, `downloadFileFromRecord`. **Sempre checar `success`.**
- Conectores tabulares e de ação geram **classes de serviço** em `src/generated/services/` e modelos
  em `src/generated/models/`: importe essas classes em vez de usar o cliente genérico.
- Depois de mudar colunas: `pa.cmd app refresh data-source --name NOME` (sem `--name`, atualiza tudo).
- Tabelas e colunas com nomes **sem acento**; o prefixo do editor sai da `primaryKey`.
- **Muitas linhas:** o padrão normal é paginar e filtrar no servidor — use `assets/lib/paging.js`
  (`fetchAllRecords`, `fetchPage`), com `filter`/`select`/`top` e virtualização na tela.
  Só considere o **snapshot compactado** (`assets/lib/snapshot.js`) se o app realmente precisar da
  base inteira em memória (busca instantânea, totais, árvores) **e** a tabela não precisar ser
  reaproveitada por Power BI ou outros apps. Pergunte antes; o padrão é a tabela normal.

### 4. Rodar local e publicar (guia §7.2–§7.5)

Peça o **ID do Ambiente** da pessoa (make.powerapps.com → engrenagem → Detalhes da sessão). Não
confunda com o ID da Organização, que aparece na mesma página.

```powershell
npm.cmd install
pa.cmd auth login                 # confira a conta: pa.cmd auth status
pa.cmd app init --display-name "Nome" --environment-id ID_DO_AMBIENTE --build-path ./dist
pa.cmd app add data-source --connector dataverse --table NOME_LOGICO   # se houver dados
pa.cmd app run                    # testa LOCAL com o host do Power Apps (contexto e dados reais)
npm.cmd run build
pa.cmd app set-setting --show-header false                             # opcional
pa.cmd app push
```

- **`pa app run` é o jeito de testar.** Ele sobe o host do Power Apps localmente e imprime um link
  "Local Play": é só nele que `getContext()` responde e as fontes de dados funcionam.
  `npm run dev` sozinho **nunca** enxerga dados — é a causa nº 1 de "a consulta não retorna nada".
- **Conta errada é um erro comum.** Antes de culpar o ID do ambiente, rode `pa.cmd auth status`;
  troque com `pa.cmd auth switch --account CONTA`.
- No Windows, as formas `.cmd` funcionam mesmo com a política de scripts bloqueada; no macOS e no
  Linux, use sem `.cmd`. Atualizações do código: só `build` + `push`.
- Compartilhar: `pa.cmd app share --principal email@dominio --access play`.
- Levar para outro ambiente (dev → prod) **não** é só repetir o `init`: veja guia §7.5.
- Prefira a CLI `pa` à antiga `pac code`.

### 5. Validar e entregar (guia §8)

- Teste pelo link **Local Play** do `pa app run` e, depois de publicar, no player.
- Teste o **app compilado** (`npm run build` + servir `dist/`), não só o fonte: bugs de empacotamento
  só aparecem aí.
- No player: janela anônima (cache) e conta de outra pessoa (permissões e licença).
- Confira que nenhum dado sensível foi parar em `dist/`.
- Entregue um `LEIA-ME.md` com tabelas a criar, permissões, comandos na ordem e erros comuns.
- Em correções pontuais, diga **qual arquivo substituir**; não reenvie o projeto inteiro.

## Erros frequentes (lista completa no guia §9)

| Sintoma | Causa provável → solução |
|---|---|
| App abre local mas **não retorna dados** | Usou `npm run dev` → usar `pa app run` e o link Local Play |
| `Environment ... not found` | Conta errada (`pa auth status`), ID da Organização no lugar do ID do Ambiente, ou `pac code` → `pa` com o ID certo |
| `fetch failed` no `pa auth login` | Proxy com inspeção HTTPS → guia §7.1 (Node + npm + Git) |
| `npm install -g` falha atrás de proxy | Falta config do **npm** → `npm config set proxy/https-proxy/cafile` |
| `npx.ps1 não pode ser carregado` | Política do PowerShell → usar `npx.cmd`/`npm.cmd`/`pa.cmd` |
| `'vite' não é reconhecido` | Faltou `npm install` (ou ele falhou em pasta do OneDrive) |
| Funciona numa janela e não em outra | Variável só de sessão → gravar como variável de usuário |
| `Cannot read properties of undefined` só no compilado | Script UMD/global → registrar sempre em `window` |
| Local Play não alcança o `localhost` | Chrome/Edge bloqueiam origem pública → permitir o acesso no aviso do navegador |
| Versão antiga no player | Cache → janela anônima ou Ctrl+F5 |

## Onde o Claude está rodando

- **Na máquina da pessoa (Claude Code ou similar):** pode verificar as ferramentas, rodar os comandos,
  ler os erros e corrigir. Login, permissões e licenças são da pessoa.
- **No chat:** monte e valide o projeto no sandbox e entregue em ZIP; a publicação acontece na
  máquina da pessoa, com os comandos do passo 4.
