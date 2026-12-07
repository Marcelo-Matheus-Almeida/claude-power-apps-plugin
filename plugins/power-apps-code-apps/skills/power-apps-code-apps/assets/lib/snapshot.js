/* ==========================================================
   Snapshot no Dataverse: guarda um objeto JS grande (ex.: uma base
   inteira) compactado com gzip num registro, e lê de volta.

   ESTA É A EXCEÇÃO, NÃO A REGRA. Use paging.js primeiro.
   Só vale quando o app precisa MESMO da base inteira em memória
   (busca instantânea sobre tudo, totais cruzados, árvores) E a tabela
   não precisa ser lida por Power BI, outros apps ou conferência linha
   a linha. Pergunte à pessoa antes. Veja o guia §6.5.

   Dois modos (cfg.mode):
   - "file": coluna do tipo Arquivo        (colunas: batch, file)
   - "text": partes em "Várias linhas de texto", comprimento 1048576
             (colunas: batch, part, parts, content)

   A coluna "batch" deve ser a coluna primária (texto) da tabela.
   Cada publicação é um lote novo; a leitura usa o mais recente COMPLETO,
   ordenado por createdon (nunca pelo nome do lote: ordem de texto não
   corresponde à cronológica quando o rótulo muda).

   Identificadores em inglês de propósito. Traduza as MENSAGENS, não os nomes.
   ========================================================== */

const timeout = (ms, what) =>
  new Promise((_, reject) => setTimeout(() => reject(new Error(`tempo esgotado ao ${what}`)), ms));

const errorMessage = (r, fallback) => {
  const e = r && r.error;
  return (e && (e.message || String(e))) || fallback;
};

const ensure = (r, fallback) => {
  if (!r || !r.success) throw new Error(errorMessage(r, fallback));
  return r;
};

const rowsOf = (r) => {
  const d = r && r.data;
  if (Array.isArray(d)) return d;
  if (d && Array.isArray(d.value)) return d.value;
  return [];
};

export async function gzipText(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function bytesToText(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8[0] === 0x1f && u8[1] === 0x8b) {
    const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
    return await new Response(stream).text();
  }
  return new TextDecoder("utf-8").decode(u8);
}

