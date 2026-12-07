# Como adaptar um site/web app para publicar como Power Apps Code App

> **Para a IA que está lendo:** este é o guia detalhado da skill `power-apps-code-apps`. Ele reúne
> o que funciona, o que não funciona e erros reais já enfrentados. Não presuma nada sobre a máquina,
> a rede ou o ambiente do Power Platform da pessoa: **pergunte ou verifique**.
>
> Base técnica conferida em dez/2026: SDK `@microsoft/power-apps` 1.6.x, plugin
> `@microsoft/power-apps-vite` 1.0.x, CLI `@microsoft/power-apps-cli` 1.4.x (comando `pa`).
> **Confirme as versões atuais** (`npm view @microsoft/power-apps version`) antes de fixar
> dependências, e confira a documentação em
> https://learn.microsoft.com/power-apps/developer/code-apps/
>
> A lista de comandos da CLI está em `cli-pa.md`, ao lado deste arquivo.

---

## 1. O que é um code app (e o que isso implica)

Um code app é um **front-end estático** (HTML, CSS, JS compilados numa pasta, normalmente `dist/`)
hospedado pelo Power Apps e executado dentro do player (`apps.powerapps.com/play/e/{env}/a/{app}`).
Ficou em disponibilidade geral em 05/02/2026.

| Característica | Consequência para a adaptação |
|---|---|
| Só front-end; não há servidor do app | Back-end próprio (Node/Express, PHP, .NET, PowerShell, `localhost`) precisa ser substituído |
| Login do usuário feito pelo Power Apps (Entra ID) | Remover telas/bibliotecas de login próprias; usar `getContext()` |
| Dados via conectores e Dataverse | Trocar `fetch`/`axios` para APIs próprias por fontes de dados do Power Apps |
| **Arquivos publicados ficam num endpoint público** e **não há restrição por IP** | **Nunca** colocar dados sensíveis, bases de pessoas, chaves ou senhas dentro do pacote. Para restringir por IP, use Acesso Condicional — o endpoint de hospedagem não suporta restrição de SAS por IP |
| Roda dentro do player (iframe) | Rotas por caminho (`/pagina/1`) não funcionam como num site; usar `#` ou estado interno |
| Políticas de segurança de conteúdo | Recursos externos (Google Fonts, CDNs, imagens remotas) podem ser bloqueados; empacotar tudo |
| Precisa de conexão ativa com o Power Platform | Não funciona offline |

### 1.1 Limitações documentadas (confira a lista atual na doc)

- **Não é suportado no Power Apps para Windows.**
- **Sem integração com o Git do Power Platform.**
- Ainda **sem Secure Implicit Connections**.
- Ainda **sem integração de dados do Power BI** (função `PowerBIIntegration`) — mas o app **pode** ser
  embutido em relatórios do Power BI pelo visual do Power Apps.
- **Sem integração com formulários do SharePoint.**
- **Excel Online (Business e OneDrive) ainda não é suportado** como fonte de dados.

> Sobre o **app mobile do Power Apps**: a doc atual só afirma a limitação para o Power Apps para
> Windows. A informação de que o player mobile não é suportado vem de resposta da Microsoft numa
> discussão do repositório `microsoft/PowerAppsCodeApps` (sem previsão). Ao mesmo tempo,
> `pa app init` aceita `--app-type MobileApp`. **Não afirme categoricamente**: diga que hoje o uso
> previsto é pelo navegador e que vale confirmar na doc se o cenário mobile for requisito.

### 1.2 Licenciamento (é custo; avise cedo)

Quem **usa** o app precisa de uma destas opções:

- licença **Power Apps Premium**;
- **pay-as-you-go** habilitado no ambiente;
- um **App Pass**;
- **auto-claim** (atribui uma licença premium automaticamente, se houver no tenant);
- licenças **Dynamics** que incluam direitos de uso do Power Apps.

O plano *per app* foi aposentado em 01/02/2026. A doc trata do usuário final; para quem cria,
confirme com o administrador.

### 1.3 Framework

Qualquer framework funciona (React, Vue, Svelte) **e também HTML/JS puro**. Não reescreva o app
em React só por causa do Power Apps. React/TypeScript é o caminho mais comum nos exemplos oficiais
(`https://github.com/microsoft/PowerAppsCodeApps`); JS puro é plenamente suportado pelo plugin Vite.

