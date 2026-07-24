import vinext from "vinext";
import { defineConfig } from "vite";

export default defineConfig(async () => {
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    plugins: [
      vinext(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        inspectorPort: false,
        // Runtime bindings live only in wrangler.jsonc. Keeping them out of
        // Vite prevents duplicate DB/BUCKET bindings in the generated config.
        config: {
          main: "./worker/index.ts",
        },
      }),
    ],
  };
});
