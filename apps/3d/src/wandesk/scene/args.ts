// Checking what a command was given: a mistake is an error that names the field and says what fits.
import { ToolError } from '../tools';

export type Obj = Record<string, unknown>;

export function fail(message: string): never {
  throw new ToolError(message);
}

const show = (v: unknown) => JSON.stringify(v) ?? String(v);

export function only(value: unknown, allowed: readonly string[], where: string): Obj {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${where} must be an object with: ${allowed.join(', ')}`);
  for (const k of Object.keys(value)) if (!allowed.includes(k)) fail(`${where}: unknown option "${k}". Known: ${allowed.join(', ')}`);
  return value as Obj;
}

export function num(v: unknown, where: string, lo = -1e6, hi = 1e6): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) fail(`${where} must be a number${lo > -1e6 ? ` from ${lo}` : ''}${hi < 1e6 ? ` to ${hi}` : ''}, got ${show(v)}`);
  return v;
}

export function vec(v: unknown, n: number, where: string): number[] {
  if (!Array.isArray(v) || v.length !== n || v.some((x) => typeof x !== 'number' || !Number.isFinite(x))) fail(`${where} must be ${n} numbers in an array, got ${show(v)}`);
  return v as number[];
}

export function list(v: unknown, where: string): unknown[] {
  if (!Array.isArray(v)) fail(`${where} must be an array, got ${show(v)}`);
  return v;
}

export function oneOf<T extends string>(v: unknown, names: readonly T[], where: string): T {
  if (!names.includes(v as T)) fail(`${where}: ${show(v)} is not known. Use one of: ${names.join(', ')}`);
  return v as T;
}

/** Names are compared without regard to case, so "campfire" finds "Campfire". */
export const same = (a: string, b: unknown): boolean => a.trim().toLowerCase() === String(b).trim().toLowerCase();
