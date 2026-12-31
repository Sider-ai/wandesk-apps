// Units, names and checks shared by the commands. Nothing here loads the engine.
const NAMED_COLORS = {
  auto: 'auto', black: '000000', white: 'FFFFFF', red: 'DC2626', blue: '2563EB', green: '16A34A', orange: 'EA580C',
  yellow: 'CA8A04', purple: '9333EA', pink: 'DB2777', gray: '6B7280', grey: '6B7280', navy: '1E3A8A', teal: '0D9488',
};

export function toHexColor(value) {
  const raw = String(value ?? '').trim(), named = NAMED_COLORS[raw.toLowerCase()];
  if (named) return named;
  const hex = raw.replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(hex)) return [...hex].map(c => c + c).join('').toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(hex)) return hex.toUpperCase();
  throw new Error(`Invalid color "${value}". Use "#RRGGBB", "auto" or a name: ${Object.keys(NAMED_COLORS).join(', ')}.`);
}

export const cmToTwips = cm => Math.round(numberOf(cm) * 1440 / 2.54);
export const ptToTwips = pt => Math.round(numberOf(pt) * 20);
export const twipsToCm = twips => Math.round(twips / 1440 * 254) / 100;

function numberOf(value) {
  const n = Number(value);
  if (value === null || value === '' || !Number.isFinite(n)) throw new Error(`"${value}" is not a number.`);
  return n;
}

const ALIGNMENTS = { left: 'left', center: 'center', centre: 'center', right: 'right', justify: 'both', justified: 'both', both: 'both', distribute: 'distribute', thaiDistribute: 'thaiDistribute' };
export function normalizeAlign(align) {
  const value = ALIGNMENTS[String(align).trim()];
  if (!value) throw new Error(`Invalid alignment "${align}". Use left, center, right, justify or distribute.`);
  return value;
}

