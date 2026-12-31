// Everyday photo work behind the assistant's commands (src/commands.js): files
// by path, canvas size, adjustment layers, shapes, masks and a preview image.
import type { Editor } from '../../editor';
import { ADJUSTMENT_KINDS, defaultParams, type Adjustment, type AdjustmentKind } from '../../imaging/adjust';
import type { RGBA8 } from '../../imaging/types';
import { cropDocument, findLayer, type Layer, type Transform } from '../../model/document';
import { findCommand } from '../../app/registry';
import type { ScriptHost } from '../scripting/host';

type Args = Record<string, unknown>;
type Box = { x?: number; y?: number; width?: number; height?: number };
const fail = (message: string): never => {
  throw new Error(message);
};

// ----- Argument checks -----
function number(v: unknown, what: string, lo = -1e5, hi = 1e5): number | undefined {
  if (v === undefined || v === null) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) fail(`${what} must be a number from ${lo} to ${hi}.`);
  return n;
}
function side(v: unknown, what: string) {
  return number(v, what, 1, 8192);
}
export function hexColor(v: unknown, what: string): string {
  if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) fail(`${what} must be "#rrggbb". For transparency pass opacity (0 to 100).`);
  return v as string;
}
/** Paths are workspace paths, with or without the leading slash. */
function filePath(v: unknown, example: string): string {
  if (typeof v !== 'string' || !v.trim()) fail(`path is required, for example "${example}".`);
  return '/' + (v as string).trim().replace(/^\/+/, '');
}
function openDocument(e: Editor) {
  if (!e.hasDocument) fail('No document is open. Use file.open { path } or file.new first.');
}
function layerOf(e: Editor, id: unknown): Layer {
  openDocument(e);
  return findLayer(e.doc.layers, String(id ?? '')) ?? fail(`No layer has the ID "${String(id ?? '')}". Read IDs from layer.list.`);
}
/** Run something that reports problems only as a status message. */
async function heard(e: Editor, fn: () => Promise<unknown>): Promise<string> {
  let said = '';
  const show = e.message;
  e.message = (text: string) => {
    said = text;
    show.call(e, text);
  };
  try {
    await fn();
  } finally {
    e.message = show;
  }
  return said;
}

// ----- Files -----
const baseName = (path: string) => path.split('/').pop()!;
export async function openPath(e: Editor, args: Args) {
  const path = filePath(args.path, '/Pictures/photo.jpg');
  const [{ cloudRead }, { openFile }] = await Promise.all([import('../files/cloud'), import('../files/open')]);
  const blob = await cloudRead(path).catch((error: Error) => fail(`Cannot read ${path}: ${error.message} Use the full workspace path, such as "/Pictures/photo.jpg".`));
  while (e.busy) await e.idle;
  if (!(await openFile(e, blob, baseName(path), false, { pages: 'first', source: { kind: 'wandesk', path } }))) fail(`${path} could not be opened.`);
}
/** Quality in percent; up to 1 it is a share, so 0.9 is 90 and 1 is 100. */
function percentQuality(v: unknown) {
  const n = number(v, 'quality', 0.01, 100);
  return n !== undefined && n <= 1 ? Math.round(n * 100) : n;
}
const imageTypes: Record<string, string> = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp', avif: 'avif', tif: 'tiff', tiff: 'tiff', bmp: 'bmp', gif: 'gif', tga: 'tga' };
/** Write a flattened image; the extension decides the format. */
export async function exportPath(e: Editor, host: ScriptHost, args: Args) {
  openDocument(e);
  const path = filePath(args.path ?? `/Pictures/${e.doc.name}.png`, '/Pictures/photo.png');
  const extension = /\.([^./]+)$/.exec(path)?.[1].toLowerCase() ?? '';
  const format = imageTypes[extension] ?? fail(`"${path}" needs an image extension: ${Object.keys(imageTypes).map((x) => '.' + x).join(', ')}. For an editable file use file.save.`);
  const { openedFiles } = await import('../../app/app-events');
  if (args.overwrite !== true && openedFiles.get(e.session)?.path === path) fail(`${path} is the photo this document was opened from. Export to another name, or pass overwrite: true if the user asked to replace the original.`);
  const { path: _path, overwrite: _overwrite, ...options } = args;
  const image = (await host.call('documents.export', [null, { ...options, quality: percentQuality(options.quality), format }])) as { data: Uint8Array<ArrayBuffer>; type: string; width: number; height: number };
  const { cloudWrite } = await import('../files/cloud');
  const written = await cloudWrite(path, new Blob([image.data], { type: image.type }));
  return { path: written.path, width: image.width, height: image.height, bytes: image.data.length };
}
/** Save the editable document: a .photo project (keeps everything) or a PSD. */
export async function savePath(e: Editor, args: Args) {
  openDocument(e);
  const { saveTo } = await import('../files/save');
  const path = args.path === undefined ? undefined : filePath(args.path, '/Pictures/photo.photo');
  if (path && /\.[^./]+$/.test(path) && !/\.(photo|psd)$/i.test(path)) fail(`"${path}" is not an editable format. Save as .photo (keeps everything) or .psd, and use file.export for images.`);
  return { path: await saveTo(e, path && !/\.(photo|psd)$/i.test(path) ? `${path}.photo` : path) };
}

