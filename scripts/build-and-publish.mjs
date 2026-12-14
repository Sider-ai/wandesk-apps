#!/usr/bin/env node
// 构建独立应用，打包 APP.md、help/、许可证和 locales/*.json，并发布到 Cloudflare R2。
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const APPS_DIR = path.join(ROOT, "apps");
const WANDESK_ONLINE = process.env.WANDESK_ONLINE || path.resolve(ROOT, "../wandesk-online");
const EVERYTHING_SRC = process.env.EVERYTHING_SRC || path.resolve(ROOT, "../everything/src");
const BUCKET = process.env.R2_BUCKET || "wandesk";
const R2_PREFIX = "desktop-apps";
const CF_CLI = path.join(WANDESK_ONLINE, "node_modules/.bin/cf");
function loadLocalR2Creds() {
  const credFile = process.env.CF_R2_KEY_FILE || path.resolve(ROOT, "../dev/keys/cloudflare-r2.json");
  if (!fs.existsSync(credFile)) return {};
  try {
    return JSON.parse(fs.readFileSync(credFile, "utf8"));
  } catch {
    return {};
  }
}

const LOCAL_R2 = !process.env.CF_R2_ACCOUNT_ID && !process.env.CF_R2_API_TOKEN ? loadLocalR2Creds() : {};
const R2_ACCOUNT_ID = process.env.CF_R2_ACCOUNT_ID || LOCAL_R2.account_id;
const R2_API_TOKEN = process.env.CF_R2_API_TOKEN || LOCAL_R2.api_token;
const R2_S3_ACCESS_KEY_ID = process.env.CF_R2_S3_ACCESS_KEY_ID || LOCAL_R2.s3_access_key_id;
const R2_S3_SECRET_ACCESS_KEY = process.env.CF_R2_S3_SECRET_ACCESS_KEY || LOCAL_R2.s3_secret_access_key;
const USE_R2_S3 = Boolean(R2_ACCOUNT_ID && R2_S3_ACCESS_KEY_ID && R2_S3_SECRET_ACCESS_KEY);
const USE_R2_API = Boolean(R2_ACCOUNT_ID && R2_API_TOKEN);

const ALL_APPS = fs
  .readdirSync(APPS_DIR)
  .filter((a) => fs.statSync(path.join(APPS_DIR, a)).isDirectory())
  .sort();

const MIME_BY_EXT = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

function mimeOf(filePath) {
  if (/^LICENSE(?:[.-]|$)/.test(path.basename(filePath))) return MIME_BY_EXT[".txt"];
  return MIME_BY_EXT[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

function walkFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else if (entry.isFile()) out.push({ full, rel: path.relative(base, full).split(path.sep).join("/") });
  }
  return out;
}

