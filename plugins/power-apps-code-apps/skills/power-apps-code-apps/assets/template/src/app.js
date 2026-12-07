// Exemplo mínimo: mostra o usuário logado e o estado das fontes de dados.
// Substitua pelo código do app. Traduza as mensagens para o idioma da pessoa.
const el = document.getElementById("status");

window.powerApps.context.then((ctx) => {
  if (!ctx) {
    el.textContent =
      "Rodando fora do host do Power Apps. Para testar com contexto e dados reais, " +
      "rode 'pa app run' e abra o link Local Play.";
    return;
  }
  const name = ctx.user.fullName || ctx.user.userPrincipalName;
  const sources = window.powerApps.dataSourcesInfo
    ? Object.keys(window.powerApps.dataSourcesInfo).join(", ")
    : "nenhuma (rode 'pa app add data-source', recompile e publique)";
  el.textContent = `Olá, ${name} — fontes de dados: ${sources}`;
});
