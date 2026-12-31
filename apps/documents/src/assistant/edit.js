// Changes to parts of the open document: finding the place a caller means, and touching nothing else.
import { TextDocument, paragraph, paragraphText, tableModelInternals } from '../engine/model.js';
import { headerRowCount, rowGrid, verticalMerges } from '../engine/tables.js';
import { activePageStoryPaths } from '../engine/page-stories.js';
import { describe, findStyle, paragraphAt, readText, requireStyle, tableNumber, tablesInBody, writeBlocks } from './blocks.js';
import { newStory, writeStory } from './stories.js';
import { at, checkFields, cmToTwips, paragraphPatch, pick, PARAGRAPH_FIELDS, ptToTwips, RUN_FIELDS, runPatch, toHexColor } from './values.js';

/* ---------- Places ---------- */

const paragraphRange = (model, index) => { const start = model.paragraphOffset(index); return { start, end: start + paragraphText(model.paragraphs[index]).length }; };
export function paragraphIndex(model, index, name = 'paragraph') {
  if (!Number.isInteger(index) || index < 0 || index >= model.paragraphs.length) throw new Error(`${name} ${JSON.stringify(index)} does not exist; paragraphs are 0 to ${model.paragraphs.length - 1} (doc.read lists them).`);
  return index;
}

/** Row or column numbers from 1: a number, a list, "header", "last" or "all". */
function lines(value, count, headers, name) {
  if (value === undefined || value === 'all') return null;
  if (value === 'last') return [count];
  if (value === 'header' && name === 'row') return Array.from({ length: Math.max(1, headers) }, (_, i) => i + 1);
  const list = Array.isArray(value) ? value : [value];
  if (!list.length || list.some(n => !Number.isInteger(n) || n < 1 || n > count)) throw new Error(`${name} ${JSON.stringify(value)} does not exist; the table has ${count} ${name}s, counted from 1 (or "${name === 'row' ? 'header", "' : ''}last", or a list).`);
  return list;
}
/** The cells of a table a call names, each with the paragraphs it holds. */
export function cellsOf(model, { table: number, row, column }) {
  const { table, first, last } = tableNumber(model, number), owners = verticalMerges(table);
  const rows = lines(row, table.rows.length, headerRowCount(table), 'row'), columns = lines(column, table.grid.length, 0, 'column'), found = [];
  table.rows.forEach((r, y) => rowGrid(r).forEach(({ cell, column: from, end }) => {
    const owner = owners.get(cell.id);
    if (owner.cell !== cell || rows && !rows.some(n => n - 1 >= y && n - 1 <= owner.endRow) || columns && !columns.some(n => n > from && n <= end)) return;
    const inside = []; for (let i = first; i <= last; i++) if (model.paragraphs[i].cellId === cell.id) inside.push(i);
    found.push({ cell, row: y + 1, column: from + 1, first: inside[0], last: inside.at(-1) });
  }));
  return { table, cells: found };
}
const cellRange = (model, cell) => ({ start: paragraphRange(model, cell.first).start, end: paragraphRange(model, cell.last).end });

/**
 * The text a call means. With `match`, every occurrence is counted; more than one is refused unless the caller says
 * which (occurrence, all, or the paragraph, table, row or column it is in). Nothing is guessed.
 */
