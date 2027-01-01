// Named materials: "wood", "canvas", "#cc4433", or both, "wood #6b4a2f".
import { Color } from 'three';
import type { DocumentData, MaterialData } from '../../data/types';
import { newMaterial } from '../../data/defaults';
import { fail } from './args';

interface Look {
  color: string;
  rough?: number;
  metal?: number;
  /** emission strength: the color shines */
  glow?: number;
  alpha?: number;
}

export const MATERIALS: Record<string, Look> = {
  wood: { color: '#a9774a' },
  darkwood: { color: '#5a3b26' },
  bark: { color: '#5d432f', rough: 0.95 },
  pine: { color: '#2f5a38', rough: 0.9 },
  leaves: { color: '#4f8a3a', rough: 0.85 },
  grass: { color: '#66833f', rough: 1 },
  dirt: { color: '#7a5c40', rough: 1 },
  sand: { color: '#d9be8b', rough: 1 },
  snow: { color: '#eef3f8', rough: 0.8 },
  stone: { color: '#85847f', rough: 0.9 },
  concrete: { color: '#a5a49f', rough: 0.9 },
  brick: { color: '#a2553f', rough: 0.9 },
  plaster: { color: '#e9e2d6', rough: 0.95 },
  paper: { color: '#f4efe4', rough: 0.9 },
  tile: { color: '#d6d9da', rough: 0.25 },
  ceramic: { color: '#f1ede6', rough: 0.2 },
  marble: { color: '#e8e6e3', rough: 0.15 },
  plastic: { color: '#d8dade', rough: 0.4 },
  rubber: { color: '#2b2c2f', rough: 0.9 },
  fabric: { color: '#8898a8', rough: 1 },
  canvas: { color: '#cf7a3c', rough: 0.95 },
  leather: { color: '#7c4a2e', rough: 0.5 },
  metal: { color: '#a9adb3', rough: 0.35, metal: 1 },
  blackmetal: { color: '#2c2d30', rough: 0.45, metal: 0.6 },
  gold: { color: '#e0ac45', rough: 0.25, metal: 1 },
  copper: { color: '#c77a52', rough: 0.3, metal: 1 },
  glass: { color: '#cfe4ea', rough: 0.05, alpha: 0.35 },
  water: { color: '#3c7d99', rough: 0.08, alpha: 0.85 },
  screen: { color: '#6fb1ff', rough: 0.2, glow: 1 },
  light: { color: '#ffd79a', glow: 5 },
  flame: { color: '#ff8a1e', glow: 5 },
  ember: { color: '#ff4a12', glow: 3 },
  white: { color: '#f2f2f0', rough: 0.6 },
  black: { color: '#1d1e20', rough: 0.6 },
};

/** Splits "wood #6b4a2f" into its look and color; `null` when the text is neither. */
export function readMaterial(text: unknown, where: string): { name: string; look: Look; color: string } {
  const words = String(text ?? '').trim().toLowerCase().split(/\s+/);
  const base = words.find((w) => w in MATERIALS);
  const tint = words.find((w) => w !== base && (/^#[0-9a-f]{6}$/.test(w) || w in Color.NAMES));
  if (typeof text !== 'string' || !words[0] || words.length !== (base ? 1 : 0) + (tint ? 1 : 0))
    fail(`${where}: ${JSON.stringify(text)} is not a material. Use a color ("#cc4433"), a material, or both ("wood #6b4a2f"). Materials: ${Object.keys(MATERIALS).join(', ')}`);
  const look = MATERIALS[base ?? 'plastic'];
  const color = tint ? (tint.startsWith('#') ? tint : `#${new Color(tint).getHexString()}`) : look.color;
  return { name: base ? (tint ? `${base} ${color}` : base) : color, look, color };
}

/** Recolors a material: "wood" with "#335577" is "wood #335577". */
export const tinted = (material: string, color: string | undefined) => (color ? `${material.split(' ')[0]} ${color}` : material);

/** The material of the document with this look, made when it is not there. */
export function documentMaterial(doc: DocumentData, text: string): MaterialData {
  const { name, look, color } = readMaterial(text, 'material');
  const known = Object.values(doc.materials).find((m) => m.name === name);
  if (known) return known;
  const c = new Color(color);
  const rgba: [number, number, number, number] = [c.r, c.g, c.b, 1];
  const m = newMaterial(name, rgba);
  const inputs = m.tree.nodes[0].inputs as Record<string, unknown>;
  m.roughness = inputs.Roughness = look.rough ?? 0.7;
  m.metallic = inputs.Metallic = look.metal ?? 0;
  if (look.glow) {
    inputs['Emission Color'] = [...rgba];
    inputs['Emission Strength'] = look.glow;
  }
  if (look.alpha !== undefined) {
    inputs.Alpha = look.alpha;
    m.blend_method = 'BLEND';
    m.diffuse_color = [c.r, c.g, c.b, look.alpha];
  }
  doc.materials[m.id] = m;
  return m;
}
