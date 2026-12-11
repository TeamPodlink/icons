import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const webRoot = fileURLToPath(new URL(".", import.meta.url)).slice(0, -1);
const platformsDir = resolve(webRoot, "../../platforms");

/**
 * Dev-server-only maintainer convenience: the context menus' "Open in
 * Finder" row (lib/asset-menus.ts, gated on import.meta.env.DEV) hits
 * GET /__reveal?platform=<id> and the platform's folder opens in Finder.
 * `apply: "serve"` keeps it out of the production build entirely; the
 * platform id is validated against the id grammar so the path can only
 * land inside platforms/. macOS only — elsewhere the endpoint says so.
 */
function revealInFinder(): Plugin {
  return {
    name: "refraction-reveal-in-finder",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__reveal", (req, res) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        const id = url.searchParams.get("platform") ?? "";
        const fail = (code: number, msg: string) => {
          res.statusCode = code;
          res.end(msg);
        };
        if (process.platform !== "darwin") return fail(501, "Finder is macOS only");
        if (!/^[a-z0-9]+$/.test(id)) return fail(400, "bad platform id");
        const dir = join(platformsDir, id);
        if (!existsSync(join(dir, "meta.json"))) return fail(404, "unknown platform");
        execFile("open", [dir], (err) => {
          if (err) return fail(500, String(err));
          res.statusCode = 204;
          res.end();
        });
      });
    },
  };
}

const CF_WEB_ANALYTICS_TOKEN = "77c032ee32a24f06b63503d06305fffd";

/**
 * Inject the Cloudflare Web Analytics beacon into production builds only
 * (icons.podlink.com is a Workers Custom Domain, so zone-level auto-install
 * does not run on it, and local dev stays out of analytics).
 */
function cloudflareWebAnalytics(): Plugin {
  return {
    name: "refraction-cloudflare-web-analytics",
    apply: "build",
    transformIndexHtml() {
      return [
        {
          tag: "script",
          attrs: {
            type: "module",
            src: "https://static.cloudflareinsights.com/beacon.min.js",
            "data-cf-beacon": JSON.stringify({ token: CF_WEB_ANALYTICS_TOKEN }),
          },
          injectTo: "body",
        },
      ];
    },
  };
}

export default defineConfig(({ mode }) => {
  // Same switch as lensesEnabled in lib/platforms.ts: the dev server
  // (and `--mode development`) or VITE_SHOW_LENSES=1. Anything else is a
  // released build, which gets the dev-data stub (lib/dev-data.ts).
  const lenses =
    mode !== "production" || loadEnv(mode, webRoot, "VITE_").VITE_SHOW_LENSES === "1";
  return {
    plugins: [
      react(),
      tailwindcss(),
      revealInFinder(),
      ...(!lenses ? [cloudflareWebAnalytics()] : []),
    ],
    resolve: {
      alias: [
        {
          find: /^@\/lib\/dev-data$/,
          replacement: resolve(webRoot, lenses ? "lib/dev-data.ts" : "lib/dev-data.stub.ts"),
        },
        // Matches tsconfig "@/*": ["./*"] — components/ and lib/ live at the
        // package root (ported verbatim from the Next app).
        { find: "@", replacement: webRoot },
      ],
    },
    build: {
      rollupOptions: {
        output: {
          // React, its DOM renderer and the router change far less often
          // than the app: their own chunk stays cached across deploys.
          manualChunks(id) {
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/.test(id))
              return "vendor";
          },
        },
      },
    },
    server: { port: 4173, strictPort: true },
  };
});