---

## 2. Fase 0 — Diagnóstico (fazer antes de alterar qualquer arquivo)

Levante e mostre ao usuário uma tabela com tudo que o app usa fora do navegador.

### 2.1 O que procurar no código

| Procurar | Por quê |
|---|---|
| `fetch(`, `axios`, `XMLHttpRequest`, `$.ajax`, `WebSocket`, `EventSource` | Chamadas externas que vão virar fonte de dados |
| `localhost`, `127.0.0.1`, portas (`:8080`, `:8787`...) | Dependência de servidor/ponte local: **não roda** no code app |
| Pastas `server/`, `api/`, `backend/`, arquivos `.php`, `.ps1`, `express`, `app.listen` | Back-end próprio |
| `msal`, `oidc`, `firebase/auth`, telas de login | Autenticação própria: remover |
| `localStorage`, `sessionStorage`, `indexedDB` | Só servem para preferência local; dados compartilhados vão para a fonte de dados |
| Arquivos de dados embutidos (`.json`, `.csv`, `data.js`, `window.DADOS = ...`) | Se tiver dado de pessoa ou sigiloso, **sai do pacote** |
| `https://` para CDNs, `fonts.googleapis.com`, imagens remotas | Empacotar localmente |
| `BrowserRouter`, `history.pushState` com caminhos, links absolutos `/rota` | Trocar por `HashRouter`/estado interno |
| `src="/..."`, `href="/..."` (caminhos absolutos) | Trocar por relativos ou deixar o Vite resolver |
| `window.XYZ = ...` em scripts clássicos, padrão UMD (`typeof module !== "undefined"`) | Quebra ao passar pelo empacotador (ver §9) |
| `process.env`, `.env` com segredos | Segredos não podem ir para o front-end |
| `window.open`, downloads via `<a download>` | Testar no player; podem se comportar diferente |

### 2.2 Para onde vai cada coisa

| No app original | Destino no code app |
|---|---|
| API REST própria (CRUD) | Tabela do **Dataverse**, banco **SQL** ou **lista do SharePoint** (ver §6.1) |
| Lógica de servidor (processar, enviar e-mail, integrar sistemas) | **Fluxo do Power Automate** chamado pelo app, ou conector existente |
| API externa que já existe (de outro sistema) | Conector pronto ou conector personalizado |
| Login próprio | Removido; usuário vem do `getContext()` |
| Base de dados embutida no front-end | Fonte de dados com permissão (ver §6) |
| **Planilha de Excel** | **Não há conector suportado.** Migrar a planilha para Dataverse, SQL ou lista do SharePoint antes |
| Arquivos estáticos (imagens, fontes, JS de bibliotecas) | Dentro do pacote (`dist/`) |
| Ponte local / PowerShell / acesso a arquivos do PC | Não existe equivalente direto; repensar com Power Automate/conectores, ou manter fora do Power Apps |

> Se o app depende essencialmente da máquina local (abrir programas, ler `C:\...`, scripts locais),
> diga isso ao usuário com clareza antes de começar: talvez ele não deva ir para o Power Apps.

---

## 3. Fase 1 — Estrutura do projeto

```
meu-app/
  index.html              # entrada; um <script type="module" src="/src/main.js">
  package.json
  vite.config.js
  src/
    main.js               # liga o app ao Power Apps (contexto, fontes de dados)
    generated/            # GERADO: models/ e services/ dos conectores (não editar à mão)
    ...código do app...
  .power/                 # GERADO pelo "pa app add data-source" (não apagar)
  power.config.json       # GERADO pelo "pa app init" (não apagar)
```

### 3.1 `package.json` mínimo

```json
{
  "name": "meu-app-powerapps",
  "private": true,
  "type": "module",
  "scripts": { "dev": "vite", "build": "vite build", "preview": "vite preview" },
  "dependencies": { "@microsoft/power-apps": "^1.6.0" },
  "devDependencies": { "@microsoft/power-apps-vite": "^1.0.13", "vite": "^7.3.0" }
}
```

> O plugin declara `vite >= 5.0.0` como peer, e o Vite já está na linha 8.x. O template fixa a 7.x
> porque é a faixa validada na prática; se subir para a 8.x, **rode `npm run build` e teste** antes
> de publicar. Confirme as versões atuais com `npm view <pacote> version`.

