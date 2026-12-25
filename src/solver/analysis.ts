/** I–V、V_t（固定電流法）、SS、DIBL 與 tunneling 比例 */
import { solveDevice, type Device, type Num, type Progress } from '../physics/device';
import { flat0, wEff, type Params } from '../physics/params';
/** 固定電流門檻：100 nA × W_eff / L_g */
export const ICRIT = 100e-9;
export const crit = (p: Params) => (ICRIT * wEff(p)) / p.lg;
export interface Point { vgs: number; vds: number; I: number; It: number; Ih: number; Isc: number; ok: boolean; status: string }
export const point = (d: Device): Point => ({ vgs: d.p.vgs, vds: d.p.vds, I: d.I, It: d.It, Ih: d.Ih, Isc: d.Isc, ok: d.ok, status: d.status });
export interface VtResult { ok: boolean; vt: number; ss: number; frac: number; status: string; last: Device }
/** 以割線法找 I = I_crit 的 V_GS；SS 取 V_t − 0.1 V 與 V_t − 0.2 V 兩點，frac 為 V_t − 0.1 V 的 tunneling 比例 */
export function* findVt(p: Params, num: Num, from?: Device, guess = flat0(p) - 0.2): Generator<Progress, VtResult> {
  const Lc = Math.log(crit(p)); let d = from, last!: Device; const at = function* (vgs: number) { last = yield* solveDevice({ ...p, vgs }, num, d?.ok ? d : undefined); d = last; return Math.log(last.I) - Lc; }, bad = (): VtResult => ({ ok: false, vt: NaN, ss: NaN, frac: NaN, status: last.status, last });
  let a = guess, fa = yield* at(a); if (!last.ok) return bad(); let b = a - Math.max(-0.25, Math.min(0.25, fa * 0.03)), fb = yield* at(b); if (!last.ok) return bad();
  for (let i = 0; i < 14 && Math.abs(fb) > 2e-4; i++) { const s = Math.max(5, Math.min(39, (fb - fa) / (b - a) || 30)), c = b - Math.max(-0.2, Math.min(0.2, fb / s)); a = b; fa = fb; b = c; fb = yield* at(b); if (!last.ok) return bad(); }
  if (Math.abs(fb) > 2e-3) { last.status = 'V_t 求根未收斂'; return bad(); }
  const y1 = yield* at(b - 0.1); if (!last.ok) return bad(); const frac = last.It / last.I, y2 = yield* at(b - 0.2); if (!last.ok) return bad(); return { ok: true, vt: b, ss: (0.1 * Math.LN10 * 1e3) / (y1 - y2), frac, status: '已收斂', last };
}
