// The document as data: what each paragraph and table cell says, how it looks and which page it is on.
import { listMarkers } from '../engine/numbering.js';
import { paragraphFormat, paragraphText } from '../engine/model.js';
import { rowGrid, verticalMerges } from '../engine/tables.js';
import { tableNumber, tablesInBody } from './blocks.js';
import { checkFields, paperName, twipsToCm } from './values.js';

const EAST = /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/u;
const ALIGN = { both: 'justify' };
const round = n => Math.round(n * 100) / 100;

function runLook(run) {
  const look = { font: EAST.test(run.text) ? run.fontEastAsia : run.fontAscii, size: run.fontSize };
  for (const key of ['bold', 'italic', 'underline']) if (run[key]) look[key] = true;
  if (run.strikethrough && run.strikethrough !== 'none') look.strike = true;
  if (run.color && run.color !== 'auto') look.color = `#${run.color}`;
  if (run.highlight && run.highlight !== 'none') look.highlight = run.highlight;
  if (run.link) look.link = run.link.target || `#${run.link.anchor}`;
  if (run.revision) look.change = run.revision.type === 'del' ? 'deleted' : 'inserted';
  return look;
}
const FONT_ONLY = (a, b) => JSON.stringify({ ...a, font: 0 }) === JSON.stringify({ ...b, font: 0 });

/** One look for the whole paragraph, or `mixed`: each stretch with its own. */
function textLook(p) {
  const pieces = [];
  for (const run of p.runs) {
    if (run.image) { pieces.push({ text: '[picture]', look: {} }); continue; }
    if (!run.text) continue;
    const look = runLook(run), last = pieces.at(-1);
    // Latin letters and Chinese characters take different faces of one format; that is no difference to report.
    if (last && (FONT_ONLY(last.look, look) || !run.text.trim())) last.text += run.text; else pieces.push({ text: run.text, look });
  }
  if (!pieces.length) return { size: p.markFormat?.fontSize };
  if (pieces.length === 1) return pieces[0].look;
  return { mixed: pieces.map(piece => ({ text: piece.text.length > 40 ? `${piece.text.slice(0, 40)}…` : piece.text, ...piece.look })) };
}

function paragraphLook(model, p) {
  const f = paragraphFormat(p, model.numbering, model.pageSettings), out = {};
  if (f.alignment !== 'left') out.align = ALIGN[f.alignment] || f.alignment;
  if (f.paragraphShading && f.paragraphShading !== 'auto') out.shading = `#${f.paragraphShading}`;
  if (f.pageBreakBefore) out.pageBreakBefore = true;
  return out;
}
const spacingLook = (model, p) => {
  const f = paragraphFormat(p, model.numbering, model.pageSettings);
  return { lineSpacing: f.lineRule === 'auto' ? round(f.lineSpacing) : `${round(f.lineSpacing)}pt ${f.lineRule}`, spaceBeforePt: round(f.spaceBefore), spaceAfterPt: round(f.spaceAfter), indentLeftCm: twipsToCm(f.indentLeft || 0), firstLineIndentCm: twipsToCm(f.firstLine || 0) };
};

function pagesOf(layout) {
  const pages = new Map();
  for (const line of layout?.lines || []) {
    if (line.virtual || line.pageStory) continue;
    if (!pages.has(line.paragraphId)) pages.set(line.paragraphId, new Set());
    pages.get(line.paragraphId).add(line.page + 1);
  }
  return id => [...(pages.get(id) || [])].sort((a, b) => a - b);
}