// ----- Looking at the result -----
async function composite(e: Editor, args: Args, doc = e.doc): Promise<RGBA8> {
  const { compositeRGBA, layerRGBA } = await import('../pixels');
  if (args.layer !== undefined) return layerRGBA(e, { ...layerOf(e, args.layer), visible: true }, doc);
  return compositeRGBA(e, { ...doc, selection: null });
}
/** The picture itself, scaled down, for the assistant to look at. */
export async function capture(e: Editor, args: Args) {
  openDocument(e);
  const image = await composite(e, args);
  const scale = Math.min(1, (number(args.maxSize, 'maxSize', 64, 2048) ?? 1024) / Math.max(image.width, image.height));
  const full = new OffscreenCanvas(image.width, image.height);
  full.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d')!;
  // Transparent areas show as a checkerboard.
  for (let y = 0; y < canvas.height; y += 16)
    for (let x = 0; x < canvas.width; x += 16) {
      ctx.fillStyle = (x + y) % 32 ? '#cccccc' : '#ffffff';
      ctx.fillRect(x, y, 16, 16);
    }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(full, 0, 0, canvas.width, canvas.height);
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.88), width: image.width, height: image.height };
}
/** Average color, brightness and clipping, to judge exposure and color casts. */
export async function stats(e: Editor, args: Args) {
  openDocument(e);
  const { data } = await composite(e, args);
  const sum = [0, 0, 0];
  let count = 0,
    dark = 0,
    white = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    count++;
    for (let k = 0; k < 3; k++) sum[k] += data[i + k];
    const low = Math.min(data[i], data[i + 1], data[i + 2]),
      high = Math.max(data[i], data[i + 1], data[i + 2]);
    if (high <= 8) dark++;
    if (low >= 250) white++;
  }
  const [red, green, blue] = sum.map((v) => Math.round(v / Math.max(1, count)));
  const percent = (n: number) => Math.round((n / Math.max(1, count)) * 1000) / 10;
  return {
    average: { red, green, blue },
    brightness: Math.round(0.2126 * red + 0.7152 * green + 0.0722 * blue),
    blackPercent: percent(dark),
    whitePercent: percent(white),
  };
}

