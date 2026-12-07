/* Integração com o Power Apps, isolada num módulo.
   Em React/Vue/TS NÃO use globais (window.*) como no template de JS puro:
   importe daqui. Identificadores em inglês de propósito. */
import { getContext } from "@microsoft/power-apps/app";
import { getClient } from "@microsoft/power-apps/data";

/** Objeto gerado por "pa app add data-source" (conector Dataverse nativo).
 *  Se a fonte ainda não foi adicionada, fica undefined e a compilação não quebra.
 *
 *  ATENÇÃO: conectores tabulares e de ação (SQL, SharePoint, Office 365) geram
 *  CLASSES DE SERVIÇO em src/generated/services/. Nesse caso, importe a classe
 *  diretamente em vez de usar o cliente abaixo. Confira o que foi realmente
 *  gerado no seu projeto antes de assumir o caminho. */
const modules = import.meta.glob("/.power/schemas/appschemas/dataSourcesInfo.ts", { eager: true });
const loaded = Object.values(modules)[0] as
  | {
      dataSourcesInfo?: Record<string, { primaryKey?: string }>;
      default?: Record<string, { primaryKey?: string }>;
    }
  | undefined;

export const dataSourcesInfo = loaded && (loaded.dataSourcesInfo || loaded.default);

/** Cliente de dados do Dataverse. null enquanto nenhuma fonte foi adicionada:
 *  trate esse caso na interface, com uma mensagem clara. */
export const client = dataSourcesInfo ? getClient(dataSourcesInfo) : null;

/** Nome real da fonte a partir de um trecho (o prefixo do editor varia por ambiente). */
export function findSource(hint: string): { name: string; primaryKey: string } | null {
  if (!dataSourcesInfo) return null;
  const key = Object.keys(dataSourcesInfo).find((n) =>
    n.toLowerCase().includes(hint.toLowerCase())
  );
  if (!key) return null;
  return { name: key, primaryKey: dataSourcesInfo[key].primaryKey ?? "" };
}

/** Prefixo do editor deduzido da primaryKey (ex.: "abc12_"). */
export function sourcePrefix(hint: string): string {
  const s = findSource(hint);
  if (!s?.primaryKey) return "";
  const m = s.primaryKey.match(/^(.*?_)/);
  return m ? m[1] : "";
}

/** Contexto do usuário.
 *  Dentro do player e no "Local Play" do `pa app run`, resolve normalmente.
 *  Com `npm run dev` puro, não resolve — por isso o timeout. */
export async function loadContext(timeoutMs = 10000) {
  try {
    return await Promise.race([
      getContext(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), timeoutMs)
      ),
    ]);
  } catch {
    return null;
  }
}