export function findPlaces(model, args) {
  const { match, occurrence, all, paragraph: index, table } = args;
  if (args.row !== undefined && table === undefined || args.column !== undefined && table === undefined) throw new Error('row and column need the table number: { table: 1, row: 2 }.');
  if (match === undefined) {
    if (Number.isInteger(args.start) && Number.isInteger(args.end)) return { total: 1, places: [{ start: args.start, end: args.end }] };
    if (index !== undefined) return { total: 1, places: [paragraphRange(model, paragraphIndex(model, index))] };
    if (table !== undefined) { const { cells } = cellsOf(model, args); return { total: cells.length, places: cells.map(cell => cellRange(model, cell)) }; }
    if (all) return { total: 1, places: [{ start: 0, end: model.text.length }] };
    const [start, end] = model.range;
    return { total: 1, places: [{ start, end }], selection: true };
  }
  if (typeof match !== 'string' || !match) throw new Error('match must be the text to look for.');
  let found = model.findMatches(match, { matchCase: !!args.matchCase, wholeWord: !!args.wholeWord }).map(({ start, end }) => ({ start, end }));
  const everywhere = found.length;
  if (index !== undefined) { const range = paragraphRange(model, paragraphIndex(model, index)); found = found.filter(m => m.start >= range.start && m.end <= range.end); }
  if (table !== undefined) { const ranges = cellsOf(model, args).cells.map(cell => cellRange(model, cell)); found = found.filter(m => ranges.some(r => m.start >= r.start && m.end <= r.end)); }
  if (!found.length) throw new Error(everywhere ? `"${match}" is not in the place given, but occurs ${everywhere} time(s) elsewhere: ${listed(model, model.findMatches(match, { matchCase: !!args.matchCase, wholeWord: !!args.wholeWord }))}` : `"${match}" is not in the document. It must be within one paragraph and written exactly as there; doc.read shows the text.`);
  if (all) return { total: found.length, places: found };
  if (occurrence !== undefined) {
    if (!Number.isInteger(occurrence) || occurrence < 1 || occurrence > found.length) throw new Error(`occurrence ${occurrence} does not exist: "${match}" occurs ${found.length} time(s).`);
    return { total: found.length, places: [found[occurrence - 1]] };
  }
  // The same paragraph twice is one place for a paragraph command.
  if (args.byParagraph && new Set(found.map(m => paragraphAt(model, m.start))).size === 1) return { total: 1, places: [found[0]] };
  if (found.length > 1) throw new Error(`"${match}" occurs ${found.length} times, so nothing was changed: ${listed(model, found)} Add occurrence: n or all: true, or narrow it with paragraph, or table, row and column.`);
  return { total: 1, places: found };
}
function listed(model, found) {
  return found.slice(0, 12).map((m, i) => { const d = describe(model, paragraphAt(model, m.start)); return `(${i + 1}) ${d.table ? `table ${d.table} row ${d.row} column ${d.column}` : `paragraph ${d.paragraph}`} "${d.text}"`; }).join('; ') + (found.length > 12 ? ` and ${found.length - 12} more.` : '.');
}
export const report = (model, { total, places }) => ({ total, changed: places.length, places: places.slice(0, 12).map(({ start }) => describe(model, paragraphAt(model, start))) });

/* ---------- Editing paragraphs and cells ---------- */

const TARGET = ['paragraph', 'table', 'row', 'column', 'match', 'occurrence'];
const EDIT_FIELDS = [...TARGET, 'text', 'style', 'valign', ...RUN_FIELDS, ...PARAGRAPH_FIELDS];