function rewriteHtml(html, appId) {
  const prefix = `/apps/${appId}/`;
  let out = html
    .replace(/\b(src|href)=("|\')\/(?!\/|apps\/)/gi, `$1=$2${prefix}`)
    .replace(/(<script\b[^>]*id=["']app-files["'][^>]*>)([\s\S]*?)(<\/script>)/gi, (_, open, body, close) =>
      open + body.replace(/"\/(assets|icons|fonts|vendor|workers|wasm)\//g, `"${prefix}$1/`) + close,
    );
  // 首帧锁定编辑器视图
  if (!out.includes('dataset.view="app"') && !out.includes("dataset.view='app'")) {
    const guard = `<script>document.documentElement.dataset.view="app";</script><style>[data-view="home"] #home,#landing,.landing-page,.homepage-only{display:none!important;}</style>`;
    out = /<head[^>]*>/i.test(out) ? out.replace(/<head[^>]*>/i, (m) => `${m}\n${guard}`) : guard + out;
  }
  // 确保注入原生 /apps/wandesk-sdk.js（防止少数应用构建产物未显式引入）
  if (!out.includes("/apps/wandesk-sdk.js")) {
    const sdkTag = `<script src="/apps/wandesk-sdk.js"></script>`;
    out = /<head[^>]*>/i.test(out) ? out.replace(/<head[^>]*>/i, (m) => `${m}\n${sdkTag}`) : sdkTag + out;
  }
  return out.replaceAll("/apps/wandesk-sdk.js",prefix+"runtime/wandesk-sdk.js");
}

function rewriteJs(code, appId) {
  const prefix = `/apps/${appId}/`;
  return code
    .replace(/(["'`])\/(assets|icons|fonts|vendor|workers|wasm)\//g, `$1${prefix}$2/`)
    .replaceAll("/apps/wandesk-sdk.js", prefix + "runtime/wandesk-sdk.js");
}

function rewriteCss(css, appId) {
  const prefix = `/apps/${appId}/`;
  return css.replace(/url\((["']?)\/(?!\/|apps\/)/gi, `url($1${prefix}`);
}

function ensureNodeModules(appId, appDir) {
  const localNm = path.join(appDir, "node_modules");
  if (fs.existsSync(localNm)) return;
  const donorNm = path.join(EVERYTHING_SRC, appId, "node_modules");
  if (fs.existsSync(donorNm)) {
    fs.symlinkSync(donorNm, localNm, "dir");
    return;
  }
  const hasLock = fs.existsSync(path.join(appDir, "package-lock.json"));
  execFileSync("npm", [hasLock ? "ci" : "install", "--no-audit", "--no-fund"], {
    cwd: appDir,
    stdio: "inherit",
  });
}

function packageHelp(appDir, outDir) {
  const source = path.join(appDir, "help");
  if (!fs.existsSync(source)) return;
  const dest = path.join(outDir, "help");
  fs.mkdirSync(dest, { recursive: true });
  const files = fs.readdirSync(source, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith(".md"))
    .map(entry => entry.name).sort();
  const topics = files.map(name => {
    const file = path.join(source, name);
    const [heading, ...body] = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
    const title = heading.match(/^#[ \t]+(.+)$/)?.[1].trim();
    const summary = body.join("\n").trim().split(/\n[ \t]*\n/, 1)[0].replace(/\s+/g, " ");
    if (!title || !summary) throw new Error(`Missing help heading or summary in ${file}`);
    fs.copyFileSync(file, path.join(dest, name));
    return { id: path.basename(name, ".md"), title, summary };
  });
  fs.writeFileSync(path.join(dest, "index.json"), JSON.stringify({ topics }, null, 2) + "\n");
}

function buildApp(appId, runtime) {
  const appDir = path.join(APPS_DIR, appId);
  if (!fs.existsSync(appDir)) throw new Error(`Missing app dir: ${appDir}`);
  console.log(`\n=== [${appId}] Building ===`);
  ensureNodeModules(appId, appDir);

  if (appId === "pdf") {
    execFileSync("npx", ["vite", "build"], { cwd: appDir, stdio: "inherit" });
  } else {
    execFileSync("npm", ["run", "build"], { cwd: appDir, stdio: "inherit" });
  }

  const distDir = path.join(appDir, "dist");
  if (!fs.existsSync(distDir)) throw new Error(`[${appId}] dist/ not found after build`);

  const outDir = path.join(appDir, "dist-wandesk");
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.cpSync(distDir, outDir, { recursive: true });

  for (const f of walkFiles(outDir)) {
    if (f.rel.endsWith(".map")) {
      fs.unlinkSync(f.full);
      continue;
    }
    const ext = path.extname(f.rel).toLowerCase();
    if (ext === ".html") {
      fs.writeFileSync(f.full, rewriteHtml(fs.readFileSync(f.full, "utf8"), appId));
    } else if (ext === ".js" || ext === ".mjs") {
      fs.writeFileSync(f.full, rewriteJs(fs.readFileSync(f.full, "utf8"), appId));
    } else if (ext === ".css") {
      fs.writeFileSync(f.full, rewriteCss(fs.readFileSync(f.full, "utf8"), appId));
    }
  }

  // 帮助手册与专题纳入同一份 release 清单
  const appDocSrc = path.join(appDir, "APP.md");
  fs.copyFileSync(appDocSrc, path.join(outDir, "APP.md"));
  packageHelp(appDir, outDir);

  const appLicense = path.join(appDir, "LICENSE");
  const hasAppLicense = fs.existsSync(appLicense);
  fs.copyFileSync(path.join(ROOT, "LICENSE"), path.join(outDir, hasAppLicense ? "LICENSE.repository" : "LICENSE"));
  if (hasAppLicense) fs.copyFileSync(appLicense, path.join(outDir, "LICENSE"));
  const appCopyright = path.join(appDir, "LICENSE-COPYRIGHT");
  if (fs.existsSync(appCopyright)) fs.copyFileSync(appCopyright, path.join(outDir, "LICENSE-COPYRIGHT"));

  // 打包应用词典
  const localesSrc = path.join(appDir, "locales");
  if (fs.existsSync(localesSrc)) {
    fs.cpSync(localesSrc, path.join(outDir, "locales"), { recursive: true });
  }

  const runtimeDir=path.join(outDir,"runtime");
  fs.mkdirSync(runtimeDir,{recursive:true});
  for(const {rel,bytes} of runtime) {
    const file=path.join(runtimeDir,rel);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,bytes);
  }
  const finalFiles = walkFiles(outDir).filter(f=>!f.rel.startsWith(".")).sort((a,b)=>a.rel.localeCompare(b.rel,"en"));
  const release=crypto.createHash("sha256").update(JSON.stringify(finalFiles.map(f=>[f.rel,sha256(f.full)]))).digest("hex");
  for(const file of finalFiles) {
    if (/\.(html?|css|m?js|json|webmanifest|svg)$/i.test(file.rel) && !file.rel.startsWith("runtime/")) {
      const source=fs.readFileSync(file.full,"utf8");
      fs.writeFileSync(file.full,source.replaceAll(`/apps/${appId}/`,`/apps/${appId}/r/${release}/`));
    }
  }
  const checksums=Object.fromEntries(finalFiles.map(f=>[f.rel,sha256(f.full)]));
  fs.writeFileSync(path.join(outDir,".release.json"),JSON.stringify({release,checksums}));

  console.log(`=== [${appId}] Built: ${finalFiles.length} files ===`);
  return { outDir, files: finalFiles };
}

let apiReadyAt = 0;

async function r2Request(endpoint, options = {}) {
  const wait = apiReadyAt - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  const account = encodeURIComponent(R2_ACCOUNT_ID);
  const bucket = encodeURIComponent(BUCKET);
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${bucket}`;
  const response = await fetch(`${base}/objects${endpoint}`, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${R2_API_TOKEN}` },
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) {
    await response.arrayBuffer();
    if (response.status === 429) {
      const reset = Number(response.headers.get("ratelimit")?.match(/;t=(\d+)/)?.[1]);
      const retry = Number(response.headers.get("retry-after"));
      const seconds = Math.max(retry || 0, reset || 0, 2);
      if (Date.now() >= apiReadyAt) console.warn(`R2 rate limit reached. Retrying in ${seconds} seconds.`);
      apiReadyAt = Math.max(apiReadyAt, Date.now() + seconds * 1000);
    }
    throw new Error(`R2 ${options.method ?? "GET"} failed (HTTP ${response.status}) for ${endpoint}`);
  }
  return response;
}

async function uploadViaApi(key, filePath, contentType) {
  const response = await r2Request(`/${encodeURIComponent(key)}`, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(fs.statSync(filePath).size),
    },
    body: fs.createReadStream(filePath),
    duplex: "half",
  });
  await response.arrayBuffer();
}

async function listReleaseObjects(prefix) {
  const objects = new Map();
  let cursor;
  do {
    const query = new URLSearchParams({ prefix, per_page: "1000" });
    if (cursor) query.set("cursor", cursor);
    const response = await r2Request(`?${query}`);
    const result = await response.json();
    if (!result.success || !Array.isArray(result.result)) throw new Error("Could not list R2 release objects");
    for (const object of result.result) objects.set(object.key, object);
    cursor = result.result_info?.cursor;
  } while (cursor);
  return objects;
}

function uploadViaCli(key, filePath, contentType) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      CF_CLI,
      [
        "r2",
        "objects",
        "put",
        key,
        "--bucket-name",
        BUCKET,
        "--file",
        filePath,
        "--content-type",
        contentType,
      ],
      { cwd: path.join(WANDESK_ONLINE, "workers/wandesk"), stdio: ["ignore", "pipe", "pipe"] },
    );
    let err = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(new Error(`R2 put timeout (45s) for ${key}`));
    }, 45_000);
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`R2 put failed (${code}) for ${key}: ${err.slice(-300)}`));
    });
  });
}

