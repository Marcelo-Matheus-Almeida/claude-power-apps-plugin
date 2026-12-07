/* ==========================================================
   Paginação do Dataverse em code apps.

   Este é o caminho NORMAL para muitas linhas. Só considere o snapshot
   compactado (snapshot.js) depois de descartar filtro, paginação e
   virtualização — veja o guia §6.4 e §6.5.

   O Dataverse devolve no máximo 5.000 linhas por página. Para mais que isso,
   repita a consulta com o skipToken que veio na página anterior.

   Identificadores em inglês de propósito: este arquivo vai para o projeto de
   qualquer pessoa. Traduza as MENSAGENS, não os nomes.
   ========================================================== */

const DEFAULT_PAGE_SIZE = 5000;

function errorMessage(result, fallback) {
  const e = result && result.error;
  return (e && (e.message || String(e))) || fallback;
}

/** Extrai o skipToken da resposta, cobrindo as formas que o SDK pode devolver. */
function readSkipToken(result) {
  if (!result) return null;
  if (result.skipToken) return result.skipToken;
  if (result.nextLink) {
    const m = String(result.nextLink).match(/[?&]\$skiptoken=([^&]+)/i);
    if (m) return decodeURIComponent(m[1]);
  }
  const d = result.data;
  if (d && !Array.isArray(d)) {
    if (d.skipToken) return d.skipToken;
    if (d["@odata.nextLink"]) {
      const m = String(d["@odata.nextLink"]).match(/[?&]\$skiptoken=([^&]+)/i);
      if (m) return decodeURIComponent(m[1]);
    }
  }
  return null;
}

function readRows(result) {
  const d = result && result.data;
  if (Array.isArray(d)) return d;
  if (d && Array.isArray(d.value)) return d.value;
  return [];
}

/**
 * Busca UMA página.
 * @returns {Promise<{rows: object[], skipToken: string|null}>}
 */
export async function fetchPage(client, table, options = {}) {
  const { skipToken, pageSize = DEFAULT_PAGE_SIZE, ...query } = options;
  const request = { ...query, maxPageSize: pageSize };
  if (skipToken) request.skipToken = skipToken;

  const result = await client.retrieveMultipleRecordsAsync(table, request);
  if (!result || !result.success) {
    throw new Error(errorMessage(result, `falha ao consultar '${table}'.`));
  }
  return { rows: readRows(result), skipToken: readSkipToken(result) };
}

/**
 * Busca TODAS as linhas que o filtro devolver, seguindo o skipToken.
 *
 * Antes de usar: confirme que o app precisa mesmo de tudo. Filtrar e projetar
 * no servidor (filter/select/top) é quase sempre melhor.
 *
 * @param {object} client   de getClient(dataSourcesInfo)
 * @param {string} table    nome lógico da fonte
 * @param {object} options  select, filter, orderBy, expand, pageSize
 * @param {object} limits   { maxRows, maxPages, onProgress, signal }
 *
 * `maxRows` é um teto de segurança: estourou, a função lança em vez de
 * travar o navegador em silêncio. Aumente conscientemente.
 */
export async function fetchAllRecords(client, table, options = {}, limits = {}) {
  const {
    maxRows = 200000,
    maxPages = 500,
    onProgress = null,
    signal = null,
  } = limits;

  const all = [];
  let skipToken = null;
  let pages = 0;

  do {
    if (signal && signal.aborted) throw new Error("consulta cancelada.");
    if (pages >= maxPages) {
      throw new Error(
        `limite de ${maxPages} páginas atingido em '${table}'. Refine o filtro ou aumente maxPages.`
      );
    }

    const page = await fetchPage(client, table, { ...options, skipToken });
    all.push(...page.rows);
    pages += 1;
    skipToken = page.skipToken;

    if (all.length > maxRows) {
      throw new Error(
        `mais de ${maxRows} linhas em '${table}'. Refine o filtro, pagine na tela ` +
          `ou aumente maxRows conscientemente.`
      );
    }
    if (onProgress) onProgress({ loaded: all.length, pages, done: !skipToken });
  } while (skipToken);

  return all;
}

/**
 * Itera página a página sem acumular tudo na memória.
 * Use quando dá para processar e descartar (somar, indexar, escrever na tela).
 *
 *   for await (const rows of iterateRecords(client, "abc12_items", { select: ["name"] })) {
 *     for (const r of rows) total += 1;
 *   }
 */
export async function* iterateRecords(client, table, options = {}, limits = {}) {
  const { maxPages = 500, signal = null } = limits;
  let skipToken = null;
  let pages = 0;

  do {
    if (signal && signal.aborted) throw new Error("consulta cancelada.");
    if (pages >= maxPages) {
      throw new Error(`limite de ${maxPages} páginas atingido em '${table}'.`);
    }
    const page = await fetchPage(client, table, { ...options, skipToken });
    pages += 1;
    skipToken = page.skipToken;
    yield page.rows;
  } while (skipToken);
}

/** Conta sem trazer as linhas (quando o filtro já resolve). */
export async function countRecords(client, table, filter) {
  const query = { count: true, top: 1, select: [] };
  if (filter) query.filter = filter;
  const result = await client.retrieveMultipleRecordsAsync(table, query);
  if (!result || !result.success) {
    throw new Error(errorMessage(result, `falha ao contar '${table}'.`));
  }
  const d = result.data;
  if (d && !Array.isArray(d)) {
    const n = d["@odata.count"];
    if (typeof n === "number") return n;
  }
  if (typeof result.count === "number") return result.count;
  return null;   // o SDK não devolveu a contagem
}

/** Escapa aspas simples para usar texto dentro de um filtro OData. */
export function quote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}
