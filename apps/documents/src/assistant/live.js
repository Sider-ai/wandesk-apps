// The commands that read or change the open document. Each is one undo step, and changes nothing when it fails.
import { imageInfo, decodeImage } from '../engine/images.js';
import { buildDocument } from './build.js';
import { describe, loadPictures, paragraphAt, readBlocks, tableNumber } from './blocks.js';
import { applyEdits, cellsOf, changeColumns, changeRows, deleteParagraphs, findPlaces, formatCells, insertBlocks, insertionIndex, paragraphIndex, planEdits, planTableChange, replaceEverywhere, report, runEdit, selectCells, setStory } from './edit.js';
import { refreshPageReferences } from '../engine/page-reference-refresh.js';
import { insertTableOfContents, tableOfContents, tocHeadings } from '../engine/toc.js';
import { readDocument } from './read.js';
import { readStory } from './stories.js';
import { checkFields } from './values.js';

export { findPlaces, report, runEdit };

/** These commands count paragraphs and tables in the body; leave a header or footer being edited. */
function bodyOf(engine) {
  if (engine.session.path !== null) engine.editStory(null);
  return engine.session.body;
}
const pages = engine => engine.layout.pageCount;

async function loadPicture(ctx, path) {
  const bytes = new Uint8Array(await (await ctx.loadImage(path)).arrayBuffer());
  return { bytes, mime: imageInfo(bytes).mime };
}

export async function build(ctx, { path, overwrite = false, ...spec }) {
  const target = await ctx.checkTarget(path, overwrite);
  let made;
  try { made = await buildDocument(spec, { loadPicture: source => loadPicture(ctx, source), defaultPage: ctx.defaultPage() }); }
  catch (error) { throw new Error(`${error.message} Nothing was written; correct it and send the call again.`); }
  await ctx.putDocument(target, made.blob, overwrite);
  return { path: target, ...made.result };
}

export function read(engine, args) {
  const model = bodyOf(engine);
  return readDocument(model, { layout: engine.layout, pageStories: engine.pageStories, session: engine.session }, args);
}

export async function insert(ctx, engine, args) {
  checkFields(args, ['after', 'before', 'at', 'blocks'], 'doc.insert');
  const blocks = readBlocks(args.blocks);
  insertionIndex(bodyOf(engine), args);
  await loadPictures(blocks, async path => { const asset = await loadPicture(ctx, path); return { ...asset, bitmap: await decodeImage(asset) }; });
  const model = bodyOf(engine);
  const { paragraphs, tables } = runEdit(engine, () => insertBlocks(model, insertionIndex(model, args), blocks, engine.images));
  const at = paragraphs.map(id => model.paragraphs.findIndex(p => p.id === id)).filter(i => i >= 0);
  const numbers = tables.map(table => { for (let n = 1; ; n++) if (tableNumber(model, n).table === table) return n; });
  return { inserted: blocks.length, ...(at.length ? { paragraphs: [Math.min(...at), Math.max(...at)] } : {}), ...(numbers.length ? { tables: numbers } : {}), pages: pages(engine) };
}

export function edit(engine, args) {
  checkFields(args, ['edits'], 'doc.edit');
  const model = bodyOf(engine);
  let plan;
  try { plan = planEdits(model, args.edits); } catch (error) { throw new Error(`${error.message} Nothing was changed.`); }
  const touched = runEdit(engine, () => applyEdits(model, plan));
  return { edited: plan.length, places: touched.slice(0, 20).map(id => describe(model, model.paragraphs.findIndex(p => p.id === id))), pages: pages(engine) };
}

export function remove(engine, args) {
  checkFields(args, ['paragraph', 'from', 'to', 'table'], 'doc.delete');
  const model = bodyOf(engine);
  if (args.table !== undefined) {
    const { first } = tableNumber(model, args.table);
    runEdit(engine, () => { model.select(model.paragraphOffset(first)); return model.deleteTablePart('table'); });
  } else {
    const from = paragraphIndex(model, args.paragraph ?? args.from, args.paragraph === undefined ? 'from' : 'paragraph'), to = paragraphIndex(model, args.to ?? from, 'to');
    if (to < from) throw new Error('to must not be before from.');
    runEdit(engine, () => deleteParagraphs(model, from, to));
  }
  return { paragraphs: model.paragraphs.length, pages: pages(engine) };
}

/** Rebuild the table of contents from the headings, with the pages they are on now. */
export function updateContents(engine) {
  const model = bodyOf(engine), existing = tableOfContents(model.paragraphs);
  if (!existing) throw new Error('The document has no table of contents. Add one with doc.insert { blocks: [{ type: "toc" }] }.');
  runEdit(engine, () => {
    insertTableOfContents(model, { existing });
    refreshPageReferences(model, next => engine.layoutModel(next), engine.pageStories, { checkpoint: false });
    return true;
  });
  return { headings: tocHeadings(model.paragraphs, 9).length, pages: pages(engine) };
}

