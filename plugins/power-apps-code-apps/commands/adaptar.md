---
description: Diagnostica o projeto atual e planeja a adaptação para Power Apps Code App
argument-hint: "[pasta do projeto]"
---

Use a skill `power-apps-code-apps` para adaptar o projeto em $ARGUMENTS (ou a pasta atual, se vazio).

1. Faça o diagnóstico (passo 1 da skill): tabela "o que o app usa → para onde vai".
2. Pergunte o que faltar:
   - **onde os dados estão hoje** (Dataverse, SQL, SharePoint, Excel, API própria) — se for Excel,
     avise já que não há conector suportado e que a base precisa migrar antes;
   - ID do Ambiente;
   - se o app vai precisar de ambientes separados (dev → produção), porque isso muda o `init` (guia §7.5);
   - restrições de ferramentas.
3. Identifique o tipo de projeto: React/Vue/TS usa `assets/template-react/`; HTML/JS puro ou código
   legado usa `assets/template/`. **Não** leve o padrão de globais (`window.*`) para React.
4. Mostre o plano e espere a confirmação antes de alterar arquivos.
5. Depois, siga os passos 2 a 5 da skill. Teste com `pa app run` e o link Local Play, não com
   `npm run dev`.
6. Entregue um `LEIA-ME.md` com tabelas a criar, permissões, comandos na ordem e erros comuns.
