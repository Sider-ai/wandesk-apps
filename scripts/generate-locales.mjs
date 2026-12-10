#!/usr/bin/env node
// 提取 50 款应用的可见英文 UI 词条，去重后使用本地 Kimi CLI 并行翻译为 9 种目标语言，
// 并按应用拆分写入 apps/<appId>/locales/{zh-CN,zh-TW,ja,ko,es,fr,de,pt,ru}.json。
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const APPS_DIR = path.join(ROOT, "apps");
const CACHE_DIR = path.join(ROOT, "scripts/.i18n-cache");
const KIMI = process.env.KIMI_BIN || "kimi";

const TARGETS = [
  { code: "zh-CN", label: "Simplified Chinese (简体中文)" },
  { code: "zh-TW", label: "Traditional Chinese (繁體中文)" },
  { code: "ja", label: "Japanese (日本語)" },
  { code: "ko", label: "Korean (한국어)" },
  { code: "es", label: "Spanish (Español)" },
  { code: "fr", label: "French (Français)" },
  { code: "de", label: "German (Deutsch)" },
  { code: "pt", label: "Portuguese (Português)" },
  { code: "ru", label: "Russian (Русский)" },
];

const IGNORE_EXACT = new Set([
  "OK", "PDF", "SVG", "PNG", "JPG", "JPEG", "WEBP", "CSV", "JSON", "HTML", "CSS", "URL", "API",
  "HTTP", "HTTPS", "GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS", "UTF-8", "RGB",
  "RGBA", "HEX", "HSL", "PX", "PT", "EM", "REM", "DPI", "FPS", "Hz", "kHz", "dB", "BPM", "MIDI",
  "CAD", "BIM", "SQL", "CRM", "POS", "SLA", "ATS", "AI", "3D", "2D", "HD", "4K", "Wandesk",
]);