/* ---------- Tables ---------- */

export function tableFormat(engine, args) {
  const model = bodyOf(engine);
  cellsOf(model, args);
  return { table: args.table, ...runEdit(engine, () => formatCells(model, args)), pages: pages(engine) };
}
const LINES = { rows: ['table', 'insertAfter', 'data', 'delete', 'row', 'heightCm', 'headerRows', 'keepOnOnePage'], columns: ['table', 'insertAfter', 'data', 'delete', 'widthsCm'] };
export function tableLines(engine, kind, args) {
  checkFields(args, LINES[kind], `table.${kind}`);
  const model = bodyOf(engine);
  planTableChange(model, kind, args);
  return { table: args.table, ...runEdit(engine, () => (kind === 'rows' ? changeRows : changeColumns)(model, args)), pages: pages(engine) };
}
export function tableCells(engine, args) {
  checkFields(args, ['table', 'row', 'column', 'action'], 'table.cells');
  if (!['merge', 'split'].includes(args.action)) throw new Error('table.cells needs action: "merge" or "split".');
  const model = bodyOf(engine);
  runEdit(engine, () => {
    const chosen = selectCells(model, args);
    if (args.action === 'split') return model.splitCell();
    if (chosen.across && !model.mergeCells()) throw new Error('These cells cannot be merged.');
    for (let i = 0; i < (chosen.down || 0); i++) { model.selectCell(chosen.cell); if (!model.mergeCellBelow()) throw new Error('These cells cannot be merged.'); }
    // An empty cell merged in leaves no empty line behind.
    const id = model.tableContext.cell.id, inside = model.paragraphs.filter(p => p.cellId === id), blank = inside.filter(p => !p.runs.length && !p.bookmarks?.length && !p.fieldMarkers?.length);
    const gone = new Set(blank.length === inside.length ? blank.slice(1) : blank);
    if (gone.size) { model.paragraphs = model.paragraphs.filter(p => !gone.has(p)); model.selectCell(id); model.didChange(); }
    return true;
  });
  return { table: args.table };
}

/* ---------- Headers, footers and page numbers ---------- */

const STORY_FIELDS = ['header', 'footer', 'skipFirstPage', 'evenAndOdd', 'pageNumberStart', 'pageNumberFormat'];
export function headerFooter(engine, pkg, args) {
  checkFields(args, STORY_FIELDS, 'layout.header_footer');
  if (!Object.keys(args).length) throw new Error(`layout.header_footer needs one of ${STORY_FIELDS.join(', ')}.`);
  for (const key of ['skipFirstPage', 'evenAndOdd']) if (args[key] !== undefined && typeof args[key] !== 'boolean') throw new Error(`${key} must be true or false.`);
  if (args.pageNumberStart !== undefined && (!Number.isInteger(args.pageNumberStart) || args.pageNumberStart < 0)) throw new Error('pageNumberStart must be a whole number.');
  const formats = ['decimal', 'lowerRoman', 'upperRoman', 'lowerLetter', 'upperLetter'];
  if (args.pageNumberFormat !== undefined && !formats.includes(args.pageNumberFormat)) throw new Error(`pageNumberFormat must be one of ${formats.join(', ')}.`);
  const { width, left, right } = bodyOf(engine).pageSettings;
  const stories = ['header', 'footer'].filter(kind => args[kind] !== undefined).map(kind => [kind, readStory(args[kind], kind)(width - left - right)]);
  engine.transact(() => {
    for (const [kind, lines] of stories) setStory(engine, pkg, kind, lines);
    if (['skipFirstPage', 'evenAndOdd', 'pageNumberStart', 'pageNumberFormat'].some(key => args[key] !== undefined)) engine.changeSettings(() => {
      if (args.skipFirstPage !== undefined) { pkg.setTitlePage(0, args.skipFirstPage); engine.setStoryOptions({ section: 0, firstPageDifferent: args.skipFirstPage }); }
      if (args.evenAndOdd !== undefined) { pkg.setEvenAndOdd(args.evenAndOdd); engine.setStoryOptions({ evenAndOdd: args.evenAndOdd }); }
      if (args.pageNumberStart !== undefined || args.pageNumberFormat !== undefined) {
        const now = engine.pageStories?.sections[0]?.pageNumbering || {};
        const pageNumbering = { format: args.pageNumberFormat ?? now.format ?? 'decimal', ...(args.pageNumberStart ?? now.start) === undefined ? {} : { start: args.pageNumberStart ?? now.start } };
        pkg.setPageNumbering(0, pageNumbering); engine.setStoryOptions({ section: 0, pageNumbering });
      }
    }, 'Header & Footer');
  });
  const { header, footer, firstPageDifferent } = read(engine, { limit: 1 });
  return { header: header ?? null, footer: footer ?? null, ...(firstPageDifferent ? { skipFirstPage: true } : {}), pages: pages(engine) };
}

/* ---------- Finding ---------- */