async function retryR2(action, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await action();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
}

function hmac(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function encodeS3Path(key) {
  return key
    .split("/")
    .map((seg) => encodeURIComponent(seg).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()))
    .join("/");
}

async function uploadViaS3(key, filePath, contentType) {
  const host = `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(BUCKET)}/${encodeS3Path(key)}`;
  const body = fs.readFileSync(filePath);
  const payloadHash = crypto.createHash("sha256").update(body).digest("hex");
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";
  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    "PUT",
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");
  const kDate = hmac("AWS4" + R2_S3_SECRET_ACCESS_KEY, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  const auth = `AWS4-HMAC-SHA256 Credential=${R2_S3_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(`https://${host}${canonicalUri}`, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(body.length),
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: auth,
    },
    body,
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`R2 S3 PUT failed (HTTP ${response.status}) for ${key}: ${errText.slice(0, 200)}`);
  }
  await response.arrayBuffer();
}

function uploadOneWithRetry(key, filePath, contentType) {
  const upload = USE_R2_S3 ? uploadViaS3 : USE_R2_API ? uploadViaApi : uploadViaCli;
  return retryR2(() => upload(key, filePath, contentType));
}

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function uploadApp(appId, files) {
  const assets = files.filter(f => !f.rel.startsWith(".")).sort((a,b) => a.rel.localeCompare(b.rel,"en"));
  if (!assets.some(f => f.rel === "index.html")) throw new Error("Release has no entry document");
  const {release,checksums}=JSON.parse(fs.readFileSync(path.join(APPS_DIR,appId,"dist-wandesk",".release.json"),"utf8"));
  if(!/^[a-f0-9]{64}$/.test(release) || assets.length!==Object.keys(checksums).length) throw new Error("Release contents changed after packaging");
  const prefix = `${R2_PREFIX}/${appId}`;
  const releasePrefix = `${prefix}/releases/${release}/`;
  const staged = fs.mkdtempSync(path.join(os.tmpdir(),"wandesk-release-"));
  let pending;
  let index = 0;
  let completed = 0;
  async function uploadAssets() {
    while (index < pending.length) {
      const file = pending[index++];
      await uploadOneWithRetry(releasePrefix + file.rel,path.join(staged,file.rel),mimeOf(file.rel));
      if (++completed % 100 === 0) console.log(`[${appId}] Uploaded ${completed}/${pending.length} pending files`);
    }
  }
  try {
    for(const f of assets) {
      const dest=path.join(staged,f.rel);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.copyFileSync(f.full,dest);
      if(sha256(dest)!==checksums[f.rel]) throw new Error("Release changed: "+f.rel);
    }
    const remote = USE_R2_API ? await retryR2(() => listReleaseObjects(releasePrefix)) : new Map();
    pending = assets.filter((file) => {
      const object = remote.get(releasePrefix + file.rel);
      if (!object) return true;
      const local = fs.readFileSync(path.join(staged, file.rel));
      const matches = object.size === local.length && object.etag === crypto.createHash("md5").update(local).digest("hex");
      return !matches || object.http_metadata?.contentType !== mimeOf(file.rel);
    });
    console.log(`[${appId}] Publishing ${pending.length}/${assets.length} files (${release})`);
    const concurrency = Math.max(1, Math.min(64, Number(process.env.UPLOAD_CONCURRENCY) || (USE_R2_S3 ? 32 : USE_R2_API ? 16 : 6)));
    const results = await Promise.allSettled(Array.from({length:concurrency},uploadAssets));
    for (const result of results) if (result.status === "rejected") throw result.reason;
    const pointer = path.join(staged,".current");
    fs.writeFileSync(pointer,release);
    await uploadOneWithRetry(`${prefix}/current`,pointer,"text/plain");
    console.log(`=== [${appId}] Uploaded ${assets.length} files (${release}) ===`);
  } finally { fs.rmSync(staged,{recursive:true,force:true}); }
}