/** What starts each page and how full it is. */
export function layoutSummary(model, layout) {
  const byId = new Map(model.paragraphs.map((p, index) => [p.id, { p, index }])), pages = [], tables = tablesInBody(model);
  for (const line of layout.lines) {
    if (line.virtual || line.pageStory) continue;
    const entry = byId.get(line.paragraphId);
    if (!entry) continue;
    const page = pages[line.page] ||= { page: line.page + 1, line: null, bottom: 0 };
    page.bottom = Math.max(page.bottom, line.y + line.height);
    if (!entry.p.cellId && !entry.p.runs.length) continue;
    if (!page.line || line.y < page.line.y - 0.5) Object.assign(page, { line, entry });
  }
  return pages.map(({ page, line, entry, bottom }) => {
    const size = layout.pages[page - 1] || layout.page, fullPercent = Math.max(0, Math.min(100, Math.round((bottom - size.top) / (size.height - size.top - size.bottom) * 100)));
    if (!line) return { page, fullPercent };
    const { p, index } = entry, start = paragraphText(p), offset = model.paragraphOffset(index), from = Math.max(0, line.start - offset);
    const table = p.cellId ? tables.findIndex(t => index >= t.first && index <= tableNumber(model, tables.indexOf(t) + 1).last) + 1 : 0;
    const row = table ? tables[table - 1].table.rows.findIndex(r => r.cells.some(c => c.id === p.cellId)) + 1 : 0;
    const split = page > 1 && (from > 0 || row > 1) ? { continues: table ? `table ${table}, row ${row}` : 'the paragraph above' } : {};
    return { page, startsWith: start.slice(from, from + 40), paragraph: index, ...split, fullPercent };
  }).filter(Boolean);
}

export function pageSetup(settings) {
  const cm = key => twipsToCm(settings[key]);
  return { size: paperName(settings) || `${cm('width')} × ${cm('height')} cm`, orientation: settings.orientation, marginsCm: { top: cm('top'), right: cm('right'), bottom: cm('bottom'), left: cm('left') },
    textWidthCm: twipsToCm(settings.width - settings.left - settings.right), ...(settings.columns?.count > 1 ? { columns: settings.columns.count } : {}) };
}

const storyText = paragraphs => paragraphs.map(p => p.runs.map(r => r.field?.type === 'PAGE' ? '{page}' : r.field?.type === 'NUMPAGES' ? '{pages}' : r.text).join('')).join('\n');
export function storyTexts(definition) {
  const out = {};
  definition?.sections.forEach((section, i) => {
    for (const kind of ['header', 'footer']) for (const [variant, path] of Object.entries(section[kind])) {
      if (variant === 'first' && !section.firstPageDifferent || variant === 'even' && !definition.evenAndOdd || !definition.stories[path]?.paragraphs) continue;
      if (i && definition.sections[i - 1][kind][variant] === path) continue;
      const text = storyText(definition.stories[path].paragraphs);
      if (text.trim()) out[`${variant === 'default' ? '' : `${variant}Page `}${kind}${i ? ` from section ${i + 1}` : ''}`] = text;
    }
    if (section.firstPageDifferent && !i) out.firstPageDifferent = true;
  });
  return out;
}

function tableCells(model, table, detail) {
  const owners = verticalMerges(table), contents = new Map();
  model.paragraphs.forEach((p, index) => { if (p.cellId) { if (!contents.has(p.cellId)) contents.set(p.cellId, []); contents.get(p.cellId).push({ p, index }); } });
  return table.rows.map((row, r) => rowGrid(row).flatMap(({ cell, column, span }) => {
    const owner = owners.get(cell.id);
    if (owner.cell !== cell) return detail ? [] : ['↑'];
    const inside = contents.get(cell.id) || [], text = inside.map(({ p }) => paragraphText(p)).join('\n');
    if (!detail) return [text, ...Array(span - 1).fill('←')];
    const looks = inside.map(({ p }) => JSON.stringify({ ...textLook(p), ...paragraphLook(model, p) }));
    return [{ row: r + 1, column: column + 1, ...(span > 1 ? { colSpan: span } : {}), ...(owner.endRow > r ? { rowSpan: owner.endRow - r + 1 } : {}), paragraph: inside[0]?.index, text,
      ...(looks.every(look => look === looks[0]) ? JSON.parse(looks[0] || '{}') : { paragraphs: looks.map(JSON.parse) }),
      ...(cell.shading && cell.shading !== 'auto' ? { shading: `#${cell.shading}` } : {}), ...(cell.vertical && cell.vertical !== 'top' ? { valign: cell.vertical } : {}) }];
  }));
}

