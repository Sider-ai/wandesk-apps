#!/usr/bin/env node
// 彻底清零 wandesk-apps 全仓残余的 Puter 外部链接（puter.com / puter.work / puter.site）与面向用户的 Puter 品牌文案，
// 绝不破坏内部函数/变量标识符（如 puterBackend / puterKv）。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const APPS_DIR = path.join(ROOT, "apps");

const SKIP_DIRS = new Set(["node_modules", "dist", "dist-wandesk", ".git", "vendor", "locales", "tests", "test", "__tests__"]);
const TEXT_EXTS = new Set([".html", ".js", ".mjs", ".ts", ".jsx", ".tsx", ".css", ".svg", ".webmanifest"]);

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (e.isFile()) {
      const ext = path.extname(e.name).toLowerCase();
      if (!TEXT_EXTS.has(ext)) continue;
      if (/\.(test|spec)\.[jt]sx?$/i.test(e.name)) continue;
      out.push(full);
    }
  }
  return out;
}

function cleanText(raw, isHtml) {
  let out = raw;

  // 1. 清理所有 puter.com / puter.work / puter.site 外部域名链接
  out = out.replace(/https?:\/\/(?:[a-z0-9-]+\.)?puter\.(?:com|work|site)(?:\/[^\s"'`<>)]*)?/gi, "https://next.wandesk.ai");
  out = out.replace(/`https:\/\/\$\{[^}]+\}\.puter\.work`/g, "`https://next.wandesk.ai`");
  out = out.replace(/https:\/\/\$\{[^}]+\}\.puter\.work/g, "https://next.wandesk.ai");
  out = out.replace(/\.puter\.(?:com|work|site)\b/gi, ".wandesk.ai");
  out = out.replace(/\bputer\.(?:com|work|site)\b/gi, "wandesk.ai");
  out = out.replace(/Puter Team/g, "Wandesk Team");

  // 2. 清理面向用户的 Puter 品牌文案（保留代码标识符不变）
  const phrases = [
    [/Puter Technologies Inc\./g, "Wandesk"],
    [/Powered by Puter/g, "Powered by Wandesk"],
    [/Puter 3D OBJ File/g, "Wandesk 3D OBJ File"],
    [/Sign in with Puter/g, "Sign in with Wandesk"],
    [/Signed in with Puter/g, "Signed in with Wandesk"],
    [/Waiting for Puter/g, "Waiting for Wandesk"],
    [/Couldn't reach Puter/g, "Couldn't reach Wandesk"],
    [/needs Puter to/g, "needs Wandesk to"],
    [/Saved to Puter/g, "Saved to Wandesk"],
    [/Save to Puter/g, "Save to Wandesk"],
    [/Save a copy to Puter/g, "Save a copy to Wandesk"],
    [/Open from Puter/g, "Open from Wandesk"],
    [/Your own Puter account/g, "Your Wandesk account"],
    [/Your Puter account/g, "Your Wandesk account"],
    [/your Puter account/g, "your Wandesk account"],
    [/Puter account/g, "Wandesk account"],
    [/Puter cloud/gi, "Wandesk cloud"],
    [/Puter desktop/gi, "Wandesk desktop"],
    [/Puter Drive/gi, "Wandesk Drive"],
    [/Puter AI/g, "Wandesk AI"],
    [/Puter's AI/g, "Wandesk AI"],
    [/Puter's/g, "Wandesk's"],
    [/Meet Puter/g, "Meet Wandesk"],
    [/inside Puter/g, "inside Wandesk"],
    [/on Puter/g, "on Wandesk"],
    [/to Puter/g, "to Wandesk"],
    [/from Puter/g, "from Wandesk"],
    [/with Puter/g, "with Wandesk"],
    [/in Puter/g, "in Wandesk"],
  ];
  for (const [re, rep] of phrases) {
    out = out.replace(re, rep);
  }

  // 3. 清理 HTML 中残留的独立 ">Puter<" 链接文本与 JSON-LD 品牌名
  if (isHtml) {
    out = out.replace(/>\s*Puter\s*</g, ">Wandesk<");
    out = out.replace(/"name":\s*"Puter"/g, '"name": "Wandesk"');
  }
  // JS 中独立的 'Puter' / "Puter" UI 文本节点（如 el('a', ..., 'Puter')）
  out = out.replace(/(,\s*)(['"])Puter\2(\s*\))/g, "$1$2Wandesk$2$3");

  return out;
}

const apps = fs.readdirSync(APPS_DIR).filter((a) => fs.statSync(path.join(APPS_DIR, a)).isDirectory()).sort();
const touchedApps = [];
let totalFiles = 0;

for (const app of apps) {
  let appFiles = 0;
  for (const file of walk(path.join(APPS_DIR, app))) {
    const prev = fs.readFileSync(file, "utf8");
    const next = cleanText(prev, file.endsWith(".html"));
    if (next !== prev) {
      fs.writeFileSync(file, next);
      appFiles++;
      totalFiles++;
    }
  }
  if (appFiles > 0) touchedApps.push({ app, files: appFiles });
}

console.log(`Debrand complete: ${totalFiles} files updated across ${touchedApps.length} apps.`);
console.log("Apps:", touchedApps.map((x) => x.app).join(" "));