async function main() {
  const args = process.argv.slice(2);
  const skipUpload = args.includes("--skip-upload");
  const uploadOnly = args.includes("--upload-only");
  if (!skipUpload && ((R2_ACCOUNT_ID && !R2_API_TOKEN) || (!R2_ACCOUNT_ID && R2_API_TOKEN))) {
    throw new Error("Set both CF_R2_ACCOUNT_ID and CF_R2_API_TOKEN to upload through the R2 API");
  }

  const runtimeDir=path.join(WANDESK_ONLINE,"workers/wandesk/ui/dist/apps");
  const runtime = uploadOnly ? [] : walkFiles(runtimeDir)
    .filter(f=>["wandesk-sdk.js","wandesk-run.js"].includes(f.rel) || f.rel.startsWith("locales/"))
    .map(f=>({rel:f.rel,bytes:fs.readFileSync(f.full)}));
  if(!uploadOnly && (!runtime.some(f=>f.rel==="wandesk-sdk.js") || !runtime.some(f=>f.rel==="wandesk-run.js") || !runtime.some(f=>f.rel.startsWith("locales/"))))
    throw new Error("Build the Wandesk UI and SDK before packaging applications");
  const targetApps = args.filter((a) => !a.startsWith("--"));
  const apps = targetApps.length > 0 ? targetApps : ALL_APPS;
  const failed = [];

  for (const appId of apps) {
    try {
      let outDir = path.join(APPS_DIR, appId, "dist-wandesk");
      let files;
      if (uploadOnly) {
        if (!fs.existsSync(outDir)) throw new Error(`Missing ${outDir}`);
        files = walkFiles(outDir);
      } else {
        ({ outDir, files } = buildApp(appId,runtime));
      }
      if (!skipUpload) {
        await uploadApp(appId, files);
      }
    } catch (err) {
      console.error(`!!! [${appId}] FAILED:`, err?.message || err);
      failed.push({ appId, error: String(err?.message || err) });
    }
  }
  if (failed.length) {
    console.error("\nFAILED APPS:", JSON.stringify(failed, null, 2));
    process.exitCode = 1;
  } else {
    console.log(`\nALL ${apps.length} APPS COMPLETED.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
