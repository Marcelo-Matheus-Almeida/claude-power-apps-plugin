/* Entrada do code app (HTML/JS puro ou código legado).
   Contexto do usuário + fontes de dados. O código do app é carregado DEPOIS,
   por import dinâmico, para que window.powerApps já exista quando ele rodar.

   Identificadores em inglês de propósito: este arquivo vai para o projeto de
   qualquer pessoa. Traduza as MENSAGENS, não os nomes.

   Em React/Vue/TS NÃO use este padrão de globais — veja assets/template-react/. */
import { getContext } from "@microsoft/power-apps/app";
import { getClient } from "@microsoft/power-apps/data";

// Gerado por "pa app add data-source" (Dataverse). Se ainda não existir, a
// compilação funciona e o app avisa em vez de quebrar.
// Confira o caminho real gerado no seu projeto: conectores tabulares geram
// classes em src/generated/services/ em vez disto.
const modules = import.meta.glob("/.power/schemas/appschemas/dataSourcesInfo.ts", { eager: true });
const module_ = Object.values(modules)[0];
const dataSourcesInfo = module_ && (module_.dataSourcesInfo || module_.default);

// Dentro do player e no "Local Play" do `pa app run`, getContext() responde.
// Com `npm run dev` puro ele não resolve: o timeout evita a tela travada.
const context = Promise.race([
  getContext(),
  new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 10000)),
]).catch(() => null);

// Disponível para o resto do app (inclusive scripts legados que leem window.*)
window.powerApps = {
  context,                                    // Promise<IContext|null>: user.fullName, app.queryParams...
  dataSourcesInfo,                            // undefined = nenhuma fonte adicionada ainda
  client: dataSourcesInfo ? getClient(dataSourcesInfo) : null,

  // Nome real da fonte (ex.: "abc12_mytables") a partir de um trecho do nome.
  source(hint) {
    if (!dataSourcesInfo) return null;
    const key = Object.keys(dataSourcesInfo).find(
      (n) => n.toLowerCase().includes(String(hint).toLowerCase())
    );
    return key ? { name: key, primaryKey: dataSourcesInfo[key].primaryKey } : null;
  },

  // Prefixo do editor deduzido da primaryKey (ex.: "abc12_"), para montar nomes de coluna.
  prefix(hint) {
    const s = this.source(hint);
    if (!s || !s.primaryKey) return "";
    const m = s.primaryKey.match(/^(.*?_)/);
    return m ? m[1] : "";
  },
};

// Carregue aqui o código do app, em ordem (troque pelos arquivos reais).
// Ex.: import("./legacy/lib.js").then(() => import("./legacy/app.js"));
import("./app.js");