### 3.2 `vite.config.js`

```js
import { defineConfig } from "vite";
import { powerApps } from "@microsoft/power-apps-vite/plugin";

export default defineConfig({ plugins: [powerApps()] });
```

O plugin já configura caminhos relativos (`base: "./"`). Projetos React/Vue/TS: manter o plugin do
framework e acrescentar `powerApps()` na lista — ver `assets/template-react/`.

### 3.3 `index.html`

- Remover `<link>` para Google Fonts/CDNs; usar fontes do sistema ou arquivos locais.
- Remover `<script>` clássicos de dados embutidos.
- Deixar um único `<script type="module" src="/src/main.js"></script>`.
- CSS: importar no `main.js` (`import "./styles.css";`) ou manter `<link>` relativo.

### 3.4 Código legado com scripts clássicos (sem módulos)

Não é preciso reescrever. Padrão que funcionou:

```js
// src/main.js
import "./legacy/styles.css";
window.myRemoteSource = prepareSource();            // registrar ANTES do app rodar
import("./legacy/lib.js").then(() => import("./legacy/app.js"));  // import dinâmico, em ordem
```

Use **import dinâmico** quando o código legado precisa de algo definido antes. `import` estático
é içado (executa antes do resto do `main.js`).

**Modo duplo (opcional).** Desde que exista `pa app run` (§7.3), não é mais *necessário* manter o app
funcionando fora do Power Apps para conseguir testar. Ainda vale a pena quando o app tem vida própria
fora do Power Apps, ou quando se quer abrir o `index.html` sem subir nada: o código verifica se existe
a fonte remota (`window.myRemoteSource`) e, se não existir, usa o comportamento local original.
Se o app só vai viver dentro do Power Apps, **não** crie dois caminhos — é código a mais para manter.

---

## 4. Fase 2 — Contexto do usuário (substitui o login)

```js
import { getContext } from "@microsoft/power-apps/app";

const ctx = await getContext();
// ctx.user: fullName, userPrincipalName, objectId, tenantId, systemUserId
// ctx.app:  appId, environmentId, queryParams, dataverseOrgUrl, appUrl
```

- Dentro do player e no **Local Play** do `pa app run`, `getContext()` responde normalmente.
- **Fora do host** (abrindo o `index.html` ou só com `npm run dev`), ele não resolve. Se o app
  precisa funcionar nessa situação, embrulhe com timeout:

```js
const ctx = await Promise.race([
  getContext(),
  new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 10000)),
]).catch(() => null);
```

- **Parâmetros de link:** `ctx.app.queryParams` traz os parâmetros do endereço do player.
  Ex.: `...?matricula=123` → `ctx.app.queryParams.matricula`. Use isso no lugar de rotas por caminho
  para "link direto".
- Nunca trave a interface esperando o contexto sem dar retorno visual.

---

## 5. Fase 3 — Restrições que precisam ser respeitadas

1. **Dados sensíveis fora do pacote.** Tudo em `dist/` é público e sem restrição por IP. Dado de
   pessoa, base de colaboradores, valores, chaves de API: sempre numa fonte de dados com permissão.
2. **Sem recursos externos.** Fontes, ícones, bibliotecas: dentro do pacote (npm ou arquivo local).
3. **Rotas:** `#hash` ou estado interno. Nada de rotas que dependem do servidor.
4. **Armazenamento local** (`localStorage`/IndexedDB): só para preferências do próprio usuário
   (zoom, aba aberta). Nunca como fonte de verdade.
5. **Erros visíveis.** Sempre mostrar na tela, **no idioma da pessoa**, uma mensagem dizendo o que
   fazer (ex.: "a fonte de dados ainda não foi adicionada; rode X"). Depurar dentro do player é difícil.
6. **Segredos nunca no front-end.** Não há como esconder chave de API num code app; use conector
   ou Power Automate.

---

## 6. Fase 4 — Dados (Dataverse, SQL, SharePoint, conectores)

### 6.1 Escolher e adicionar a fonte

Pergunte **onde os dados estão hoje** antes de decidir. Conectores documentados:

