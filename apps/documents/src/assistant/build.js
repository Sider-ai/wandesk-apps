// A whole document from one description. Everything happens on a package of its own: the open document and the
// file on disk are touched only once it has been written, reopened and laid out without an error.
import { createDocx, DocxPackage } from '../engine/docx.js';
import { TextDocument, paragraph } from '../engine/model.js';
import { DEFAULT_PAGE_SETTINGS, validatePageSettings } from '../engine/page-settings.js';
import { refreshPageReferences } from '../engine/page-reference-refresh.js';
import { validateCanvasLayout } from '../engine/canvas-text.js';
import { blocksText, loadPictures, readBlocks, writeBlocks } from './blocks.js';
import { layoutSummary } from './read.js';
import { newStory, readStory } from './stories.js';
import { at, checkFields, cmToTwips, fontPatch, normalizeAlign, paperSize, toHexColor } from './values.js';

const FIELDS = ['page', 'theme', 'header', 'footer', 'skipFirstPage', 'pageNumberStart', 'blocks', 'maxPages', 'properties'];
const PAGE_FIELDS = ['size', 'orientation', 'marginsCm', 'columns'];
const THEME_FIELDS = ['font', 'headingFont', 'size', 'color', 'titleAlign', 'align', 'lineSpacing', 'spaceAfterPt', 'firstLineIndent', 'tableSize'];

export function readPage(page, base = DEFAULT_PAGE_SETTINGS) {
  checkFields(page, PAGE_FIELDS, 'page');
  const next = {};
  if (page.size !== undefined || page.orientation !== undefined) Object.assign(next, page.size ? paperSize(page.size, page.orientation ?? 'portrait') : turned(base, page.orientation));
  if (page.marginsCm !== undefined) {
    const m = typeof page.marginsCm === 'number' ? { top: page.marginsCm, right: page.marginsCm, bottom: page.marginsCm, left: page.marginsCm } : page.marginsCm;
    checkFields(m, ['top', 'right', 'bottom', 'left'], 'page.marginsCm');
    for (const [side, cm] of Object.entries(m)) next[side] = at(`page.marginsCm.${side}`, () => cmToTwips(cm));
  }
  if (page.columns !== undefined) {
    if (!Number.isInteger(page.columns) || page.columns < 1 || page.columns > 4) throw new Error('page.columns must be 1 to 4.');
    next.columns = page.columns === 1 ? null : { count: page.columns, equalWidth: true, space: 720, separator: false };
  }
  return next;
}
function turned(page, orientation) {
  if (!['portrait', 'landscape'].includes(orientation)) throw new Error('page.orientation must be "portrait" or "landscape".');
  const short = Math.min(page.width, page.height), long = Math.max(page.width, page.height);
  return { orientation, width: orientation === 'landscape' ? long : short, height: orientation === 'landscape' ? short : long };
}

const SCRIPTS = [[/[\u3040-\u30ff]/u, 'ja-JP', 'Yu Gothic'], [/[\uac00-\ud7af]/u, 'ko-KR', 'Malgun Gothic'], [/[\u4e00-\u9fff]/u, 'zh-CN', 'Microsoft YaHei']];

