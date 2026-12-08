#!/usr/bin/env node
// 将 wandesk-apps 50 个应用源码彻底迁移到原生 window.wandesk SDK，移除所有 Puter 外部脚本、统计与落地页。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const APPS_DIR = path.join(ROOT, "apps");

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", "dist-wandesk", ".git", "vendor"].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

function hasLocalPuterBinding(code) {
  return (
    /\bimport\s+(?:\*\s+as\s+puter\b|puter\b|\{[^}]*\bas\s+puter\b|\{[^}]*\bputer\b)/.test(code) ||
    /\b(?:const|let|var|function|class)\s+puter\b/.test(code) ||
    /(?:\bfunction\b[\w$\s]*|\bconstructor\b|\basync\b\s*)\([^)]*\bputer\b(?:\s*[:=?,)])/.test(code) ||
    /\([^)]*\bputer\b(?:\s*[:=?,)])[^)]*\)\s*=>/.test(code)
  );
}

function migrateHtml(html) {
  let out = html;
  // 1. 替换 js.puter.com 脚本为原生 /apps/wandesk-sdk.js（去掉 defer 确保首帧可用）
  out = out.replace(
    /<script\b([^>]*)src=["']https?:\/\/js\.puter\.com\/v2\/?["']([^>]*)><\/script>/gi,
    '<script src="/apps/wandesk-sdk.js"></script>',
  );
  out = out.replace(/https?:\/\/js\.puter\.com\/v2\/?/gi, "/apps/wandesk-sdk.js");
  out = out.replace(/<link\b[^>]*js\.puter\.com[^>]*>\s*/gi, "");
  out = out.replace(/\b(window|globalThis|self)\.puter\b/g, "$1.wandesk");
  out = out.replace(/\b(window|globalThis|self)\?\.(puter)\b/g, "$1?.wandesk");
  out = out.replace(/(?<![.\w$])puter(\?\.)?\.(fs|kv|auth|ai|ui|apps|env)\b/g, "wandesk$1.$2");
  // 2. 移除 Plausible 第三方统计脚本
  out = out.replace(/<!--\s*Privacy-friendly analytics by Plausible\s*-->\s*/gi, "");
  out = out.replace(/<script\b[^>]*plausible\.io[^>]*>[\s\S]*?<\/script>\s*/gi, "");
  out = out.replace(/<script>\s*window\.plausible=[\s\S]*?<\/script>\s*/gi, "");
  // 3. 移除 puter.com canonical / OG / Twitter 宣传元标签
  out = out.replace(/<link\b[^>]*rel=["']canonical["'][^>]*>\s*/gi, "");
  out = out.replace(/<meta\b[^>]*https?:\/\/[a-z0-9-]+\.puter\.com[^>]*>\s*/gi, "");
  // 4. 清理 meta description 与 og:site_name 里的 Puter 字样
  out = out.replace(/(<meta\b[^>]*name=["']description["'][^>]*content=["'][^"']*)Puter([^"']*["'][^>]*>)/gi, "$1Wandesk$2");
  out = out.replace(/(<meta\b[^>]*property=["']og:site_name["'][^>]*content=["'])Puter(["'][^>]*>)/gi, "$1Wandesk$2");
  // 移除残留的 plausible 动态脚本注入
  out = out.replace(/\s*pa\.src\s*=\s*['"]https?:\/\/plausible\.io\/[^'"]*['"];?/gi, "");
  // 5. 锁定编辑器视图（彻底消除营销落地页）
  out = out.replace(/\b(let|var)\s+app\s*=\s*\/\?\[&\][\s\S]*?;\s*/g, "$1 app = true;\n");
  out = out.replace(
    /document\.documentElement\.dataset\.view\s*=\s*app\s*\?\s*["']app["']\s*:\s*["']home["']/g,
    'document.documentElement.dataset.view = "app"',
  );
  return out;
}

function migrateCode(code, filePath) {
  let out = code;
  const isTs = /\.tsx?$/.test(filePath);
  const localBinding = hasLocalPuterBinding(out);

  // 1. 直接替换全局对象上的 puter 引用（所有文件都安全）
  out = out.replace(/\b(window|globalThis|self)\.puter\b/g, "$1.wandesk");
  out = out.replace(/\b(window|globalThis|self)\?\.(puter)\b/g, "$1?.wandesk");
  out = out.replace(
    /(\((?:globalThis|window|self)\s+as\s+[^)\n]*\{\s*)puter(\s*\??:[^}\n]*\}\s*\))(\??)\.puter\b/g,
    "$1wandesk$2$3.wandesk",
  );
  out = out.replace(/(['"])puter\1\s+in\s+(window|globalThis|self)\b/g, "$1wandesk$1 in $2");
  out = out.replace(/https?:\/\/js\.puter\.com\/v2\/?/gi, "/apps/wandesk-sdk.js");
  out = out.replace(/script\[src[\^*]?=["']https:\/\/js\.puter\.com\/["']\]/gi, 'script[src*="/apps/wandesk-sdk.js"]');
  out = out.replace(/script\[src\*=["']js\.puter\.com["']\]/gi, 'script[src*="/apps/wandesk-sdk.js"]');

  // 2. TypeScript 全局声明补齐 wandesk
  if (isTs) {
    out = out.replace(/\bdeclare\s+(const|var)\s+puter\s*:/g, "declare $1 wandesk:");
    out = out.replace(/\bdeclare\s+global\s*\{([\s\S]*?)\}/g, (full, body) => {
      if (!/\bputer\s*\??:/.test(body) || /\bwandesk\s*\??:/.test(body)) return full;
      return full.replace(/\bputer(\s*\??:)/g, "wandesk$1");
    });
  }

  // 3. 在没有局部 puter 绑定的文件中，将全局裸 puter.* 与 typeof puter 迁移到 wandesk
  if (!localBinding) {
    out = out.replace(/\btypeof\s+puter\b/g, "typeof wandesk");
    out = out.replace(
      /(?<![.\w$])puter(\?\.)?\.(fs|kv|auth|ai|ui|apps|env|randName|print|hosting|net|workers|email|perms|notifications|events|exit|appID|authToken)\b/g,
      "wandesk$1.$2",
    );
    // 裸 `typeof wandesk !== 'undefined' ? puter` / `typeof wandesk === 'undefined' ? null : puter` / `puter &&` / `Boolean(puter)` / `if (!puter)`
    out = out.replace(/(?<![.\w$])(?<=typeof\s+wandesk\s*!==\s*['"]undefined['"]\s*(?:&&|\?)\s*)puter\b/g, "wandesk");
    out = out.replace(/(?<![.\w$])(?<=typeof\s+wandesk\s*===\s*['"]undefined['"]\s*\?\s*(?:null|undefined)\s*:\s*)puter\b/g, "wandesk");
    out = out.replace(/(?<![.\w$])(!\s*|\breturn\s+|\bBoolean\s*\(\s*)puter(?=\s*[&|)?,;\n])/g, "$1wandesk");
    // 函数调用中作为参数传递的全局 puter（如 call(puter, ...), puterBackend(puter)）
    out = out.replace(/(\b(?:watchPushHealth|call|deploy|refreshDeployment|grantEvents|puterBackend|puterKv)\s*\(\s*)puter(?=\s*[,)])/g, "$1wandesk");
  }

  return out;
}

const apps = fs.readdirSync(APPS_DIR).filter((a) => fs.statSync(path.join(APPS_DIR, a)).isDirectory()).sort();
let htmlChanged = 0;
let codeChanged = 0;

for (const app of apps) {
  const files = walk(path.join(APPS_DIR, app));
  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    if (ext === ".html") {
      const prev = fs.readFileSync(f, "utf8");
      const next = migrateHtml(prev);
      if (next !== prev) {
        fs.writeFileSync(f, next);
        htmlChanged++;
      }
    } else if ([".js", ".mjs", ".ts", ".jsx", ".tsx"].includes(ext)) {
      const prev = fs.readFileSync(f, "utf8");
      const next = migrateCode(prev, f);
      if (next !== prev) {
        fs.writeFileSync(f, next);
        codeChanged++;
      }
    }
  }
}

console.log(`Migration complete across ${apps.length} apps: ${htmlChanged} HTML files, ${codeChanged} JS/TS files updated.`);
