---
description: Compila, testa e publica o code app no ambiente do Power Apps (build + push)
argument-hint: "[pasta do projeto]"
---

Use a skill `power-apps-code-apps` (passo 4 e guia §7.2–§7.5) para publicar o projeto em $ARGUMENTS
(ou a pasta atual, se vazio).

Antes de rodar qualquer coisa, confira nesta ordem e **pare no primeiro problema**:

1. **Conta:** `pa auth status`. Se não for a conta do tenant do ambiente, `pa auth switch --account ...`.
   Conta errada é causa frequente de `Environment ... not found` com o ID correto.
2. **Projeto já inicializado:** existe `power.config.json`? Se **sim**, NÃO rode `pa app init` de novo
   (cria app duplicado). Se **não**, peça o ID do Ambiente (não o ID da Organização) e rode o `init`.
3. **Dados sensíveis:** confirme que nada confidencial vai no pacote — `dist/` fica num endereço
   público sem restrição por IP.

Depois:

```
npm install
pa app run          # teste pelo link Local Play antes de publicar
npm run build
pa app push
```

- Use `.cmd` no Windows (`npm.cmd`, `pa.cmd`).
- Se for a primeira publicação, pergunte se quer esconder o cabeçalho
  (`pa app set-setting --show-header false`) e personalizar a tela de pedir acesso.
- Depois do push: abra no player em janela anônima e peça para alguém de outra conta testar
  (valida permissões e licença).
- Se o app tiver fontes de dados, lembre que compartilhar o app **não** dá permissão aos dados.

Ao final, informe a URL do player e o que ainda depende do administrador.
