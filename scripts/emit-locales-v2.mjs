#!/usr/bin/env node
// 合并 v1 (2,520) + v2 (6,000) 全量 9 语词典缓存（约 8,520 条核心 UI 词条 × 9 语 = 76,680 译文），
// 生成：
// 1. 跨应用通用词典 -> ../wandesk-online/sdk/locales/<lang>.json
// 2. 应用专属词典 -> apps/<appId>/locales/<lang>.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const APPS_DIR = path.join(ROOT, "apps");
const CACHE_DIR = path.join(ROOT, "scripts/.i18n-cache");
const SHARED_OUT = path.resolve(process.env.WANDESK_ONLINE || path.resolve(ROOT, "../wandesk-online"), "sdk/locales");

const LANGS = ["zh-CN", "zh-TW", "ja", "ko", "es", "fr", "de", "pt", "ru"];

const SKIP_EXACT = new Set([
  "ok","pdf","svg","png","jpg","jpeg","webp","csv","json","html","css","url","api","http","https",
  "get","post","put","delete","patch","head","options","utf-8","rgb","rgba","hex","hsl","px","pt",
  "em","rem","dpi","fps","hz","khz","db","bpm","midi","cad","bim","sql","crm","pos","sla","ats",
  "ai","3d","2d","hd","4k","wandesk","utc","gmt","apa","mla","ieee","chicago","harvard",
  "ecdsa","pbkdf2","aes-gcm","hmac","sha-256","rsa","helvetica","arial","verdana","georgia",
  "trebuchet ms","times new roman","courier new","dm sans","noto sans","eb garamond","roboto mono",
  "caveat","inter","roboto","comic sans ms","impact","tahoma","palatino","garamond","consolas",
  "google docs","google sheets","google slides","google forms","google drawings","google drive",
  "google calendar","vimeo","microsoft forms","microsoft office viewer","figma","loom","miro",
  "youtube","github","twitter","facebook","linkedin","slack","notion","zoom","dropbox","onedrive",
  "nan","null","undefined","true","false","div","span","input","textarea","thead","tbody",
  "tr","td","th","ul","ol","li","nav","main","aside","section","article","canvas","path",
  "rect","circle","polygon","polyline","keydown","keyup","mousedown","mouseup","pointerdown"
]);

