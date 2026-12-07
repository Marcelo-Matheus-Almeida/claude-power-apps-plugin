---
description: Verifica e prepara a máquina para publicar Power Apps Code Apps (Node.js, Git, CLI pa, proxy)
---

Use a skill `power-apps-code-apps` (passo 0 e guia §7.1) para preparar esta máquina.

1. Verifique o que já existe: `node -v`, `npm -v`, `git --version`, `pa --version` (no Windows, use as
   formas `.cmd` se a política de scripts bloquear).
2. Pergunte se a pessoa pode instalar programas. Tente a instalação normal primeiro; portáteis só se
   não for possível.
3. Entregue o script da skill para a pessoa **colar** no terminal:
   `scripts/preparar-ambiente.ps1` (Windows) ou `scripts/preparar-ambiente.sh` (macOS/Linux).
   Eles já seguem essa ordem e só ajustam certificados se o teste de conexão falhar.
4. Se houver proxy, lembre que são **três** configurações independentes — Node, **npm** e Git.
   O `npm install --global` é o passo que mais falha, e ele precisa da config do npm (guia §7.1).
5. Termine com a conferência das versões e com `pa auth login` seguido de `pa auth status`,
   para confirmar que a conta ativa é a do tenant certo.
6. Liste os pré-requisitos de acesso que dependem do administrador: code apps ativados no ambiente,
   papel de criador (Environment Maker), licença para quem usa e permissões nas fontes de dados.