// ----- Canvas size -----
const canvasSize = (e: Editor) => ({ width: e.doc.width, height: e.doc.height });
function cropTo(e: Editor, r: { x: number; y: number; width: number; height: number }) {
  e.command('Crop', (d) => {
    cropDocument(d, r);
    d.selection = null;
    d.selectionMask = null;
  });
}
async function resample(e: Editor, width: number, height: number) {
  if (width === e.doc.width && height === e.doc.height) return;
  const { resampleDocument, resolveMethod } = await import('../transform/image-size');
  resampleDocument(e, width, height, resolveMethod('automatic', e.doc.width, e.doc.height, width, height));
}
export function crop(e: Editor, args: Args) {
  openDocument(e);
  const width = side(args.width, 'width') ?? fail('width and height are required.'),
    height = side(args.height, 'height') ?? fail('width and height are required.');
  const x = number(args.x, 'x') ?? 0,
    y = number(args.y, 'y') ?? 0;
  if (x < 0 || y < 0 || x + width > e.doc.width || y + height > e.doc.height) fail(`The crop reaches outside the ${e.doc.width} × ${e.doc.height} canvas. For an exact output size use canvas.fit.`);
  cropTo(e, { x, y, width, height });
  e.fit();
  return canvasSize(e);
}
export async function resize(e: Editor, args: Args) {
  openDocument(e);
  const w = side(args.width, 'width'),
    h = side(args.height, 'height');
  if (!w && !h) fail('Pass width, height or both (one keeps the proportions).');
  await resample(e, Math.round(w ?? (e.doc.width * h!) / e.doc.height), Math.round(h ?? (e.doc.height * w!) / e.doc.width));
  e.fit();
  return canvasSize(e);
}
/** Crop to the shape of an exact size, then scale to it. */
export async function fit(e: Editor, args: Args) {
  openDocument(e);
  const width = Math.round(side(args.width, 'width') ?? fail('width and height are required.')),
    height = Math.round(side(args.height, 'height') ?? fail('width and height are required.'));
  const { width: W, height: H } = e.doc;
  const scale = Math.min(W / width, H / height);
  const w = Math.max(1, Math.min(W, Math.round(width * scale))),
    h = Math.max(1, Math.min(H, Math.round(height * scale)));
  const cropped = {
    x: Math.round((W - w) * (number(args.focusX, 'focusX', 0, 1) ?? 0.5)),
    y: Math.round((H - h) * (number(args.focusY, 'focusY', 0, 1) ?? 0.5)),
    width: w,
    height: h,
  };
  cropTo(e, cropped);
  await resample(e, width, height);
  e.fit();
  return { ...canvasSize(e), cropped };
}

// ----- Adjustment layers -----
/** Whether a list has the form of the default one: [r, g, b], [[x, y], ...] or [{ stop }, ...]. */
function likeList(value: unknown, def: unknown[]): boolean {
  if (!Array.isArray(value)) return false;
  const [first] = def;
  if (Array.isArray(first)) return value.length > 1 && value.every((v) => likeList(v, first));
  return typeof first === 'object' ? value.every(plain) : value.length === def.length && value.every((v) => typeof v === typeof first);
}
const plain = (v: unknown): v is Args => !!v && typeof v === 'object' && !Array.isArray(v);
/** Refuse settings the adjustment does not have, naming those it has. */
function checkParams(kind: string, given: unknown, known: unknown, at = 'params') {
  if (!plain(given)) return fail(`${at} must be an object. ${kind} takes ${JSON.stringify(known)}.`);
  for (const [key, value] of Object.entries(given)) {
    const def = plain(known) ? known[key] : undefined;
    if (def === undefined) fail(`${kind} has no setting "${key}" in ${at}. It takes ${JSON.stringify(known)}.`);
    if (plain(def)) checkParams(kind, value, def, `${at}.${key}`);
    else if (def !== null && (Array.isArray(def) ? !likeList(value, def) : typeof def !== typeof value)) fail(`${at}.${key} of ${kind} must be like ${JSON.stringify(def)}.`);
  }
}
const merge = (base: Args, over: Args): Args => Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(over)])].map((k) => [k, plain(base[k]) && plain(over[k]) ? merge(base[k], over[k]) : (over[k] ?? base[k])]));