/** Check every edit against the document as it is, before any is made. */
export function planEdits(model, edits) {
  if (!Array.isArray(edits) || !edits.length) throw new Error('doc.edit needs edits: [{ paragraph: 3, text: "New text" }, { table: 1, row: 2, column: 3, text: "5,800", bold: true }].');
  return edits.map((edit, i) => at(`edits[${i}]`, () => {
    checkFields(edit, EDIT_FIELDS, `edits[${i}]`);
    if (!['paragraph', 'table', 'match'].some(key => edit[key] !== undefined)) throw new Error('say where: paragraph, table with row and column, or match.');
    const cells = edit.table !== undefined && edit.match === undefined ? cellsOf(model, edit).cells : null;
    const { places } = cells ? { places: cells.map(cell => cellRange(model, cell)) } : findPlaces(model, edit);
    if (edit.text !== undefined && cells && cells.length !== 1) throw new Error(`text goes into one cell, and this names ${cells.length}. Give row and column.`);
    const run = runPatch(edit), format = paragraphPatch(edit), style = edit.style === undefined ? null : requireStyle(model, edit.style);
    if (edit.valign !== undefined && (!cells || !['top', 'center', 'bottom'].includes(edit.valign))) throw new Error('valign is "top", "center" or "bottom", for table cells.');
    const shade = cells && format.paragraphShading; if (cells) delete format.paragraphShading;
    if (edit.text === undefined && !style && !shade && edit.valign === undefined && !Object.keys(run).length && !Object.keys(format).length) throw new Error('nothing to change: give text, style or formatting.');
    const text = edit.text === undefined ? null : cells ? String(Array.isArray(edit.text) ? '' : edit.text).split('\n') : null;
    const runs = edit.text === undefined ? null : Array.isArray(edit.text) || !cells ? [readText(edit.text, 'text')] : text.map(line => readText(line, 'text'));
    // Paragraphs keep their identity while earlier edits move them.
    return { runs, run, format, style, shade, valign: edit.valign, places: places.map(({ start, end }) => {
      const a = paragraphAt(model, start), b = paragraphAt(model, end);
      return { first: model.paragraphs[a].id, last: model.paragraphs[b].id, from: start - model.paragraphOffset(a), to: end - model.paragraphOffset(b) };
    }) };
  }));
}
/** How much of two texts is the same from the start and to the end, in whole words so that no character is cut. */
function sameEnds(a, b) {
  const word = /[\p{L}\p{M}\p{N}\ud800-\udfff]/u, cjk = /[\u2e80-\u9fff]/u, most = Math.min(a.length, b.length);
  const inside = (text, at) => at > 0 && at < text.length && word.test(text[at - 1]) && word.test(text[at]) && !(cjk.test(text[at - 1]) || cjk.test(text[at]));
  let head = 0; while (head < most && a[head] === b[head]) head++;
  while (head && (inside(a, head) || inside(b, head))) head--;
  let tail = 0; while (tail < most - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  while (tail && (inside(a, a.length - tail) || inside(b, b.length - tail))) tail--;
  return [head, tail];
}
/**
 * What turns `a` into `b`: [[from in a, to in a, from in b, to in b], ...], in whole words. Unchanged words between
 * two changes are left alone, so they keep their own formatting. Texts with little in common are one change.
 */
function changesBetween(a, b) {
  const [head, tail] = sameEnds(a, b), one = [[head, a.length - tail, head, b.length - tail]];
  const split = text => text.match(/[\u2e80-\u9fff]|[\p{L}\p{M}\p{N}\ud800-\udfff]+|[^]/gu) ?? [];
  const x = split(a.slice(head, a.length - tail)), y = split(b.slice(head, b.length - tail)), n = y.length + 1;
  if (!x.length || !y.length || x.length * y.length > 4e6) return one;
  const same = new Uint32Array((x.length + 1) * n);
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) same[i * n + j] = x[i] === y[j] ? same[(i + 1) * n + j + 1] + 1 : Math.max(same[(i + 1) * n + j], same[i * n + j + 1]);
  if (same[0] * 2 < Math.min(x.length, y.length)) return one;
  const changes = []; let i = 0, j = 0, from = head, to = head;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) { from += x[i++].length; to += y[j++].length; continue; }
    const start = [from, to];
    while ((i < x.length || j < y.length) && !(i < x.length && j < y.length && x[i] === y[j])) {
      if (j >= y.length || (i < x.length && same[(i + 1) * n + j] >= same[i * n + j + 1])) from += x[i++].length;
      else to += y[j++].length;
    }
    changes.push([start[0], from, start[1], to]);
  }
  return changes;
}
const indexOf = (model, id) => model.paragraphs.findIndex(p => p.id === id);
function locatePlace(model, place) {
  const a = indexOf(model, place.first), b = indexOf(model, place.last);
  if (a < 0 || b < 0) throw new Error('Two edits change the same text. Put them in one edit.');
  return [model.paragraphOffset(a) + place.from, model.paragraphOffset(b) + place.to];
}
export function applyEdits(model, plan) {
  const touched = [];
  for (const { runs, run, format, style, shade, valign, places } of plan) for (const place of places) {
    let [start, end] = locatePlace(model, place);
    if (runs) {
      const text = runs.map(line => line.map(r => r.text).join('')).join('\n');
      const former = model.text.slice(start, end), formatted = runs.some(line => line.some(part => part.link || Object.keys(part.patch).length));
      let from = start;
      if (former !== text) {
        // Only what differs is replaced: the rest keeps its formatting, and a tracked change shows the words that
        // changed. Tracked text that brings its own formatting goes in whole, beside the deleted text.
        const whole = model.trackChanges && formatted, before = model.text.length;
        // From the last to the first, so that the places still to come do not move.
        for (const [a, b, c, d] of whole ? [[0, former.length, 0, text.length]] : changesBetween(former, text).reverse()) { model.select(start + a, start + b); model.replace(text.slice(c, d)); }
        end = Math.max(start, end + model.text.length - before);
        if (whole) from = end - text.length;
      }
      if (formatted) for (const line of runs) {
        for (const part of line) {
          model.select(from, from + part.text.length);
          if (Object.keys(part.patch).length) model.setRunFormat(part.patch, { mark: false });
          if (part.link) model.setHyperlink(part.link);
          from += part.text.length;
        }
        from++;
      }
    }
    model.select(start, end);
    if (style) model.setParagraphStyle(style);
    if (Object.keys(run).length) model.setRunFormat(run);
    if (Object.keys(format).length) model.setParagraphFormat(format);
    if (shade) model.setCellShading(shade);
    if (valign) model.setCellVerticalAlignment(valign);
    touched.push(model.paragraphs[paragraphAt(model, start)].id);
  }
  return touched;
}