/** Refuse misspelt fields: ignored ones would look as if they had worked. */
export function checkFields(value, allowed, where) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${where} must be an object.`);
  const unknown = Object.keys(value).filter(key => value[key] !== undefined && !allowed.includes(key));
  if (unknown.length) throw new Error(`${where} has no field ${unknown.map(k => `"${k}"`).join(', ')}. Fields: ${allowed.join(', ')}.`);
}

/** Run `action`, naming where in the call its error is. */
export function at(where, action) {
  try { return action(); }
  catch (error) { throw new Error(error.message.startsWith(where) ? error.message : `${where}: ${error.message}`); }
}

export const RUN_ARGS = Object.freeze({
  font: 'string? (sets Latin and East Asian text)', size: 'number? (pt)', bold: 'boolean?', italic: 'boolean?', underline: 'boolean?', strike: 'boolean?',
  color: 'string? ("#RRGGBB", "auto" or a name)', highlight: 'string? ("yellow", "green", "cyan"... or "none")', verticalAlign: '"baseline"|"superscript"|"subscript"?',
});
export const RUN_FIELDS = Object.freeze(Object.keys(RUN_ARGS));
const SWITCHES = ['bold', 'italic', 'underline', 'strike'];

/** The engine's text properties for the RUN_FIELDS of `args`. */
export function runPatch(args) {
  const patch = {};
  for (const key of SWITCHES) if (args[key] !== undefined && typeof args[key] !== 'boolean') throw new Error(`${key} must be true or false.`);
  if (args.font !== undefined) Object.assign(patch, fontPatch(args.font));
  if (args.size !== undefined) {
    const size = Math.round(numberOf(args.size) * 2) / 2;
    if (size < 1 || size > 1638) throw new Error(`size ${args.size} is not a font size in pt.`);
    patch.fontSize = patch.fontSizeCs = size;
  }
  if (args.bold !== undefined) patch.bold = patch.boldCs = args.bold;
  if (args.italic !== undefined) patch.italic = patch.italicCs = args.italic;
  if (args.underline !== undefined) patch.underline = args.underline;
  if (args.strike !== undefined) patch.strikethrough = args.strike ? 'single' : 'none';
  if (args.color !== undefined) patch.color = toHexColor(args.color);
  if (args.highlight !== undefined) patch.highlight = String(args.highlight);
  if (args.verticalAlign !== undefined) patch.verticalAlign = args.verticalAlign;
  return patch;
}

// Chinese body faces whose Latin letters are poor are paired with a Latin face, as printed documents pair them.
const LATIN_PAIR = [[/^(?:simsun|nsimsun|songti sc|stsong|宋体|新宋体|仿宋|fangsong|kaiti|楷体)$/i, 'Times New Roman'], [/^(?:simhei|黑体)$/i, 'Arial']];
export function fontPatch(name) {
  const font = String(name ?? '').trim();
  if (!font || font.length > 253) throw new Error('font must be a font name.');
  const latin = LATIN_PAIR.find(([pattern]) => pattern.test(font))?.[1] || font;
  return { fontAscii: latin, fontHAnsi: latin, fontEastAsia: font };
}

export const PARAGRAPH_ARGS = Object.freeze({
  align: '"left"|"center"|"right"|"justify"|"distribute"?', lineSpacing: 'number? (multiple of the line height; pt with lineRule exact/atLeast)', lineRule: '"auto"|"exact"|"atLeast"?',
  spaceBeforePt: 'number?', spaceAfterPt: 'number?', indentLeftCm: 'number?', indentRightCm: 'number?', firstLineIndentCm: 'number? (negative = hanging)',
  shading: 'string? (color behind the paragraph)', keepNext: 'boolean?', keepLines: 'boolean?', pageBreakBefore: 'boolean?',
});
export const PARAGRAPH_FIELDS = Object.freeze(Object.keys(PARAGRAPH_ARGS));

/** The engine's paragraph properties for the PARAGRAPH_FIELDS of `args`. */
export function paragraphPatch(args) {
  const patch = {};
  if (args.align !== undefined) patch.alignment = normalizeAlign(args.align);
  if (args.lineSpacing !== undefined) { patch.lineRule = args.lineRule || 'auto'; patch.lineSpacing = numberOf(args.lineSpacing); }
  if (patch.lineRule === 'auto' && (patch.lineSpacing < 0.5 || patch.lineSpacing > 5)) throw new Error(`lineSpacing ${args.lineSpacing} is a multiple of the line height, 0.5 to 5. For pt pass lineRule "exact".`);
  if (args.spaceBeforePt !== undefined) patch.spaceBefore = numberOf(args.spaceBeforePt);
  if (args.spaceAfterPt !== undefined) patch.spaceAfter = numberOf(args.spaceAfterPt);
  if (args.indentLeftCm !== undefined) patch.indentLeft = cmToTwips(args.indentLeftCm);
  if (args.indentRightCm !== undefined) patch.indentRight = cmToTwips(args.indentRightCm);
  if (args.firstLineIndentCm !== undefined) patch.firstLine = cmToTwips(args.firstLineIndentCm);
  if (args.shading !== undefined) patch.paragraphShading = toHexColor(args.shading);
  for (const key of ['keepNext', 'keepLines', 'pageBreakBefore']) if (args[key] !== undefined) {
    if (typeof args[key] !== 'boolean') throw new Error(`${key} must be true or false.`);
    patch[key] = args[key];
  }
  return patch;
}

export const pick = (args, keys) => Object.fromEntries(keys.filter(key => args[key] !== undefined).map(key => [key, args[key]]));

const PAPER = { A4: [11906, 16838], A5: [8391, 11906], A3: [16838, 23811], Letter: [12240, 15840], Legal: [12240, 20160] };
/** Page width and height in twips, turned for the orientation. */
export function paperSize(name, orientation = 'portrait') {
  const key = Object.keys(PAPER).find(k => k.toLowerCase() === String(name).trim().toLowerCase());
  if (!key) throw new Error(`Paper size must be one of ${Object.keys(PAPER).join(', ')}.`);
  if (!['portrait', 'landscape'].includes(orientation)) throw new Error('orientation must be "portrait" or "landscape".');
  const [short, long] = PAPER[key];
  return { orientation, width: orientation === 'landscape' ? long : short, height: orientation === 'landscape' ? short : long };
}
export const paperName = ({ width, height }) => Object.keys(PAPER).find(k => Math.abs(PAPER[k][0] - Math.min(width, height)) < 20 && Math.abs(PAPER[k][1] - Math.max(width, height)) < 20) || null;