async function insertAdjustment(e: Editor, adjustment: Adjustment, args: Args) {
  if (args.above !== undefined) e.selectLayers([layerOf(e, args.above).id]);
  const { addAdjustmentLayer } = await import('../adjust/layers');
  const id = addAdjustmentLayer(e, adjustment.kind, adjustment);
  const opacity = number(args.opacity, 'opacity', 0, 100);
  if (args.name !== undefined || opacity !== undefined)
    e.command('Layer Properties', (d) => {
      const l = findLayer(d.layers, id!)!;
      if (args.name !== undefined) l.name = String(args.name);
      if (opacity !== undefined) l.opacity = opacity / 100;
    });
  return id!;
}
export async function addAdjustment(e: Editor, args: Args) {
  openDocument(e);
  const kinds = ADJUSTMENT_KINDS.filter((k) => k !== 'relight' && k !== 'color-lookup');
  const kind = kinds.find((k) => k === args.kind) ?? fail(`kind must be one of ${kinds.join(', ')}.`);
  const params = args.params ?? {};
  checkParams(kind, params, defaultParams(kind));
  const { specAdjustment } = await import('../adjust/spec');
  return insertAdjustment(e, specAdjustment({ kind, params: params as Args })!, args);
}
export async function setAdjustment(e: Editor, args: Args) {
  const l = layerOf(e, args.id);
  const { adjustmentSpec, specAdjustment } = await import('../adjust/spec');
  const now = specAdjustment(l.adjustment) ?? fail(`"${l.name}" is not an adjustment layer.`);
  checkParams(now.kind, args.params, defaultParams(now.kind as AdjustmentKind));
  const next = specAdjustment({ kind: now.kind, params: merge(now.params as unknown as Args, args.params as Args) })!;
  e.command('Edit Adjustment', (d) => (findLayer(d.layers, l.id)!.adjustment = adjustmentSpec(next)));
  return l.id;
}
/** A Levels layer computed from the picture below it. */
export async function autoAdjust(e: Editor, args: Args) {
  openDocument(e);
  const modes = ['color', 'tone', 'contrast'] as const;
  const mode = modes.find((m) => m === (args.mode ?? 'color')) ?? fail(`mode must be one of ${modes.join(', ')}.`);
  if (args.above !== undefined) e.selectLayers([layerOf(e, args.above).id]);
  // What the new layer will act on: everything up to the selected layer.
  const top = e.doc.layers.findIndex((l) => !!findLayer([l], e.selected));
  const below = { ...e.doc, layers: e.doc.layers.slice(0, top < 0 ? undefined : top + 1) };
  const { autoLevels } = await import('../../imaging/adjust');
  return insertAdjustment(e, { kind: 'levels', params: autoLevels(await composite(e, {}, below), mode) }, { name: `Auto ${mode}`, ...args });
}