/* ---------- Adding and removing ---------- */

/** The paragraph index blocks go before: { after }, { before } or { at: "start" | "end" }. */
export function insertionIndex(model, args) {
  const given = ['after', 'before', 'at'].filter(key => args[key] !== undefined);
  if (given.length !== 1) throw new Error('Say where: after or before a paragraph index, its text or { table: 1 }, or at: "end" or "start".');
  const [key] = given, value = args[key];
  if (key === 'at') { if (!['start', 'end'].includes(value)) throw new Error('at must be "start" or "end".'); return value === 'start' ? 0 : endIndex(model); }
  let first, last;
  if (value && typeof value === 'object') { checkFields(value, ['table'], key); ({ first, last } = tableNumber(model, value.table)); }
  else {
    const index = typeof value === 'string' ? paragraphAt(model, findPlaces(model, { match: value, byParagraph: true }).places[0].start) : paragraphIndex(model, value, key);
    const owner = model.paragraphs[index].cellId ? tablesInBody(model).map((_, i) => tableNumber(model, i + 1)).find(t => index >= t.first && index <= t.last) : null;
    ({ first, last } = owner || { first: index, last: index });
  }
  return key === 'before' ? first : last + 1;
}
/** Before an empty last paragraph, so it does not become a gap. */
function endIndex(model) {
  const last = model.paragraphs.length - 1, p = model.paragraphs[last];
  return !p.runs.length && !p.cellId && !p.fieldMarkers?.length && !p.bookmarks?.length ? last : last + 1;
}
export function insertBlocks(model, index, blocks, images) {
  const blank = model.paragraphs.length === 1 && !model.paragraphs[0].runs.length;
  const written = writeBlocks(model, index, blocks, { images });
  // The last paragraph was empty: it stays only after a table, which needs one.
  const last = model.paragraphs.at(-1), previous = model.paragraphs.at(-2);
  if (index === model.paragraphs.length - 1 - written.paragraphs.length || blank) if (previous && !previous.cellId && !last.runs.length && !last.cellId && !last.bookmarks?.length && !last.fieldMarkers?.length) { model.paragraphs.pop(); model.select(0); model.didChange(); }
  return written;
}

