// Paragraphs, lists and tables described as plain blocks, checked first and then written into a document model.
import { paragraph, paragraphLength, locate } from '../engine/model.js';
import { resolveStyledParagraph } from '../engine/styles.js';
import { newList } from '../engine/numbering.js';
import { bodyFieldRanges } from '../engine/body-fields.js';
import { cellContext } from '../engine/tables.js';
import { imageInfo } from '../engine/images.js';
import { insertTableOfContents } from '../engine/toc.js';
import { at, checkFields, cmToTwips, normalizeAlign, paragraphPatch, pick, PARAGRAPH_FIELDS, RUN_FIELDS, runPatch, toHexColor } from './values.js';

const CJK = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/u;
export const textWidth = text => [...text].reduce((n, c) => n + (CJK.test(c) ? 2 : 1), 0);

/* ---------- Text ---------- */

const PART_FIELDS = ['text', 'link', ...RUN_FIELDS];
/** Text as runs: `"plain **bold** text"`, or a list of strings and { text, link, bold, size, ... }. */
export function readText(value, where = 'text') {
  const parts = Array.isArray(value) ? value : [value], runs = [];
  parts.forEach((part, i) => {
    const place = Array.isArray(value) ? `${where}[${i}]` : where;
    if (typeof part === 'number') part = String(part);
    const { text, link, ...format } = typeof part === 'string' ? { text: part } : (checkFields(part, PART_FIELDS, place), part);
    if (typeof text !== 'string') throw new Error(`${place} must be text: a string, or a list such as ["Total ", { text: "$12", bold: true }].`);
    const patch = at(place, () => runPatch(format));
    // A line break inside a paragraph; other control characters have no place in one.
    const clean = text.replace(/\r\n?|\n/g, '\v').replace(/[\u0000-\u0008\u000c\u000e-\u001f\u007f\ufffc]/g, '');
    clean.split(/\*\*(?=\S)([^*]*[^*\s])\*\*/).forEach((piece, n) => { if (piece) runs.push({ text: piece, patch: n % 2 ? { ...patch, bold: true, boldCs: true } : patch, link }); });
  });
  return runs;
}
const plain = runs => runs.map(run => run.text).join('');

/* ---------- Checking ---------- */

