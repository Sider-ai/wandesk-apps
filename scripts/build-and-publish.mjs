#!/usr/bin/env node
// 从 wandesk-apps/apps/<appId>/ 构建 50 款独立开源应用（原生 window.wandesk，零 Puter 垫片），
// 打包 APP.md + 10 语言词典 locales/*.json 并发布到 Cloudflare R2（wandesk-next-files/desktop-apps/<appId>/）。
import crypto from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const APPS_DIR = path.join(ROOT, "apps");
const WANDESK_NEXT = process.env.WANDESK_NEXT || path.resolve(ROOT, "../wandesk-next");
const EVERYTHING_SRC = process.env.EVERYTHING_SRC || path.resolve(ROOT, "../everything/src");
const BUCKET = process.env.R2_BUCKET || "wandesk-next-files";
const R2_PREFIX = "desktop-apps";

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
  return out;
}

function rewriteJs(code, appId) {
  const prefix = `/apps/${appId}/`;
  return code.replace(/(["'`])\/(assets|icons|fonts|vendor|workers|wasm)\//g, `$1${prefix}$2/`);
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

function buildApp(appId) {
  const appDir = path.join(APPS_DIR, appId);
  if (!fs.existsSync(appDir)) throw new Error(`Missing app dir: ${appDir}`);
  console.log(`\n=== [${appId}] Building ===`);
  ensureNodeModules(appId, appDir);

  if (appId === "pdf") {
    execFileSync("npx", ["vite", "build"], { cwd: appDir, stdio: "pipe" });
  } else {
    execFileSync("npm", ["run", "build"], { cwd: appDir, stdio: "pipe" });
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

  // 打包 APP.md
  const appDocSrc = path.join(appDir, "APP.md");
  if (fs.existsSync(appDocSrc)) {
    fs.copyFileSync(appDocSrc, path.join(outDir, "APP.md"));
  } else {
    fs.writeFileSync(
      path.join(outDir, "APP.md"),
      `# ${appId} — APP.md\n\nThis app integrates with the Wandesk 2.0 SDK (\`window.wandesk\`). Execute JavaScript inside it via \`desktop_app_run(app_id="${appId}", code)\`.\n\n## Discovery\n\`\`\`js\nreturn { app: inspect(app), ui: snapshot() };\n\`\`\`\n\n- Prefer native \`app\` APIs and \`wandesk.kv\` / \`localStorage\` data first.\n- Use built-in UI helpers (\`snapshot()\`, \`click()\`, \`type()\`, \`waitFor()\`) only when needed.\n- Record useful patterns with \`desktop_kv_set(scope="_assistant", key="notes:${appId}", value="...")\`.\n`,
    );
  }

  // 打包 10 语言词典 locales/*.json
  const localesSrc = path.join(appDir, "locales");
  if (fs.existsSync(localesSrc)) {
    fs.cpSync(localesSrc, path.join(outDir, "locales"), { recursive: true });
  }

  const finalFiles = walkFiles(outDir);
  console.log(`=== [${appId}] Built: ${finalFiles.length} files ===`);
  return { outDir, files: finalFiles };
}

function uploadOne(key, filePath, contentType) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "npx",
      [
        "cf",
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
      { cwd: WANDESK_NEXT, stdio: ["ignore", "pipe", "pipe"] },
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
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`R2 put failed (${code}) for ${key}: ${err.slice(-300)}`));
    });
  });
}

async function uploadOneWithRetry(key, filePath, contentType, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await uploadOne(key, filePath, contentType);
      return;
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
}

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function uploadApp(appId, outDir, files, { force = false, delta = false, concurrency = Number(process.env.UPLOAD_CONCURRENCY || 6) } = {}) {
  const checkpointPath = path.join(outDir, ".r2-uploaded.json");
  let uploaded = new Set();
  if (!force && fs.existsSync(checkpointPath)) {
    try {
      uploaded = new Set(JSON.parse(fs.readFileSync(checkpointPath, "utf8")));
    } catch {}
  }
  const oldDir = path.join(EVERYTHING_SRC, appId, "dist-wandesk");
  const todo = files.filter((f) => {
    if (f.rel === ".r2-uploaded.json" || uploaded.has(f.rel)) return false;
    if (delta) {
      const oldFile = path.join(oldDir, f.rel);
      if (fs.existsSync(oldFile) && sha256(oldFile) === sha256(f.full)) {
        uploaded.add(f.rel);
        return false;
      }
    }
    return true;
  });
  if (todo.length === 0) {
    console.log(`=== [${appId}] Up to date (0/${files.length} changed) ===`);
    return;
  }
  console.log(`=== [${appId}] Uploading ${todo.length}/${files.length} files to R2 ===`);
  let idx = 0;
  let done = 0;
  const saveCkpt = () => fs.writeFileSync(checkpointPath, JSON.stringify([...uploaded]));

  async function worker() {
    while (idx < todo.length) {
      const f = todo[idx++];
      await uploadOneWithRetry(`${R2_PREFIX}/${appId}/${f.rel}`, f.full, mimeOf(f.rel));
      uploaded.add(f.rel);
      done++;
      if (done % 30 === 0 || done === todo.length) {
        saveCkpt();
        console.log(`  [${appId}] uploaded ${done}/${todo.length}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, () => worker()));
  saveCkpt();
}

async function main() {
  const args = process.argv.slice(2);
  const skipUpload = args.includes("--skip-upload");
  const uploadOnly = args.includes("--upload-only");
  const force = args.includes("--force");
  const delta = args.includes("--delta");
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
        ({ outDir, files } = buildApp(appId));
      }
      if (!skipUpload) {
        await uploadApp(appId, outDir, files, { force, delta });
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