const pinned = p => p.sectionEnd || p.bookmarks?.length || p.fieldMarkers?.length || p.blockControls?.length || p.runs.some(r => r.contentControl || r.noteMark);
export function deleteParagraphs(model, from, to) {
  for (let i = from; i <= to; i++) if (model.paragraphs[i].cellId) throw new Error(`Paragraph ${i} is in a table. Delete the table with { table: n }, a row with table.rows, or empty the cell with doc.edit.`);
  const start = model.paragraphOffset(from), end = paragraphRange(model, to).end;
  if (model.trackChanges) { model.select(start, Math.min(end + 1, model.text.length)); return model.replace(''); }
  if (model.paragraphs.slice(from, to + 1).some(pinned)) {
    model.select(start, end); if (start !== end) model.replace('');
    const left = indexOf(model, model.paragraphs[from].id), p = model.paragraphs[left];
    if (!pinned(p) && !p.runs.length && model.paragraphs.length > 1 && !model.paragraphs[left - 1]?.cellId) model.paragraphs.splice(left, 1);
  } else {
    model.checkpoint();
    // Tables with nothing between them would join, and the document ends in a paragraph.
    const before = model.paragraphs[from - 1], after = model.paragraphs[to + 1], needed = (before?.cellId || !before) && (after?.cellId || !after);
    model.paragraphs.splice(from, to - from + 1, ...(needed ? [paragraph()] : []));
  }
  model.select(model.paragraphOffset(Math.min(from, model.paragraphs.length - 1)));
  model.didChange();
  return true;
}

/* ---------- Tables ---------- */

const CELL_LOOK = ['shading', 'fill', 'shadingExplicit', 'shadingNil', 'vertical', 'verticalExplicit', 'directBorders', 'borders', 'directMargins', 'margins'];
/** A row added under the header looks like the rows below it, not like the header. */
function matchRow(model, source, target) {
  target.cells.forEach((cell, i) => {
    const from = source.cells[i]; if (!from) return;
    for (const key of CELL_LOOK) if (from[key] === undefined) delete cell[key]; else cell[key] = structuredClone(from[key]);
    Object.assign(cell, { shadingChanged: true, verticalChanged: true, borderChanges: structuredClone(from.directBorders || {}) });
    const template = model.paragraphs.find(p => p.cellId === from.id), index = model.paragraphs.findIndex(p => p.cellId === cell.id);
    if (template && index >= 0) model.paragraphs[index] = tableModelInternals.blankCellParagraph(template, cell);
  });
}
function fillCell(model, cell, value) {
  const index = model.paragraphs.findIndex(p => p.cellId === cell.id);
  if (index < 0 || value === null || value === undefined || value === '') return;
  applyEdits(model, [{ runs: String(value).split('\n').map(line => readText(line)), run: {}, format: {}, places: [{ first: model.paragraphs[index].id, last: model.paragraphs[index].id, from: 0, to: 0 }] }]);
}
const listOfRows = (value, name, size) => {
  if (!Array.isArray(value) || !value.length || !value.every(row => Array.isArray(row) && row.length <= size)) throw new Error(`${name} must be a list of lists with up to ${size} values: [["Rent", "5,800"]].`);
  return value;
};

