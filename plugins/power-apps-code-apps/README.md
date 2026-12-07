# Power Apps Code Apps (plugin do Claude Code)

Ajuda qualquer pessoa a adaptar um site ou web app existente (HTML/JS, React, Vue) e publicá-lo como
Power Apps Code App, usando a CLI `pa` da Microsoft, Vite e uma fonte de dados do Power Platform.

## O que faz

- **Prepara a máquina**: verifica Node.js, Git e a CLI `pa`; tenta a instalação normal primeiro e
  só usa versões portáteis quando não há permissão; atrás de proxy corporativo ajusta as **três**
  configurações que importam (Node, npm e Git), e só quando o teste de conexão falha.
- **Diagnostica o projeto**: mostra o que precisa mudar (back-end, login, dados embutidos, CDNs,
  rotas) e para onde cada parte vai.
- **Adapta e publica**: estrutura com o template Vite certo para o projeto (React/TS ou JS puro),
  integra a fonte de dados, testa localmente com `pa app run` e entrega um LEIA-ME com os comandos
  na ordem.

## Instalar

```
/plugin marketplace add Marcelo-Matheus-Almeida/claude-power-apps-plugin
/plugin install power-apps-code-apps@power-apps-tools
```

Repositório = `claude-power-apps-plugin`, marketplace = `power-apps-tools`, plugin =
`power-apps-code-apps`.

Com uma cópia local da pasta do marketplace, em vez do GitHub:

```
/plugin marketplace add C:\caminho\para\power-apps-tools
/plugin install power-apps-code-apps@power-apps-tools
```

## Uso

- A skill `power-apps-code-apps` é acionada sozinha quando o assunto é publicar no Power Apps.
- `/power-apps-code-apps:preparar-ambiente` — prepara a máquina.
- `/power-apps-code-apps:adaptar [pasta]` — diagnostica e planeja a adaptação.
- `/power-apps-code-apps:publicar [pasta]` — compila, testa localmente e publica.
- `/power-apps-code-apps:diagnosticar [erro]` — diagnostica um erro e propõe a correção.

## O que vem dentro

- `skills/power-apps-code-apps/SKILL.md` — o roteiro
- `references/guia-completo.md` — o detalhe de cada fase, com a tabela de erros reais
- `references/cli-pa.md` — a referência de comandos da CLI `pa`
- `scripts/` — preparação da máquina para Windows (`.ps1`) e macOS/Linux (`.sh`)
- `assets/template/` — Vite + JS puro (bom para código legado)
- `assets/template-react/` — Vite + React + TypeScript
- `assets/lib/paging.js` — paginação do Dataverse (o caminho normal para muitas linhas)
- `assets/lib/snapshot.js` — snapshot compactado (a exceção; veja o guia §6.5)

## Fontes de dados

Dataverse, SQL Server/Azure SQL, listas do SharePoint e Office 365 Users.
**Excel Online não é suportado** — uma base em planilha precisa migrar antes.

## Requisitos

Conta com acesso a um ambiente do Power Platform com code apps ativados e papel de criador
(Environment Maker). Quem **usa** o app precisa de licença Power Apps Premium, pay-as-you-go,
App Pass, auto-claim ou licença Dynamics com direitos de uso do Power Apps.
O ID do Ambiente é pedido a cada pessoa; nada vem pré-configurado.

> Não há integração com o Git do Power Platform para code apps. Se o app vai precisar de ambientes
> separados (dev → produção), leia o guia §7.5 **antes** do primeiro `pa app init`.

## Licença

MIT — veja [LICENSE](../../LICENSE).
