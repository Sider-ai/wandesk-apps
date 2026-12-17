import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../apps');
let errors = 0;
function report(file, message) {
  console.error(`${path.relative(root, file)}: ${message}`);
  errors++;
}
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const dir = path.join(root, entry.name);
  const index = path.join(dir, 'APP.md');
  let content;
  try { content = await readFile(index, 'utf8'); }
  catch (err) {
    if (err.code === 'ENOENT') { report(index, 'missing APP.md'); content = ''; }
    else throw err;
  }
  let help = [];
  try { help = (await readdir(path.join(dir, 'help'), { withFileTypes: true })).filter(e => e.isFile() && e.name.endsWith('.md')).map(e => e.name); }
  catch (err) { if (err.code !== 'ENOENT') throw err; }
  const refs = new Set([...content.matchAll(/help\/([^\s)\]?#]+\.md)/g)].map(m => m[1]));
  for (const ref of refs) if (!help.includes(ref)) report(index, `referenced help/${ref} does not exist`);
  for (const name of help) if (!refs.has(name)) report(path.join(dir, 'help', name), 'not referenced in APP.md');
  for (const [file, text] of [[index, content], ...await Promise.all(help.map(async name => {
    const file = path.join(dir, 'help', name);
    return [file, await readFile(file, 'utf8')];
  }))]) {
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      if (/[\u4e00-\u9fff]/.test(line)) report(file, `line ${i + 1}: contains CJK characters`);
      if (line.includes('desktop_app_run')) report(file, `line ${i + 1}: contains desktop_app_run`);
    });
  }
}
if (errors) { console.error(`Documentation audit failed: ${errors} error(s).`); process.exitCode = 1; }
else console.log('Documentation audit passed: 0 errors.');