| Fonte | Comando |
|---|---|
| Dataverse (nativo) | `pa.cmd app add data-source --connector dataverse --table NOME_LOGICO` |
| SQL Server / Azure SQL | `pa.cmd app add data-source --connector shared_sql --connection-id ID --table TABELA` |
| SQL — stored procedure | `pa.cmd app add data-source --connector shared_sql --connection-id ID --as action --procedure NOME` |
| Lista do SharePoint | `pa.cmd app add data-source --connector shared_sharepointonline --connection-id ID --dataset SITE --table LISTA` |
| Office 365 Users | `pa.cmd app add data-source --connector shared_office365users --as action` |

- `--connector` aceita o identificador (`shared_sql`) ou o nome de exibição (`"SharePoint"`).
- `--table` é repetível. Crie a conexão antes com `pa connection create` e pegue o id com
  `pa connection list`.
- **Excel Online não é suportado** — nem Business, nem OneDrive.
- Conectores personalizados: não documentados para code apps até dez/2026; confirme antes de prometer.

Isso gera arquivos que **precisam entrar na compilação**:
- `src/generated/models/` e `src/generated/services/` — classes por conector
  (ex.: `Office365UsersModel.ts`, `Office365UsersService.ts`);
- `.power/schemas/appschemas/dataSourcesInfo.ts` — o registro das fontes, usado pelo `getClient`;
- `power.config.json` é atualizado.

> A doc oficial descreve `src/generated/...`; o caminho `.power/schemas/appschemas/dataSourcesInfo.ts`
> está confirmado na prática e em exemplos da comunidade, mas não aparece nas páginas de referência.
> **Confira o que foi realmente gerado** no projeto antes de importar, em vez de supor o caminho.

Depois de mudar colunas da tabela: `pa.cmd app refresh data-source --name NOME_DA_FONTE`
(sem `--name`, atualiza todas), recompilar e publicar.

### 6.2 Usar o cliente de dados (Dataverse)

```js
import { getClient } from "@microsoft/power-apps/data";

// Descobre o arquivo gerado sem quebrar a compilação se ele ainda não existir
const mods = import.meta.glob("/.power/schemas/appschemas/dataSourcesInfo.ts", { eager: true });
const mod = Object.values(mods)[0];
const info = mod && (mod.dataSourcesInfo || mod.default);   // undefined = fonte não adicionada
const client = getClient(info);
// O nome da fonte é a chave do objeto info (ex.: "abc12_minhatabelas");
// info[nome].primaryKey traz o nome da coluna de ID (ex.: "abc12_minhatabelaid").
```

> Passe **o objeto gerado**, não uma cópia: bibliotecas que guardam a primeira instância recebida
> passam a trabalhar com a referência errada.

Para conectores **tabulares e de ação** (SQL, SharePoint, Office 365), use as classes geradas:

```js
import { Office365UsersService } from "./generated/services/Office365UsersService";
const me = await Office365UsersService.MyProfile();
```

Métodos do cliente Dataverse (todos retornam `{ success, data, error }`; **sempre checar `success`**):

| Método | Uso |
|---|---|
| `retrieveMultipleRecordsAsync(tabela, { select, filter, orderBy, top, skip, maxPageSize, skipToken, count, expand })` | Consultar |
| `retrieveRecordAsync(tabela, id, opcoes)` | Um registro |
| `createRecordAsync(tabela, registro)` | Criar |
| `updateRecordAsync(tabela, id, mudancas)` | Alterar |
| `deleteRecordAsync(tabela, id)` | Excluir |
| `uploadFileToRecord(tabela, id, coluna, nomeArquivo, dados)` | Enviar arquivo para coluna do tipo Arquivo |
| `downloadFileFromRecord(tabela, id, coluna)` | Baixar arquivo (retorna `Uint8Array`) |

Exemplos de opções: `orderBy: ["abc12_referencia desc", "createdon desc"]`,
`filter: "abc12_referencia eq '202610'"` (escapar aspas simples duplicando: `''`).

### 6.3 Nomes de tabela e coluna

- Use nomes **sem acento** ao criar tabelas/colunas; o nome lógico fica `prefixo_nome` (ex.: `abc12_pessoas`).
- O prefixo do editor varia por ambiente. Dá para deduzi-lo da `primaryKey` (`abc12_...id`).
- Centralize os nomes num `src/config.js` para o usuário ajustar sem mexer no resto.

### 6.4 Muitas linhas — o caminho normal é paginar

O Dataverse Web API devolve no máximo **5.000 linhas por página** (comportamento do Dataverse; não
está na doc de code apps). A resposta certa, na grande maioria dos casos, **não** é carregar tudo:

1. **Filtrar e projetar no servidor:** `filter`, `select` (só as colunas usadas), `top`, `orderBy`.
   Buscar 50 linhas que interessam é sempre melhor que buscar 50 mil e filtrar no navegador.
2. **Paginar** com `maxPageSize` + `skipToken`, mostrando progresso. Use
   `assets/lib/paging.js` (`fetchPage`, `fetchAllRecords`) — ele já faz o laço de `skipToken`,
   respeita um teto de segurança e aceita callback de progresso.
3. **Virtualizar a tabela na tela** (renderizar só as linhas visíveis) em vez de criar 50 mil nós DOM.
4. Agregações e totais: prefira calcular na origem (view do SQL, coluna calculada, fluxo) a trazer
   tudo para o navegador.

### 6.5 Snapshot compactado (exceção, não regra)

Só quando o app **realmente** precisa da base inteira em memória (busca instantânea sobre tudo,
totais cruzados, árvores) **e** a tabela não precisa ser lida por Power BI, outros apps ou conferência
linha a linha. **Pergunte antes.** O padrão continua sendo a tabela normal, com uma linha por registro.

Padrão para bases de dezenas de milhares de registros, em `assets/lib/snapshot.js`:
- Gerar a base → `JSON` → compactar com `CompressionStream("gzip")` (compressão típica de ~4x em JSON).
- Guardar num registro de uma tabela pequena, numa **coluna do tipo Arquivo**
  (`uploadFileToRecord`); o app baixa com `downloadFileFromRecord` e descompacta com
  `DecompressionStream("gzip")`.
- Se a coluna Arquivo não estiver disponível: base64 do gzip em partes de ~1.000.000 caracteres,
  uma por registro, numa coluna **Várias linhas de texto** com comprimento máximo **1048576**
  (o tipo "Texto" de uma linha só aceita até 4000). Colunas: `batch`, `part`, `parts`, `content`.
- Cada publicação é um lote novo. **Ordene por `createdon desc`**, nunca pelo nome do lote: ordenação
  de texto não corresponde à cronológica quando o rótulo muda.
- Ao publicar, se uma parte falhar, apagar as já gravadas; ao ler, ignorar lotes incompletos.
- **Limpe os lotes antigos** (`pruneSnapshots`), senão a tabela cresce sem parar.
- Atualização periódica pelo próprio app: carregar arquivo → prévia só para quem está publicando →
  botão "Publicar para todos".

### 6.6 Permissões

O acesso aos dados segue os **perfis de segurança do Dataverse** (ou as permissões da fonte):
- quem só consulta: Leitura na tabela (nível Organização);
- quem atualiza: Criar, Ler, Gravar, Excluir.

Sem isso o app abre, mas a consulta falha. Avise o usuário; normalmente é o administrador quem configura.
Compartilhar o app (`pa app share`) **não** concede permissão aos dados — são coisas separadas.

---

## 7. Fase 5 — Preparar a máquina, rodar e publicar

### 7.1 Ferramentas (uma vez por máquina)

Pré-requisitos da Microsoft: **Node.js LTS**, **Git**, um editor, e a CLI
(`npm install --global @microsoft/power-apps-cli`).

**Ordem de tentativa (não pule etapas):**
1. **Verificar o que já existe:** `node -v`, `npm -v`, `git --version`, `pa --version`.
2. **Instalar do jeito normal:** instaladores oficiais (nodejs.org, git-scm.com) ou gerenciador de
   pacotes (Windows: `winget install OpenJS.NodeJS.LTS` e `winget install Git.Git`;
   macOS: `brew install node git`; Linux: gerenciador da distro ou `nvm`).
3. **Só se não for possível** (sem administrador, instaladores bloqueados): versões **portáteis**
   na pasta do usuário (Node em ZIP; Git em MinGit ZIP), adicionando as pastas ao PATH do usuário
   e também a pasta global do npm (`npm config get prefix`).

Scripts que fazem essa sequência sozinhos: `scripts/preparar-ambiente.ps1` (Windows, para **colar**
no PowerShell) e `scripts/preparar-ambiente.sh` (macOS/Linux).