export function readDocument(model, { layout, pageStories, session } = {}, args = {}) {
  checkFields(args, ['from', 'limit', 'table', 'details'], 'doc.read');
  const pages = pagesOf(layout), tables = tablesInBody(model);
  const tableInfo = number => {
    const { table, first, last } = tableNumber(model, number), on = [...new Set(model.paragraphs.slice(first, last + 1).flatMap(p => pages(p.id)))].sort((a, b) => a - b);
    return { table: number, paragraphs: [first, last], pages: on, rows: table.rows.length, columns: table.grid.length, headerRows: table.rows.filter(row => row.header).length, columnWidthsCm: table.grid.map(twipsToCm), ...(table.alignment !== 'left' ? { align: table.alignment } : {}) };
  };
  if (args.table !== undefined) return { ...tableInfo(args.table), cells: tableCells(model, tableNumber(model, args.table).table, true).flat() };

  const { from = 0, limit = 150 } = args, blocks = [], markers = listMarkers(model.paragraphs, model.numbering);
  if (!Number.isInteger(from) || from < 0 || !Number.isInteger(limit) || limit < 1) throw new Error('from is a paragraph index from 0 and limit a whole number.');
  const starts = new Map(tables.map((t, i) => [t.first, i + 1])), fonts = {};
  for (const p of model.paragraphs) for (const run of p.runs) { const { font } = runLook(run); fonts[font] = (fonts[font] || 0) + run.text.length; }
  const font = Object.entries(fonts).sort((a, b) => b[1] - a[1])[0]?.[0];
  let index = from, section = model.paragraphs.slice(0, from).filter(p => p.sectionEnd).length;
  for (; index < model.paragraphs.length && blocks.length < limit; index++) {
    const p = model.paragraphs[index];
    if (starts.has(index)) {
      const number = starts.get(index), info = tableInfo(number), { paragraphs, ...rest } = info;
      const looks = tableCells(model, tables[number - 1].table, true).flat(), sizes = [...new Set(looks.flatMap(c => c.mixed ? c.mixed.map(m => m.size) : c.size ?? []))];
      blocks.push({ ...rest, paragraphs, sizes, cells: tableCells(model, tables[number - 1].table, false) });
      index = paragraphs[1];
      continue;
    }
    if (p.cellId) continue;
    const look = textLook(p), on = pages(p.id);
    if (look.font === font) delete look.font;
    look.mixed?.forEach(piece => { if (piece.font === font) delete piece.font; });
    blocks.push({ paragraph: index, page: on.length > 1 ? on : on[0], style: model.styles.definitions[p.styleId || model.styles.defaultParagraph]?.id || 'Normal', ...(markers[index] ? { marker: markers[index].text, ...(p.list.level ? { level: p.list.level } : {}) } : {}),
      text: paragraphText(p).replace(/\ufffc/g, '[picture]').replace(/\v/g, '\n'), ...look, ...paragraphLook(model, p), ...(args.details ? spacingLook(model, p) : {}) });
    if (p.sectionEnd) blocks.push({ sectionBreak: ++section + 1 });
  }
  const comments = model.commentList || [], changes = model.revisions || [];
  return { pages: layout?.pageCount ?? 0, page: pageSetup(session?.pageSettings || model.pageSettings), font, ...storyTexts(pageStories), ...(model.trackChanges ? { trackChanges: true } : {}), ...(changes.length ? { changes: changes.length } : {}), ...(comments.length ? { comments: comments.length } : {}),
    pageStarts: layout ? layoutSummary(model, layout) : [], paragraphs: model.paragraphs.length, tables: tables.length, blocks, ...(index < model.paragraphs.length ? { next: index } : {}) };
}