function isCleanUiText(raw) {
  if (!raw || typeof raw !== "string") return false;
  const s = raw.replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > 72) return false;
  if (IGNORE_EXACT.has(s)) return false;
  if (!/^[A-Z][A-Za-z0-9\s&/+\-.,:!?()'…—–]+$/.test(s)) return false;
  // 排除代码标识符、CSS、路径、单字母等
  if (/[_{}<>=;$\\`[\]@#*~]/.test(s)) return false;
  if (/^[A-Z0-9_-]+$/.test(s) && s.length > 4) return false; // CONSTANTS
  if (/^[A-Z][a-z]+[A-Z]/.test(s) && !s.includes(" ")) return false; // PascalCase code symbol
  if (/https?:|www\.|\.js|\.css|\.html|\.svg|\.png/i.test(s)) return false;
  if (s.split(" ").length > 9) return false;
  return true;
}

function walkSource(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", "dist-wandesk", "vendor", "locales"].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkSource(full));
    else if (/\.(html|js|mjs|ts|jsx|tsx)$/.test(e.name)) out.push(full);
  }
  return out;
}

function extractFromFile(filePath, bag) {
  const ext = path.extname(filePath).toLowerCase();
  const s = fs.readFileSync(filePath, "utf8");
  if (s.length > 600_000) return; // skip huge bundled files

  if (ext === ".html") {
    // HTML attributes
    for (const m of s.matchAll(/\b(?:title|placeholder|aria-label|data-tooltip)=["']([^"'<>]{2,80})["']/gi)) {
      if (isCleanUiText(m[1])) bag.add(m[1].replace(/\s+/g, " ").trim());
    }
    // HTML element text
    for (const m of s.matchAll(/<(?:button|label|option|h[1-6]|span|th|a|legend|summary|title|dt)\b[^>]*>([^<>]{2,80})<\/(?:button|label|option|h[1-6]|span|th|a|legend|summary|title|dt)>/gi)) {
      if (isCleanUiText(m[1])) bag.add(m[1].replace(/\s+/g, " ").trim());
    }
    return;
  }

  // JS/TS UI string properties & assignments
  const patterns = [
    /\b(?:label|title|placeholder|tooltip|ariaLabel|heading|subtitle|emptyText|buttonText|confirmText|cancelText|description|caption)\s*:\s*(['"])([^'"\\]{2,72})\1/g,
    /\.(?:textContent|placeholder|title)\s*=\s*(['"])([^'"\\]{2,72})\1/g,
    /setAttribute\(\s*['"](?:title|placeholder|aria-label)['"]\s*,\s*(['"])([^'"\\]{2,72})\1\s*\)/g,
    />([A-Z][A-Za-z0-9 &/+\-.,:!?()'…]{1,60})<\//g,
  ];
  for (const re of patterns) {
    for (const m of s.matchAll(re)) {
      const text = m[2] ?? m[1];
      if (isCleanUiText(text)) bag.add(text.replace(/\s+/g, " ").trim());
    }
  }
}

function runKimi(prompt) {
  return new Promise((resolve, reject) => {
    const child = spawn(KIMI, ["-p", prompt], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`kimi exit ${code}: ${err.slice(-300)}`));
      resolve(out);
    });
  });
}

function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("No JSON in kimi output");
  return JSON.parse(candidate.slice(start, end + 1));
}

async function translateChunk(target, strings, chunkIdx, totalChunks) {
  const cacheFile = path.join(CACHE_DIR, `${target.code}-chunk-${chunkIdx}.json`);
  if (fs.existsSync(cacheFile)) {
    try {
      return JSON.parse(fs.readFileSync(cacheFile, "utf8"));
    } catch {}
  }
  const inputObj = {};
  for (const str of strings) inputObj[str] = str;

  const prompt = `Translate the following desktop application UI strings into concise, idiomatic ${target.label}.
Return ONLY a single valid JSON object inside \`\`\`json ... \`\`\` mapping each exact English key to its ${target.label} translation.
Rules:
- Keep EVERY key verbatim.
- Keep technical acronyms (PDF, SVG, CSV, JSON, CAD, BIM, 3D, MIDI, AI, CRM, POS, API) natural.
- Keep menu/button labels concise so UI never overflows.

JSON:
${JSON.stringify(inputObj)}`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const raw = await runKimi(prompt);
      const parsed = extractJson(raw);
      const clean = {};
      for (const str of strings) {
        if (typeof parsed[str] === "string" && parsed[str].trim()) {
          clean[str] = parsed[str].trim();
        }
      }
      fs.writeFileSync(cacheFile, JSON.stringify(clean, null, 2));
      console.log(`  ✓ ${target.code} [${chunkIdx + 1}/${totalChunks}] (${Object.keys(clean).length}/${strings.length})`);
      return clean;
    } catch (e) {
      console.error(`  ! ${target.code} chunk ${chunkIdx + 1} attempt ${attempt}: ${e.message}`);
      if (attempt === 2) return {};
    }
  }
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  fs.mkdirSync(CACHE_DIR, { recursive: true });

  const apps = fs
    .readdirSync(APPS_DIR)
    .filter((a) => fs.statSync(path.join(APPS_DIR, a)).isDirectory() && a !== "spreadsheet")
    .sort();

  const perApp = new Map();
  const freq = new Map();

  const CORE_APPS = new Set([
    "documents", "presentation", "whiteboard", "pdf", "notes", "records",
    "photo-studio", "vector-studio", "video-studio", "3d", "tasks", "calendar",
  ]);
  for (const app of apps) {
    const bag = new Set();
    const indexHtml = path.join(APPS_DIR, app, "index.html");
    if (fs.existsSync(indexHtml)) extractFromFile(indexHtml, bag);
    for (const f of walkSource(path.join(APPS_DIR, app, "src"))) {
      extractFromFile(f, bag);
    }
    perApp.set(app, bag);
    const weight = CORE_APPS.has(app) ? 4 : 1;
    for (const str of bag) {
      freq.set(str, (freq.get(str) || 0) + weight);
    }
  }

  // 按出现权重降序排序，优先覆盖核心预装应用与跨应用高频 UI 词条
  const MAX_MASTER = Number(process.env.MAX_STRINGS || 2520);
  const allUnique = [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
    .map(([s]) => s);
  const master = allUnique.slice(0, MAX_MASTER);

  console.log(`Extracted ${allUnique.length} unique UI strings across ${apps.length} apps; translating top ${master.length}.`);
  if (dryRun) {
    console.log("Sample top 40:", master.slice(0, 40));
    return;
  }

  const CHUNK_SIZE = 280;
  const chunks = [];
  for (let i = 0; i < master.length; i += CHUNK_SIZE) {
    chunks.push(master.slice(i, i + CHUNK_SIZE));
  }
  console.log(`Total jobs: ${TARGETS.length} languages × ${chunks.length} chunks = ${TARGETS.length * chunks.length} Kimi calls`);

  const emitOnly = process.argv.includes("--emit-only");
  const jobs = [];
  for (const target of TARGETS) {
    for (let i = 0; i < chunks.length; i++) {
      jobs.push({ target, chunk: chunks[i], i });
    }
  }

  const dicts = new Map(TARGETS.map((t) => [t.code, {}]));
  if (emitOnly) {
    for (const target of TARGETS) {
      for (let i = 0; i < chunks.length; i++) {
        const cacheFile = path.join(CACHE_DIR, `${target.code}-chunk-${i}.json`);
        if (fs.existsSync(cacheFile)) {
          Object.assign(dicts.get(target.code), JSON.parse(fs.readFileSync(cacheFile, "utf8")));
        }
      }
      console.log(`  loaded ${target.code}: ${Object.keys(dicts.get(target.code)).length} entries from cache`);
    }
  } else {
    let jobIdx = 0;
    const CONCURRENCY = 9;
    async function worker() {
      while (jobIdx < jobs.length) {
        const j = jobs[jobIdx++];
        const res = await translateChunk(j.target, j.chunk, j.i, chunks.length);
        Object.assign(dicts.get(j.target.code), res);
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  }

  // 为每款应用生成精简的 locales/<lang>.json
  for (const app of apps) {
    const bag = perApp.get(app);
    const locDir = path.join(APPS_DIR, app, "locales");
    fs.mkdirSync(locDir, { recursive: true });
    for (const target of TARGETS) {
      const masterDict = dicts.get(target.code);
      const appDict = {};
      for (const str of bag) {
        if (masterDict[str]) appDict[str] = masterDict[str];
      }
      const output = path.join(locDir, `${target.code}.json`);
      const existing = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, "utf8")) : {};
      fs.writeFileSync(output, JSON.stringify({ ...appDict, ...existing }, null, 2) + "\n");
    }
  }
  console.log(`✓ Generated 9-language locales for all ${apps.length} apps!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