**Proxy corporativo (só se o teste falhar).** Se `pa auth login` der `fetch failed`, ou o Node não
conseguir HTTPS, provavelmente há um proxy que inspeciona o tráfego com certificado próprio.
São **três** configurações independentes — mexer só na do Node não basta:

- **Node:** variável de usuário `NODE_OPTIONS=--use-system-ca` (Node 22+). Em Node mais antigo essa
  flag **não existe e o processo nem inicia**: use `NODE_EXTRA_CA_CERTS` apontando para o certificado
  raiz exportado em PEM. Se a pessoa já tiver algo em `NODE_OPTIONS`, **acrescente**, não substitua.
- **npm** (é o que faz o `npm install --global` falhar):
  `npm config set proxy http://proxy:porta`, `npm config set https-proxy http://proxy:porta`,
  `npm config set cafile C:\caminho\raiz.pem`. Evite `strict-ssl false` — só como último recurso e
  temporariamente, porque desliga a verificação do certificado.
- **Git (Windows):** `git config --global http.sslBackend schannel`.

Se nem assim conectar: bloqueio de rede/VPN; só a TI resolve.

**Windows, observações práticas:**
- Se o PowerShell bloquear scripts (`npx.ps1 não pode ser carregado`), use `npm.cmd`, `npx.cmd`,
  `pa.cmd`. Funcionam sempre, então os comandos deste guia usam essa forma.
- Variáveis gravadas com `[Environment]::SetEnvironmentVariable(..., "User")` só valem em terminais
  **abertos depois**; na janela atual, defina também com `$env:...`.
- Evite projetos em pastas sincronizadas (OneDrive, Dropbox): o `node_modules` quebra a sincronização.

**Acesso (depende do administrador do Power Platform; não é resolvido por script):**
- code apps ativados no ambiente: Centro de administração → Gerenciar → Ambientes → o ambiente →
  Configurações → Produto → Recursos → "Power Apps code apps" → ativar e salvar
  (em escala: grupos e regras de ambiente);
- papel de criador (Environment Maker) no ambiente;
- licença para quem usa (ver §1.2);
- permissões nas tabelas/fontes de dados que o app usa.

### 7.2 Entrar com a conta certa

```powershell
pa.cmd auth login           # abre o navegador; use a conta do tenant do ambiente
pa.cmd auth status          # mostra a conta ativa
pa.cmd auth switch --account CONTA
pa.cmd auth logout
```

**Conta errada é causa frequente de `Environment ... not found` com o ID correto.** É comum a pessoa
ter duas contas (pessoal e corporativa, ou dois tenants). Rode `pa auth status` **antes** de
investigar o ID.

### 7.3 Descobrir o ambiente e rodar local

**Nunca reutilize um ID de ambiente de outra pessoa ou de exemplo.** Peça o da pessoa:
- make.powerapps.com → escolher o ambiente no canto superior direito → engrenagem →
  **Detalhes da sessão** → "ID do ambiente"; ou
- Centro de administração do Power Platform → Ambientes → ambiente → **ID do Ambiente**.

Atenção: a mesma página mostra o **ID da Organização** (do Dataverse), que é outro número.
O `pa app init` usa o **ID do Ambiente**. Confirme também que o ambiente tem Dataverse, se o app usar.

```powershell
npm.cmd install
pa.cmd app init --display-name "Nome do App" --environment-id ID_DO_AMBIENTE --build-path ./dist
pa.cmd app run              # sobe o host do Power Apps localmente
```

`pa app run [--port PORTA] [--local-app-url URL]` imprime **dois** links: um `localhost` e um
**"Local Play"** no domínio do Power Apps. **Use o Local Play**: é ele que carrega o app dentro do
host, com `getContext()` funcionando e as fontes de dados reais.

- `npm run dev` sozinho sobe só o Vite: o app abre, mas **as consultas não retornam nada**. É a
  explicação nº 1 para "adicionei a fonte e não vem dado".
- Chrome e Edge passaram a bloquear requisições de origem pública para `localhost`. Se o Local Play
  não alcançar o servidor, autorize no aviso do navegador.

### 7.4 Publicar

```powershell
pa.cmd app add data-source --connector dataverse --table NOME_LOGICO   # se usar dados
npm.cmd run build
pa.cmd app set-setting --show-header false    # opcional: esconde o cabeçalho do Power Apps
pa.cmd app push
```

(macOS/Linux: os mesmos comandos sem `.cmd`.)

