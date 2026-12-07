---
description: Diagnostica um erro de Power Apps Code App (CLI, build, player, dados) e propõe a correção
argument-hint: "[mensagem de erro ou descrição do sintoma]"
---

Use a skill `power-apps-code-apps` para diagnosticar: $ARGUMENTS

1. Compare o sintoma com a tabela de erros do `SKILL.md` e, se não bastar, com a lista completa do
   guia §9. Diga qual linha bateu.
2. Antes de propor qualquer mudança, **colete o estado** (não presuma):
   - `pa auth status` — a conta ativa é a do tenant do ambiente?
   - `pa --version`, `node -v`, `npm -v`
   - existe `power.config.json`? e `.power/`?
   - `pa app get-settings`, se o app já foi inicializado
   - o erro aconteceu com `npm run dev`, com `pa app run`, no build ou no player publicado?
3. Armadilhas que respondem a maioria dos casos:
   - **"adicionei a fonte e não vem dado"** → subiu só o Vite; use `pa app run` e o link Local Play.
   - **`Environment not found` com o ID certo** → conta errada, ou é o ID da Organização.
   - **`npm install -g` falha** → proxy sem configuração no **npm** (a do Node não serve).
   - **quebra só no compilado** → script UMD/global que o Vite tratou como módulo.
   - **outros usuários não veem dados** → falta perfil de segurança na tabela; compartilhar o app
     não concede acesso aos dados.
4. Proponha **a menor correção possível** e diga qual arquivo mudar. Só depois aplique, com
   confirmação se mexer em variáveis de ambiente, certificados ou configuração global.
5. Se o erro não estiver no guia, diga isso com franqueza e consulte
   https://learn.microsoft.com/power-apps/developer/code-apps/reference/cli antes de chutar flags.
