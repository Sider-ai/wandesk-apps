// Unified 2-layer Command Registry for Wandesk Documents (Word).
// Exposes `app.commands(query?)` and `app.exec(id, args?)` with human units,
// semantic targeting (match / paragraph / selection), automatic undo-stack integration,
// and self-explaining error messages.

import { countWords } from './core/text.js';
import { cmToTwips, normalizeAlign, paperSize, PARAGRAPH_ARGS, paragraphPatch, ptToTwips, RUN_ARGS, runPatch, toHexColor } from './assistant/values.js';

// Reading and writing document content needs the engine, which loads with the first document.
const live = () => import('./assistant/live.js');

function requireEngine(ctx, { writable = true } = {}) {
  const engine = ctx.getEngine();
  if (!engine) {
    throw new Error('No document is currently open in the editor. Call file.open or doc.build first.');
  }
  if (writable && (engine.readOnly || engine.viewOnly)) {
    throw new Error('The current document is read-only or view-only.');
  }
  return engine;
}

const WHERE = {
  match: 'string? (text to find; omit for the current selection)', occurrence: '1-based int? (which one, when it occurs several times)', all: 'boolean? (every occurrence, or the whole document)',
  paragraph: '0-based int?', table: '1-based int?', row: '1-based int | list | "header" | "last"? (in table)', column: '1-based int | list | "last"? (in table)',
};

/** The places a call names, and what to report about them. Text found several times is refused unless the call says which. */
async function resolveTargets(engine, args, options = {}) {
  const { findPlaces, report } = await live();
  const found = findPlaces(engine.model, { ...args, ...options });
  return { targets: found.places.map(({ start, end }) => [start, end]), report: () => report(engine.model, found) };
}

/** Run one undoable change over the places; an error leaves the document as it was. */
async function change(engine, targets, action) {
  const { runEdit } = await live();
  runEdit(engine, model => {
    let changed = false;
    for (const [start, end] of targets) { model.select(start, end); changed = Boolean(action(model)) || changed; }
    return changed;
  });
}

function applySelection(engine, start, end) {
  engine.finishComposition();
  engine.model.select(start, end);
  engine.caretAffinity = 'forward';
  engine.caretPage = null;
  engine.preferredX = null;
  engine.syncInput();
  engine.paint();
  engine.onSelection();
}