- Atualizações do código: só `npm.cmd run build` e `pa.cmd app push`.
- **Guardar `power.config.json` e `.power/`** (versione-os). Sem eles, um novo `init` cria um app
  duplicado. Em repositório público, lembre que eles contêm o ID do ambiente.
- Esconder o cabeçalho só num link: acrescentar `?hideNavBar=true` ao endereço do player.
- Texto da tela de "pedir acesso":
  `pa.cmd app set-setting --customize-request-access true --request-access-title "..." --request-access-message "..."`
  (título até 100 caracteres, mensagem até 1.000). Depois, `pa app push`. Isso **não** concede acesso.
- Conferir o que está configurado: `pa.cmd app get-settings`.
- Compartilhar: `pa.cmd app share --principal email1,email2 --access play` (`--access edit` para
  coautoria), ou make.powerapps.com → Aplicativos → ⋯ → Compartilhar.

> Prefira a CLI `pa` à antiga `pac code`, marcada como preview e que será descontinuada (sem data
> anunciada). Há relatos de `pac code init` retornar "Environment ... not found" mesmo com o ID
> correto, enquanto a `pa` funciona.

### 7.5 Levar para outro ambiente (dev → teste → produção)

Ponto cego comum: `power.config.json` fixa **ambiente e app**. Repetir `pa app init` noutro ambiente
cria **outro app**, e é por isso que o guia manda guardar o arquivo. Hoje:

- **Não há integração com o Git do Power Platform** para code apps.
- `pa app push --solution-id ID` publica dentro de uma **solução**, e
  `pa app add data-source --solution-id ID` associa a fonte à solução — esse é o caminho para
  exportar/importar entre ambientes pelas ferramentas de solução.
- As conexões (`--connection-id`) são por ambiente: no ambiente de destino elas precisam existir, e
  normalmente se usa **referência de conexão** (`--connection-ref`).
- Sem solução, a rota prática é manter um `power.config.json` por ambiente (fora do controle de
  versão comum, ou por branch) e rodar `init` uma vez em cada.

**Diga isso ao usuário antes de publicar o primeiro app**, para ele decidir com consciência; migrar
depois dá mais trabalho. Se o cenário for crítico, confirme o procedimento atual na doc — esta é a
parte que mais muda.

---

## 8. Validação antes de entregar

1. `npm.cmd run build` sem erros.
2. **Testar pelo Local Play** do `pa app run`: contexto, fontes de dados e permissões reais.
3. **Testar o app compilado** (`npm run build` e servir a pasta `dist/`, ou `npm run preview`), não só
   o fonte: problemas de empacotamento só aparecem aí. O app deve mostrar mensagem clara, não tela branca.
4. Publicar e abrir no player em **janela InPrivate** (evita cache da versão antiga; Ctrl+F5 também ajuda).
5. Testar com a conta de **outra pessoa** (valida permissões e licença).
6. Conferir se nenhum dado sensível foi parar em `dist/` (procurar nomes, CPFs, valores, chaves).
7. Conferir o `.gitignore` antes de publicar o repositório (`.env`, `.env.local`, `node_modules`, `dist`).

---

## 9. Erros já vistos e solução

