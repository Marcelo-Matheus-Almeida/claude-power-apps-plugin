import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { powerApps } from "@microsoft/power-apps-vite/plugin";

// O ponto importante: mantenha o plugin do seu framework e só ACRESCENTE
// powerApps(). Ele cuida do base relativo ("./") e da integração com o host.
// Vale igual para Vue (@vitejs/plugin-vue), Svelte etc.
export default defineConfig({
  plugins: [react(), powerApps()],
});
