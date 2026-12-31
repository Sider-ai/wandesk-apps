// Header and footer lines: { left, center, right } or one text, with {page} and {pages} for the numbers.
import { TextDocument, paragraph } from '../engine/model.js';
import { writeStoryLines } from '../engine/header-footer-designs.js';
import { textWidth } from './blocks.js';
import { at, checkFields, normalizeAlign, pick, RUN_FIELDS, runPatch, toHexColor } from './values.js';

const FIELDS = ['text', 'left', 'center', 'right', 'align', 'line', ...RUN_FIELDS];
const TOKENS = { '{page}': { field: 'PAGE' }, '{pages}': { field: 'NUMPAGES' } };
const parts = text => String(text).replace(/[\u0000-\u001f\u007f]/g, ' ').split(/(\{pages?\})/).filter(Boolean).map(piece => TOKENS[piece] || piece);

/** Check a header or footer: null (empty) or a function giving its lines for a text width in twips. */
export function readStory(value, kind) {
  if (value === null || value === '') return () => [];
  const spec = typeof value === 'string' ? { text: value } : value;
  checkFields(spec, FIELDS, kind);
  const run = at(kind, () => ({ fontSize: 9, fontSizeCs: 9, color: '595959', ...runPatch(pick(spec, RUN_FIELDS)) }));
  const color = spec.line ? at(kind, () => spec.line === true ? 'BFBFBF' : toHexColor(spec.line)) : null;
  // Set in full: a header written over another keeps nothing of it.
  const none = { style: 'nil', size: 0, color: 'auto', space: 0 }, paragraphBorders = { top: none, bottom: none };
  if (color) paragraphBorders[kind === 'header' ? 'bottom' : 'top'] = { style: 'single', size: 4, color, space: 4 };
  const base = { spaceBefore: 0, spaceAfter: 0, lineRule: 'auto', lineSpacing: 1, firstLine: 0, tabs: [], paragraphBorders };
  const columns = ['left', 'center', 'right'].map(key => spec[key]);
  if (spec.text !== undefined) {
    if (columns.some(c => c !== undefined)) throw new Error(`${kind}: pass text with align, or left/center/right.`);
    const alignment = at(kind, () => normalizeAlign(spec.align ?? 'center'));
    return () => String(spec.text).split('\n').map(line => ({ paragraph: { ...base, alignment }, run, parts: parts(line) }));
  }
  if (columns.every(c => c === undefined)) throw new Error(`${kind} needs text, or left, center and right.`);
  return width => {
    if (columns.reduce((n, c) => n + textWidth(c || ''), 0) * run.fontSize * 10 > width * 1.05) throw new Error(`${kind}: the text does not fit on one line. Shorten it.`);
    const tabs = [{ position: Math.round(width / 2), alignment: 'center', leader: 'none' }, { position: Math.round(width), alignment: 'right', leader: 'none' }];
    return [{ paragraph: { ...base, tabs }, run, parts: columns.flatMap((c, i) => [...(i ? ['\t'] : []), ...parts(c ?? '')]) }];
  };
}

/** Replace a story's content with those lines. */
export function writeStory(model, lines) {
  if (lines.length) writeStoryLines(model, lines);
  else if (model.text) { model.select(0, model.text.length); model.replace(''); }
}

/** The paragraphs of a new story of `body`. */
export function newStory(body, lines = []) {
  const model = new TextDocument([paragraph()], body.pageSettings, body.numbering, body.styles, [], body.assets);
  model.checkpoint = () => {};
  writeStory(model, lines);
  return model;
}