export function planTableChange(model, kind, args) {
  const { table } = tableNumber(model, args.table), row = kind === 'rows', count = row ? table.rows.length : table.grid.length, width = row ? table.grid.length : table.rows.length;
  const actions = ['insertAfter', 'delete', ...(row ? ['heightCm', 'headerRows', 'keepOnOnePage'] : ['widthsCm'])].filter(key => args[key] !== undefined);
  if (actions.length !== 1) throw new Error(`table.${kind} does one thing a call: ${row ? 'insertAfter, delete, heightCm, headerRows or keepOnOnePage' : 'insertAfter, delete or widthsCm'}.`);
  if (args.insertAfter !== undefined) {
    if (!Number.isInteger(args.insertAfter) || args.insertAfter < 1 || args.insertAfter > count) throw new Error(`insertAfter must be 1 to ${count}.`);
    listOfRows(args.data ?? [[]], 'data', width);
  }
  if (args.delete !== undefined) lines(args.delete, count, headerRowCount(table), row ? 'row' : 'column');
  return table;
}

export function changeRows(model, args) {
  const { table } = tableNumber(model, args.table), select = row => { const id = rowOwners(table, row)[0]; if (!model.selectCell(id)) throw new Error('This row has no cell of its own: it is covered by merged cells.'); };
  if (args.insertAfter !== undefined) {
    const data = args.data ?? [[]], header = headerRowCount(table);
    data.forEach((values, i) => {
      const place = args.insertAfter + i, next = table.rows[place];
      select(table.rows[place - 1]); model.insertTableRow();
      const added = table.rows[place];
      if (i === 0 && place === header && next) { added.header = false; matchRow(model, next, added); }
      const cells = rowGrid(added);
      values.forEach((value, column) => { const at = cells.find(c => c.column === column); if (at) fillCell(model, at.cell, value); });
    });
    return { rows: table.rows.length, inserted: data.map((_, i) => args.insertAfter + 1 + i) };
  }
  if (args.delete !== undefined) {
    const list = lines(args.delete, table.rows.length, headerRowCount(table), 'row') || [];
    if (!list.length || new Set(list).size === table.rows.length) throw new Error('That is every row. Delete the table with doc.delete { table: n }.');
    for (const n of [...new Set(list)].sort((a, b) => b - a)) { select(table.rows[n - 1]); model.deleteTablePart('row'); }
    return { rows: table.rows.length };
  }
  if (args.headerRows !== undefined) { model.setTableHeaderRows(args.headerRows, table); return { headerRows: args.headerRows }; }
  const rows = cellsOf(model, { table: args.table, row: args.row, column: undefined }).cells;
  for (const cell of rows) {
    model.select(cellRange(model, cell).start);
    if (args.heightCm !== undefined) model.setTableRowHeight({ rule: 'atLeast', value: cmToTwips(args.heightCm) });
  }
  if (args.keepOnOnePage !== undefined) {
    // Each row stays with the next through its paragraphs, the way word processors keep a table together.
    const last = table.rows.length;
    for (const cell of cellsOf(model, { table: args.table }).cells) { const { start, end } = cellRange(model, cell); model.select(start, end); model.setTableRowKeep(true); model.setParagraphFormat({ keepNext: !!args.keepOnOnePage && cell.row < last }); }
  }
  return { rows: table.rows.length };
}
const rowOwners = (table, row) => { const owners = verticalMerges(table); return row.cells.filter(cell => owners.get(cell.id).cell === cell).map(cell => cell.id); };

