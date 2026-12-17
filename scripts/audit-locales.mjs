// Run after installing presentation's dev dependencies. Inspect source, never bundled assets.
import ts from "../apps/presentation/node_modules/typescript/lib/typescript.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../apps/", import.meta.url));
const apps = "documents spreadsheet presentation whiteboard pdf notes tasks".split(" ");
const languages = "ar de es fr ja ko pt ru zh-CN zh-TW".split(" ");
const fields =
  /^(label|menuLabel|title|placeholder|aria-label|ariaLabel|data-tip|data-tooltip|data-placeholder|tooltip|tip|hint|heading|subtitle|emptyText|buttonText|confirmText|cancelText|okText|caption|textContent|innerText|message|description|statusText)$/;
const helpers =
  /^(alert|confirm|prompt|toast|showToast|showError|setStatus|notify|button|iconButton|menuItem|btn|actionButton|setMessage|showMessage|setHint|setTitle|setTooltip|setLabel|warnUser|dialog|t)$/;

function collect(dir) {
  const keys = new Map();
  let file;
  function add(value, line) {
    const key = value.trim().replace(/\s+/g, " ");
    if (/^(?:\\|\/|=|dc:|def \/)|^[a-z][a-zA-Z]+(?:\.\w+)+$/.test(key)) return;
    if (/^(?:aria-[a-z-]+=|utf-\d+$)/i.test(key)) return;
    if (!/[a-z]{2}/i.test(key) || /[<>{}]|^(?:https?:|data:|www\.)/.test(key)) return;
    if (!keys.has(key)) keys.set(key, file + ":" + line);
  }
  function html(source, line) {
    if (/<[a-z]+:[a-z]/i.test(source)) return;
    const markup = source.replace(/<!--[\s\S]*?-->|<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
    for (const m of markup.matchAll(
      /\s(?:title|placeholder|aria-label|data-placeholder|data-tooltip|data-tip)\s*=\s*(["'])(.*?)\1|>([^<>]+)</gis,
    ))
      add(m[2] ?? m[3], line + markup.slice(0, m.index).split("\n").length - 1);
  }
  const app = path.basename(dir);
  if (app === "spreadsheet") {
    // t() takes namespace keys. Only plain, static ICU messages can match SDK text nodes.
    for (const name of fs.readdirSync(path.join(dir, "src/locales/en"))) {
      file = "src/locales/en/" + name;
      const json = fs.readFileSync(path.join(dir, file), "utf8");
      for (const value of Object.values(JSON.parse(json)))
        add(value, json.slice(0, json.indexOf(JSON.stringify(value))).split("\n").length);
    }
  }
  for (file of [
    "index.html",
    ...fs
      .readdirSync(path.join(dir, "src"), { recursive: true })
      .filter(
        (f) =>
          /\.[cm]?[jt]sx?$/.test(f) &&
          !/(^|\/)(vendor|tests?|__tests__|fixtures)\/|\.(test|spec|min)\./.test(f),
      )
      .map((f) => "src/" + f),
  ]) {
    const source = fs.readFileSync(path.join(dir, file), "utf8");
    if (file.endsWith(".html")) {
      html(source, 1);
      continue;
    }
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    function visit(node) {
      if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node) || ts.isJsxText(node)) {
        const line = ast.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        if (ts.isTemplateExpression(node)) {
          html(node.head.text + node.templateSpans.map((s) => "{}" + s.literal.text).join(""), line);
        } else {
          const s = node.text;
          // Command argument schemas describe types and IDs, not visible labels.
          if (file === "src/commands.js" && ts.isPropertyAssignment(node.parent)) {
            const field = node.parent.name.getText(ast);
            if (field === "title" && /^(?:string|text)\?$/.test(s)) return;
          }
          const markup = file === "src/commands.js" ? s.replaceAll(":<id>", ":{}") : s;
          if (/<[a-z!/][^<>]*>/i.test(markup)) html(markup, line);
          let child = node,
            p = node.parent;
          while (
            (ts.isConditionalExpression(p) && p.condition !== child) ||
            (ts.isBinaryExpression(p) &&
              [
                ts.SyntaxKind.BarBarToken,
                ts.SyntaxKind.QuestionQuestionToken,
                ts.SyntaxKind.AmpersandAmpersandToken,
              ].includes(p.operatorToken.kind) &&
              child === p.right)
          ) {
            child = p;
            p = p.parent;
          }
          const call = ts.isCallExpression(p) && (p.expression.name?.text ?? p.expression.text);
          if (app === "spreadsheet" && (call === "t" || call === "btn")) return;
          if (
            file === "src/text-measure.js" ||
            (file === "src/ui/code-editor.js" &&
              call === "el" &&
              /^span\.ce-(measure|option-kind)$/.test(p.arguments[0]?.text))
          )
            return;
          // Application helpers take the displayed label in different argument positions.
          if (app === "documents") {
            if (["command", "menuButton", "zoomStep", "sub"].includes(call) && p.arguments[0] === child)
              add(s, line);
            if (call === "measure" && file === "src/views/page-setup.js" && p.arguments[1] === child)
              add(s, line);
            if (call === "handle" && file === "src/ui/canvas-rulers.js" && p.arguments[2] === child)
              add(s, line);
            if (
              ts.isPropertyAssignment(p) &&
              p.initializer === child &&
              p.parent.parent.name?.text === "LABELS"
            )
              add(s, line);
          }
          if (
            app === "presentation" &&
            ["align", "viewButton", "view"].includes(call) &&
            p.arguments[1] === child
          )
            add(s, line);
          if (app === "pdf" && call === "forPointer") add(s, line);
          if (
            app === "calendar" &&
            p.name?.text === "label" &&
            p.parent.parent.parent?.name?.text === "VIEWS" &&
            p.initializer === child
          )
            add(s + " view", line);
          if (
            ts.isVariableDeclaration(p) &&
            ["label", "searchTitle", "tooltip", "message"].includes(p.name.text) &&
            p.initializer === child
          )
            add(s, line);
          if (
            ts.isVariableDeclaration(p) &&
            file.endsWith("/accessibility.js") &&
            p.name.text === "text" &&
            p.initializer === child
          )
            add(s, line);
          if (
            app === "whiteboard" &&
            ts.isArrayLiteralExpression(p) &&
            p.parent.parent.name?.text === "tools" &&
            p.elements[2] === child
          )
            add(s, line);
          if (call === "field" && file === "src/views/backstage.js") {
            if (p.arguments[1] === child) add(s, line);
            return;
          }
          if (call === "el" && /icons\.js$/.test(file)) return;
          if (call === "option" && app === "whiteboard" && p.arguments[1] === child) add(s, line);
          if (
            app === "calendar" &&
            ts.isPropertyAssignment(p) &&
            p.name.text === "text" &&
            p.initializer === child
          )
            add(s, line);
          if (
            ((app === "documents" && file.startsWith("src/views/")) || app === "presentation") &&
            ["field", "group", "section"].includes(call) &&
            p.arguments[0] === child
          )
            add(s, line);
          if ((file === "src/app-tools.js" || file === "src/core/aitools.js") && p.name?.text === "description")
            return;
          if (app === "whiteboard" && file === "src/i18n.js" && ts.isPropertyAssignment(p) && p.name === child)
            add(s.split("|").at(-1), line);
          // Whiteboard template bodies are authored canvas content. Only the gallery metadata is UI.
          if (file.startsWith("src/template-library/")) {
            if (
              ts.isArrayLiteralExpression(p) &&
              p.elements[0] === child &&
              ["name", "description"].includes(p.parent.name?.text)
            )
              add(s, line);
            return;
          }
          if (
            ts.isArrayLiteralExpression(p) &&
            p.elements[1] === child &&
            /^[a-z][a-z0-9-]*$/.test(p.elements[0]?.text ?? "") &&
            /^[A-Z][a-z]/.test(s) &&
            !/^[A-Z][a-z]+[A-Z]\w+$/.test(s) &&
            /(?:menu|toolbar|ribbon|commands|organize-view|editor|tools-panel|shell|settings)/i.test(file)
          )
            add(s, line);
          if (
            ((call === "el" || (app === "notes" && call === "h")) && p.arguments.indexOf(child) >= 2) ||
            (call === "tool" && app === "documents" && p.arguments[0] === child) ||
            (call === "item" && app === "whiteboard" && p.arguments[1] === child) ||
            ts.isJsxText(node) ||
            ((ts.isPropertyAssignment(p) || ts.isJsxAttribute(p)) &&
              p.initializer === child &&
              fields.test(p.name.text)) ||
            (ts.isBinaryExpression(p) &&
              p.right === child &&
              p.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
              fields.test(p.left.name?.text)) ||
            (ts.isCallExpression(p) &&
              ((p.expression.name?.text === "setAttribute" &&
                fields.test(p.arguments[0]?.text) &&
                p.arguments[1] === child) ||
                (helpers.test(call) &&
                  p.arguments[app === "whiteboard" && call === "button" ? 1 : 0] === child)))
          )
            add(s, line);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
  return keys;
}

const report = {};
for (const id of apps) {
  const dir = path.join(root, id);
  const keys = collect(dir);
  report[id] = Object.fromEntries(keys);
  for (const lang of languages) {
    const file = path.join(dir, "locales", lang + ".json");
    const dict = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
    const missing = [...keys].filter(([key]) => typeof dict[key] !== "string" || !dict[key].trim());
    console.error(id, lang, missing.length, "missing of", keys.size);
    if (missing.length) process.exitCode = 1;
    if (!process.argv.includes("--json"))
      for (const [key, location] of missing) console.log(id, lang, location, key);
  }
}
if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
