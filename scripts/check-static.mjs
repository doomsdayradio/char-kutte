import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "out");
const base = "/kutte";
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".json": "application/json" };

function fileFor(urlPath) {
  const relative = urlPath.slice(base.length) || "/";
  const clean = decodeURIComponent(relative.split("?")[0]);
  const candidates = [clean, `${clean}.html`, join(clean, "index.html")].map((entry) => join(out, entry));
  return candidates.find((entry) => existsSync(entry) && statSync(entry).isFile());
}

if (!existsSync(join(out, "index.html"))) throw new Error("out/ fehlt. Zuerst npm run build:static ausführen.");
for (const asset of ["patches/astro.webp", "patches/thumbs/astro.webp", "tmdb.svg"]) {
  if (!existsSync(join(out, asset))) throw new Error(`Statischer Export ohne ${asset}.`);
}

const editor = readFileSync(join(out, "editor", "index.html"), "utf8");
const credits = readFileSync(join(out, "credits", "index.html"), "utf8");
if (!editor.includes(`${base}/`)) throw new Error("Der Editor-Export verweist nicht auf /kutte/.");
if (!credits.includes("Dieser statische Export enthält keine Katalogsuche.")) throw new Error("Die statischen Credits erwähnen den Export ohne Katalogsuche nicht.");

const server = createServer((request, response) => {
  const url = request.url ?? "/";
  if (url !== base && !url.startsWith(`${base}/`)) { response.writeHead(404); response.end(); return; }
  const file = fileFor(url);
  if (!file) { response.writeHead(404); response.end(); return; }
  response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
  response.end(readFileSync(file));
});

await new Promise((resolveListen) => server.listen(4175, "127.0.0.1", resolveListen));
try {
  for (const path of [`${base}/`, `${base}/editor/`, `${base}/credits/`, `${base}/patches/astro.webp`, `${base}/patches/thumbs/astro.webp`]) {
    const response = await fetch(`http://127.0.0.1:4175${path}`);
    if (!response.ok) throw new Error(`${path} antwortete mit HTTP ${response.status}.`);
  }
} finally {
  await new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
}
