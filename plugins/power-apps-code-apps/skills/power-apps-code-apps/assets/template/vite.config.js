import { defineConfig } from "vite";
import { powerApps } from "@microsoft/power-apps-vite/plugin";

export default defineConfig({
  plugins: [powerApps()],
});
