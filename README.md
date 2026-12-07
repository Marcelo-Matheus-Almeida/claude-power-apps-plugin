# Power Apps Code Apps — plugin do Claude Code

> 🇧🇷 **Documentation is in Brazilian Portuguese.** This is a Claude Code plugin that converts an
> existing web app into a Power Apps Code App. The AI itself replies in your language.

Um plugin do [Claude Code](https://claude.com/claude-code) que pega um site ou web app que **já
existe** — HTML/JS puro, React, Vue, qualquer front-end estático — e o transforma num **Power Apps
Code App** publicado no seu ambiente do Power Platform.

Não é um gerador de código: é um pacote de **skills** que ensina o Claude a fazer a conversão —
o que precisa mudar, por que, em que ordem, e como diagnosticar quando dá errado.

---

## O problema que ele resolve

Um code app é **só front-end estático**. Tudo o que um web app comum tem em volta precisa virar
outra coisa, e é aí que as migrações travam:

| O que o app tem hoje | Para onde vai |
|---|---|
| Back-end próprio (Node/Express, PHP, .NET, script em `localhost`) | Dataverse, Power Automate ou conector |
| Tela de login própria | Login do Power Apps (Entra ID), via `getContext()` |
| `fetch`/`axios` para API própria | Fontes de dados do Power Apps |
| Dados embutidos no pacote | Fonte de dados — **os arquivos publicados ficam num endereço público** |
| Google Fonts, CDNs, imagens remotas | Empacotados no projeto (a política de conteúdo pode bloquear) |
| Rotas por caminho (`/pagina/1`) | Hash ou estado interno — o app roda dentro de um iframe |

O plugin faz o diagnóstico do seu projeto, mostra essa tabela preenchida com o **seu** código,
planeja a adaptação, executa, testa localmente e publica.

---

## Instalação

Dois comandos dentro do Claude Code:

```
/plugin marketplace add Marcelo-Matheus-Almeida/claude-power-apps-plugin
/plugin install power-apps-code-apps@power-apps-tools
```

São três nomes diferentes e isso costuma confundir — então, explicitamente:

| | Nome | O que é |
|---|---|---|
| Repositório | `claude-power-apps-plugin` | este repositório no GitHub |
| Marketplace | `power-apps-tools` | o catálogo que o repositório publica |
| Plugin | `power-apps-code-apps` | o plugin que você instala |

Pelo terminal, o equivalente é
`claude plugin marketplace add Marcelo-Matheus-Almeida/claude-power-apps-plugin` seguido de
`claude plugin install power-apps-code-apps@power-apps-tools`.

---

## Como usar

A skill **dispara sozinha** quando o assunto é publicar no Power Apps. Não precisa decorar comando:
basta dizer *"quero publicar esse painel no Power Apps"* dentro da pasta do projeto.

Quando quiser ir direto a uma fase, há quatro comandos:

| Comando | O que faz |
|---|---|
| `/power-apps-code-apps:preparar-ambiente` | Verifica e prepara a máquina: Node.js, Git, CLI `pa` e, se precisar, proxy e certificados |
| `/power-apps-code-apps:adaptar [pasta]` | Diagnostica o projeto e planeja a adaptação, antes de mudar código |
| `/power-apps-code-apps:publicar [pasta]` | Compila, testa localmente com `pa app run` e publica |
| `/power-apps-code-apps:diagnosticar [erro]` | Pega uma mensagem de erro e propõe a correção |

### Exemplo de ponta a ponta

```
cd meu-painel
claude

> /power-apps-code-apps:preparar-ambiente
  → instala o que falta, testa a conexão e confirma: node, git, pa

> /power-apps-code-apps:adaptar
  → mostra a tabela "o que o app usa → para onde vai" e pergunta onde estão os dados

> quero usar a tabela do Dataverse, o ambiente é <ID>
  → estrutura o Vite, integra a fonte de dados, ajusta o código

> /power-apps-code-apps:publicar
  → pa app run para você conferir no player, depois npm run build e pa app push
```

No fim, o app está no `make.powerapps.com` do seu ambiente, pronto para compartilhar.

---

## O que vem dentro

```
plugins/power-apps-code-apps/
├─ commands/                     os quatro comandos acima
└─ skills/power-apps-code-apps/
   ├─ SKILL.md                   o roteiro, carregado sempre que a skill dispara
   ├─ references/
   │  ├─ guia-completo.md        o detalhe de cada fase + tabela de erros e correções
   │  └─ cli-pa.md               referência dos comandos da CLI pa
   ├─ scripts/
   │  ├─ preparar-ambiente.ps1   preparação da máquina no Windows
   │  └─ preparar-ambiente.sh    preparação da máquina no macOS/Linux
   └─ assets/
      ├─ template/               Vite + JS puro — bom para código legado, sem reescrever em React
      ├─ template-react/         Vite + React + TypeScript
      └─ lib/
         ├─ paging.js            paginação do Dataverse (o caminho normal para muitas linhas)
         └─ snapshot.js          snapshot compactado (a exceção; veja o guia §6.5)
```

O `guia-completo.md` é o coração do pacote: ele existe para o Claude **não inventar** flags de CLI,
nomes de API nem soluções que não funcionam no player.

---

## Fontes de dados

Funcionam: **Dataverse**, **SQL Server / Azure SQL**, **listas do SharePoint** e
**Office 365 Users**.

> ⚠️ **Excel Online (Business e OneDrive) ainda não é suportado** como fonte de dados de um code app.
> Se os seus dados estão numa planilha, eles precisam migrar antes — o plugin ajuda a planejar isso,
> mas não há como ler o Excel direto do app.

---

## Pré-requisitos

**No Power Platform** (só o administrador resolve):

- Ambiente com **code apps ativados** e você com papel de **Environment Maker**
- Permissão nas tabelas ou fontes de dados que o app vai ler
- **Licença para quem usa o app**: Power Apps Premium, pay-as-you-go no ambiente, App Pass,
  auto-claim, ou licença Dynamics com direitos de uso do Power Apps
  (o plano *per app* foi aposentado em 01/02/2026)

**Na máquina** — e o comando `preparar-ambiente` cuida desta parte:

- Node.js LTS e Git
- CLI `@microsoft/power-apps-cli` (o comando `pa`)
- Atrás de proxy corporativo, as três configurações que importam: Node, **npm** e Git

Nada vem pré-configurado: o ID do ambiente é pedido a você, sempre.

---

## Limitações conhecidas

Do **code app em si**, não do plugin:

- Não é suportado no **Power Apps para Windows**
- **Sem integração com o Git do Power Platform** — se o app vai precisar de dev → produção, leia o
  guia §7.5 **antes** do primeiro `pa app init`
- Sem Secure Implicit Connections
- Sem integração de dados do Power BI (`PowerBIIntegration`) — embora o app **possa** ser embutido
  em relatórios do Power BI pelo visual do Power Apps
- Sem integração com formulários do SharePoint
- Não funciona offline: precisa de conexão ativa com o Power Platform

A lista oficial e atualizada está na
[documentação da Microsoft](https://learn.microsoft.com/power-apps/developer/code-apps/).

---

## Contribuir

Issues e pull requests são bem-vindos — especialmente **erros reais** que você enfrentou e a
correção que funcionou: eles viram linhas na tabela de erros do guia, que é o que faz o plugin
acertar na segunda tentativa.

Ao reportar um erro, diga o sistema operacional, a versão da CLI (`pa --version`), o comando que
falhou e a mensagem completa. **Não cole IDs de ambiente, nomes de tabela internos nem dados reais.**

## Licença

MIT — veja [LICENSE](LICENSE).
