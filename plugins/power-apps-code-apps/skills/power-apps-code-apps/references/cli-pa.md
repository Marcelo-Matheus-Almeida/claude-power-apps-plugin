# CLI `pa` — referência de comandos (code apps)

Pacote: `@microsoft/power-apps-cli` (binário `pa`). Instale global:
`npm install --global @microsoft/power-apps-cli`.

**No Windows use `pa.cmd`** — funciona mesmo com a política de execução do PowerShell bloqueada.
No macOS/Linux, `pa`.

Conferido em dez/2026 contra
https://learn.microsoft.com/power-apps/developer/code-apps/reference/cli
**Se um comando recusar uma flag, consulte `pa <comando> --help` e a doc** — esta lista tem data.

> A CLI antiga `pac code` (Power Platform CLI) está marcada como *preview* e será descontinuada,
> sem data anunciada. Use `pa`.

---

## Autenticação

| Comando | Para quê |
|---|---|
| `pa auth login [--account CONTA]` | Entrar (abre o navegador) |
| `pa auth status [--json]` | **Ver a conta ativa** — rode isto antes de investigar `Environment not found` |
| `pa auth switch --account CONTA` | Trocar de conta (tenant pessoal × corporativo) |
| `pa auth logout` | Sair |

## Ciclo de vida do app

| Comando | Para quê |
|---|---|
| `pa app init [--display-name NOME] [--environment-id ID] [--description TEXTO] [--build-path ./dist] [--file-entry-point ARQUIVO] [--app-type CodeApp\|MobileApp] [--app-url URL] [--cloud NUVEM]` | Criar o app no ambiente e gerar `power.config.json` |
| `pa app run [--port PORTA] [--local-app-url URL]` | **Subir o host do Power Apps local.** Imprime um link `localhost` e um **Local Play** — use o Local Play |
| `pa app push [--solution-id ID] [--non-interactive]` | Publicar o conteúdo de `--build-path` |
| `pa app share --principal EMAILS [--access play\|edit]` | Compartilhar (e-mails ou object IDs do Entra, separados por vírgula; padrão `play`) |

Notas:
- `--environment-id` é o **ID do Ambiente**, não o ID da Organização.
- `--cloud` importa em tenants soberanos (GCC, China etc.).
- `--app-type MobileApp` existe; sobre suporte real no player mobile, veja guia §1.1.
- `pa app init` **não** tem `--region` (a antiga `pac code init` tinha).
- Rode `pa app init` **uma vez**. Guarde `power.config.json` e `.power/`; repetir o `init` cria app
  duplicado. Para outro ambiente, veja guia §7.5.

## Configurações do app

| Comando | Para quê |
|---|---|
| `pa app get-settings [--json]` | Ver as configurações atuais |
| `pa app set-setting --show-header true\|false` | Mostrar/esconder o cabeçalho do Power Apps |
| `pa app set-setting --customize-request-access true\|false` | Personalizar a tela de "pedir acesso" |
| `pa app set-setting --request-access-title "TÍTULO"` | Título (máx. 100 caracteres; exige `--customize-request-access`) |
| `pa app set-setting --request-access-message "MENSAGEM"` | Mensagem (máx. 1.000 caracteres; gravada como `messageBody`) |

Os valores vão para `appSettings` no `power.config.json`. **Rode `pa app push` depois** para aplicar.
Personalizar o texto **não concede acesso** — para isso, `pa app share`.

## Fontes de dados

```
pa app add data-source --connector <id|nome> [--as table|action] [--connection-id ID]
                       [--connection-ref REF] [--solution-id ID] [--dataset DATASET]
                       [--table TABELA] [--org-url URL] [--procedure NOME]
```

| Fonte | Exemplo |
|---|---|
| Dataverse | `pa app add data-source --connector dataverse --table abc12_pessoas` |
| SQL (tabela) | `pa app add data-source --connector shared_sql --connection-id ID --table Clientes` |
| SQL (stored procedure) | `pa app add data-source --connector shared_sql --connection-id ID --as action --procedure sp_Resumo` |
| SharePoint (lista) | `pa app add data-source --connector shared_sharepointonline --connection-id ID --dataset https://contoso.sharepoint.com/sites/X --table Lista` |
| Office 365 Users | `pa app add data-source --connector shared_office365users --as action` |

- `--connector` aceita o identificador (`shared_sql`) ou o nome de exibição (`"SharePoint"`).
- `--table` é **repetível**.
- **Excel Online (Business e OneDrive) não é suportado.**
- Conectores personalizados: não documentados para code apps até dez/2026.

| Comando | Para quê |
|---|---|
| `pa app refresh data-source [--name NOME] [--json]` | Reler o esquema depois de mudar colunas (sem `--name`, atualiza todas) |

Gera: `src/generated/models/`, `src/generated/services/`,
`.power/schemas/appschemas/dataSourcesInfo.ts` e atualiza `power.config.json`.
**Confira o que foi gerado no projeto** antes de importar — os caminhos variam por tipo de conector.

## Conexões

| Comando | Para quê |
|---|---|
| `pa connection list` | Listar conexões do ambiente (pegar o `--connection-id`) |
| `pa connection create` | Criar conexão (ex.: `shared_sql`, `shared_sharepointonline`, `shared_office365`, `shared_teams`) |

Conexões são **por ambiente**. Ao promover para outro ambiente, use referência de conexão
(`--connection-ref`) — veja guia §7.5.

---

## Sequência típica

```powershell
npm.cmd install
pa.cmd auth login
pa.cmd auth status                                  # confirme a conta
pa.cmd app init --display-name "Meu App" --environment-id ID --build-path ./dist
pa.cmd app add data-source --connector dataverse --table NOME_LOGICO
pa.cmd app run                                      # testar pelo link Local Play
npm.cmd run build
pa.cmd app push
```

Atualizações seguintes: `npm.cmd run build` + `pa.cmd app push`.