export function toBase64(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

export function fromBase64(b64) {
  const s = atob(b64);
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}

const quote = (v) => `'${String(v).replace(/'/g, "''")}'`;

/**
 * Descobre a fonte de dados e monta os nomes lógicos das colunas.
 * info    = dataSourcesInfo gerado pelo "pa app add data-source".
 * options = { table: "trecho do nome", prefix?: "abc12_", mode?: "file"|"text",
 *             chunkSize?: 1000000,
 *             columns?: { batch, file, part, parts, content } }
 */
export function resolveSource(info, options) {
  if (!info) {
    return {
      problem:
        "Nenhuma fonte de dados no app. Rode 'pa app add data-source', recompile e publique.",
    };
  }
  const hint = String(options.table || "").toLowerCase();
  const names = Object.keys(info);
  const ds =
    names.find((k) => k.toLowerCase() === hint) ||
    names.find((k) => k.toLowerCase().includes(hint));
  if (!ds) {
    return {
      problem: `Tabela '${options.table}' não está nas fontes do app (${
        names.join(", ") || "nenhuma"
      }).`,
    };
  }
  const pk = info[ds].primaryKey || "";
  const m = pk.match(/^(.*?_)/);
  const prefix = options.prefix || (m ? m[1] : "");
  const col = (c) => (c.includes("_") ? c : prefix + c);
  const c = Object.assign(
    { batch: "batch", file: "file", part: "part", parts: "parts", content: "content" },
    options.columns || {}
  );
  return {
    ds,
    pk,
    mode: options.mode === "text" ? "text" : "file",
    chunkSize: options.chunkSize || 1000000,
    batch: col(c.batch),
    file: col(c.file),
    part: col(c.part),
    parts: col(c.parts),
    content: col(c.content),
  };
}

/** Consulta paginada interna: não perde registros quando há muitos lotes. */
async function queryAll(client, cfg, query, what, ms = 60000) {
  const out = [];
  let skipToken = null;
  let pages = 0;
  do {
    const request = { ...query, maxPageSize: 5000 };
    if (skipToken) request.skipToken = skipToken;
    const r = ensure(
      await Promise.race([
        client.retrieveMultipleRecordsAsync(cfg.ds, request),
        timeout(ms, what),
      ]),
      `falha ao ${what}.`
    );
    out.push(...rowsOf(r));
    skipToken = r.skipToken || null;
    if (!skipToken && r.nextLink) {
      const m = String(r.nextLink).match(/[?&]\$skiptoken=([^&]+)/i);
      skipToken = m ? decodeURIComponent(m[1]) : null;
    }
    pages += 1;
  } while (skipToken && pages < 50);
  return out;
}

/** Lê o snapshot mais recente. Retorna { data, at } ou null se não houver. */
export async function loadSnapshot(client, cfg) {
  if (cfg.problem) throw new Error(cfg.problem);

  if (cfg.mode === "file") {
    // Ordenar por createdon, NÃO pelo nome do lote.
    const rows = await queryAll(
      client,
      cfg,
      { select: [cfg.pk, cfg.batch, "createdon"], orderBy: ["createdon desc"], top: 1 },
      "consultar a tabela"
    );
    const rec = rows[0];
    if (!rec) return null;
    const f = ensure(
      await Promise.race([
        client.downloadFileFromRecord(cfg.ds, rec[cfg.pk], cfg.file),
        timeout(120000, "baixar o arquivo"),
      ]),
      "falha ao baixar o arquivo."
    );
    return { data: JSON.parse(await bytesToText(f.data)), at: Date.parse(rec.createdon) || null };
  }

  // Modo "text": agrupa por lote e escolhe o mais recente que esteja COMPLETO.
  const rows = await queryAll(
    client,
    cfg,
    {
      select: [cfg.batch, cfg.part, cfg.parts, "createdon"],
      orderBy: ["createdon desc"],
    },
    "consultar a tabela"
  );
  if (!rows.length) return null;

  const batches = new Map();
  for (const x of rows) {
    const key = x[cfg.batch];
    if (!batches.has(key)) {
      batches.set(key, {
        expected: Number(x[cfg.parts]) || 0,
        seen: new Set(),
        at: Date.parse(x.createdon) || 0,
      });
    }
    const b = batches.get(key);
    b.seen.add(Number(x[cfg.part]));
    b.at = Math.max(b.at, Date.parse(x.createdon) || 0);
  }

  const complete = [...batches.entries()]
    .filter(([, v]) => v.expected > 0 && v.seen.size === v.expected)
    .sort((a, b) => b[1].at - a[1].at)[0];
  if (!complete) throw new Error("nenhuma publicação completa encontrada; publique de novo.");

  const [batch, meta] = complete;
  const parts = await queryAll(
    client,
    cfg,
    {
      select: [cfg.part, cfg.content],
      filter: `${cfg.batch} eq ${quote(batch)}`,
      orderBy: [`${cfg.part} asc`],
    },
    "baixar as partes",
    180000
  );
  const sorted = parts.slice().sort((a, b) => Number(a[cfg.part]) - Number(b[cfg.part]));
  if (sorted.length < meta.expected) throw new Error("os dados vieram incompletos; tente de novo.");

  const b64 = sorted
    .slice(0, meta.expected)
    .map((x) => x[cfg.content] || "")
    .join("");
  return { data: JSON.parse(await bytesToText(fromBase64(b64))), at: meta.at || null };
}

/** Publica um novo snapshot. label = texto curto que identifica a versão. */
export async function publishSnapshot(client, cfg, data, label = "base") {
  if (cfg.problem) throw new Error(cfg.problem);
  const batch = `${label}-${Date.now()}`;
  const bytes = await gzipText(JSON.stringify(data));

  if (cfg.mode === "file") {
    const created = ensure(
      await client.createRecordAsync(cfg.ds, { [cfg.batch]: batch }),
      "sem permissão para criar, ou nomes de colunas diferentes."
    );
    let id = created.data && (created.data[cfg.pk] || created.data.id);
    if (!id) {
      const found = await client.retrieveMultipleRecordsAsync(cfg.ds, {
        select: [cfg.pk],
        filter: `${cfg.batch} eq ${quote(batch)}`,
        top: 1,
      });
      const rows = rowsOf(found);
      id = found.success && rows[0] && rows[0][cfg.pk];
    }
    if (!id) throw new Error("registro criado, mas sem ID retornado.");

    const up = await client.uploadFileToRecord(cfg.ds, id, cfg.file, `${label}.json.gz`, bytes);
    if (!up.success) {
      try {
        await client.deleteRecordAsync(cfg.ds, id);
      } catch {
        /* mantém o erro original */
      }
      throw new Error(errorMessage(up, "falha ao enviar o arquivo."));
    }
    return { at: Date.now(), batch, bytes: bytes.length };
  }

  const b64 = toBase64(bytes);
  const chunks = [];
  for (let i = 0; i < b64.length; i += cfg.chunkSize) {
    chunks.push(b64.slice(i, i + cfg.chunkSize));
  }
  const ids = [];
  try {
    for (let k = 0; k < chunks.length; k++) {
      const created = ensure(
        await client.createRecordAsync(cfg.ds, {
          [cfg.batch]: batch,
          [cfg.part]: k + 1,
          [cfg.parts]: chunks.length,
          [cfg.content]: chunks[k],
        }),
        k === 0
          ? "sem permissão para criar, ou nomes de colunas diferentes."
          : `falha na parte ${k + 1} de ${chunks.length}.`
      );
      const id = created.data && (created.data[cfg.pk] || created.data.id);
      if (id) ids.push(id);
    }
  } catch (err) {
    // Lote incompleto: apaga o que já entrou para a leitura não tropeçar nele.
    for (const id of ids) {
      try {
        await client.deleteRecordAsync(cfg.ds, id);
      } catch {
        /* segue apagando os outros */
      }
    }
    throw err;
  }
  return { at: Date.now(), batch, parts: chunks.length, bytes: bytes.length };
}

/**
 * Apaga lotes antigos, mantendo os `keep` mais recentes.
 * Sem isto a tabela cresce a cada publicação, para sempre.
 * Retorna { removedBatches, removedRows }.
 */
export async function pruneSnapshots(client, cfg, keep = 3) {
  if (cfg.problem) throw new Error(cfg.problem);
  if (keep < 1) throw new Error("keep deve ser pelo menos 1.");

  const select = cfg.mode === "file" ? [cfg.pk, cfg.batch, "createdon"] : [cfg.pk, cfg.batch, "createdon"];
  const rows = await queryAll(
    client,
    cfg,
    { select, orderBy: ["createdon desc"] },
    "listar os lotes"
  );

  const order = [];
  const byBatch = new Map();
  for (const r of rows) {
    const key = r[cfg.batch];
    if (!byBatch.has(key)) {
      byBatch.set(key, []);
      order.push(key);
    }
    byBatch.get(key).push(r[cfg.pk]);
  }

  const toRemove = order.slice(keep);
  let removedRows = 0;
  for (const key of toRemove) {
    for (const id of byBatch.get(key)) {
      try {
        const r = await client.deleteRecordAsync(cfg.ds, id);
        if (r && r.success) removedRows += 1;
      } catch {
        /* segue; a próxima limpeza tenta de novo */
      }
    }
  }
  return { removedBatches: toRemove.length, removedRows };
}
