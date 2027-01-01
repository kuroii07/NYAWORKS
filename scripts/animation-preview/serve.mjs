import { readFileSync, createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";

// Keep the simulated CEP bridge outside the shipped extension.
const read = file => readFileSync(file, "utf8");
const version = JSON.parse(read("package.json")).version;
const page = file => read("scripts/animation-preview/" + file).replaceAll("{{version}}", version);
const panel = () => read("dist/index.html").replace("</head>", '<script src="/demo.js"></script></head>');
const demo = () => page("demo.js")
  .replace("/* NYAWORKS_HOST */", () => read("dist/host/index.jsx"));
const assets = resolve("dist/assets") + sep;
const types = {
  ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2"
};

const port=Number(process.env.NYAWORKS_PREVIEW_PORT||49221);
createServer((req, res) => {
  const route = req.url.split("?")[0];
  res.setHeader("Cache-Control", "no-store");
  if (route === "/appearance" || route === "/text-layer-editor.html" || route === "/layer-rename-editor.html" || route === "/nya-pie-runtime.html") {
    res.setHeader("Content-Type", "text/html;charset=utf-8");
    if (route === "/appearance") return res.end(page("appearance.html"));
    const html = read("dist" + route);
    return res.end(req.url === "/text-layer-editor.html?sample"
      ? html.replace("</head>", '<script src="/editor-sample.js"></script></head>') : html);
  }
  if (route === "/" || route === "/panel") {
    res.setHeader("Content-Type", "text/html;charset=utf-8");
    return res.end(route === "/" ? page("index.html") : panel());
  }
  if(route==="/crop"){
    res.writeHead(302,{Location:"/?compositions&width=420"});
    return res.end();
  }
  if (route === "/editor-sample.js") {
    res.setHeader("Content-Type", "application/javascript;charset=utf-8");
    return res.end(read("scripts/animation-preview/editor-sample.js"));
  }
  if (route === "/demo.js") {
    res.setHeader("Content-Type", "application/javascript;charset=utf-8");
    return res.end(demo());
  }
  const file = resolve("dist", "." + route);
  if (!file.startsWith(assets) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
  createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log("NYAWORKS http://127.0.0.1:"+port+"/"));