const TEXT_FIELDS = ['text', ...RUN_FIELDS, ...PARAGRAPH_FIELDS];
const CELL_FIELDS = ['text', ...RUN_FIELDS, 'align', 'valign', 'shading', 'colSpan', 'rowSpan'];
export const BLOCK_FIELDS = Object.freeze({
  title: TEXT_FIELDS, subtitle: TEXT_FIELDS, heading: ['level', ...TEXT_FIELDS], paragraph: ['style', ...TEXT_FIELDS],
  list: ['items', 'ordered', 'numbering', 'continue', ...RUN_FIELDS, ...PARAGRAPH_FIELDS],
  table: ['rows', 'caption', 'headerRows', 'headerShading', 'headerColor', 'totalRow', 'banded', 'align', 'valign', 'columnWidthsCm', 'columnWidths', 'borders', 'borderColor', 'rowHeightCm', 'keepTogether', 'font', 'size', 'color'],
  image: ['path', 'widthCm', 'heightCm', 'alt', 'caption', 'align'],
  toc: ['title', 'levels'], divider: ['color'], pageBreak: [],
});
const NUMBER_FORMATS = { '1': 'decimal', a: 'lowerLetter', A: 'upperLetter', i: 'lowerRoman', I: 'upperRoman' };
const BORDERS = { all: ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'], horizontal: ['top', 'bottom', 'insideH'], outer: ['top', 'left', 'bottom', 'right'], none: [] };

function readTextBlock(block, where) {
  return { runs: at(where, () => readText(block.text, 'text')), run: at(where, () => runPatch(block)), paragraph: at(where, () => paragraphPatch(block)) };
}

function readItems(items, where, level = 0) {
  if (!Array.isArray(items) || !items.length) throw new Error(`${where} must be a list of strings or { text, items } objects.`);
  if (level > 8) throw new Error(`${where} is nested too deeply.`);
  return items.flatMap((item, i) => {
    const place = `${where}[${i}]`;
    if (typeof item === 'string' || Array.isArray(item)) return [{ level, runs: readText(item, place) }];
    checkFields(item, ['text', 'items'], place);
    return [{ level, runs: readText(item.text, `${place}.text`) }, ...(item.items ? readItems(item.items, `${place}.items`, level + 1) : [])];
  });
}

/** "(1)", "1)", "a.", "第1条": the first number or letter is the counter, the rest is kept. */
function readNumbering(pattern, where) {
  const match = /^([^0-9A-Za-z]*)([1aAiI])([^0-9A-Za-z]*)$/.exec(String(pattern));
  if (!match) throw new Error(`${where}.numbering "${pattern}" must show the first number: "1.", "(1)", "a)", "I." or "第1条".`);
  return { format: NUMBER_FORMATS[match[2]], before: match[1], after: match[3] };
}

/** Rows with merged cells placed on the grid: covered positions are left out of the row, as in HTML. */
function readRows(rows, where) {
  if (!Array.isArray(rows) || !rows.length || !rows.every(Array.isArray)) throw new Error(`${where}.rows must be a list of rows, each a list of cells: [["Item", "Cost"], ["Rent", "5,800"]].`);
  if (rows.length > 500) throw new Error(`${where}.rows has ${rows.length} rows; a table takes up to 500.`);
  const taken = rows.map(() => []), cells = [];
  rows.forEach((row, r) => {
    let c = 0;
    row.forEach((cell, i) => {
      const place = `${where}.rows[${r}][${i}]`;
      while (taken[r][c]) c++;
      const spec = cell === null || cell === undefined ? { text: '' } : ['string', 'number'].includes(typeof cell) || Array.isArray(cell) ? { text: cell } : cell;
      checkFields(spec, CELL_FIELDS, place);
      const { colSpan = 1, rowSpan = 1 } = spec;
      if (![colSpan, rowSpan].every(n => Number.isInteger(n) && n > 0)) throw new Error(`${place}: colSpan and rowSpan are whole numbers from 1.`);
      if (r + rowSpan > rows.length) throw new Error(`${place}: rowSpan ${rowSpan} goes past the last row.`);
      for (let y = r; y < r + rowSpan; y++) for (let x = c; x < c + colSpan; x++) {
        if (taken[y][x]) throw new Error(`${place} overlaps another merged cell.`);
        taken[y][x] = true;
      }
      const lines = Array.isArray(spec.text) ? [readText(spec.text, place)] : String(spec.text ?? '').split(/\r\n?|\n/).map(line => readText(line, place));
      cells.push({ row: r, column: c, colSpan, rowSpan, lines, run: at(place, () => runPatch(spec)),
        align: spec.align === undefined ? undefined : at(place, () => normalizeAlign(spec.align)),
        valign: spec.valign === undefined ? undefined : readValign(spec.valign, place),
        shading: spec.shading === undefined ? undefined : at(place, () => toHexColor(spec.shading)) });
      c += colSpan;
    });
  });
  const columns = Math.max(...taken.map(row => row.length));
  if (columns > 32) throw new Error(`${where}.rows has ${columns} columns; a table takes up to 32.`);
  taken.forEach((row, r) => { for (let c = 0; c < columns; c++) if (!row[c]) cells.push({ row: r, column: c, colSpan: 1, rowSpan: 1, lines: [[]], run: {} }); });
  return { count: rows.length, columns, cells: cells.sort((a, b) => a.row - b.row || a.column - b.column) };
}
function readValign(value, where) {
  if (!['top', 'center', 'bottom'].includes(value)) throw new Error(`${where}: valign must be "top", "center" or "bottom".`);
  return value;
}

function readTable(block, where) {
  const { count, columns, cells } = readRows(block.rows, where), headerRows = block.headerRows ?? (count > 1 ? 1 : 0);
  if (!Number.isInteger(headerRows) || headerRows < 0 || headerRows > count) throw new Error(`${where}.headerRows must be 0 to ${count}.`);
  if (cells.some(cell => cell.row < headerRows && cell.row + cell.rowSpan > headerRows)) throw new Error(`${where}: a cell merged down from the header needs headerRows to cover it.`);
  const borders = block.borders ?? 'all';
  if (!Object.hasOwn(BORDERS, borders)) throw new Error(`${where}.borders must be one of ${Object.keys(BORDERS).join(', ')}.`);
  for (const key of ['columnWidthsCm', 'columnWidths']) if (block[key] !== undefined && !(Array.isArray(block[key]) && block[key].length === columns && block[key].every(w => Number.isFinite(w) && w > 0))) {
    throw new Error(`${where}.${key} needs ${columns} positive numbers, one for each column.`);
  }
  const align = Array.isArray(block.align) ? block.align : Array(columns).fill(block.align ?? 'left');
  if (align.length !== columns) throw new Error(`${where}.align has ${align.length} values for ${columns} columns.`);
  return at(where, () => ({
    type: 'table', count, columns, cells, headerRows, borders, caption: block.caption === undefined ? null : readText(block.caption, 'caption'),
    borderColor: block.borderColor === undefined ? 'BFBFBF' : toHexColor(block.borderColor),
    headerShading: block.headerShading === undefined ? borders === 'none' ? null : undefined : block.headerShading === 'none' ? null : toHexColor(block.headerShading),
    headerColor: block.headerColor === undefined ? null : toHexColor(block.headerColor),
    totalRow: !!block.totalRow, banded: !!block.banded, keepTogether: !!block.keepTogether,
    align: align.map(normalizeAlign), valign: readValign(block.valign ?? 'center', 'valign'),
    widthsCm: block.columnWidthsCm, weights: block.columnWidths, rowHeight: block.rowHeightCm === undefined ? 0 : cmToTwips(block.rowHeightCm),
    run: runPatch(pick(block, ['font', 'size', 'color'])),
  }));
}

/** Check blocks and turn their units into the engine's. Every error names the block and field it is about. */
export function readBlocks(blocks, where = 'blocks') {
  if (!Array.isArray(blocks) || !blocks.length) throw new Error(`${where} must be a list such as [{ type: "heading", level: 1, text: "Scope" }, "A paragraph", { type: "table", rows: [["A", "B"]] }].`);
  return blocks.map((block, i) => {
    const place = `${where}[${i}]`;
    if (typeof block === 'string') block = { type: 'paragraph', text: block };
    const { type, ...spec } = block || {};
    if (!Object.hasOwn(BLOCK_FIELDS, type ?? '')) throw new Error(`${place}: type ${JSON.stringify(type)} is not one of ${Object.keys(BLOCK_FIELDS).join(', ')}.`);
    checkFields(spec, BLOCK_FIELDS[type], `${place} (${type})`);
    if (type === 'title' || type === 'subtitle') return { type, style: type === 'title' ? 'Title' : 'Subtitle', ...readTextBlock(spec, place) };
    if (type === 'heading') {
      const level = spec.level ?? 1;
      if (!Number.isInteger(level) || level < 1 || level > 6) throw new Error(`${place}.level must be 1 to 6.`);
      return { type, style: `Heading${level}`, level, ...readTextBlock(spec, place) };
    }
    if (type === 'paragraph') return { type, style: spec.style, ...readTextBlock(spec, place) };
    if (type === 'list') return { type, items: readItems(spec.items, `${place}.items`), ordered: !!spec.ordered || !!spec.numbering, continue: !!spec.continue,
      numbering: spec.numbering ? readNumbering(spec.numbering, place) : null, run: at(place, () => runPatch(spec)), paragraph: at(place, () => paragraphPatch(spec)) };
    if (type === 'table') return readTable(spec, place);
    if (type === 'image') {
      if (typeof spec.path !== 'string' || !spec.path) throw new Error(`${place}.path must be a file such as "/Pictures/photo.png".`);
      return { type, path: spec.path, alt: spec.alt || '', width: spec.widthCm, height: spec.heightCm, align: at(place, () => normalizeAlign(spec.align ?? 'center')), caption: spec.caption === undefined ? null : readText(spec.caption, `${place}.caption`) };
    }
    if (type === 'toc') {
      if (![undefined, 1, 2, 3, 4, 5, 6].includes(spec.levels)) throw new Error(`${place}.levels must be 1 to 6.`);
      return { type, title: spec.title ?? null, levels: spec.levels ?? 3 };
    }
    return { type, color: type === 'divider' ? at(place, () => toHexColor(spec.color ?? 'BFBFBF')) : undefined };
  });
}

/** Fetch the pictures blocks name, before anything is written. `load(path)` gives { bytes, mime }. */
export async function loadPictures(blocks, load) {
  for (const [i, block] of blocks.entries()) if (block.type === 'image') {
    try { block.asset = await load(block.path); block.info = imageInfo(block.asset.bytes); }
    catch (error) { throw new Error(`blocks[${i}]: the picture ${block.path} could not be used: ${error.message || error}`); }
  }
}

export const blocksText = blocks => blocks.flatMap(b => b.type === 'table' ? b.cells.flatMap(c => c.lines.map(plain)) : b.type === 'list' ? b.items.map(item => plain(item.runs)) : [plain(b.runs || b.caption || [])]).join('\n');

/* ---------- Styles ---------- */

const compact = name => String(name || '').toLowerCase().replace(/[\s_-]/g, '');
/** The document's own paragraph style for a name or id: Word files in other languages keep "heading 1" under another id. */
export function findStyle(model, name) {
  const definitions = model.styles.definitions;
  if (definitions[name]?.type === 'paragraph') return name;
  return Object.values(definitions).find(style => style.type === 'paragraph' && compact(style.name) === compact(name))?.id || null;
}
const paragraphStyles = model => Object.values(model.styles.definitions).filter(style => style.type === 'paragraph').map(style => style.id).slice(0, 30).join(', ');
export function requireStyle(model, name) {
  const id = findStyle(model, name);
  if (!id) throw new Error(`No paragraph style "${name}". This document has: ${paragraphStyles(model)}.`);
  return id;
}
// For files without a style of that name.
const PLAIN_LOOK = { Title: { fontSize: 22, bold: true }, Subtitle: { fontSize: 13 }, Heading1: { fontSize: 16, bold: true }, Heading2: { fontSize: 14, bold: true }, Heading3: { fontSize: 12, bold: true } };

/* ---------- Writing ---------- */

const bodyIndex = (model, id) => model.paragraphs.findIndex(p => p.id === id);
const edge = (style, size, color) => ({ style, size, color });

/** Column widths in twips that fill `available`, wider where the text is longer. */
function columnGrid(table, available) {
  if (table.widthsCm) {
    const widths = table.widthsCm.map(cmToTwips), total = widths.reduce((a, b) => a + b, 0);
    // A total a little over the page is a rounding slip; more than that is a mistake worth naming.
    if (total > available * 1.02) throw new Error(`columnWidthsCm add up to ${(total / 567).toFixed(1)} cm, but the text area is ${(available / 567).toFixed(1)} cm wide.`);
    return total > available ? widths.map(w => Math.floor(w * available / total)) : widths;
  }
  const longest = Array(table.columns).fill(4);
  for (const cell of table.cells) if (cell.colSpan === 1) longest[cell.column] = Math.max(longest[cell.column], ...cell.lines.map(runs => textWidth(plain(runs)) + (cell.row < table.headerRows ? 1 : 0)));
  // Short columns get the room their text needs; long ones share the rest by the square root, so one long note does not starve them.
  const weights = table.weights || longest.map(n => n <= 14 ? n + 3 : 17 + Math.sqrt(n - 14) * 3.2), sum = weights.reduce((a, b) => a + b, 0);
  const grid = weights.map(w => Math.floor(available * w / sum));
  grid[grid.length - 1] += available - grid.reduce((a, b) => a + b, 0);
  return grid;
}

/**
 * Write checked blocks before body paragraph `index`. Call it inside an editor transaction, or on a model of its
 * own. Returns the paragraphs written (ids, in order), those of plain text among them, and the tables.
 */
export function writeBlocks(model, index, blocks, { images = new Map() } = {}) {
  const position = index < model.paragraphs.length ? model.paragraphOffset(index) : model.text.length;
  if (model.hasBodyFields && bodyFieldRanges(model.paragraphs).some(field => field.start < position && position <= field.end)) throw new Error('That place is inside a field, such as the table of contents. Choose a paragraph after it.');
  const before = model.trackChanges ? model.text : null;
  const jobs = [], entries = [], tocs = [], pictures = [], numbers = { bullet: null, ordered: null };
  // A table has no space of its own below it.
  let gap = !!model.paragraphs[index - 1]?.cellId, breakNext = false;
  const tableText = findStyle(model, 'TableText') || findStyle(model, 'Table Text');
  model.select(position);
  const available = Math.floor(model.sectionWritingWidth) - 10;

  const add = (runs, { style = null, run = {}, format = {}, list = null, cell = null, look = null } = {}) => {
    const p = paragraph(plain(runs), { ...(style ? { styleId: style, styleChanged: true } : {}), ...(cell || {}) });
    if (list) { p.list = list; p.listChanged = true; }
    resolveStyledParagraph(p, model.styles, model.numbering);
    if (!cell) {
      if (breakNext) { format = { ...format, pageBreakBefore: true }; breakNext = false; }
      if (gap && format.spaceBefore === undefined && (p.format?.spaceBefore || 0) < 9) format = { ...format, spaceBefore: 9 };
      gap = false;
    }
    jobs.push({ id: p.id, format, run: { ...look, ...run }, runs });
    return p;
  };
  const styled = (block, name) => {
    const style = name ? findStyle(model, name) : null;
    if (block.type === 'paragraph' && name && !style) requireStyle(model, name);
    return add(block.runs, { style, run: block.run, format: { ...(name && !style ? { keepNext: true, spaceAfter: 6 } : {}), ...block.paragraph }, look: name && !style ? { ...PLAIN_LOOK[name], boldCs: PLAIN_LOOK[name]?.bold ?? false } : null });
  };
  // An empty paragraph where Word needs one (between two tables, after the last), too low to show.
  const filler = height => add([], { format: { lineRule: 'exact', lineSpacing: height, spaceBefore: 0, spaceAfter: 0 }, run: { fontSize: 1, fontSizeCs: 1 } });

  const written = [], prose = [];
  const captionLook = { alignment: 'center', spaceBefore: 6, spaceAfter: 4 };
  for (const block of blocks) {
    if (block.type === 'pageBreak') { breakNext = true; continue; }
    if (block.type === 'list') {
      const kind = block.ordered ? 'ordered' : 'bullet';
      if (!block.continue || !numbers[kind]) {
        numbers[kind] = newList(model.numbering, block.ordered ? 'number' : 'bullet');
        const { levels } = model.numbering.abstracts[model.numbering.instances[numbers[kind]].abstractId];
        if (block.numbering) Object.assign(levels[0], { format: block.numbering.format, text: `${block.numbering.before}%1${block.numbering.after}` });
        // A marker of several characters ("2.1.", "第1条") needs its room before the text.
        let left = 360;
        for (const [n, level] of levels.entries()) {
          const room = Math.max(360, textWidth(level.text.replace(/%/g, '')) * 125);
          left += room; level.geometry = { ...level.geometry, indentLeft: left, firstLine: -room };
        }
      }
      block.items.forEach((item, i) => written.push(add(item.runs, { list: { numId: numbers[kind], level: item.level, direct: true }, run: block.run,
        format: { ...(i < block.items.length - 1 ? { spaceAfter: 3 } : {}), ...block.paragraph } })));
      continue;
    }
    if (block.type === 'table') {
      if (block.caption) written.push(add(block.caption, { format: { ...captionLook, keepNext: true }, run: { bold: true, boldCs: true } }));
      // The table goes in before this paragraph.
      if (breakNext) written.push(filler(1));
      if (entries.length && entries.at(-1).place === written.at(-1)) jobs.find(job => job.id === entries.at(-1).place.id).format.lineSpacing = 8;
      const place = filler(1);
      written.push(place); entries.push({ block, place }); gap = true;
      continue;
    }
    if (block.type === 'image') {
      const p = add([], { format: { alignment: block.align, spaceAfter: block.caption ? 2 : 9, ...(block.caption ? { keepNext: true } : {}) } });
      written.push(p); pictures.push({ id: p.id, block });
      if (block.caption) written.push(add(block.caption, { format: { ...captionLook, spaceBefore: 0 }, run: {} }));
      continue;
    }
    if (block.type === 'toc') { const p = add([]); written.push(p); tocs.push({ id: p.id, block }); continue; }
    if (block.type === 'divider') { written.push(add([], { format: { spaceBefore: 0, spaceAfter: 8, lineRule: 'exact', lineSpacing: 6, paragraphBorders: { bottom: { style: 'single', size: 6, color: block.color, space: 1 } } } })); continue; }
    const p = styled(block, block.style);
    written.push(p); if (block.type === 'paragraph' && !block.style) prose.push(p.id);
  }
  if (breakNext) written.push(add([]));

  // Two tables side by side would join: the paragraph the first left stays between them. So does the document's last.
  const next = model.paragraphs[index];
  model.checkpoint();
  model.paragraphs.splice(index, 0, ...written);
  model.stylesEnabled = true;
  model.didChange();

  const tables = [];
  for (const { block, place } of entries) {
    model.select(model.paragraphOffset(bodyIndex(model, place.id)));
    model.insertTable(block.count, block.columns);
    const table = model.tableContext.table;
    tables.push(table);
    shapeTable(model, table, block, { available, tableText, add });
    const after = bodyIndex(model, place.id), following = model.paragraphs[after + 1];
    const last = place === written.at(-1);
    if (following && !following.cellId && !entries.some(e => e.place === following) && (!last || next)) {
      model.paragraphs.splice(after, 1); jobs.splice(jobs.findIndex(job => job.id === place.id), 1); written.splice(written.indexOf(place), 1);
    }
  }
  model.didChange();
  model.withFixedText(() => {
    const starts = new Map(); let offset = 0;
    for (const p of model.paragraphs) { starts.set(p.id, offset); offset += paragraphLength(p) + 1; }
    for (const { id, format, run, runs } of jobs) {
      const start = starts.get(id), end = start + plain(runs).length;
      if (Object.keys(format).length) { model.select(start, end); model.setParagraphFormat(format); }
      // An empty paragraph's size is its mark's.
      if (Object.keys(run).length) { model.select(start, end); model.setRunFormat(run); }
      let from = start;
      for (const part of runs) { if (Object.keys(part.patch).length) { model.select(from, from + part.text.length); model.setRunFormat(part.patch, { mark: false }); } from += part.text.length; }
    }
  });
  for (const { id, runs } of jobs) {
    let from = 0;
    for (const part of runs) {
      if (part.link) {
        const start = model.paragraphOffset(bodyIndex(model, id)) + from;
        model.select(start, start + part.text.length); model.setHyperlink(part.link); model.setRunFormat({ color: '1D4ED8', underline: true }, { mark: false });
      }
      from += part.text.length;
    }
  }
  if (before !== null) model.trackInsertion(before);
  for (const { id, block } of pictures) placePicture(model, id, block, available, images);
  for (const { id, block } of tocs) {
    const at = bodyIndex(model, id), count = model.paragraphs.length;
    model.select(model.paragraphOffset(at));
    const title = block.title ?? (CJK.test(blocksText(blocks)) ? '目录' : 'Contents');
    insertTableOfContents(model, { title, levels: block.levels });
    // Its lines are made like the paragraph it replaced: only the first of them starts a page.
    const last = at + model.paragraphs.length - count;
    model.withFixedText(() => {
      for (let i = at + 1; i <= last; i++) if (model.paragraphs[i].format?.pageBreakBefore) { model.select(model.paragraphOffset(i)); model.setParagraphFormat({ pageBreakBefore: false }); }
    });
  }
  model.select(model.paragraphOffset(Math.max(0, Math.min(index, model.paragraphs.length - 1))));
  model.didChange();
  return { paragraphs: written.map(p => p.id), prose, tables };
}

/** Merge, size, border and fill a new table. */
function shapeTable(model, table, block, { available, tableText, add }) {
  model.setTableProperties({ layout: 'fixed', columns: columnGrid(block, available) }, table);
  const lines = new Set(BORDERS[block.borders]);
  for (const side of BORDERS.all) table.borders[side] = lines.has(side) ? edge('single', 4, block.borderColor) : { style: 'nil', size: 0, color: 'auto' };
  const grid = table.rows.map(row => [...row.cells]), tableStyleId = table.styleId, content = new Map();
  for (const cell of block.cells) {
    for (let r = cell.row; r < cell.row + cell.rowSpan; r++) {
      const first = grid[r][cell.column];
      if (cell.colSpan > 1) {
        first.span = cell.colSpan; first.spanChanged = true;
        first.width = { type: 'dxa', value: table.grid.slice(cell.column, cell.column + cell.colSpan).reduce((a, b) => a + b, 0) };
        const covered = new Set(grid[r].slice(cell.column + 1, cell.column + cell.colSpan));
        table.rows[r].cells = table.rows[r].cells.filter(c => !covered.has(c));
      }
      if (cell.rowSpan > 1) {
        first.vMerge = r === cell.row ? 'restart' : 'continue'; first.mergeChanged = true;
        if (r > cell.row) first.continuationStyleId = model.styles.defaultParagraph;
      }
      const header = cell.row < block.headerRows, total = block.totalRow && cell.row + cell.rowSpan === block.count;
      const shading = cell.shading ?? (header ? block.headerShading === undefined ? 'EDEFF2' : block.headerShading : total || block.banded && (cell.row - block.headerRows) % 2 ? 'F7F8FA' : null);
      if (shading) { first.shading = shading; first.fill = shading === 'auto' ? null : `#${shading}`; first.shadingExplicit = true; first.shadingChanged = true; }
      first.vertical = cell.valign ?? block.valign; first.verticalExplicit = true; first.verticalChanged = true;
    }
  }
  const last = block.count - 1;
  for (const cell of block.cells) {
    const owner = grid[cell.row][cell.column], header = cell.row < block.headerRows, total = block.totalRow && cell.row + cell.rowSpan === block.count;
    content.set(owner.id, cell.lines.map(runs => add(runs, {
      style: tableText, cell: { cellId: owner.id, tableStyleId },
      format: { ...(tableText ? {} : { spaceBefore: 0, spaceAfter: 0, lineRule: 'auto', lineSpacing: 1.15 }), firstLine: 0, alignment: cell.align ?? (header ? 'center' : block.align[cell.column]),
        ...(block.keepTogether && cell.row < last ? { keepNext: true } : {}) },
      run: { ...(header || total ? { bold: true, boldCs: true } : {}), ...(header && block.headerColor ? { color: block.headerColor } : {}), ...block.run, ...(header && block.headerColor ? { color: block.headerColor } : {}), ...cell.run },
    })));
  }
  table.rows.forEach((row, r) => {
    row.cantSplit = true; row.keepChanged = true;
    if (r < block.headerRows) { row.header = true; row.headerChanged = true; }
    if (block.rowHeight) { row.minHeight = block.rowHeight; row.heightRule = 'atLeast'; row.heightExplicit = true; row.heightChanged = true; }
  });
  const ids = new Set(grid.flat().map(cell => cell.id)), first = model.paragraphs.findIndex(p => ids.has(p.cellId));
  const count = model.paragraphs.filter(p => ids.has(p.cellId)).length;
  model.paragraphs.splice(first, count, ...[...content.values()].flat());
}

let pictureSerial = 0;
function placePicture(model, id, block, available, images) {
  const { bytes, mime, bitmap } = block.asset, { width, height } = block.info, EMU = 360000, ratio = height / width;
  const page = model.pageSettings, widest = available / 1440 * 914400, tallest = (page.height - page.top - page.bottom) / 1440 * 914400 * 0.9;
  let w = block.width ? block.width * EMU : block.height ? block.height * EMU / ratio : Math.min(widest, width * 9525), h = block.height ? block.height * EMU : w * ratio;
  const scale = Math.min(1, widest / w, tallest / h);
  let assetId; do { assetId = `block-image-${++pictureSerial}`; } while (model.assets[assetId]);
  model.assets[assetId] = { bytes, mime };
  if (bitmap) images.set(assetId, bitmap);
  const tracking = model.trackChanges; model.trackChanges = false;
  try {
    model.select(model.paragraphOffset(bodyIndex(model, id)));
    model.insertImage(assetId, { width: Math.round(w * scale), height: Math.round(h * scale), alt: String(block.alt || '') });
  } finally { model.trackChanges = tracking; }
}

/* ---------- Where ---------- */

export const tablesInBody = model => model.tables.filter(table => !table.parentCellId).map(table => ({ table, first: tableStart(model, table) })).sort((a, b) => a.first - b.first);
function tableStart(model, table) {
  const ids = new Set(table.rows.flatMap(row => row.cells.map(cell => cell.id)));
  return model.paragraphs.findIndex(p => ids.has(p.cellId));
}
export function tableNumber(model, number) {
  const all = tablesInBody(model);
  if (!Number.isInteger(number) || !all[number - 1]) throw new Error(all.length ? `There is no table ${number}; the document has ${all.length} (counted from 1).` : 'The document has no table.');
  const { table, first } = all[number - 1], outer = new Set(table.rows.flatMap(row => row.cells.map(cell => cell.id)));
  // Tables inside its cells belong to it.
  let last = first;
  while (last + 1 < model.paragraphs.length && model.paragraphs[last + 1].cellId && ownedBy(model, model.paragraphs[last + 1].cellId, outer)) last++;
  return { table, first, last, number };
}
function ownedBy(model, id, outer) {
  while (id && !outer.has(id)) id = cellContext(model.tables, id)?.table.parentCellId;
  return !!id;
}

/** Where a paragraph is, in words a caller can use: { paragraph, table?, row?, column?, text }. */
export function describe(model, index) {
  const p = model.paragraphs[index], text = p.runs.map(r => r.text).join('');
  const place = { paragraph: index, text: text.length > 60 ? `${text.slice(0, 60)}…` : text };
  if (!p.cellId) return place;
  const context = cellContext(model.tables, p.cellId);
  let outer = context.table;
  while (outer.parentCellId) outer = cellContext(model.tables, outer.parentCellId).table;
  return { paragraph: index, table: tablesInBody(model).findIndex(t => t.table === outer) + 1, row: context.rowIndex + 1, column: context.column + 1, text: place.text };
}
export const paragraphAt = (model, position) => locate(model.paragraphs, position).index;
export { plain };