// ----- Shapes, pictures and placement -----
export async function addShape(e: Editor, kind: 'rect' | 'ellipse', args: Args) {
  openDocument(e);
  const box = {
    x: number(args.x, 'x') ?? 0,
    y: number(args.y, 'y') ?? 0,
    width: number(args.width, 'width', 1) ?? e.doc.width,
    height: number(args.height, 'height', 1) ?? 16,
  };
  const radius = number(args.radius, 'radius', 0) ?? 0;
  const fill = hexColor(args.fill ?? '#38bdf8', 'fill');
  const opacity = (number(args.opacity, 'opacity', 0, 100) ?? 100) / 100;
  const [{ shapeLayer }, { closedPath, liveKnots }, { buildPaint, defaultStroke }, { insertAboveSelection }] = await Promise.all([import('../vector/state'), import('../vector/geometry'), import('../vector/paint'), import('../layers/insert')]);
  const live = kind === 'rect' ? { kind, ...box, radii: [radius, radius, radius, radius] as [number, number, number, number] } : { kind, ...box };
  const paint = buildPaint(e, { type: 'color', color: fill }, defaultStroke(), box, false);
  const l = shapeLayer(e.doc, String(args.name ?? (kind === 'rect' ? 'Rectangle' : 'Ellipse')), { paths: [closedPath(liveKnots(live))] }, paint.fill, paint.stroke, live, paint.color);
  l.opacity = opacity;
  insertAboveSelection(e, l, 'Add Shape');
  return l.id;
}
/** New position and size of a layer; one given side keeps the proportions. */
function placed(now: Transform, box: Box) {
  const width = box.width ?? (box.height !== undefined ? (now.width * box.height) / now.height : now.width);
  const height = box.height ?? (box.width !== undefined ? (now.height * box.width) / now.width : now.height);
  return { x: box.x ?? now.x, y: box.y ?? now.y, width, height };
}
const boxOf = (args: Args): Box => ({ x: number(args.x, 'x'), y: number(args.y, 'y'), width: number(args.width, 'width', 1), height: number(args.height, 'height', 1) });
export async function placeLayer(e: Editor, args: Args) {
  const l = layerOf(e, args.id);
  if (l.kind === 'group' || l.kind === 'adjustment') fail(`"${l.name}" has no size of its own. Place its layers instead.`);
  const box = boxOf(args);
  const { reshape, shapeBounds } = await import('../vector/edit');
  e.command('Place Layer', (d) => {
    const t = findLayer(d.layers, l.id)!;
    if (t.kind === 'vector') reshape(t, placed({ ...shapeBounds(t)!, rotation: 0 }, box));
    else t.transform = { ...t.transform, ...placed(t.transform, box) };
  });
  return l.id;
}
export async function setFill(e: Editor, args: Args) {
  const l = layerOf(e, args.id);
  const color = hexColor(args.fill, 'fill');
  if (l.kind !== 'vector' && l.kind !== 'solid') fail(`"${l.name}" has no fill color. Use format.text for text.`);
  const { applyFill } = await import('../vector/paint');
  e.command('Fill Color', (d) => {
    const t = findLayer(d.layers, l.id)!;
    if (t.vector) applyFill(e, t.vector, { type: 'color', color }, null);
    t.color = color;
  });
  return l.id;
}
export async function placeImage(e: Editor, args: Args) {
  openDocument(e);
  const path = filePath(args.path, '/Pictures/logo.png');
  const [{ cloudRead }, m] = await Promise.all([import('../files/cloud'), import('../embedded/contents')]);
  const blob = await cloudRead(path).catch((error: Error) => fail(`Cannot read ${path}: ${error.message}`));
  const c = await m.contentsFromFile(e, e.doc, e.assets, blob, baseName(path));
  const start = m.fittedTransform(e.doc, c.width, c.height);
  const box = boxOf(args);
  const at = { ...start, ...placed(start, box) };
  // A given size stays centered where no position is given.
  if (box.x === undefined) at.x = (e.doc.width - at.width) / 2;
  if (box.y === undefined) at.y = (e.doc.height - at.height) / 2;
  const l = m.instanceLayer(c, String(args.name ?? c.name), at);
  l.opacity = (number(args.opacity, 'opacity', 0, 100) ?? 100) / 100;
  m.insertInstance(e, l, c, 'Place Image');
  return l.id;
}