| Sintoma | Causa | Solução |
|---|---|---|
| App abre local, mas **nenhuma consulta retorna** | Subiu só o Vite (`npm run dev`) | Usar `pa app run` e abrir o link **Local Play** |
| `Environment '...' not found` | Conta errada no `pa`, ou ID da Organização no lugar do ID do Ambiente, ou CLI antiga | `pa auth status` / `pa auth switch`; conferir que é o ID do **Ambiente**; usar `pa`, não `pac code` |
| `'npx'/'npm' não é reconhecido` | Node não instalado ou fora do PATH | Instalar (ver §7.1); se portátil, incluir a pasta no PATH do usuário |
| `npx.ps1 não pode ser carregado...` | Política de execução do PowerShell | Usar `npx.cmd`, `npm.cmd`, `pa.cmd` |
| `'vite' não é reconhecido` ao compilar | Dependências não instaladas (ou `npm install` falhou em pasta sincronizada) | Projeto fora de OneDrive/Dropbox; `npm.cmd install`; conferir `node_modules\.bin\vite.cmd` |
| `TypeError: fetch failed` no `pa auth login` | Proxy corporativo com certificado próprio | `NODE_OPTIONS=--use-system-ca` (Node 22+) ou `NODE_EXTRA_CA_CERTS`; ver §7.1 |
| `npm install --global` falha atrás de proxy | Falta a configuração **do npm** (a do Node não serve) | `npm config set proxy/https-proxy/cafile`; ver §7.1 |
| `node: bad option: --use-system-ca` | Node anterior à 22 | Atualizar o Node, ou usar `NODE_EXTRA_CA_CERTS` |
| `SSL certificate problem` no Git | Proxy corporativo com certificado próprio | `git config --global http.sslBackend schannel` |
| `NodeJS file not found` no `pac code` | `pac code` também depende de Node | Usar a CLI `pa` |
| `power.config.json is required to push` | `init` não foi concluído | Rodar `pa.cmd app init` com sucesso antes |
| Comandos funcionam numa janela e não em outra | Variáveis definidas só na sessão (`$env:...`) | Gravar como variável de **usuário** e reabrir o terminal |
| `Cannot read properties of undefined (reading 'xyz')` só no app compilado | Script UMD/global (`if (module) module.exports = ... else window.X = ...`) é tratado como módulo pelo Vite e não registra o global | Registrar **sempre** no `window` e, além disso, em `module.exports` se existir |
| Local Play não alcança o `localhost` | Chrome/Edge bloqueiam requisição de origem pública para localhost | Autorizar no aviso do navegador |
| "O comprimento máximo deve ser entre 1 e 4000" | Coluna criada como Texto de uma linha | Usar **Várias linhas de texto** (até 1048576) |
| Snapshot volta desatualizado | Ordenação pelo nome do lote (texto), não por data | Ordenar por `createdon desc` |
| App publicado ainda mostra versão antiga | Cache do player | Janela InPrivate ou Ctrl+F5 |
| App abre, mas consulta falha para outros usuários | Falta perfil de segurança na tabela | Dar Leitura na tabela (ver §6.6) |
| Compartilhei o app e a pessoa não vê os dados | Compartilhar o app não dá permissão aos dados | Configurar o perfil de segurança da fonte (§6.6) |
| Dados do Excel não aparecem como opção | Excel Online não é suportado | Migrar para Dataverse, SQL ou lista do SharePoint (§2.2) |

---

## 10. Regras para a IA

- **Não presuma o ambiente.** Pergunte/verifique: sistema operacional, o que já está instalado,
  se pode instalar programas, se há proxy, qual o ID do ambiente, **onde estão os dados hoje**.
- **Confirme as versões atuais** dos pacotes antes de fixá-las; este guia tem data.
- **Instalação normal primeiro**; portáteis só quando a instalação normal não for possível.
- Ajustes de proxy/certificado **só quando o teste de conexão falhar** — e lembre que são três
  (Node, npm, Git).
- **Verifique a conta (`pa auth status`) antes de culpar o ID do ambiente.**
- **Teste com `pa app run` e o link Local Play**, não com `npm run dev`.
- Pergunte se a pessoa tem restrições de ferramentas (ex.: não pode usar Python) e respeite-as.
- Mostre o diagnóstico (Fase 0) e a decisão de onde ficam os dados **antes** de alterar o projeto.
- **Paginação antes de snapshot.** Só ofereça o snapshot compactado depois de descartar filtro,
  paginação e virtualização, e pergunte se a tabela precisa ser reaproveitada.
- Fale sobre dev → produção (§7.5) **antes** do primeiro `init`, não depois.
- Faça a menor mudança possível no código do app; concentre a integração em `src/main.js`,
  `src/config.js` e um módulo separado de acesso a dados.
- Em React/Vue/TS, **não** introduza o padrão de globais (`window.*`) do template de JS puro.
- Nunca coloque dados sensíveis no pacote; nunca deixe chaves/senhas no front-end.
- Entregue um `LEIA-ME.md` com: criação de tabelas (nomes sem acento, tipos, comprimentos),
  permissões necessárias, comandos de publicação na ordem e tabela de erros.
- Ao entregar uma correção pontual, diga **qual arquivo substituir** em vez de reenviar o projeto
  inteiro (para não sobrescrever `power.config.json` e `.power/`).
- **Responda no idioma da pessoa** e escreva as mensagens da interface nesse idioma; mantenha os
  identificadores do código em inglês.