function readTheme(theme, text) {
  checkFields(theme, THEME_FIELDS, 'theme');
  const script = SCRIPTS.find(([pattern]) => pattern.test(text)), number = (key, value, low, high) => {
    if (!Number.isFinite(value) || value < low || value > high) throw new Error(`theme.${key} must be ${low} to ${high}.`);
    return value;
  };
  const font = theme.font ?? script?.[2] ?? 'Calibri';
  if (theme.firstLineIndent !== undefined && typeof theme.firstLineIndent !== 'boolean') throw new Error('theme.firstLineIndent must be true or false (two characters).');
  return at('theme', () => ({
    language: script?.[1] || null, font: fontPatch(font), headingFont: fontPatch(theme.headingFont ?? font),
    size: number('size', theme.size ?? (script ? 10.5 : 11), 6, 36), tableSize: theme.tableSize === undefined ? null : number('tableSize', theme.tableSize, 6, 36),
    color: theme.color === undefined ? null : toHexColor(theme.color), titleAlign: normalizeAlign(theme.titleAlign ?? (script ? 'center' : 'left')), align: normalizeAlign(theme.align ?? 'left'),
    lineSpacing: number('lineSpacing', theme.lineSpacing ?? (script ? 1.3 : 1.15), 0.8, 3), spaceAfter: number('spaceAfterPt', theme.spaceAfterPt ?? 6, 0, 60), firstLineIndent: !!theme.firstLineIndent,
  }));
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const escape = value => String(value).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** The theme as the document's own styles, so that a later change to a style reaches every paragraph. */
function stylesXml(theme) {
  const { size } = theme, half = n => Math.round(n * 2);
  const fonts = f => `<w:rFonts w:ascii="${escape(f.fontAscii)}" w:hAnsi="${escape(f.fontHAnsi)}" w:eastAsia="${escape(f.fontEastAsia)}"${theme.language ? ' w:hint="eastAsia"' : ''}/>`;
  const style = (id, name, { p = '', r = '', spacing = '', align = '', outline = null, next = 'Normal', font = theme.headingFont, bold = false, color = null, size: points } = {}) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="${next}"/><w:qFormat/><w:pPr>${p}${spacing}<w:ind w:firstLine="0"/>${align ? `<w:jc w:val="${align}"/>` : ''}${outline === null ? '' : `<w:outlineLvl w:val="${outline}"/>`}</w:pPr>`
    + `<w:rPr>${fonts(font)}${bold ? '<w:b/><w:bCs/>' : ''}${r}${color ? `<w:color w:val="${color}"/>` : ''}<w:sz w:val="${half(points)}"/><w:szCs w:val="${half(points)}"/></w:rPr></w:style>`;
  const spacing = (before, after, line = 1.15) => `<w:spacing w:before="${Math.round(before * 20)}" w:after="${Math.round(after * 20)}" w:line="${Math.round(line * 240)}" w:lineRule="auto"/>`;
  const keep = '<w:keepNext/><w:keepLines/>', k = theme.spaceAfter / 6;
  const heading = (level, points, before, extra = {}) => style(`Heading${level}`, `heading ${level}`, { p: keep, spacing: spacing(before * k, 5 * k), outline: level - 1, bold: true, color: theme.color, size: points, align: 'left', ...extra });
  return `<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr>${fonts(theme.font)}<w:sz w:val="${half(size)}"/><w:szCs w:val="${half(size)}"/>${theme.language ? `<w:lang w:val="en-US" w:eastAsia="${theme.language}"/>` : ''}</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>${spacing(0, theme.spaceAfter, theme.lineSpacing)}</w:pPr></w:pPrDefault></w:docDefaults>`
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>`
    + style('Title', 'Title', { p: keep, spacing: spacing(0, 10 * k), align: theme.titleAlign, bold: true, color: theme.color, size: size * 1.9 })
    + style('Subtitle', 'Subtitle', { p: keep, spacing: spacing(0, 14 * k), align: theme.titleAlign, color: '595959', size: size * 1.1 })
    + heading(1, size * 1.4, 16) + heading(2, size * 1.2, 12) + heading(3, size * 1.05, 9) + heading(4, size, 8) + heading(5, size, 6, { bold: false }) + heading(6, size, 6, { bold: false, r: '<w:i/><w:iCs/>' })
    + style('TOCHeading', 'TOC Heading', { p: keep, spacing: spacing(12 * k, 6 * k), align: 'left', bold: true, color: theme.color, size: size * 1.2 })
    + style('TableText', 'Table Text', { spacing: spacing(0, 0), align: 'left', font: theme.font, size: theme.tableSize ?? Math.max(8, size - 1), next: 'TableText' })
    + `</w:styles>`;
}

/** What is given up, step by step, to come within maxPages: spacing first, then size, margins last. */
const DENSITY = [
  { spacing: 1, line: 1, size: 0, margin: 1 }, { spacing: 0.7, line: 0.93, size: 0, margin: 1 }, { spacing: 0.55, line: 0.88, size: 0.5, margin: 1 }, { spacing: 0.5, line: 0.86, size: 0.5, margin: 0.8 }, { spacing: 0.4, line: 0.84, size: 1, margin: 0.75 },
];

export async function buildDocument(spec, { loadPicture, defaultPage }) {
  checkFields(spec, FIELDS, 'doc.build');
  const blocks = readBlocks(spec.blocks), text = blocksText(blocks), theme = readTheme(spec.theme || {}, text);
  const page = spec.page || {}, story = { header: readStory(spec.header ?? null, 'header'), footer: readStory(spec.footer ?? null, 'footer') };
  if (spec.maxPages !== undefined && (!Number.isInteger(spec.maxPages) || spec.maxPages < 1)) throw new Error('maxPages must be a whole number from 1.');
  if (spec.pageNumberStart !== undefined && (!Number.isInteger(spec.pageNumberStart) || spec.pageNumberStart < 0)) throw new Error('pageNumberStart must be a whole number.');
  const properties = spec.properties || {};
  checkFields(properties, ['title', 'subject', 'creator', 'keywords'], 'properties');
  // Paper: Chinese, Japanese and Korean documents are printed on A4.
  const base = theme.language ? { ...DEFAULT_PAGE_SETTINGS, ...paperSize('A4'), top: 1440, bottom: 1440, left: 1440, right: 1440 } : { ...DEFAULT_PAGE_SETTINGS, ...defaultPage };
  const settings = { ...base, compatibilityMode: 15, ...readPage(page, base) };
  await loadPictures(blocks, loadPicture);

  let made = null, step = 0;
  for (; step < (spec.maxPages ? DENSITY.length : 1); step++) {
    made = await assemble({ blocks, theme, settings, story, spec, properties }, DENSITY[step]);
    if (!spec.maxPages || made.pages <= spec.maxPages) break;
  }
  const problems = [];
  if (spec.maxPages && made.pages > spec.maxPages) problems.push(`The text needs ${made.pages} pages even with small spacing; maxPages is ${spec.maxPages}. Shorten it, or set a smaller theme.size.`);
  return { blob: made.blob, result: { pages: made.pages, ...(step && spec.maxPages && !problems.length ? { fitted: `Spacing and sizes were reduced to fit ${spec.maxPages} page(s).` } : {}), pageStarts: made.pageStarts, ...(problems.length ? { problems } : {}) } };
}

async function assemble({ blocks, theme, settings, story, spec, properties }, density) {
  const size = Math.max(9, theme.size - density.size);
  const tight = { ...theme, size: Math.min(theme.size, size), spaceAfter: theme.spaceAfter * density.spacing, lineSpacing: Math.max(Math.min(theme.lineSpacing, 1), theme.lineSpacing * density.line) };
  const page = { ...settings };
  if (!spec.page?.marginsCm) for (const side of ['top', 'bottom', 'left', 'right']) page[side] = Math.round(page[side] * density.margin);
  const starting = createDocx([paragraph()], validatePageSettings(page), undefined, undefined, [], {}, stylesXml(tight));
  // Reopened, the package holds the styles as the reader resolves them.
  const pkg = await DocxPackage.open(starting.export());
  const body = new TextDocument(pkg.paragraphs, pkg.pageSettings, pkg.numbering, pkg.styles, pkg.tables, pkg.assets);
  body.checkpoint = () => {};
  const { paragraphs, prose } = writeBlocks(body, 0, blocks), plain = new Set(prose);
  // The blank document's own paragraph goes, unless a table ends the text.
  if (paragraphs.length && !body.paragraphs.at(-2)?.cellId) body.paragraphs.pop();
  const indent = Math.round(tight.size * 40);
  if (theme.firstLineIndent || theme.align !== 'left') body.withFixedText(() => body.paragraphs.forEach((p, index) => {
    if (!plain.has(p.id) || !p.runs.length) return;
    const patch = { ...(theme.firstLineIndent && p.formatOverrides?.firstLine === undefined ? { firstLine: indent } : {}), ...(theme.align !== 'left' && p.formatOverrides?.alignment === undefined ? { alignment: theme.align } : {}) };
    if (Object.keys(patch).length) { body.select(body.paragraphOffset(index)); body.setParagraphFormat(patch); }
  }));
  body.didChange();

  const width = page.width - page.left - page.right, edits = {};
  for (const kind of ['header', 'footer']) {
    const lines = story[kind](width);
    if (!lines.length) continue;
    const model = newStory(body, lines);
    edits[pkg.addPageStory(kind)] = { paragraphs: model.paragraphs, tables: [] };
  }
  if (spec.skipFirstPage) pkg.setTitlePage(0, true);
  if (spec.pageNumberStart !== undefined) pkg.setPageNumbering(0, { start: spec.pageNumberStart });
  const title = properties.title ?? blocks.find(b => b.type === 'title')?.runs.map(r => r.text).join('');
  if (title) pkg.setCoreProperties({ ...properties, title });
  const write = () => pkg.export(body.paragraphs, body.pageSettings, body.numbering, body.styles, body.tables, body.assets, edits);
  let blob = write(), { opened, preparation } = await lay(blob);
  if (blocks.some(b => b.type === 'toc')) {
    // The page numbers of the table of contents come from the finished layout.
    refreshPageReferences(body, model => preparation.layoutOf(model), opened.pageStories, { checkpoint: false });
    blob = write(); ({ opened, preparation } = await lay(blob));
  }
  const check = new TextDocument(opened.paragraphs, opened.pageSettings, opened.numbering, opened.styles, opened.tables, opened.assets);
  return { blob, pages: preparation.body.pageCount, pageStarts: layoutSummary(check, preparation.body) };
}
async function lay(blob) {
  const opened = await DocxPackage.open(blob);
  return { opened, preparation: await validateCanvasLayout(opened) };
}