export function changeColumns(model, args) {
  const { table } = tableNumber(model, args.table), total = table.grid.reduce((a, b) => a + b, 0);
  const select = column => { for (const row of table.rows) { const at = rowGrid(row).find(c => c.span === 1 && c.column === column - 1); if (at && model.selectCell(at.cell.id)) return; } throw new Error(`Column ${column} is covered by merged cells. Split them first with table.cells.`); };
  if (args.insertAfter !== undefined) {
    const data = args.data ?? [[]];
    data.forEach((values, i) => {
      select(args.insertAfter + i); model.insertTableColumn();
      values.forEach((value, r) => { const at = table.rows[r] && rowGrid(table.rows[r]).find(c => c.column === args.insertAfter + i); if (at) fillCell(model, at.cell, value); });
    });
    // The table keeps its width.
    const now = table.grid.reduce((a, b) => a + b, 0);
    if (now > total) model.setTableProperties({ columns: table.grid.map(w => Math.floor(w * total / now)) }, table);
    return { columns: table.grid.length, inserted: data.map((_, i) => args.insertAfter + 1 + i) };
  }
  if (args.delete !== undefined) {
    const list = lines(args.delete, table.grid.length, 0, 'column') || [];
    if (!list.length || new Set(list).size === table.grid.length) throw new Error('That is every column. Delete the table with doc.delete { table: n }.');
    for (const n of [...new Set(list)].sort((a, b) => b - a)) { select(n); model.deleteTablePart('column'); }
    const now = table.grid.reduce((a, b) => a + b, 0);
    model.setTableProperties({ columns: table.grid.map(w => Math.round(w * total / now)) }, table);
    return { columns: table.grid.length };
  }
  const widths = args.widthsCm.map(cmToTwips), { first } = tableNumber(model, args.table);
  model.select(model.paragraphOffset(first));
  if (widths.length !== table.grid.length) throw new Error(`widthsCm needs ${table.grid.length} numbers, one for each column.`);
  if (widths.reduce((a, b) => a + b, 0) > model.sectionWritingWidth * 1.02) throw new Error(`widthsCm add up to ${args.widthsCm.reduce((a, b) => a + b, 0).toFixed(1)} cm, but the text area is ${(model.sectionWritingWidth / 567).toFixed(1)} cm wide.`);
  model.setTableProperties({ layout: 'fixed', columns: widths }, table);
  return { columns: widths.length };
}

export const FORMAT_FIELDS = ['table', 'row', 'column', ...RUN_FIELDS, 'align', 'valign', 'shading', 'lineSpacing', 'spaceBeforePt', 'spaceAfterPt', 'paddingPt', 'borders', 'borderColor', 'tableAlign'];
export function formatCells(model, args) {
  checkFields(args, FORMAT_FIELDS, 'table.format');
  const { table, cells } = cellsOf(model, args), run = runPatch(args), format = paragraphPatch(pick(args, ['align', 'lineSpacing', 'spaceBeforePt', 'spaceAfterPt']));
  const shading = args.shading === undefined ? undefined : args.shading === 'none' ? null : toHexColor(args.shading);
  let borders = null, margins = null;
  if (args.borders !== undefined || args.borderColor !== undefined) {
    const style = args.borders ?? 'all';
    if (!['all', 'none', 'horizontal'].includes(style)) throw new Error('borders must be "all", "horizontal" or "none".');
    const color = toHexColor(args.borderColor ?? 'BFBFBF'), on = { style: 'single', size: 4, color, space: 0 }, off = { style: 'nil', size: 0, color: 'auto', space: 0 };
    borders = Object.fromEntries(['top', 'bottom', 'left', 'right'].map(side => [side, style === 'all' || style === 'horizontal' && ['top', 'bottom'].includes(side) ? on : off]));
  }
  if (args.paddingPt !== undefined) { const p = ptToTwips(args.paddingPt); margins = { top: p, bottom: p }; }
  if (args.valign !== undefined && !['top', 'center', 'bottom'].includes(args.valign)) throw new Error('valign must be "top", "center" or "bottom".');
  if (args.tableAlign !== undefined && !['left', 'center', 'right'].includes(args.tableAlign)) throw new Error('tableAlign must be "left", "center" or "right".');
  if (!Object.keys(run).length && !Object.keys(format).length && !borders && !margins && shading === undefined && args.valign === undefined && args.tableAlign === undefined) throw new Error(`Nothing to change: give one of ${FORMAT_FIELDS.slice(3).join(', ')}.`);
  for (const cell of cells) {
    const { start, end } = cellRange(model, cell); model.select(start, end);
    if (Object.keys(run).length) model.setRunFormat(run);
    if (Object.keys(format).length) model.setParagraphFormat(format);
    if (shading !== undefined) model.setCellShading(shading);
    if (args.valign) model.setCellVerticalAlignment(args.valign);
    if (borders) model.setCellBorders(borders);
    if (margins) model.setCellMargins(margins);
  }
  if (args.tableAlign) model.setTableProperties({ alignment: args.tableAlign }, table);
  return { cells: cells.length, rows: [...new Set(cells.map(c => c.row))] };
}

