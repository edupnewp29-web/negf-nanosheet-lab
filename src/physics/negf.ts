/**
 * 單一 mode 的 1D NEGF（ballistic、兩端半無限均勻 lead、等間距網格）。
 * H 為三對角：H_ii = E_i + 2t、H_i,i±1 = −t，t = ħ²/(2 m a²)。
 * G = [E − H − Σ_S − Σ_D]^(-1) 只求第一行與最後一行（recursive Green's function），O(N)／能量點。
 */
import { HB2 } from './constants';
export const hop = (m: number, a: number) => HB2 / (m * a * a);
/** 離散 lattice 的 contact self-energy Σ = −t·λ，λ + 1/λ = 2 − (E − E0)/t，取向外傳播（Im λ > 0）或衰減（|λ| < 1）的根 */
export function sigma(E: number, E0: number, t: number): [number, number] { const c = 1 - (E - E0) / (2 * t); if (Math.abs(c) < 1) return [-t * c, -t * Math.sqrt(1 - c * c)]; const r = Math.sqrt(c * c - 1); return [-t * (c > 0 ? c - r : c + r), 0]; }
export interface Work { n: number; rr: Float64Array; ri: Float64Array; lr: Float64Array; li: Float64Array; aS: Float64Array; aD: Float64Array; cS: Float64Array | null }
export const work = (n: number, bond = false): Work => ({ n, rr: new Float64Array(n), ri: new Float64Array(n), lr: new Float64Array(n), li: new Float64Array(n), aS: new Float64Array(n), aD: new Float64Array(n), cS: bond ? new Float64Array(n) : null });
/** 回傳 T(E)；w.aS、w.aD 為 spectral function（A = |G|²Γ），w.cS 為 source 注入時各 bond 的局部 transmission */
export function solveE(E: number, U: Float64Array, t: number, w: Work): number {
  const n = w.n, { rr, ri, lr, li, aS, aD } = w, [sr, si] = sigma(E, U[0], t), [dr, di] = sigma(E, U[n - 1], t), gS = -2 * si, gD = -2 * di, t2 = t * t;
  for (let i = n - 1; i >= 0; i--) { let x = E - U[i] - 2 * t, y = 0; if (i === n - 1) { x -= dr; y -= di; } else { x -= t2 * rr[i + 1]; y -= t2 * ri[i + 1]; } if (i === 0) { x -= sr; y -= si; } const q = 1 / (x * x + y * y); rr[i] = x * q; ri[i] = -y * q; }
  for (let i = 0; i < n; i++) { let x = E - U[i] - 2 * t, y = 0; if (i === 0) { x -= sr; y -= si; } else { x -= t2 * lr[i - 1]; y -= t2 * li[i - 1]; } if (i === n - 1) { x -= dr; y -= di; } const q = 1 / (x * x + y * y); lr[i] = x * q; li[i] = -y * q; }
  let x = rr[0], y = ri[0]; aS[0] = gS * (x * x + y * y);
  for (let i = 1; i < n; i++) { const p = -t * (rr[i] * x - ri[i] * y), q = -t * (rr[i] * y + ri[i] * x); if (w.cS) w.cS[i - 1] = 2 * t * gS * (x * q - y * p); x = p; y = q; aS[i] = gS * (x * x + y * y); }
  const Tr = gS * gD * (x * x + y * y);
  x = lr[n - 1]; y = li[n - 1]; aD[n - 1] = gD * (x * x + y * y);
  for (let i = n - 2; i >= 0; i--) { const p = -t * (lr[i] * x - li[i] * y), q = -t * (lr[i] * y + li[i] * x); x = p; y = q; aD[i] = gD * (x * x + y * y); }
  return Tr;
}
// Gauss–Kronrod 7–15
const XK = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851, 0.864864423359769072789712788640926, 0.741531185599394439863864773280788, 0.58608723546769113029414483825873, 0.405845151377397166906606412076961, 0.207784955007898467600689403773245, 0];
const WK = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204, 0.104790010322250183839876322541518, 0.140653259715525918745189590510238, 0.16900472663926790282829543337214, 0.190350578064785409913256402421014, 0.204432940075298892414161999234649, 0.209482141084727828012999174891714];
const WG = [0.129484966168869693270611432679082, 0.27970539148927666790146777142378, 0.381830050505118944950369775488975, 0.417959183673469387755102040816327];
export interface Sample { E: number; T: number; jS: number; jD: number }
export interface ModeResult { n: Float64Array; It: number; Ih: number; cons: number; top: number; pts: Sample[]; nE: number; ok: boolean; bound: number }
export interface ModeOpt { tol?: number; keep?: boolean; bond?: boolean; maxPanels?: number }
/**
 * 對能量積分：密度 n(x) = ∫ [A_S f_S + A_D f_D] dE/(2π a)（nm⁻¹，不含 degeneracy）、電流 ∫ T (f_S − f_D) dE（eV）。
 * f 為「單一橫向通道的佔據」：1D 截面用 Fermi 函數；double-gate 用對 ky 積分後的 F_{-1/2}。
 * band edge 處以 E = E0 + u² 代換消去 van Hove 奇點；barrier 頂端為固定分割點，使 tunneling 與 thermionic 的劃分精確。
 */