// ----- Selections and masks -----
export async function selectShape(e: Editor, host: ScriptHost, args: Args) {
  openDocument(e);
  if (args.type !== 'polygon') return host.call('selection.set', [null, { ...args, type: args.type ?? 'rect' }, args.op]);
  const points = args.points as [number, number][];
  if (!Array.isArray(points) || points.length < 3 || points.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))) fail('points must be at least three [x, y] pairs in canvas pixels.');
  const { rasterizePolygon } = await import('../selection');
  await host.call('selection.setMask', [null, rasterizePolygon(points, e.doc.width, e.doc.height), args.op]);
  return host.call('selection.get', []);
}
export async function selectAuto(e: Editor, host: ScriptHost, what: 'subject' | 'sky') {
  openDocument(e);
  await host.call('selection.clear', []);
  const said = await heard(e, () => host.call('commands.run', [`select.${what}`]));
  return (await host.call('selection.get', [])) ?? fail(`${said || 'Nothing was found.'} Outline it with select.shape { type: "polygon", points } instead.`);
}
const maskCommands: Record<string, string> = {
  selection: 'layer.mask-reveal-selection',
  'hide-selection': 'layer.mask-hide-selection',
  subject: 'layer.remove-background',
  invert: 'layer.mask-invert',
  'refine-edge': 'layer.mask-enhance-edge',
  apply: 'layer.mask-apply',
  remove: 'layer.mask-delete',
};
export async function mask(e: Editor, host: ScriptHost, args: Args) {
  const l = layerOf(e, args.id);
  const command = maskCommands[String(args.action)] ?? fail(`action must be one of ${Object.keys(maskCommands).join(', ')}.`);
  if (/selection$/.test(command) && !e.doc.selection) fail('Nothing is selected. Use select.shape or select.subject first.');
  e.selectLayers([l.id]);
  const before = e.doc;
  const said = await heard(e, () => host.call('commands.run', [command]));
  if (e.doc === before) fail(said || 'The mask did not change.');
  return l.id;
}

// ----- Filters and native commands -----
export async function filter(e: Editor, args: Args) {
  const l = layerOf(e, args.id);
  const { filterOp } = await import('../filters/catalog');
  const op = filterOp(String(args.filter)) ?? fail(`Unknown filter "${String(args.filter)}". Common ones: gaussian-blur, unsharp-mask, reduce-noise, motion-blur, mosaic, add-noise. command.search { query: "filter" } lists all.`);
  const params = (args.params ?? {}) as Args;
  const known = op.params.map((p) => p.key);
  for (const key of Object.keys(params)) if (!known.includes(key)) fail(`${op.id} has no setting "${key}". It takes ${known.join(', ') || 'none'}.`);
  e.selectLayers([l.id]);
  const before = e.doc;
  const { runFilter } = await import('../filters/run');
  const said = await heard(e, () => runFilter(e, op.id, { params }));
  if (e.doc === before) fail(said || 'The filter changed nothing.');
  return l.id;
}
// Commands that wait for a file picker or a download have no use here.
const usable = /^file\.(close|revert|fit-image|crop-straighten|conditional-mode|delete-empty-layers|flatten-all-effects|flatten-all-masks)$/;
/** Run a menu command. One that opens a dialog is closed and reported instead of waiting for the user. */
export async function runNative(e: Editor, host: ScriptHost, args: Args) {
  const id = String(args.id ?? '').trim();
  const command = findCommand(id) ?? fail(`Unknown command "${id}". Find IDs with command.search.`);
  if (id.startsWith('file.') && !usable.test(id)) fail(`${id} waits for the user. Use file.open, insert.image, file.save or file.export with a path.`);
  const open = new Set(document.querySelectorAll('dialog[open]'));
  const dialog = () => [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].find((d) => !open.has(d));
  const settings = (d: HTMLDialogElement) => [...new Set([...d.querySelectorAll<HTMLInputElement>('[name]')].map((x) => x.name))].join(', ');
  const stop = (d: HTMLDialogElement): never => {
    const names = settings(d);
    d.close();
    return fail(`${id} ("${command.label}") opens a dialog. Pass its settings as params${names ? `: ${names}` : ''}, or use a command from app.commands("all").`);
  };
  let timer = 0;
  const job = heard(e, () => host.call('commands.run', [id, plain(args.params) ? { params: args.params } : args.params]));
  job.catch(() => {});
  const asked = new Promise<never>((_, reject) => {
    timer = window.setInterval(() => {
      const d = dialog();
      if (!d) return;
      try {
        stop(d);
      } catch (error) {
        reject(error);
      }
    }, 100);
  });
  try {
    const message = await Promise.race([job, asked]);
    const d = dialog();
    if (d) stop(d);
    return message;
  } finally {
    clearInterval(timer);
  }
}
