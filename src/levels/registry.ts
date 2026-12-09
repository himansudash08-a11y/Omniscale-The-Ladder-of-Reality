import type { LevelDef } from '../core/types';
import { HUB } from './hub';
export { HUB };
import { A3 } from './a/a3';
import { A4 } from './a/a4';
import { A5 } from './a/a5';
import { A6 } from './a/a6';
import { A11 } from './a/a11';
import { placeholder } from './placeholder';

const A_TITLES = ['1D · Line-world', '2D · Flatland', '3D', '4D · Time', '5D · Kaluza–Klein', '6D+ · Calabi–Yau', '7D · Branching histories', '8D · Landscape of universes', '9D · Phase space', '10D · Space of laws', '11D · M-theory branes'];

const BUILT_A: Record<number, LevelDef> = { 3: A3, 4: A4, 5: A5, 6: A6, 11: A11 };
export const WING_A: LevelDef[] = A_TITLES.map((t, i) => BUILT_A[i + 1] ?? placeholder('a' + (i + 1), 'a', String(i + 1), t, ['MODEL']));
export const WING_B: LevelDef[] = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'].map((r, i) => placeholder('b' + (i + 1), 'b', r, 'Type ' + r, i < 3 ? ['MODEL'] : ['SPECULATIVE']));
export const EXTRA_A: LevelDef[] = [];
export const EXTRA_B: LevelDef[] = [];

export const ALL: LevelDef[] = [HUB, ...WING_A, ...EXTRA_A, ...WING_B, ...EXTRA_B];

export function findLevel(key: string): LevelDef | undefined {
  return ALL.find((l) => l.key === key);
}

export function siblingsOf(def: LevelDef): LevelDef[] {
  if (def.wing === 'a') return [...WING_A, ...EXTRA_A];
  if (def.wing === 'b') return [...WING_B, ...EXTRA_B];
  return [];
}