export function solveMode(U: Float64Array, m: number, a: number, fS: (E: number) => number, fD: (E: number) => number, muMax: number, kT: number, o: ModeOpt = {}): ModeResult {
  const n = U.length, t = hop(m, a), w = work(n, o.bond), e0 = U[0], e1 = U[n - 1], lo = Math.min(e0, e1), hi = Math.max(e0, e1); let top = -Infinity, bot = Infinity; for (const u of U) { top = Math.max(top, u); bot = Math.min(bot, u); }
  const Emax = Math.min(Math.max(muMax, lo) + 24 * kT, lo + 4 * t), res: ModeResult = { n: new Float64Array(n), It: 0, Ih: 0, cons: 0, top, pts: [], nE: 0, ok: true, bound: lo - bot };
  const bp = [lo]; if (hi > lo + 1e-9 && hi < Emax) bp.push(hi); if (top > lo + 1e-9 && top < Emax) bp.push(top); for (const E of wellStates(U, t, lo, Math.min(top, Emax))) { bp.push(E); for (let g = 1e-2; g > 1e-9; g *= 0.2) bp.push(E - g, E + g); }
  for (let E = lo + 2 * kT; E < Emax; E += 3 * kT) bp.push(E); bp.push(Emax); bp.sort((x, y) => x - y);
  type P = { a: number; b: number; s0: number; s1: number; edge: boolean; err: number; n: Float64Array; It: number; Ih: number; pts: Sample[]; bond: Float64Array | null };
  const ev = (A: number, B: number, s0: number, s1: number, edge: boolean): P => {
    const nn = new Float64Array(n), ng = new Float64Array(n), bond = o.bond ? new Float64Array(n) : null, pts: Sample[] = []; let It = 0, Ih = 0, Ig = 0, cu = 0; const c = (s0 + s1) / 2, h = (s1 - s0) / 2;
    for (let j = 0; j < 15; j++) {
      const k = j < 8 ? j : 14 - j, s = c + h * (j < 8 ? -XK[k] : XK[k]), E = edge ? A + (B - A) * s * s : A + (B - A) * s, J = h * (B - A) * (edge ? 2 * s : 1), wk = WK[k] * J, wg = k % 2 ? WG[(k - 1) / 2] * J : 0;
      const Tr = solveE(E, U, t, w), a1 = fS(E), a2 = fD(E), x = Tr * (a1 - a2), f = 1 / (2 * Math.PI * a); res.nE++; for (let i = 0; i < n; i++) { const d = (w.aS[i] * a1 + w.aD[i] * a2) * f; nn[i] += wk * d; ng[i] += wg * d; } if (E < top) It += wk * x; else Ih += wk * x; cu += wk * x; Ig += wg * x; if (bond) for (let i = 0; i < n - 1; i++) bond[i] += wk * w.cS![i] * (a1 - a2); if (o.keep) pts.push({ E, T: Tr, jS: Tr * a1, jD: Tr * a2 });
    }
    let er = 0; for (let i = 0; i < n; i++) er += Math.abs(nn[i] - ng[i]); return { a: A, b: B, s0, s1, edge, err: (er * a) / n + Math.abs(cu - Ig) / (2 * Math.PI * Math.sqrt(4 * t * kT)), n: nn, It, Ih, pts, bond };
  };
  const ps: P[] = []; for (let i = 1; i < bp.length; i++) { const A = bp[i - 1], B = bp[i]; if (B - A < 1e-13) continue; ps.push(ev(A, B, 0, 1, A === lo || A === hi)); }
  const scale = () => { let s = 0; for (const p of ps) for (let i = 0; i < n; i++) s += p.n[i]; return (s * a) / n; }, tol = o.tol ?? 1e-6, cap = o.maxPanels ?? 900;
  for (let r = 0; r < 40; r++) { const lim = tol * scale() + 1e-30; let tot = 0; for (const p of ps) tot += p.err; if (tot <= lim) break; if (ps.length >= cap) { res.ok = tot < 100 * lim; break; } const m0 = ps.length; for (let i = 0; i < m0; i++) { const p = ps[i]; if (p.err > lim / m0 && p.s1 - p.s0 > 1e-9) { const c = (p.s0 + p.s1) / 2; ps[i] = ev(p.a, p.b, p.s0, c, p.edge); ps.push(ev(p.a, p.b, c, p.s1, p.edge)); } } if (ps.length === m0) break; }
  const bond = new Float64Array(n); for (const p of ps) { for (let i = 0; i < n; i++) res.n[i] += p.n[i]; res.It += p.It; res.Ih += p.Ih; if (p.bond) for (let i = 0; i < n; i++) bond[i] += p.bond[i]; if (o.keep) res.pts.push(...p.pts); }
  if (o.bond) { const I = res.It + res.Ih; let d = 0; for (let i = 0; i < n - 1; i++) d = Math.max(d, Math.abs(bond[i] - I)); res.cons = Math.abs(I) > 1e-25 ? d / Math.abs(I) : d; }
  if (o.keep) res.pts.sort((x, y) => x.E - y.E); return res;
}
/** 兩個 barrier 之間的準束縛態：以 Sturm 序列求孤立區段的特徵值，作為能量網格的加密點 */
export function wellStates(U: Float64Array, t: number, lo: number, hi: number): number[] {
  const n = U.length; let p = -1, q = -1, mL = -Infinity, best = 0; const L = new Float64Array(n), R = new Float64Array(n); for (let i = 0; i < n; i++) L[i] = mL = Math.max(mL, U[i]); let mR = -Infinity; for (let i = n - 1; i >= 0; i--) R[i] = mR = Math.max(mR, U[i]);
  for (let i = 0; i < n; i++) best = Math.max(best, Math.min(L[i], R[i]) - U[i]); if (best < 2e-3) return [];
  let cap = -Infinity; for (let i = 0; i < n; i++) if (Math.min(L[i], R[i]) - U[i] >= best - 1e-12) { cap = Math.min(L[i], R[i]); if (p < 0) p = i; q = i; } while (p > 0 && U[p] < cap) p--; while (q < n - 1 && U[q] < cap) q++; while (p > 0 && U[p - 1] >= cap - 1e-12) p--; while (q < n - 1 && U[q + 1] >= cap - 1e-12) q++;
  const cnt = (E: number) => { let c = 0, d = 1; for (let i = p; i <= q; i++) { d = U[i] + 2 * t - E - (i > p ? (t * t) / d : 0); if (Math.abs(d) < 1e-300) d = -1e-300; if (d < 0) c++; } return c; };
  const c0 = cnt(lo), r: number[] = []; hi = Math.min(hi, cap); const c1 = Math.min(cnt(hi), c0 + 12); for (let k = c0; k < c1; k++) { let x = lo, y = hi; for (let i = 0; i < 60; i++) { const z = (x + y) / 2; if (cnt(z) > k) y = z; else x = z; } r.push((x + y) / 2); } return r;
}