export function find(engine, { query, matchCase, wholeWord }) {
  const model = bodyOf(engine), found = model.findMatches(query, { matchCase: !!matchCase, wholeWord: !!wholeWord });
  return { count: found.length, places: found.slice(0, 50).map((m, i) => ({ occurrence: i + 1, ...describe(model, paragraphAt(model, m.start)) })) };
}

export function replace(engine, { query, text, all = true, ...where }) {
  const model = bodyOf(engine), options = { matchCase: !!where.matchCase, wholeWord: !!where.wholeWord };
  const narrowed = ['occurrence', 'paragraph', 'table'].some(key => where[key] !== undefined);
  if (all && !narrowed) {
    const { body, headersAndFooters } = replaceEverywhere(engine, query, text, options);
    if (!body && !headersAndFooters) throw new Error(`"${query}" is not in the document. It must be within one paragraph and written exactly as there; doc.read shows the text.`);
    return { replaced: body + headersAndFooters, ...(headersAndFooters ? { headersAndFooters } : {}) };
  }
  const { total, places } = findPlaces(model, { ...where, match: query, ...(all && where.occurrence === undefined ? { all: true } : {}) });
  const first = places.map(({ start }) => describe(model, paragraphAt(model, start)));
  runEdit(engine, () => { for (const { start, end } of [...places].reverse()) { model.select(start, end); model.replace(text); } return true; });
  return { replaced: places.length, total, places: first.slice(0, 12).map(place => ({ ...place, text: undefined, now: describe(model, place.paragraph).text })) };
}

/* ---------- Review ---------- */

export function track(ctx, engine, args) {
  if (typeof args.on !== 'boolean') throw new Error('review.track requires { on: true } or { on: false }.');
  const commands = ctx.getEditorCommands();
  if (commands.isTracking() !== args.on) commands.toggleTracking();
  if (commands.isTracking() !== args.on) throw new Error('Track changes is locked in this document.');
  return { tracking: args.on };
}

const KINDS = { ins: 'inserted', del: 'deleted', format: 'formatted' };
export function changes(engine, args) {
  checkFields(args, ['action', 'number'], 'review.changes');
  const model = bodyOf(engine), list = model.revisions, action = args.action ?? 'list';
  if (action === 'list') return { count: list.length, changes: list.slice(0, 100).map((r, i) => ({ number: i + 1, change: KINDS[r.type] || r.type, by: r.author, text: model.text.slice(r.start, r.end).slice(0, 80), paragraph: paragraphAt(model, r.start) })) };
  if (!['accept', 'reject'].includes(action)) throw new Error('review.changes action is "list", "accept" or "reject".');
  if (!list.length) throw new Error('The document has no tracked changes.');
  const one = args.number === undefined ? null : list[args.number - 1];
  if (args.number !== undefined && !one) throw new Error(`There is no change ${args.number}; there are ${list.length}.`);
  runEdit(engine, () => one ? model.resolveRevisions(action === 'accept', one.start, one.end, { only: r => r.type === one.type && r.author === one.author && r.date === one.date }) : model.resolveRevisions(action === 'accept'));
  return { left: model.revisions.length };
}

export function comment(ctx, engine, args) {
  checkFields(args, ['action', 'text', 'id', 'match', 'occurrence', 'paragraph', 'table', 'row', 'column'], 'review.comment');
  const model = bodyOf(engine), action = args.action ?? 'list';
  if (action !== 'list') {
    if (!['add', 'reply', 'resolve', 'delete'].includes(action)) throw new Error('review.comment action is "list", "add", "reply", "resolve" or "delete".');
    if (['add', 'reply'].includes(action) && !(typeof args.text === 'string' && args.text.trim())) throw new Error(`review.comment ${action} needs text.`);
    if (action === 'add') {
      if (['match', 'paragraph', 'table'].every(key => args[key] === undefined)) throw new Error('Say what the comment is about: match, paragraph, or table with row and column.');
      const { places: [{ start, end }] } = findPlaces(model, args);
      runEdit(engine, () => model.addComment({ author: ctx.author(), text: args.text, range: [start, end] }));
    } else {
      if (!model.commentList.some(c => c.id === String(args.id))) throw new Error(`There is no comment ${args.id}; review.comment { action: "list" } gives the ids.`);
      const id = String(args.id);
      runEdit(engine, () => action === 'reply' ? model.replyToComment(id, { author: ctx.author(), text: args.text }) : action === 'resolve' ? model.setCommentDone(id, true) || true : model.deleteComment(id));
    }
    engine.onChange();
  }
  return { comments: model.commentList.map(c => ({ id: c.id, by: c.author, text: c.text, ...(c.parentId ? { replyTo: c.parentId } : {}), ...(c.done ? { resolved: true } : {}), ...(c.start === null ? {} : { about: model.text.slice(c.start, c.end).slice(0, 60), paragraph: paragraphAt(model, c.start) }) })) };
}