/** Select the cells a merge or split is about. */
export function selectCells(model, args) {
  const { table, cells } = cellsOf(model, args);
  if (!cells.length) throw new Error('No cell there.');
  const top = Math.min(...cells.map(c => c.row)) - 1, left = Math.min(...cells.map(c => c.column)) - 1;
  if (args.action === 'merge') {
    if (cells.length < 2) throw new Error('Name two or more cells to merge: { table: 1, row: 1, column: [1, 2] }.');
    const rows = [...new Set(cells.map(c => c.row))], columns = [...new Set(cells.map(c => c.column))];
    if (rows.length > 1 && columns.length > 1) throw new Error('Merge cells of one row, or of one column.');
    if (rows.length > 1) return { down: rows.length - 1, cell: cells[0].cell.id };
    model.select(model.paragraphOffset(cells[0].first), cellRange(model, cells.at(-1)).end);
    return { across: true };
  }
  if (cells.length !== 1) throw new Error('Name one cell: row and column.');
  model.selectCell(cells[0].cell.id);
  return { table, top, left };
}

/* ---------- Headers and footers ---------- */

/** Write the header or footer every section shows, creating it where there is none. */
export function setStory(engine, pkg, kind, lines) {
  const body = engine.session.body;
  const paths = new Set((engine.pageStories?.sections || []).map(section => section[kind].default).filter(Boolean));
  for (const path of paths) if (!engine.pageStories.stories[path]?.editable) throw new Error(`This document's ${kind} holds content that cannot be changed here.`);
  if (!paths.size) {
    if (!lines.length) return false;
    const path = pkg.addPageStory(kind);
    engine.attachPageStory(path, kind, newStory(body).paragraphs);
    paths.add(path);
  }
  for (const path of paths) {
    if (engine.editStory(path, 0) === false || engine.session.path !== path) throw new Error(`The ${kind} could not be opened for editing.`);
    try { runEdit(engine, () => { writeStory(engine.model, lines); engine.model.select(0); return true; }); }
    finally { engine.editStory(null); }
  }
  return true;
}

/** Every text a reader sees: the body, then the headers and footers. */
export function replaceEverywhere(engine, query, text, options) {
  const counts = { body: 0, headersAndFooters: 0 }, stories = engine.pageStories ? [...activePageStoryPaths(engine.pageStories)].filter(path => engine.pageStories.stories[path]?.editable) : [];
  engine.transact(() => {
    for (const path of [null, ...stories]) {
      if (path && !new TextDocument(engine.pageStories.stories[path].paragraphs, undefined, engine.session.body.numbering, engine.session.body.styles).findMatches(query, options).length) continue;
      engine.editStory(path, 0);
      runEdit(engine, () => { counts[path ? 'headersAndFooters' : 'body'] += engine.model.replaceMatches(query, text, options, true); return true; });
    }
  });
  if (engine.session.path !== null) engine.editStory(null);
  return counts;
}

/** Run one undoable edit; what stops it is thrown, and then nothing has changed. */
export function runEdit(engine, action) {
  let result, failure;
  const ok = engine.execute(() => { result = action(engine.model); return result; }, error => { failure = error; }, undefined, true);
  if (!ok) throw failure || new Error('The document cannot be changed: it is read-only or protected.');
  return result;
}

export { describe, findStyle };
