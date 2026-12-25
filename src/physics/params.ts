import { CHI, EG, NC, NV } from './constants';
export type Kind = 'dg' | 'fin' | 'gaa';
export type Carrier = 'n' | 'p';
export interface Params {
  version: 1; name: string; kind: Kind;
  /** n：電子；p：電洞。p 以電洞能量（−E）求解，vgs、vds 存 V_SG、V_SD */ carrier: Carrier;
  /** DG：body 厚度；GAA：sheet 厚度（nm） */ t: number; /** GAA sheet width */ w: number; finW: number; finH: number; r: number; eot: number; lg: number;
  /** cm⁻³ */ nsd: number; phiM: number; vgs: number; vds: number;
  wall: 'hard' | 'finite'; phiB: number; mox: number;
}
export const LIMITS: Record<'t' | 'w' | 'finW' | 'finH' | 'r' | 'eot' | 'lg' | 'nsd' | 'phiM' | 'vgs' | 'vds' | 'phiB' | 'mox', [number, number]> = { t: [2, 15], w: [5, 40], finW: [2.5, 15], finH: [5, 60], r: [0, 5], eot: [0.5, 3], lg: [5, 40], nsd: [1e19, 3e20], phiM: [4, 5], vgs: [-1.5, 1.5], vds: [0, 0.8], phiB: [1, 5], mox: [0.1, 1] };
export const DEFAULTS: Params = { version: 1, name: 'Nanosheet GAA 5×20 nm', kind: 'gaa', carrier: 'n', t: 5, w: 20, finW: 6, finH: 25, r: 1.5, eot: 1, lg: 12, nsd: 1e20, phiM: 4.5, vgs: 0.6, vds: 0.6, wall: 'hard', phiB: 3.1, mox: 0.42 };
/** 切換載子時採用的 work function 與 barrier；work function 使 flat-band 條件與 n-type 預設相同 */
export const HOLE = { carrier: 'p' as const, phiM: 4.72, phiB: 4.6 }, ELEC = { carrier: 'n' as const, phiM: 4.5, phiB: 3.1 };
export const PRESETS: { id: string; name: string; note?: string; make: () => Params }[] = [
  { id: 'gaa', name: 'Nanosheet GAA', make: () => ({ ...DEFAULTS }) },
  { id: 'fin', name: 'FinFET', make: () => ({ ...DEFAULTS, name: 'FinFET 6×25 nm', kind: 'fin', r: 1 }) },
  { id: 'dg', name: 'Double-gate', make: () => ({ ...DEFAULTS, name: 'Double-gate 5 nm', kind: 'dg' }) },
  { id: 'wire', name: 'Nanowire GAA 6×6 nm', make: () => ({ ...DEFAULTS, name: 'Nanowire GAA 6×6 nm', w: 6, t: 6, r: 3 }) },
  { id: 'pmos', name: 'p-type nanosheet（電洞）', note: '只看趨勢：重電洞 0.49 m0、輕電洞 0.16 m0（Sze 第 3 版附錄 G）的等向 parabolic 近似，沒有價帶混合（band mixing）。偏壓以 V_SG、V_SD 正值表示。', make: () => ({ ...DEFAULTS, name: 'p-type nanosheet 5×20 nm', ...HOLE }) },
  { id: 'thick', name: '厚 body（兩個表面 channel）', make: () => ({ ...DEFAULTS, name: 'Double-gate 12 nm', kind: 'dg', t: 12, vgs: 0.8 }) },
  { id: 'thin', name: '薄 body（volume inversion）', make: () => ({ ...DEFAULTS, name: 'Double-gate 3 nm', kind: 'dg', t: 3, vgs: 0.8 }) },
  { id: 'n7', name: 'TSMC N7 級 FinFET', note: 'Fin 寬 6 nm、高 52 nm：WikiChip N7 條目（第三方網站，經搜尋摘要取得，非 TSMC 官方數字）。L_g、EOT、摻雜、work function 與圓角都是教學假設。', make: () => ({ ...DEFAULTS, name: 'TSMC N7 級 FinFET（近似）', kind: 'fin', finW: 6, finH: 52, r: 1.5, lg: 18 }) },
  { id: 'n16', name: 'TSMC 16 nm 級 FinFET', note: 'Fin 寬 6 nm、高 42 nm：WikiChip 對 TSMC 16 nm 與 7 nm 的比較文章（第三方網站，經搜尋摘要取得，非 TSMC 官方數字）。其餘參數都是教學假設。', make: () => ({ ...DEFAULTS, name: 'TSMC 16 nm 級 FinFET（近似）', kind: 'fin', finW: 6, finH: 42, r: 1.5, lg: 30 }) },
  { id: 'n2', name: 'N2 世代 nanosheet（假設）', note: '查不到 TSMC 公開的 N2 sheet 厚度、寬度或 L_g；這裡全部是教學假設，只用來示範寬 nanosheet。', make: () => ({ ...DEFAULTS, name: 'N2 世代 nanosheet（全部為假設）', w: 30, t: 5, lg: 14 }) },
];
export const NAMES: Record<Kind, string> = { dg: 'Double-gate', fin: 'FinFET', gaa: 'Nanosheet GAA' };
export class InputError extends Error {}
export function check(p: Params) {
  if (!['dg', 'fin', 'gaa'].includes(p.kind) || !['hard', 'finite'].includes(p.wall) || !['n', 'p', undefined].includes(p.carrier)) throw new InputError('結構或邊界條件不正確');
  for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) { const v = p[k], [a, b] = LIMITS[k]; if (typeof v !== 'number' || !isFinite(v)) throw new InputError(`${k} 不是數字`); if (v < a || v > b) throw new InputError(`${k} = ${v} 超出範圍 ${a}–${b}`); }
}
export function parse(o: unknown): Params { const q = o as Partial<Params>; if (!q || typeof q !== 'object' || !('kind' in q)) throw new InputError('JSON 格式不符'); const r = { ...DEFAULTS } as Record<string, unknown>; for (const k of Object.keys(DEFAULTS)) if (k in q) r[k] = (q as Record<string, unknown>)[k]; const p = r as unknown as Params; p.name = String(p.name).slice(0, 60); check(p); return p; }
export const isP = (p: Params) => p.carrier === 'p';
/** V_G = 0 時 gate 處的 band edge（電子為 Ec，電洞為 −Ev），以 source Fermi level 為 0 */
export const flat0 = (p: Params) => (isP(p) ? CHI + EG - p.phiM : p.phiM - CHI);
export const nBand = (p: Params) => (isP(p) ? NV : NC);
/** VALLEYS 中屬於此載子的索引 */
export const bandsOf = (p: Params) => (isP(p) ? [3, 4] : [0, 1, 2]);
export const dims = (p: Params) => (p.kind === 'dg' ? { W: 0, H: p.t } : p.kind === 'fin' ? { W: p.finW, H: p.finH } : { W: p.w, H: p.t });
/** corner radius 不可超過短邊的一半 */
export const radius = (p: Params) => { const { W, H } = dims(p); return p.kind === 'dg' ? 0 : Math.min(p.r, W / 2, p.kind === 'fin' ? H : H / 2); };
/** gate 覆蓋的周長（nm）；double-gate 為每單位寬度的兩個表面 */
export function wEff(p: Params) { const { W, H } = dims(p), c = (2 - Math.PI / 2) * radius(p); return p.kind === 'dg' ? 2 : p.kind === 'fin' ? 2 * H + W - 2 * c : 2 * (W + H) - 4 * c; }
