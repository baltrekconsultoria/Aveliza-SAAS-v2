import { createServer } from "node:http";
import { readFile, access } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import assert from "node:assert/strict";

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json" };
const showSharePointFixtures = process.argv.includes("--sharepoint-fixtures");
const surfaces = [
  { url: "/", root: resolve("dist-qa-standalone"), entry: "index.html" },
  { url: "/qa-hardware/", root: resolve("dist-qa-hardware"), entry: "index.html" },
  { url: "/qa-sharepoint/", root: resolve(showSharePointFixtures ? "dist-qa-sharepoint" : "dist-qa-sharepoint-live"), entry: "qa-sharepoint/index.html" },
];
for (const { root, entry } of surfaces) await access(resolve(root, entry));

const port = Number(process.env.QA_PREVIEW_PORT ?? 4178);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
const offlineHeaders = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "connect-src 'none'; base-uri 'none'" };
// The protected SharePoint HTML sets connect-src to its compiled Supabase origin.
const sharePointHeaders = { ...offlineHeaders, "Content-Security-Policy": "base-uri 'none'; frame-ancestors 'none'" };

const server = createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  if (request.method !== "GET" && request.method !== "HEAD") {
    return response.writeHead(405, { ...offlineHeaders, Allow: "GET, HEAD" }).end();
  }
  const surface = surfaces.find(({ url: prefix }) => url.pathname === prefix || url.pathname.startsWith(prefix + "assets/"));
  if (!surface) return response.writeHead(404, offlineHeaders).end();
  const headers = surface.url === "/qa-sharepoint/" && !showSharePointFixtures ? sharePointHeaders : offlineHeaders;

  const path = resolve(surface.root, url.pathname === surface.url ? surface.entry : url.pathname.slice(surface.url.length));
  if (!path.startsWith(surface.root + sep) || !Object.hasOwn(types, extname(path))) {
    return response.writeHead(404, headers).end();
  }
  try {
    const bytes = await readFile(path);
    response.writeHead(200, { ...headers, "Content-Type": types[extname(path)] });
    response.end(request.method === "HEAD" ? undefined : bytes);
  } catch {
    response.writeHead(404, headers).end();
  }
});
server.listen(port, "127.0.0.1", () => {
  for (const { url } of surfaces) console.log("http://127.0.0.1:" + port + url);
});
