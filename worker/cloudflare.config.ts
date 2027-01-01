import { bindings, defineConfig } from "@cloudflare/config/public";
import * as entrypoint from "./src/index.mjs" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "hnest-analytics",
    entrypoint,
    compatibilityDate: "2026-12-31",
    observability: { enabled: false },
    env: {
      DB: bindings.d1({
        id: "18c563d3-c2a1-4dc5-bdf9-53819b5be5d4",
        name: "hnest-analytics",
      }),
    },
  },
});
