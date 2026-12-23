// Serves the static export in out/ with the headers from vercel.json, so the e2e tests run
// under the same Content-Security-Policy as production. Usage: node scripts/serve.mjs [port]
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const root = join(import.meta.dirname, "..", "out");
const port = Number(process.argv[2] ?? 4173);
const rules = JSON.parse(readFileSync(join(import.meta.dirname, "..", "vercel.json"), "utf8")).headers;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".csv": "text/csv",
  ".txt": "text/plain",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".md": "text/markdown",
};

/** vercel.json "source" patterns used here are simple: "/(.*)" and "/prefix/(.*)". */
const matches = (source, path) => new RegExp(`^${source.replace("(.*)", ".*")}$`).test(path);

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = normalize(join(root, path));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  // A route like /methodology exports as methodology.html plus a methodology/ data folder; the page wins.
  if (existsSync(`${file}.html`)) file = `${file}.html`;
  else if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  const found = existsSync(file);
  if (!found) file = join(root, "404.html");
  for (const rule of rules) if (matches(rule.source, path)) for (const h of rule.headers) res.setHeader(h.key, h.value);
  res.setHeader("Content-Type", types[extname(file)] ?? "application/octet-stream");
  res.writeHead(found ? 200 : 404);
  createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`serving out/ on http://127.0.0.1:${port}`));
