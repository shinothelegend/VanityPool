// node render.mjs [poseNames...]  -> out/<pose>.png (900x900, transparent)
import http from "node:http";
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript" };
const server = http.createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" });
  res.end(readFileSync(p));
}).listen(0);
const port = server.address().port;

const POSES = {
  idle: { look: { x: 0.2, y: 0 }, lid: 0.18, mouth: "smile" },
  happy: { happyEyes: true, mouth: "open", wave: true, lift: 0 },
  curious: { look: { x: 0.6, y: 0.4 }, lid: 0, mouth: "o", brow: 0.12, browY: 0.04, tilt: 0.06 },
  thinking: { look: { x: 0.7, y: 0.8 }, lid: 0.3, mouth: "flat", tilt: -0.05 },
  uneasy: { look: { x: -0.5, y: -0.2 }, lid: 0.22, lidTilt: 0.35, mouth: "wavy", brow: -0.35, browY: -0.02, sweat: true },
  wave: { look: { x: 0.2, y: 0.1 }, lid: 0, mouth: "open", wave: true },
};

const want = process.argv.slice(2);
const names = want.length ? want : Object.keys(POSES);
mkdirSync(join(ROOT, "out"), { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
page.on("console", (m) => m.type() === "error" && console.log("page:", m.text().slice(0, 200)));
page.on("pageerror", (e) => console.log("pageerror:", e.message.slice(0, 300)));
await page.goto(`http://localhost:${port}/dino.html`);
await page.waitForFunction("window.ready === true", { timeout: 60000 });
for (const name of names) {
  const url = await page.evaluate((p) => window.renderPose(p), POSES[name]);
  writeFileSync(join(ROOT, "out", `${name}.png`), Buffer.from(url.split(",")[1], "base64"));
  console.log("rendered", name);
}
await browser.close();
server.close();