export function createDocumentsCommands(ctx) {
  const defs = [
    // ================= file.* =================
    {
      id: 'file.overview',
      group: 'file',
      summary: 'Return document path, name, dirty state, page/paragraph/word counts, and undo/redo availability.',
      args: {},
      run() {
        const base = ctx.overview();
        const engine = ctx.getEngine();
        const text = ctx.getText() || '';
        const words = countWords(text);
        return {
          ...base,
          pages: engine?.layout?.pageCount ?? 0,
          paragraphs: engine?.model?.paragraphs?.length ?? 0,
          words,
          canUndo: Boolean(engine?.session?.history?.length),
          canRedo: Boolean(engine?.session?.future?.length),
        };
      },
    },
    {
      id: 'file.open',
      group: 'file',
      summary: 'Open a cloud document by path.',
      args: { path: 'string (required, e.g. "/Documents/report.docx")' },
      async run(args) {
        if (!args?.path) throw new Error('file.open requires { path: "/Documents/..." }.');
        return await ctx.openPath(args.path);
      },
    },
    {
      id: 'file.save',
      group: 'file',
      summary: 'Flush autosave for the current document, or save a copy to a new cloud path.',
      args: { path: 'string (optional)', overwrite: 'boolean (optional)' },
      async run(args = {}) {
        if (args.path) {
          return await ctx.saveAs(args.path, { overwrite: args.overwrite ?? true });
        }
        const doc = ctx.getDoc();
        if (!doc) throw new Error('No document is currently open. Call file.open or doc.build first.');
        await doc.flush();
        return { path: doc.path, name: doc.name, dirty: Boolean(doc.dirty) };
      },
    },
    {
      id: 'file.write_markdown',
      group: 'file',
      summary: 'Replace the entire document from Markdown and optionally save to a cloud .docx path.',
      args: { markdown: 'string (required)', path: 'string (optional, e.g. "/Documents/report.docx")' },
      async run(args) {
        if (typeof args?.markdown !== 'string') {
          throw new Error('file.write_markdown requires { markdown: "...", path?: "/Documents/..." }.');
        }
        return await ctx.writeMarkdown(args.markdown, args.path);
      },
    },
    {
      id: 'file.read_text',
      group: 'file',
      summary: 'Read plain text of the current open document, or read a cloud text file if path is given.',
      args: { path: 'string (optional)' },
      async run(args = {}) {
        if (args.path) return { path: args.path, text: await ctx.readFile(args.path) };
        return { text: ctx.getText() };
      },
    },

    // ================= doc.* =================
    {
      id: 'doc.build',
      group: 'doc',
      summary: 'Write a whole new .docx from one description and open it: paper, fonts, header, footer, headings, lists, tables, pictures. On any error nothing is written.',
      args: {
        path: 'string (required, "/Documents/name.docx")', overwrite: 'boolean? (replace an existing file)', blocks: 'list (required): "text" or { type: "title"|"subtitle"|"heading"|"paragraph"|"list"|"table"|"image"|"toc"|"divider"|"pageBreak", ... }',
        page: '{ size, orientation, marginsCm, columns }?', theme: '{ font, headingFont, size, color, titleAlign, align, lineSpacing, spaceAfterPt, firstLineIndent, tableSize }?',
        header: 'as in layout.header_footer', footer: 'as in layout.header_footer', skipFirstPage: 'boolean?', pageNumberStart: 'int?', maxPages: 'int? (tighten spacing and size to fit)', properties: '{ title, subject, creator, keywords }?',
      },
      async run(args) { return (await live()).build(ctx, args); },
    },
    {
      id: 'doc.read',
      group: 'doc',
      summary: 'Read the open document as data: page count, what starts each page, and every paragraph and table with style, format and page.',
      args: { from: '0-based paragraph index?', limit: 'int? (blocks, default 150)', table: '1-based int? (one table, every cell with its format)', details: 'boolean? (add spacing and indents)' },
      async run(args) { return (await live()).read(requireEngine(ctx, { writable: false }), args); },
    },
    {
      id: 'doc.insert',
      group: 'doc',
      summary: 'Insert blocks (as in doc.build) at a place in the open document, as one undo step.',
      args: { blocks: 'list (required)', after: '0-based paragraph index | its text | { table: 1 }?', before: 'the same?', at: '"start"|"end"?' },
      async run(args) { return (await live()).insert(ctx, requireEngine(ctx), args); },
    },
    {
      id: 'doc.edit',
      group: 'doc',
      summary: 'Change chosen paragraphs, table cells or matched text (text and format), several in one step, leaving everything else as it is.',
      args: { edits: 'list (required) of { paragraph | table, row, column | match, occurrence; text?, style?, and format.text and format.paragraph properties }' },
      async run(args) { return (await live()).edit(requireEngine(ctx), args); },
    },
    {
      id: 'doc.delete',
      group: 'doc',
      summary: 'Delete whole paragraphs or a table without leaving an empty line.',
      args: { paragraph: '0-based int?', from: '0-based int?', to: '0-based int? (inclusive)', table: '1-based int?' },
      async run(args) { return (await live()).remove(requireEngine(ctx), args); },
    },

    {
      id: 'doc.update_contents',
      group: 'doc',
      summary: 'Rebuild the table of contents after headings or pages changed.',
      args: {},
      async run() { return (await live()).updateContents(requireEngine(ctx)); },
    },

    // ================= edit.* =================
    {
      id: 'edit.undo',
      group: 'edit',
      summary: 'Undo one or more recent edits.',
      args: { steps: 'integer >= 1 (default 1)' },
      run(args = {}) {
        const engine = requireEngine(ctx);
        const steps = Math.max(1, Number.isInteger(args.steps) ? args.steps : 1);
        let undone = 0;
        for (let i = 0; i < steps; i++) {
          if (!engine.session?.history?.length) break;
          engine.undo();
          undone++;
        }
        return { undone, canUndo: Boolean(engine.session?.history?.length), canRedo: Boolean(engine.session?.future?.length) };
      },
    },
    {
      id: 'edit.redo',
      group: 'edit',
      summary: 'Redo one or more undone edits.',
      args: { steps: 'integer >= 1 (default 1)' },
      run(args = {}) {
        const engine = requireEngine(ctx);
        const steps = Math.max(1, Number.isInteger(args.steps) ? args.steps : 1);
        let redone = 0;
        for (let i = 0; i < steps; i++) {
          if (!engine.session?.future?.length) break;
          engine.redo();
          redone++;
        }
        return { redone, canUndo: Boolean(engine.session?.history?.length), canRedo: Boolean(engine.session?.future?.length) };
      },
    },
    {
      id: 'edit.select',
      group: 'edit',
      summary: 'Select matched text, a paragraph, table cells, the whole document (all: true), or an explicit [start, end] range.',
      args: { ...WHERE, start: 'int?', end: 'int?' },
      async run(args) {
        const engine = requireEngine(ctx, { writable: false });
        const { targets, report } = await resolveTargets(engine, args);
        const range = [targets[0][0], targets.at(-1)[1]];
        applySelection(engine, ...range);
        return { range, places: report().places };
      },
    },
    {
      id: 'edit.insert_text',
      group: 'edit',
      summary: 'Insert text at the cursor, or before, after or in place of matched text. A line break starts a new paragraph.',
      args: { text: 'string (required)', match: 'string?', position: '"replace"|"before"|"after" (default "replace")', occurrence: '1-based int?', paragraph: '0-based int?' },
      async run(args) {
        if (typeof args.text !== 'string') throw new Error('edit.insert_text requires { text: "..." }.');
        if (args.position !== undefined && !['replace', 'before', 'after'].includes(args.position)) throw new Error('position must be "replace", "before" or "after".');
        const engine = requireEngine(ctx);
        const { targets: [[start, end]], report } = await resolveTargets(engine, args);
        const named = args.match !== undefined || args.paragraph !== undefined;
        const target = named && args.position === 'before' ? [start, start] : named && args.position === 'after' ? [end, end] : [start, end];
        await change(engine, [target], (model) => model.replace(args.text));
        return { inserted: args.text.length, range: engine.model.range, places: report().places };
      },
    },
    {
      id: 'edit.delete_selection',
      group: 'edit',
      summary: 'Delete the current selection or matched text. For whole paragraphs and tables use doc.delete.',
      args: { match: 'string?', occurrence: '1-based int?', all: 'boolean?', paragraph: '0-based int? (limits match)' },
      async run(args) {
        const engine = requireEngine(ctx);
        const { targets, report } = await resolveTargets(engine, args);
        const before = report();
        if (targets.every(([start, end]) => start === end)) throw new Error('Nothing is selected. Pass match, or use doc.delete for whole paragraphs and tables.');
        await change(engine, [...targets].reverse(), (model) => model.replace(''));
        return before;
      },
    },
    {
      id: 'edit.find',
      group: 'edit',
      summary: 'Find every occurrence of a text and the paragraph or table cell it is in.',
      args: { query: 'string (required)', matchCase: 'boolean?', wholeWord: 'boolean?' },
      async run(args) {
        if (!args.query) throw new Error('edit.find requires { query: "..." }.');
        return (await live()).find(requireEngine(ctx, { writable: false }), args);
      },
    },
    {
      id: 'edit.replace',
      group: 'edit',
      summary: 'Replace text, keeping its formatting: everywhere (headers and footers too), one occurrence, or within one paragraph or table.',
      args: { query: 'string (required)', text: 'string (required)', all: 'boolean (default true; false = the only one there is)', occurrence: '1-based int? (replace just this one)', paragraph: '0-based int?', table: '1-based int?', row: '1-based int?', column: '1-based int?', matchCase: 'boolean?', wholeWord: 'boolean?' },
      async run(args) {
        if (!args.query || typeof args.text !== 'string') throw new Error('edit.replace requires { query: "...", text: "..." }.');
        return (await live()).replace(requireEngine(ctx), args);
      },
    },

    // ================= format.* =================
    {
      id: 'format.text',
      group: 'format',
      summary: 'Format matched text, a paragraph, table cells or the current selection. Returns how many places matched and which were changed.',
      args: {
        ...WHERE, ...RUN_ARGS,
        underlineStyle: '"none"|"single"|"double"|"dotted"|"dashed"|"wave"?',
        underlineColor: 'string?',
        shading: 'string? (color behind the text)',
        capitalization: '"normal"|"allCaps"|"smallCaps"?',
        clear: 'boolean? (clear direct text formatting first)',
      },
      async run(args) {
        const engine = requireEngine(ctx);
        const patch = runPatch(args);
        if (args.underlineStyle !== undefined) Object.assign(patch, { underlineStyle: args.underlineStyle, underline: args.underlineStyle !== 'none' });
        if (args.underlineColor !== undefined) Object.assign(patch, { underline: true }, patch, { underlineColor: toHexColor(args.underlineColor) });
        if (args.shading !== undefined) patch.shading = toHexColor(args.shading);
        if (args.capitalization !== undefined) patch.capitalization = args.capitalization;
        if (!args.clear && !Object.keys(patch).length) throw new Error('format.text requires at least one property, such as size, bold, color or font.');
        const { targets, report } = await resolveTargets(engine, args);
        await change(engine, targets, (model) => {
          const cleared = args.clear && model.clearDirectTextFormatting();
          return (Object.keys(patch).length && model.setRunFormat(patch)) || cleared;
        });
        return { ...report(), applied: Object.keys(patch) };
      },
    },
    {
      id: 'format.paragraph',
      group: 'format',
      summary: 'Set alignment, line spacing, space before and after, indents, pagination or shading of paragraphs.',
      args: { ...WHERE, ...PARAGRAPH_ARGS, rtl: 'boolean?', clear: 'boolean? (clear direct paragraph formatting first)' },
      async run(args) {
        const engine = requireEngine(ctx);
        const patch = paragraphPatch(args);
        if (args.rtl !== undefined) patch.bidi = Boolean(args.rtl);
        if (!args.clear && !Object.keys(patch).length) throw new Error('format.paragraph requires at least one property, such as align, lineSpacing, firstLineIndentCm or spaceAfterPt.');
        const { targets, report } = await resolveTargets(engine, args, { byParagraph: true });
        await change(engine, targets, (model) => {
          const cleared = args.clear && model.clearDirectParagraphFormatting();
          return (Object.keys(patch).length && model.setParagraphFormat(patch)) || cleared;
        });
        return { ...report(), applied: Object.keys(patch) };
      },
    },
    {
      id: 'format.style',
      group: 'format',
      summary: 'Apply a paragraph or character style, or list the styles this document has (listAvailable: true).',
      args: { styleId: 'string? (e.g. "Normal", "Heading1", "Title")', ...WHERE, listAvailable: 'boolean?' },
      async run(args) {
        const engine = requireEngine(ctx, { writable: !args.listAvailable });
        const defs = engine.model.styles?.definitions || {};
        if (args.listAvailable) return { styles: Object.entries(defs).map(([id, def]) => ({ id, name: def.name, type: def.type })) };
        if (!(args.styleId in defs)) throw new Error(`Unknown styleId "${args.styleId}". This document has: ${Object.keys(defs).slice(0, 30).join(', ')}.`);
        const character = defs[args.styleId].type === 'character';
        const { targets, report } = await resolveTargets(engine, args, { byParagraph: !character });
        await change(engine, targets, (model) => (character ? model.setCharacterStyle(args.styleId) : model.setParagraphStyle(args.styleId)));
        return { styleId: args.styleId, ...report() };
      },
    },
    {
      id: 'format.list',
      group: 'format',
      summary: 'Toggle bullet or numbered list, change list indentation level, or restart numbering.',
      args: { kind: '"bullet"|"numbered"|"none"?', levelDelta: '1|-1?', restart: 'boolean?', match: 'string?', paragraph: '0-based int?' },
      async run(args) {
        const engine = requireEngine(ctx);
        const { targets: [[start, end]] } = await resolveTargets(engine, args, { byParagraph: true });
        applySelection(engine, start, end);
        if (args.kind === 'bullet' || args.kind === 'numbered' || args.kind === 'decimal') {
          engine.toggleList(args.kind === 'numbered' ? 'decimal' : args.kind);
        } else if (args.kind === 'none') {
          engine.toggleList(null);
        }
        if (Number.isInteger(args.levelDelta) && args.levelDelta !== 0) {
          engine.changeListLevel(args.levelDelta);
        }
        if (args.restart) engine.restartNumbering();
        return { range: engine.model.range };
      },
    },
    {
      id: 'format.indent_step',
      group: 'format',
      summary: 'Increase (+1) or decrease (-1) paragraph indent by one tab stop.',
      args: { delta: '1 | -1 (required)', match: 'string?', paragraph: '0-based int?' },
      async run(args) {
        const delta = Number(args.delta);
        if (!Number.isFinite(delta) || delta === 0) throw new Error('format.indent_step requires { delta: 1 | -1 }.');
        const engine = requireEngine(ctx);
        const { targets: [[start, end]] } = await resolveTargets(engine, args, { byParagraph: true });
        applySelection(engine, start, end);
        engine.adjustIndent(delta > 0 ? 1 : -1);
        return { delta: delta > 0 ? 1 : -1 };
      },
    },
    {
      id: 'format.clear',
      group: 'format',
      summary: 'Clear direct text and/or paragraph formatting on selection, match, or paragraph.',
      args: { scope: '"all"|"text"|"paragraph" (default "all")', match: 'string?', paragraph: '0-based int?' },
      async run(args) {
        const engine = requireEngine(ctx);
        const { targets: [[start, end]] } = await resolveTargets(engine, args, { byParagraph: true });
        applySelection(engine, start, end);
        const scope = args.scope || 'all';
        if (scope === 'all' || scope === 'text') engine.clearDirectTextFormatting();
        if (scope === 'all' || scope === 'paragraph') engine.clearDirectParagraphFormatting();
        return { cleared: scope };
      },
    },
    {
      id: 'format.outline_level',
      group: 'format',
      summary: 'Set paragraph outline level (1..9 for heading levels, or 0/9 for body text).',
      args: { level: 'integer 0..9 (required)', match: 'string?', paragraph: '0-based int?' },
      async run(args) {
        if (!Number.isInteger(args.level)) throw new Error('format.outline_level requires { level: 0..9 }.');
        const engine = requireEngine(ctx);
        const { targets: [[start, end]] } = await resolveTargets(engine, args, { byParagraph: true });
        applySelection(engine, start, end);
        engine.setOutlineLevel(args.level);
        return { level: args.level };
      },
    },

    // ================= insert.* =================
    {
      id: 'insert.image',
      group: 'insert',
      summary: 'Insert an image from a cloud path (e.g. "/Pictures/chart.png") or URL at the cursor.',
      args: { source: 'string (required)', widthCm: 'number?', heightCm: 'number?', widthPt: 'number?', heightPt: 'number?', alt: 'string?' },
      async run(args = {}) {
        if (!args.source) throw new Error('insert.image requires { source: "/Pictures/..." }.');
        return await ctx.insertImage(args.source, {
          widthCm: args.widthCm,
          heightCm: args.heightCm,
          widthPt: args.widthPt,
          heightPt: args.heightPt,
          alt: args.alt,
        });
      },
    },
    {
      id: 'insert.break',
      group: 'insert',
      summary: 'Insert a page break or section break at the cursor.',
      args: { kind: '"page"|"nextPage"|"continuous"|"evenPage"|"oddPage" (default "page")' },
      run(args = {}) {
        const engine = requireEngine(ctx);
        const kind = args.kind || 'page';
        if (kind === 'page') engine.insertPageBreak();
        else engine.insertSectionBreak(kind);
        return { kind };
      },
    },
    {
      id: 'insert.hyperlink',
      group: 'insert',
      summary: 'Add or remove a hyperlink on the current selection or matched text.',
      args: { url: 'string? (required unless remove: true)', text: 'string?', remove: 'boolean?', match: 'string?' },
      async run(args) {
        const engine = requireEngine(ctx);
        if (args.match) {
          const { targets: [[start, end]] } = await resolveTargets(engine, args);
          applySelection(engine, start, end);
        }
        if (args.remove) {
          engine.removeHyperlink();
          return { removed: true };
        }
        if (!args.url) throw new Error('insert.hyperlink requires { url: "https://...", text?: "..." }.');
        engine.setHyperlink(args.url, args.text);
        return { url: args.url };
      },
    },
    {
      id: 'insert.bookmark',
      group: 'insert',
      summary: 'Add, rename, remove, or navigate to a bookmark.',
      args: { action: '"add"|"rename"|"remove"|"goto" (required)', name: 'string?', id: 'string?' },
      run(args = {}) {
        const engine = requireEngine(ctx, { writable: args.action !== 'goto' });
        if (args.action === 'add') {
          if (!args.name) throw new Error('insert.bookmark(add) requires { action: "add", name: "..." }.');
          return { bookmark: engine.addBookmark(args.name) };
        }
        if (args.action === 'rename') {
          if (!args.id || !args.name) throw new Error('insert.bookmark(rename) requires { action: "rename", id, name }.');
          engine.renameBookmark(args.id, args.name);
          return { id: args.id, name: args.name };
        }
        if (args.action === 'remove') {
          if (!args.id) throw new Error('insert.bookmark(remove) requires { action: "remove", id }.');
          engine.removeBookmark(args.id);
          return { removed: args.id };
        }
        if (args.action === 'goto') {
          if (!args.id) throw new Error('insert.bookmark(goto) requires { action: "goto", id }.');
          engine.goToBookmark(args.id);
          return { id: args.id };
        }
        throw new Error('insert.bookmark requires action: "add" | "rename" | "remove" | "goto".');
      },
    },

    // ================= table.* =================
    {
      id: 'table.format',
      group: 'table',
      summary: 'Format a whole table, its header, or chosen rows and columns: text, alignment, shading, padding, borders. No cursor needed.',
      args: {
        table: '1-based int (required)', row: '1-based int | list | "header" | "last"? (omit = all)', column: '1-based int | list | "last"? (omit = all)', ...RUN_ARGS,
        align: '"left"|"center"|"right"|"justify"? (text)', valign: '"top"|"center"|"bottom"?', shading: 'string? (color or "none")', lineSpacing: 'number?', spaceBeforePt: 'number?', spaceAfterPt: 'number?',
        paddingPt: 'number? (above and below the text)', borders: '"all"|"horizontal"|"none"?', borderColor: 'string?', tableAlign: '"left"|"center"|"right"? (the table on the page)',
      },
      async run(args) { return (await live()).tableFormat(requireEngine(ctx), args); },
    },
    {
      id: 'table.rows',
      group: 'table',
      summary: 'Insert rows with their text, delete rows, or set row height, repeating header rows or keeping the table on one page. One of these a call.',
      args: { table: '1-based int (required)', insertAfter: '1-based int?', data: 'string[][]? (one list a new row)', delete: '1-based int | list | "last"?', row: '1-based int | list? (with heightCm)', heightCm: 'number? (minimum height)', headerRows: 'int?', keepOnOnePage: 'boolean?' },
      async run(args) { return (await live()).tableLines(requireEngine(ctx), 'rows', args); },
    },
    {
      id: 'table.columns',
      group: 'table',
      summary: 'Insert columns with their text, delete columns, or set the column widths. One of these a call.',
      args: { table: '1-based int (required)', insertAfter: '1-based int?', data: 'string[][]? (one list a new column, header first)', delete: '1-based int | list | "last"?', widthsCm: 'number[]?' },
      async run(args) { return (await live()).tableLines(requireEngine(ctx), 'columns', args); },
    },
    {
      id: 'table.cells',
      group: 'table',
      summary: 'Merge neighbouring cells of one row or one column, or split a merged cell.',
      args: { table: '1-based int (required)', row: '1-based int | list (required)', column: '1-based int | list (required)', action: '"merge"|"split" (required)' },
      async run(args) { return (await live()).tableCells(requireEngine(ctx), args); },
    },

    // ================= layout.* =================
    {
      id: 'layout.page_setup',
      group: 'layout',
      summary: 'Configure paper size (a name, or widthCm and heightCm), orientation, margins (cm), and column count.',
      args: {
        size: '"A4"|"A3"|"A5"|"Letter"|"Legal"?',
        orientation: '"portrait"|"landscape"?',
        widthCm: 'number?',
        heightCm: 'number?',
        marginTopCm: 'number?',
        marginBottomCm: 'number?',
        marginLeftCm: 'number?',
        marginRightCm: 'number?',
        columns: 'int 1..4?',
        scope: '"document"|"section"|"forward"|"selection"?',
      },
      run(args = {}) {
        const engine = requireEngine(ctx);
        const patch = {};
        if (args.orientation) patch.orientation = args.orientation;
        if (args.size !== undefined) Object.assign(patch, paperSize(args.size, args.orientation ?? engine.model.sectionPageSettings?.orientation));
        if (args.widthCm !== undefined) patch.width = cmToTwips(args.widthCm);
        if (args.heightCm !== undefined) patch.height = cmToTwips(args.heightCm);
        if (args.marginTopCm !== undefined) patch.top = cmToTwips(args.marginTopCm);
        if (args.marginBottomCm !== undefined) patch.bottom = cmToTwips(args.marginBottomCm);
        if (args.marginLeftCm !== undefined) patch.left = cmToTwips(args.marginLeftCm);
        if (args.marginRightCm !== undefined) patch.right = cmToTwips(args.marginRightCm);
        if (Number.isInteger(args.columns)) {
          if (args.columns < 1 || args.columns > 4) throw new Error('layout.page_setup columns must be an integer between 1 and 4.');
          patch.columns = args.columns === 1 ? null : { count: args.columns, equalWidth: true, space: 720, separator: false };
        }
        if (!Object.keys(patch).length) {
          throw new Error('layout.page_setup requires at least one setting (e.g. size, orientation, marginTopCm, columns).');
        }
        const rawScope = args.scope === 'whole' ? 'document' : args.scope;
        const ok = engine.setPageSettings(patch, rawScope ? { scope: rawScope } : undefined);
        return { changed: Boolean(ok), applied: Object.keys(patch) };
      },
    },
    {
      id: 'layout.header_footer',
      group: 'layout',
      summary: 'Write the header and footer, with page numbers, and set a different first page or where numbering starts.',
      args: {
        header: 'string | { left, center, right } | { text, align, size, color, line } | null? ({page} and {pages} become the numbers; null empties it)', footer: 'the same',
        skipFirstPage: 'boolean? (none on the first page)', evenAndOdd: 'boolean?', pageNumberStart: 'int?', pageNumberFormat: '"decimal"|"lowerRoman"|"upperRoman"|"lowerLetter"|"upperLetter"?',
      },
      async run(args) { return (await live()).headerFooter(requireEngine(ctx), ctx.getPackage(), args); },
    },

    // ================= review.* =================
    {
      id: 'review.track',
      group: 'review',
      summary: 'Turn Track Changes on or off. While it is on, every edit is recorded as a change to accept or reject.',
      args: { on: 'boolean (required)' },
      async run(args) { return (await live()).track(ctx, requireEngine(ctx), args); },
    },
    {
      id: 'review.changes',
      group: 'review',
      summary: 'List the tracked changes, or accept or reject one (number) or all of them.',
      args: { action: '"list"|"accept"|"reject" (default "list")', number: '1-based int? (from the list; omit = all)' },
      async run(args) { return (await live()).changes(requireEngine(ctx, { writable: (args.action ?? 'list') !== 'list' }), args); },
    },
    {
      id: 'review.comment',
      group: 'review',
      summary: 'List comments, add one about a text, paragraph or table cell, reply to, resolve or delete one.',
      args: { action: '"list"|"add"|"reply"|"resolve"|"delete" (default "list")', text: 'string?', id: 'string? (from the list)', match: 'string?', occurrence: '1-based int?', paragraph: '0-based int?', table: '1-based int?', row: '1-based int?', column: '1-based int?' },
      async run(args) { return (await live()).comment(ctx, requireEngine(ctx, { writable: (args.action ?? 'list') !== 'list' }), args); },
    },

    // ================= view.* =================
    {
      id: 'view.pages',
      group: 'view',
      summary: 'Lay out up to 8 whole pages side by side for one screenshot, or show one page at reading size.',
      args: { page: '1-based int? (omit to show all pages)', from: '1-based int? (first page when showing several, default 1)', at: 'number 0..1? (how far down the given page to start, default 0)' },
      run(args = {}) {
        const engine = requireEngine(ctx, { writable: false });
        const total = engine.layout.pageCount;
        const first = Number(args.page ?? args.from ?? 1);
        if (!Number.isInteger(first) || first < 1 || first > total) throw new Error(`Page ${first} does not exist; the document has ${total} page(s).`);
        const host = engine.pages.parentElement;
        const shown = args.page ? 1 : Math.min(8, total - first + 1);
        if (args.page) {
          engine.pages.classList.remove('is-multipage');
          engine.setZoom(1);
        } else {
          const cols = Math.min(4, shown);
          ctx.getEditorCommands().manyPages(cols, Math.ceil(shown / cols));
        }
        const canvas = engine.canvases[first - 1];
        const top = canvas.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop;
        host.scrollTo({ top: Math.max(0, top - 12 + canvas.offsetHeight * Math.min(1, Math.max(0, Number(args.at) || 0))), behavior: 'instant' });
        return { pages: total, showing: args.page ? [first] : [first, first + shown - 1], zoom: engine.zoom };
      },
    },
    {
      id: 'view.zoom',
      group: 'view',
      summary: 'Set editor zoom factor (0.1 to 2.0, where 1.0 is 100%).',
      args: { zoom: 'number 0.1..2.0 (required)' },
      run(args = {}) {
        const engine = requireEngine(ctx, { writable: false });
        const zoom = Number(args.zoom);
        if (!Number.isFinite(zoom)) throw new Error('view.zoom requires { zoom: 0.1..2.0 }.');
        engine.setZoom(zoom);
        return { zoom: engine.zoom };
      },
    },
    {
      id: 'view.mode',
      group: 'view',
      summary: 'Switch document view mode ("print" or "web"), dark page, or view-only mode.',
      args: { view: '"print"|"web"?', darkPage: 'boolean?', viewOnly: 'boolean?' },
      run(args = {}) {
        const engine = requireEngine(ctx, { writable: false });
        if (args.view) engine.setView(args.view);
        if (args.darkPage !== undefined) engine.setDarkPage(Boolean(args.darkPage));
        if (args.viewOnly !== undefined) engine.setViewOnly(Boolean(args.viewOnly));
        return { view: engine.view };
      },
    },
  ];

  const byId = new Map(defs.map((d) => [d.id, d]));

  function commands(query) {
    const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
    if (!q) {
      const grouped = new Map();
      for (const d of defs) {
        if (!grouped.has(d.group)) grouped.set(d.group, []);
        grouped.get(d.group).push(d.id);
      }
      return {
        total: defs.length,
        groups: [...grouped.entries()].map(([group, ids]) => ({ group, count: ids.length, commands: ids })),
        hint: 'Call app.commands("all"), app.commands("format,insert,table"), or app.commands("<keyword>") for parameter schemas, then app.exec(id, args).',
      };
    }
    if (q === 'all' || q === '*') {
      return {
        query: q,
        count: defs.length,
        commands: defs.map(({ id, group, summary, args }) => ({ id, group, summary, args })),
      };
    }
    const multi = q.includes(',') ? q.split(',').map((s) => s.trim()).filter(Boolean) : null;
    if (multi && multi.every((g) => defs.some((d) => d.group === g))) {
      const set = new Set(multi);
      const list = defs.filter((d) => set.has(d.group));
      return {
        query: q,
        count: list.length,
        commands: list.map(({ id, group, summary, args }) => ({ id, group, summary, args })),
      };
    }
    const exactGroup = defs.filter((d) => d.group === q);
    const matches = exactGroup.length
      ? exactGroup
      : defs.filter(
          (d) =>
            d.id.toLowerCase().includes(q) ||
            d.group.toLowerCase().includes(q) ||
            d.summary.toLowerCase().includes(q) ||
            Object.keys(d.args).some((k) => k.toLowerCase().includes(q)),
        );
    return {
      query: q,
      count: matches.length,
      commands: matches.map(({ id, group, summary, args }) => ({ id, group, summary, args })),
    };
  }

  async function exec(id, args = {}) {
    const cmd = byId.get(id);
    if (!cmd) {
      const groups = [...new Set(defs.map((d) => d.group))].join(', ');
      const suggestions = defs
        .filter((d) => id && (d.id.includes(String(id).toLowerCase()) || d.group === String(id).split('.')[0]))
        .slice(0, 6)
        .map((d) => d.id);
      throw new Error(
        `Unknown command "${id}". ${suggestions.length ? `Did you mean: ${suggestions.join(', ')}? ` : ''}Available groups: ${groups}. Call app.commands("<keyword>") to search.`,
      );
    }
    const engine = ctx.getEngine();
    const show = engine?.onError;
    let failure = null;
    // The editor shows an error and carries on; the caller has to be told that nothing changed.
    if (engine) engine.onError = (error) => { failure ||= error; };
    let result;
    try { result = await cmd.run(args || {}); } finally { if (engine) engine.onError = show; }
    if (failure) throw failure;
    return { ok: true, id, ...(result && typeof result === 'object' ? result : { value: result }) };
  }

  return { commands, exec, defs };
}