function isCleanUi(raw) {
  if (!raw || typeof raw !== "string") return false;
  const s = raw.replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > 64) return false;
  if (SKIP_EXACT.has(s.toLowerCase())) return false;
  if (!/^[A-Z]/.test(s) || !/[A-Za-z]{2,}/.test(s)) return false;
  if (/[_{}<>=;\\`[\]@#*~$^|]/.test(s)) return false;
  if (/^[a-z]+[A-Z]/.test(s) || /^[A-Z][a-z]+[A-Z][a-z]+$/.test(s)) return false;
  if (/^[A-Z0-9_]+$/.test(s) && s.length > 4) return false;
  if (/^M\d|\b[MLHVCSQTAZ]\d/.test(s)) return false;
  if (/https?:|www\.|\.js\b|\.css\b|\.html\b|\.svg\b|\.png\b|\.json\b|\.wasm\b/i.test(s)) return false;
  const words = s.split(" ");
  if (words.length > 7) return false;
  if (s.endsWith(".") && words.length > 4) return false;
  if (/[àâçéèêëîïôûùüÿñæœ]/i.test(s)) return false;
  if (/\b(Texte|Enregistrer|Supprimer|Annuler|Fermer|Ouvrir|Nouveau)\b/.test(s)) return false;
  return true;
}

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules","dist","dist-wandesk","vendor","locales"].includes(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(f));
    else if (/\.(html|js|mjs|ts|jsx|tsx)$/.test(e.name)) out.push(f);
  }
  return out;
}

function extractFile(filePath, bag) {
  const ext = path.extname(filePath).toLowerCase();
  const s = fs.readFileSync(filePath, "utf8");
  if (s.length > 600_000) return;
  if (ext === ".html") {
    for (const m of s.matchAll(/\b(?:title|placeholder|aria-label|data-tooltip|data-tip)=["']([^"'<>]{2,72})["']/gi)) {
      if (isCleanUi(m[1])) bag.add(m[1].replace(/\s+/g, " ").trim());
    }
    for (const m of s.matchAll(/<(?:button|label|option|h[1-6]|span|th|td|a|p|li|dt|dd|legend|summary|title|div)\b[^>]*>([^<>]{2,72})<\/(?:button|label|option|h[1-6]|span|th|td|a|p|li|dt|dd|legend|summary|title|div)>/gi)) {
      if (isCleanUi(m[1])) bag.add(m[1].replace(/\s+/g, " ").trim());
    }
    return;
  }
  for (const m of s.matchAll(/(?:["']?(?:label|title|placeholder|tooltip|tip|hint|aria-label|ariaLabel|heading|header|subtitle|sub|emptyText|empty|buttonText|confirmText|cancelText|okText|description|desc|caption|text|name|category|group|tab|badge|status|summary)["']?)\s*:\s*(["'])([^"'\\\n]{2,72})\1/g)) {
    if (isCleanUi(m[2])) bag.add(m[2].replace(/\s+/g, " ").trim());
  }
  for (const m of s.matchAll(/\.(?:textContent|innerText|placeholder|title)\s*=\s*(["'])([^"'\\\n]{2,72})\1/g)) {
    if (isCleanUi(m[2])) bag.add(m[2].replace(/\s+/g, " ").trim());
  }
  for (const m of s.matchAll(/setAttribute\(\s*["'](?:title|placeholder|aria-label|data-tooltip|data-tip)["']\s*,\s*(["'])([^"'\\\n]{2,72})\1\s*\)/g)) {
    if (isCleanUi(m[2])) bag.add(m[2].replace(/\s+/g, " ").trim());
  }
  for (const m of s.matchAll(/\b(?:el|h|btn|button|menuItem|item|tab|option|toast|confirmDialog|createTextNode|large|small|split|heading|section)\s*\(([\s\S]{1,360}?)\)/g)) {
    let first = true;
    for (const sm of m[1].matchAll(/(["'])([^"'\\\n]{2,72})\1/g)) {
      if (first && /^[a-z][a-z0-9]*(?:[.#][a-zA-Z0-9_-]+)*$/.test(sm[2])) { first = false; continue; }
      first = false;
      if (isCleanUi(sm[2])) bag.add(sm[2].replace(/\s+/g, " ").trim());
    }
  }
  for (const m of s.matchAll(/>([A-Z][A-Za-z0-9 &/+\-.,:!?()'…—–]{1,64})<\//g)) {
    if (isCleanUi(m[1])) bag.add(m[1].replace(/\s+/g, " ").trim());
  }
}

// 1. Load all cached translations (v1 chunks 0..8 + v2 chunks 0..11)
const masterByLang = new Map();
const masterLowerByLang = new Map();

for (const lang of LANGS) {
  const exact = {};
  const lower = {};
  const files = [
    ...Array.from({ length: 9 }, (_, i) => path.join(CACHE_DIR, `${lang}-chunk-${i}.json`)),
    ...Array.from({ length: 12 }, (_, i) => path.join(CACHE_DIR, `${lang}-v2-chunk-${i}.json`)),
  ];
  let loadedChunks = 0;
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    loadedChunks++;
    const data = JSON.parse(fs.readFileSync(f, "utf8"));
    for (const [k, v] of Object.entries(data)) {
      if (typeof v !== "string" || !v.trim()) continue;
      const ck = k.replace(/\s+/g, " ").trim();
      const cv = v.trim();
      if (!exact[ck]) exact[ck] = cv;
      const lk = ck.toLowerCase();
      if (!lower[lk]) lower[lk] = cv;
    }
  }
  if (!loadedChunks) throw new Error(`No translation cache for ${lang}`);
  // Add core essential UI terms guarantee + Wandesk brand UI replacements
  const coreExtras = {
    "zh-CN": {
      "File": "文件", "Edit": "编辑", "View": "视图", "Insert": "插入", "Format": "格式",
      "Tools": "工具", "Help": "帮助", "Window": "窗口", "Bold": "加粗", "Italic": "斜体",
      "Underline": "下划线", "Strikethrough": "删除线", "Left": "左对齐", "Right": "右对齐",
      "Center": "居中", "Justify": "两端对齐", "Top": "顶部", "Bottom": "底部", "Middle": "居中",
      "Text": "文本", "Color": "颜色", "Table": "表格", "Date": "日期", "Time": "时间",
      "Month": "月", "Week": "周", "Day": "日", "Year": "年", "Search": "搜索",
      "None": "无", "Normal": "常规", "Auto": "自动", "Solid": "实线", "Dashed": "虚线", "Dotted": "点线",
      "Number": "数字", "Email": "邮箱", "Password": "密码", "Reset": "重置", "Error": "错误",
      "Wandesk Apps": "Wandesk 应用", "Wandesk Cloud": "Wandesk 云盘", "Sign in with Wandesk": "使用 Wandesk 登录"
    },
    "zh-TW": {
      "File": "檔案", "Edit": "編輯", "View": "檢視", "Insert": "插入", "Format": "格式",
      "Tools": "工具", "Help": "說明", "Window": "視窗", "Bold": "粗體", "Italic": "斜體",
      "Underline": "底線", "Strikethrough": "刪除線", "Left": "靠左", "Right": "靠右",
      "Center": "置中", "Justify": "左右對齊", "Top": "頂部", "Bottom": "底部", "Middle": "置中",
      "Text": "文字", "Color": "顏色", "Table": "表格", "Date": "日期", "Time": "時間",
      "Month": "月", "Week": "週", "Day": "日", "Year": "年", "Search": "搜尋",
      "None": "無", "Normal": "一般", "Auto": "自動", "Solid": "實線", "Dashed": "虛線", "Dotted": "點線",
      "Number": "數字", "Email": "電子郵件", "Password": "密碼", "Reset": "重設", "Error": "錯誤",
      "Wandesk Apps": "Wandesk 應用程式", "Wandesk Cloud": "Wandesk 雲端", "Sign in with Wandesk": "使用 Wandesk 登入"
    },
    ja: {
      "File": "ファイル", "Edit": "編集", "View": "表示", "Insert": "挿入", "Format": "書式",
      "Tools": "ツール", "Help": "ヘルプ", "Window": "ウィンドウ", "Bold": "太字", "Italic": "斜体",
      "Underline": "下線", "Strikethrough": "取り消し線", "Left": "左揃え", "Right": "右揃え",
      "Center": "中央揃え", "Justify": "両端揃え", "Top": "上", "Bottom": "下", "Middle": "中央",
      "Text": "テキスト", "Color": "色", "Table": "表", "Date": "日付", "Time": "時刻",
      "Month": "月", "Week": "週", "Day": "日", "Year": "年", "Search": "検索",
      "None": "なし", "Normal": "標準", "Auto": "自動", "Solid": "実線", "Dashed": "破線", "Dotted": "点線",
      "Number": "数値", "Email": "メール", "Password": "パスワード", "Reset": "リセット", "Error": "エラー",
      "Wandesk Apps": "Wandesk アプリ", "Wandesk Cloud": "Wandesk クラウド", "Sign in with Wandesk": "Wandesk でログイン"
    },
    ko: {
      "File": "파일", "Edit": "편집", "View": "보기", "Insert": "삽입", "Format": "서식",
      "Tools": "도구", "Help": "도움말", "Window": "창", "Bold": "굵게", "Italic": "기울임꼴",
      "Underline": "밑줄", "Strikethrough": "취소선", "Left": "왼쪽", "Right": "오른쪽",
      "Center": "가운데", "Justify": "양쪽 맞춤", "Top": "위쪽", "Bottom": "아래쪽", "Middle": "중간",
      "Text": "텍스트", "Color": "색상", "Table": "표", "Date": "날짜", "Time": "시간",
      "Month": "월", "Week": "주", "Day": "일", "Year": "년", "Search": "검색",
      "None": "없음", "Normal": "일반", "Auto": "자동", "Solid": "실선", "Dashed": "파선", "Dotted": "점선",
      "Number": "숫자", "Email": "이메일", "Password": "비밀번호", "Reset": "초기화", "Error": "오류",
      "Wandesk Apps": "Wandesk 앱", "Wandesk Cloud": "Wandesk 클라우드", "Sign in with Wandesk": "Wandesk로 로그인"
    },
    es: {
      "File": "Archivo", "Edit": "Editar", "View": "Ver", "Insert": "Insertar", "Format": "Formato",
      "Tools": "Herramientas", "Help": "Ayuda", "Window": "Ventana", "Bold": "Negrita", "Italic": "Cursiva",
      "Underline": "Subrayado", "Strikethrough": "Tachado", "Left": "Izquierda", "Right": "Derecha",
      "Center": "Centro", "Justify": "Justificar", "Top": "Superior", "Bottom": "Inferior", "Middle": "Medio",
      "Text": "Texto", "Color": "Color", "Table": "Tabla", "Date": "Fecha", "Time": "Hora",
      "Month": "Mes", "Week": "Semana", "Day": "Día", "Year": "Año", "Search": "Buscar",
      "None": "Ninguno", "Normal": "Normal", "Auto": "Automático", "Solid": "Sólido", "Dashed": "Discontinuo", "Dotted": "Punteado",
      "Number": "Número", "Email": "Correo", "Password": "Contraseña", "Reset": "Restablecer", "Error": "Error",
      "Wandesk Apps": "Apps de Wandesk", "Wandesk Cloud": "Nube de Wandesk", "Sign in with Wandesk": "Iniciar sesión con Wandesk"
    },
    fr: {
      "File": "Fichier", "Edit": "Édition", "View": "Affichage", "Insert": "Insertion", "Format": "Format",
      "Tools": "Outils", "Help": "Aide", "Window": "Fenêtre", "Bold": "Gras", "Italic": "Italique",
      "Underline": "Souligné", "Strikethrough": "Barré", "Left": "Gauche", "Right": "Droite",
      "Center": "Centrer", "Justify": "Justifier", "Top": "Haut", "Bottom": "Bas", "Middle": "Milieu",
      "Text": "Texte", "Color": "Couleur", "Table": "Tableau", "Date": "Date", "Time": "Heure",
      "Month": "Mois", "Week": "Semaine", "Day": "Jour", "Year": "Année", "Search": "Rechercher",
      "None": "Aucun", "Normal": "Normal", "Auto": "Automatique", "Solid": "Plein", "Dashed": "Tirets", "Dotted": "Pointillés",
      "Number": "Nombre", "Email": "E-mail", "Password": "Mot de passe", "Reset": "Réinitialiser", "Error": "Erreur",
      "Wandesk Apps": "Applications Wandesk", "Wandesk Cloud": "Cloud Wandesk", "Sign in with Wandesk": "Se connecter avec Wandesk"
    },
    de: {
      "File": "Datei", "Edit": "Bearbeiten", "View": "Ansicht", "Insert": "Einfügen", "Format": "Format",
      "Tools": "Werkzeuge", "Help": "Hilfe", "Window": "Fenster", "Bold": "Fett", "Italic": "Kursiv",
      "Underline": "Unterstrichen", "Strikethrough": "Durchgestrichen", "Left": "Links", "Right": "Rechts",
      "Center": "Zentriert", "Justify": "Blocksatz", "Top": "Oben", "Bottom": "Unten", "Middle": "Mitte",
      "Text": "Text", "Color": "Farbe", "Table": "Tabelle", "Date": "Datum", "Time": "Zeit",
      "Month": "Monat", "Week": "Woche", "Day": "Tag", "Year": "Jahr", "Search": "Suchen",
      "None": "Keine", "Normal": "Normal", "Auto": "Automatisch", "Solid": "Durchgezogen", "Dashed": "Gestrichelt", "Dotted": "Gepunktet",
      "Number": "Zahl", "Email": "E-Mail", "Password": "Passwort", "Reset": "Zurücksetzen", "Error": "Fehler",
      "Wandesk Apps": "Wandesk-Apps", "Wandesk Cloud": "Wandesk-Cloud", "Sign in with Wandesk": "Mit Wandesk anmelden"
    },
    pt: {
      "File": "Arquivo", "Edit": "Editar", "View": "Visualizar", "Insert": "Inserir", "Format": "Formatar",
      "Tools": "Ferramentas", "Help": "Ajuda", "Window": "Janela", "Bold": "Negrito", "Italic": "Itálico",
      "Underline": "Sublinhado", "Strikethrough": "Tachado", "Left": "Esquerda", "Right": "Direita",
      "Center": "Centro", "Justify": "Justificar", "Top": "Superior", "Bottom": "Inferior", "Middle": "Meio",
      "Text": "Texto", "Color": "Cor", "Table": "Tabela", "Date": "Data", "Time": "Hora",
      "Month": "Mês", "Week": "Semana", "Day": "Dia", "Year": "Ano", "Search": "Pesquisar",
      "None": "Nenhum", "Normal": "Normal", "Auto": "Automático", "Solid": "Sólido", "Dashed": "Tracejado", "Dotted": "Pontilhado",
      "Number": "Número", "Email": "E-mail", "Password": "Senha", "Reset": "Redefinir", "Error": "Erro",
      "Wandesk Apps": "Apps Wandesk", "Wandesk Cloud": "Nuvem Wandesk", "Sign in with Wandesk": "Entrar com Wandesk"
    },
    ru: {
      "File": "Файл", "Edit": "Правка", "View": "Вид", "Insert": "Вставка", "Format": "Формат",
      "Tools": "Инструменты", "Help": "Справка", "Window": "Окно", "Bold": "Жирный", "Italic": "Курсив",
      "Underline": "Подчёркнутый", "Strikethrough": "Зачёркнутый", "Left": "Слева", "Right": "Справа",
      "Center": "По центру", "Justify": "По ширине", "Top": "Сверху", "Bottom": "Снизу", "Middle": "Посередине",
      "Text": "Текст", "Color": "Цвет", "Table": "Таблица", "Date": "Дата", "Time": "Время",
      "Month": "Месяц", "Week": "Неделя", "Day": "День", "Year": "Год", "Search": "Поиск",
      "None": "Нет", "Normal": "Обычный", "Auto": "Авто", "Solid": "Сплошная", "Dashed": "Штриховая", "Dotted": "Пунктирная",
      "Number": "Число", "Email": "Эл. почта", "Password": "Пароль", "Reset": "Сбросить", "Error": "Ошибка",
      "Wandesk Apps": "Приложения Wandesk", "Wandesk Cloud": "Облако Wandesk", "Sign in with Wandesk": "Войти через Wandesk"
    },
  }[lang];
  for (const [k, v] of Object.entries(coreExtras)) {
    exact[k] = v;
    lower[k.toLowerCase()] = v;
  }
  masterByLang.set(lang, exact);
  masterLowerByLang.set(lang, lower);
  console.log(`Loaded ${lang}: ${Object.keys(exact).length} translations (${loadedChunks}/21 chunks)`);
}

// 2. Scan apps to compute cross-app frequency and per-app bags
const apps = fs.readdirSync(APPS_DIR).filter((a) => fs.statSync(path.join(APPS_DIR, a)).isDirectory()).sort();
const perApp = new Map();
const appCount = new Map();

for (const app of apps) {
  const bag = new Set();
  if (app === "spreadsheet") {
    const enDir = path.join(APPS_DIR, "spreadsheet/src/locales/en");
    for (const fn of fs.readdirSync(enDir)) {
      if (!fn.endsWith(".json")) continue;
      for (const v of Object.values(JSON.parse(fs.readFileSync(path.join(enDir, fn), "utf8")))) {
        if (typeof v === "string" && !v.includes("{")) {
          const s = v.replace(/\s+/g, " ").trim();
          if (s.length >= 2 && s.length <= 72) bag.add(s);
        }
      }
    }
  } else {
    const idx = path.join(APPS_DIR, app, "index.html");
    if (fs.existsSync(idx)) extractFile(idx, bag);
    for (const f of walk(path.join(APPS_DIR, app, "src"))) extractFile(f, bag);
  }
  perApp.set(app, bag);
  for (const s of bag) {
    const lk = s.toLowerCase();
    appCount.set(lk, (appCount.get(lk) || 0) + 1);
  }
}

// 3. Emit shared universal UI dictionary (/apps/locales/<lang>.json): strings appearing in >= 2 apps + all core UI terms
const ALWAYS_SHARED = new Set([
  "File","Edit","View","Insert","Format","Tools","Help","Window","Bold","Italic","Underline","Strikethrough",
  "Left","Right","Center","Justify","Top","Bottom","Middle","Text","Color","Table","Date","Time",
  "Month","Week","Day","Year","Search","None","Normal","Auto","Solid","Dashed","Dotted","Number",
  "Email","Password","Reset","Error","Save","Open","Close","Cancel","Delete","Undo","Redo","Copy","Paste","Cut"
]);
fs.mkdirSync(SHARED_OUT, { recursive: true });
const sharedKeys = new Set();
const enZh = masterByLang.get("zh-CN");
for (const k of Object.keys(enZh)) {
  if ((appCount.get(k.toLowerCase()) || 0) >= 2 || ALWAYS_SHARED.has(k)) {
    sharedKeys.add(k);
  }
}
for (const lang of LANGS) {
  const exact = masterByLang.get(lang);
  const lower = masterLowerByLang.get(lang);
  const out = {};
  for (const k of sharedKeys) {
    const v = exact[k] || lower[k.toLowerCase()];
    if (v) out[k] = v;
  }
  const output = path.join(SHARED_OUT, `${lang}.json`);
  const existing = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, "utf8")) : {};
  fs.writeFileSync(output, JSON.stringify({ ...out, ...existing }) + "\n");
}
console.log(`\n✓ Wrote shared universal UI dictionaries (${sharedKeys.size} keys × ${LANGS.length} langs) to ${SHARED_OUT}`);

// 4. Emit per-app locales/<lang>.json (excluding keys already in shared dict to stay lean & fast)
const sharedLower = new Set([...sharedKeys].map((k) => k.toLowerCase()));
const CORE = new Set(["documents","spreadsheet","presentation","whiteboard","pdf","notes","records","photo-studio","vector-studio","video-studio","3d","tasks","calendar"]);

for (const app of apps) {
  const bag = perApp.get(app);
  const locDir = path.join(APPS_DIR, app, "locales");
  fs.mkdirSync(locDir, { recursive: true });

  let appSpecificCount = 0;
  let totalCovered = 0;
  for (const lang of LANGS) {
    const exact = masterByLang.get(lang);
    const lower = masterLowerByLang.get(lang);
    const appDict = {};
    let cov = 0;
    for (const s of bag) {
      const v = exact[s] || lower[s.toLowerCase()];
      if (!v) continue;
      cov++;
      if (!sharedLower.has(s.toLowerCase())) {
        appDict[s] = v;
      }
    }
    if (lang === "zh-CN") {
      appSpecificCount = Object.keys(appDict).length;
      totalCovered = cov;
    }
    const output = path.join(locDir, `${lang}.json`);
    const existing = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, "utf8")) : {};
    fs.writeFileSync(output, JSON.stringify({ ...appDict, ...existing }, null, 2) + "\n");
  }
  if (CORE.has(app)) {
    const pct = bag.size ? Math.round((totalCovered / bag.size) * 100) : 100;
    console.log(`  [${app.padEnd(15)}] covered=${String(totalCovered).padStart(4)}/${String(bag.size).padStart(4)} (${pct}%) | app-specific=${appSpecificCount} + shared=${sharedKeys.size}`);
  }
}
console.log(`\n✓ Generated 9-language locales for ALL ${apps.length} apps!`);
