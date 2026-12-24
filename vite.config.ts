import { defineConfig } from "vitest/config";
import { rolldown } from "rolldown";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";

type NodeProcessLike = {
  env: Record<string, string | undefined>;
};

const nodeProcess = (globalThis as typeof globalThis & { process?: NodeProcessLike }).process;
const cepDevOutput = nodeProcess?.env.NYAWORKS_CEP_DEV_OUT_DIR;
const isCepDev = nodeProcess?.env.NYAWORKS_CEP_DEV === "1";

// CEP 11 on Windows may receive an empty MIME type for file://*.js.
// Bundle each HTML entry independently so the browser never fetches ESM chunks.
function cepClassicScripts(): Plugin {
  return {
    name: "nyaworks-cep-classic",
    apply: "build",
    enforce: "post",
    generateBundle: {
      order: "post",
      async handler(_, bundle) {
        const files = Object.values(bundle);
        for (const page of files) {
          if (page.type !== "asset" || !page.fileName.endsWith(".html")) continue;
          const html = String(page.source);
          const tag = /<script type="module"(?: crossorigin)? src="\.\/(assets\/[^"]+\.js)"><\/script>/;
          const entry = html.match(tag)?.[1];
          if (!entry || bundle[entry]?.type !== "chunk") throw Error("Missing CEP entry " + page.fileName);
          const build = await rolldown({
            input: entry,
            platform: "browser",
            transform: {target:"chrome74", define: {"import.meta.url":"document.currentScript.src"}},
            plugins: [{
              name: "cep-chunks",
              resolveId(id) {
                const key = id.replace(/^\.\//, "assets/");
                if (bundle[key]?.type !== "chunk") throw Error("Unknown CEP chunk " + id);
                return key;
              },
              load(id) {
                const part = bundle[id];
                if (part.type === "chunk") return part.code;
              }
            }]
          });
          try {
            const { output } = await build.generate({format:"iife", codeSplitting:false, minify:true});
            if (output.length !== 1 || output[0].type !== "chunk") throw Error("Unexpected CEP chunks");
            this.emitFile({type:"asset", fileName:entry.replace(/\.js$/, ".cep.js"), source:output[0].code});
            page.source = html.replace(tag, '<script defer src="./' + entry.replace(/\.js$/, ".cep.js") + '"></script>');
          } finally {
            await build.close();
          }
        }
        for (const file of files) if (file.type === "chunk") delete bundle[file.fileName];
      }
    }
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), cepClassicScripts()],
  define: {
    __NYAWORKS_CEP_DEV__: JSON.stringify(isCepDev)
  },
  server: {
    watch: {
      ignored: ["**/work/**", "**/outputs/**"]
    }
  },
  test: {
    exclude: ["**/node_modules/**", "**/work/**"]
  },
  build: {
    modulePreload: false,
    target: "chrome74",
    outDir: cepDevOutput || "dist",
    assetsDir: "assets",
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: ["index.html", "nya-pie-runtime.html", "text-layer-editor.html", "layer-rename-editor.html"]
    }
  }
});
