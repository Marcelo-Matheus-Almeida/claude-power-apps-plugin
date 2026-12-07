/* Exemplo mínimo: usuário logado + estado das fontes de dados.
   Substitua pelo app real. Traduza as MENSAGENS para o idioma da pessoa. */
import { useEffect, useState } from "react";
import { loadContext, dataSourcesInfo } from "./powerApps";

type Ctx = Awaited<ReturnType<typeof loadContext>>;

export default function App() {
  const [ctx, setCtx] = useState<Ctx>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    loadContext().then((c) => {
      if (active) {
        setCtx(c);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <p>Carregando…</p>;

  // Fora do host do Power Apps: mensagem clara, nunca tela branca.
  if (!ctx) {
    return (
      <p>
        Rodando fora do host do Power Apps. Para testar com contexto e dados reais,
        rode <code>pa app run</code> e abra o link <strong>Local Play</strong>.
      </p>
    );
  }

  const sources = dataSourcesInfo ? Object.keys(dataSourcesInfo) : [];

  return (
    <main>
      <h1>Olá, {ctx.user.fullName || ctx.user.userPrincipalName}</h1>
      {sources.length > 0 ? (
        <p>Fontes de dados: {sources.join(", ")}</p>
      ) : (
        <p>
          Nenhuma fonte de dados ainda. Rode{" "}
          <code>pa app add data-source</code>, recompile e publique.
        </p>
      )}
    </main>
  );
}
