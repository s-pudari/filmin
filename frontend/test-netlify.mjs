// Use the SDK's disk-backed emulator. Never touches a deployed store.
import { BlobsServer } from "@netlify/blobs/server";
import { getStore } from "@netlify/blobs";
import { createServer } from "node:http";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { handle } from "./service/api.mjs";
const directory = await mkdtemp(join(tmpdir(), "filmin-"));
const token = "local-emulator";
const blobs = new BlobsServer({ directory, token });
const { port } = await blobs.start();
const apiURL = "http://localhost:" + port;
const store = getStore({
  name: "test",
  siteID: "test",
  token,
  apiURL,
  consistency: "strong",
});
const server = createServer(async (req, res) => {
  try {
    const headers = new Headers(req.headers);
    if (!req.url.startsWith("/api/")) {
      const file = req.url === "/" ? "index.html" : req.url.slice(1);
      if (
        !/^([A-Za-z0-9_-]+\/)?[A-Za-z0-9_-]+\.(html|js|css|webp|woff2)$/.test(
          file,
        )
      )
        return res.writeHead(404).end();
      const content = await readFile("dist/" + file);
      res.setHeader(
        "Content-Type",
        {
          js: "text/javascript",
          css: "text/css",
          html: "text/html",
          webp: "image/webp",
          woff2: "font/woff2",
        }[file.split(".").pop()],
      );
      return res.end(content);
    }
    const body = [];
    for await (const chunk of req) body.push(chunk);
    const request = new Request("http://" + req.headers.host + req.url, {
      method: req.method,
      headers,
      body: body.length ? Buffer.concat(body) : undefined,
    });
    const r = await handle(request, store, "127.0.0.1");
    if (r.status >= 500) console.error("Failed", req.url);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(await r.text());
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
try {
  const env = {
    ...process.env,
    FILMIN_TEST_URL: "http://127.0.0.1:" + server.address().port,
  };
  const child = spawn(process.execPath, ["--test", "../integration.mjs"], {
    env,
    stdio: "inherit",
  });
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
  if (!code && process.env.BROWSER_TEST) {
    const test = spawn("python", [process.env.BROWSER_TEST], {
      env,
      stdio: "inherit",
    });
    process.exitCode = (await once(test, "exit"))[0] ?? 1;
  }
} finally {
  server.close();
  await blobs.stop();
  await rm(directory, { recursive: true, force: true });
}
