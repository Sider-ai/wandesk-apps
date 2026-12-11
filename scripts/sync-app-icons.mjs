#!/usr/bin/env node
// 将 wandesk-online 的官方 512×512 透明拟物图标（icons-skeuo-full/icons-512/*.png）
// 批量同步替换到 wandesk-apps/apps/<appId>/ 内部所有 icon / favicon / splash / apple-touch-icon 素材，
// 彻底清除 WanDesk 遗留的应用内图标。
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const APPS_DIR = path.join(ROOT, "apps");
const ICONS_512_DIR =
  process.env.WANDESK_ICONS_512 ||
  path.resolve(ROOT, "../wandesk-online/docs/2026/12/08/prototypes/icons-skeuo-full/icons-512");

const TARGET_PATTERN =
  /(?:^|\/)(?:icon(?:-\d+x?\d*(?:-maskable)?|-maskable(?:-\d+)?)?|apple-touch-icon(?:-\d+x\d+)?|favicon(?:-\d+(?:x\d+)?)?|app-icon|pwa-\d+x\d+)\.(?:png|ico|svg)$/i;

function readPngSize(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") return null;
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (!w || !h || w > 4096 || h > 4096) return null;
  return { w, h };
}

function buildPngIco(pngBuffers) {
  // Standard ICO container embedding PNG payloads (supported by all modern browsers)
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = ICO
  header.writeUInt16LE(count, 4);

  const entries = [];
  let offset = 6 + count * 16;
  for (const { size, data } of pngBuffers) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // color count
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bit count
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += data.length;
  }
  return Buffer.concat([header, ...entries, ...pngBuffers.map((p) => p.data)]);
}

function walkTargets(dir, base) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", "dist-wandesk", ".git", "vendor", "og", "dev", "docs"].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkTargets(full, base));
    else if (e.isFile()) {
      const rel = path.relative(base, full).split(path.sep).join("/");
      if (TARGET_PATTERN.test(rel)) out.push({ full, rel });
    }
  }
  return out;
}

const requested = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const apps = (
  requested.length
    ? requested
    : fs.readdirSync(APPS_DIR).filter((a) => fs.statSync(path.join(APPS_DIR, a)).isDirectory())
).sort();

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wandesk-icon-sync-"));
let pngCount = 0;
let icoCount = 0;
let svgCount = 0;

try {
  for (const app of apps) {
    const src512 = path.join(ICONS_512_DIR, `${app}.png`);
    if (!fs.existsSync(src512)) {
      console.warn(`[skip] ${app}: missing ${src512}`);
      continue;
    }
    const appDir = path.join(APPS_DIR, app);
    const targets = walkTargets(appDir, appDir);
    if (!targets.length) continue;

    // Cache resized PNG buffers per (w x h) for this app
    const sizeCache = new Map();
    const getResizedPng = (w, h) => {
      const key = `${w}x${h}`;
      if (sizeCache.has(key)) return sizeCache.get(key);
      if (w === 512 && h === 512) {
        const buf = fs.readFileSync(src512);
        sizeCache.set(key, buf);
        return buf;
      }
      const tmpOut = path.join(tmpDir, `${app}-${key}.png`);
      execFileSync("sips", ["-z", String(h), String(w), src512, "--out", tmpOut], { stdio: "ignore" });
      const buf = fs.readFileSync(tmpOut);
      sizeCache.set(key, buf);
      return buf;
    };

    for (const { full, rel } of targets) {
      const ext = path.extname(rel).toLowerCase();
      if (ext === ".png") {
        const cur = readPngSize(full) || { w: 512, h: 512 };
        fs.writeFileSync(full, getResizedPng(cur.w, cur.h));
        pngCount++;
      } else if (ext === ".ico") {
        const ico = buildPngIco([
          { size: 16, data: getResizedPng(16, 16) },
          { size: 32, data: getResizedPng(32, 32) },
          { size: 48, data: getResizedPng(48, 48) },
        ]);
        fs.writeFileSync(full, ico);
        icoCount++;
      } else if (ext === ".svg") {
        const b64 = getResizedPng(256, 256).toString("base64");
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><image width="256" height="256" href="data:image/png;base64,${b64}"/></svg>\n`;
        fs.writeFileSync(full, svg);
        svgCount++;
      }
    }
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`Synced icons across ${apps.length} apps: ${pngCount} PNG, ${icoCount} ICO, ${svgCount} SVG replaced.`);
