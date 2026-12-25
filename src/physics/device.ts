/**
 * 元件自洽：3D Poisson（double-gate 為 2D）＋ 每個 x 切面的 Schrödinger ＋ uncoupled mode-space NEGF。
 * 截面沿 x 均勻，忽略 mode coupling。2D 截面的每個切面在一組縮減基底中對角化（基底由 source 與 channel 兩個切面的精確解組成）。
 */
import { EPS_OX, EPS_SI, G1, GS, KT, n1d, QE0, VALLEYS } from './constants';
import { dFp, F0, fd, Fm, Fp, invFp } from './fermi';
import { eigSym } from './linalg';
import { hop, solveE, solveMode, work } from './negf';
import { check, type Params, flat0, nBand } from './params';
import { makeGrid, solveOp, valleyOps, type Grid, type Op } from './section';

export interface Num { h: number; dx: number; lsd: number; refine: number; tolE: number; tolU: number; /** 忽略 contact band edge 高於 μ + cut·kT 的 mode */ cut: number }
export const NUM: Record<'fast' | 'std' | 'fine', Num> = { fast: { h: 0.6, dx: 0.6, lsd: 7, refine: 2, tolE: 1e-4, tolU: 5e-4, cut: 9 }, std: { h: 0.5, dx: 0.5, lsd: 8, refine: 2, tolE: 3e-5, tolU: 2e-4, cut: 11 }, fine: { h: 0.35, dx: 0.35, lsd: 8, refine: 2, tolE: 1e-5, tolU: 1e-4, cut: 13 } };
export interface Mode { v: number; E: Float64Array; It: number; Ih: number; Isc: number; top: number; N: Float64Array }
export interface Device {
  ok: boolean; status: string; iter: number; dU: number; p: Params; num: Num; x: Float64Array; xf: Float64Array; g: Grid; U: Float64Array; q: Float64Array; modes: Mode[];
  /** 電流（A；double-gate 為 A/nm 寬度），Wn 歸一化於後處理 */ I: number; It: number; Ih: number; Isc: number; cons: number; N1: Float64Array; muD: number; Emax: number; rb: number; bound: number; nE: number; hist: number[];
}
export interface Progress { iter: number; dU: number }

/** 7 點式 Poisson 的 Newton 解；線性系統用 DIC-preconditioned CG */
class Poisson3D {
  readonly N: number; private cx: Float64Array; private fix: Uint8Array; private cy: Float64Array; private cz: Float64Array; private dg: Float64Array; private sx: number;
  constructor(private g: Grid, nx: number, gated: Uint8Array, dx: number) {
    const M = g.N; this.sx = M; this.N = M * nx; this.cx = new Float64Array(this.N); this.cy = new Float64Array(this.N); this.cz = new Float64Array(this.N); this.fix = new Uint8Array(this.N); this.dg = new Float64Array(this.N); const e0 = new Float64Array(M), ey = Math.max(1, g.ny - 1); for (let k = 0; k < g.nz - 1; k++) for (let j = 0; j < ey; j++) { const A = (g.ny === 1 ? 1 : g.y[j + 1] - g.y[j]) * (g.z[k + 1] - g.z[k]), e = (g.mat[k * ey + j] === 0 ? EPS_SI : EPS_OX) * A, l = g.ny === 1 ? [k, k + 1] : [k * g.ny + j, k * g.ny + j + 1, (k + 1) * g.ny + j, (k + 1) * g.ny + j + 1]; for (const i of l) e0[i] += e / l.length; }
    for (let s = 0; s < nx; s++) for (let i = 0; i < M; i++) { const n = s * M + i, wL = s > 0 ? dx / 2 : 0, wR = s < nx - 1 ? dx / 2 : 0, gL = s > 0 && gated[s] && gated[s - 1] ? 0 : 1, gR = s < nx - 1 && gated[s] && gated[s + 1] ? 0 : 1; this.cy[n] = wL * g.cy[gL][i] + wR * g.cy[gR][i]; this.cz[n] = wL * g.cz[gL][i] + wR * g.cz[gR][i]; if (s < nx - 1) this.cx[n] = (gR ? e0[i] : g.gate[i] ? 0 : g.ex[i]) / dx; if (gated[s] && g.gate[i]) this.fix[n] = 1; }
    const { ny } = g; for (let n = 0; n < this.N; n++) { const a = (m: number, c: number) => { if (c) { this.dg[n] += c; this.dg[m] += c; } }; if (ny > 1 && (n + 1) % ny) a(n + 1, this.cy[n]); else this.cy[n] = 0; if ((n % M) + ny < M) a(n + ny, this.cz[n]); else this.cz[n] = 0; if (n + M < this.N) a(n + M, this.cx[n]); }
  }
  get fixed() { return this.fix; }
  /** Q(U)：每個控制體積的「電子數 − donor 數」，d 為導數 */
  newton(U: Float64Array, charge: (U: Float64Array, q: Float64Array, d: Float64Array) => void, tol: number, max = 30): boolean {
    const { N, cx, cy, cz, dg, fix, sx } = this, ny = this.g.ny, q = new Float64Array(N), d = new Float64Array(N), r = new Float64Array(N), D = new Float64Array(N), x = new Float64Array(N), z = new Float64Array(N), p = new Float64Array(N), Ap = new Float64Array(N);
    for (let it = 0; it < max; it++) {
      q.fill(0); d.fill(0); charge(U, q, d);
      for (let n = 0; n < N; n++) { if (fix[n]) { r[n] = 0; continue; } let s = QE0 * q[n] - dg[n] * U[n]; if (n >= 1) s += cy[n - 1] * U[n - 1]; if (cy[n]) s += cy[n] * U[n + 1]; if (n >= ny) s += cz[n - ny] * U[n - ny]; if (cz[n]) s += cz[n] * U[n + ny]; if (n >= sx) s += cx[n - sx] * U[n - sx]; if (cx[n]) s += cx[n] * U[n + sx]; r[n] = s; d[n] = dg[n] - QE0 * d[n]; }
      for (let n = 0; n < N; n++) { if (fix[n]) { D[n] = 0; continue; } let s = d[n]; if (n >= 1 && !fix[n - 1]) s -= cy[n - 1] ** 2 * D[n - 1]; if (n >= ny && !fix[n - ny]) s -= cz[n - ny] ** 2 * D[n - ny]; if (n >= sx && !fix[n - sx]) s -= cx[n - sx] ** 2 * D[n - sx]; D[n] = 1 / s; }
      const pre = () => { for (let n = 0; n < N; n++) { if (fix[n]) { z[n] = 0; continue; } let s = r[n]; if (n >= 1) s += cy[n - 1] * z[n - 1]; if (n >= ny) s += cz[n - ny] * z[n - ny]; if (n >= sx) s += cx[n - sx] * z[n - sx]; z[n] = s * D[n]; } for (let n = N - 1; n >= 0; n--) { if (fix[n]) continue; let s = 0; if (cy[n]) s += cy[n] * z[n + 1]; if (cz[n]) s += cz[n] * z[n + ny]; if (cx[n]) s += cx[n] * z[n + sx]; z[n] += s * D[n]; } };
      x.fill(0); pre(); p.set(z); let rz = 0; for (let n = 0; n < N; n++) rz += r[n] * z[n]; const r0 = rz; if (r0 > 0) for (let c = 0; c < 400; c++) {
        let pa = 0; for (let n = 0; n < N; n++) { if (fix[n]) { Ap[n] = 0; continue; } let s = d[n] * p[n]; if (n >= 1) s -= cy[n - 1] * p[n - 1]; if (cy[n]) s -= cy[n] * p[n + 1]; if (n >= ny) s -= cz[n - ny] * p[n - ny]; if (cz[n]) s -= cz[n] * p[n + ny]; if (n >= sx) s -= cx[n - sx] * p[n - sx]; if (cx[n]) s -= cx[n] * p[n + sx]; Ap[n] = s; pa += s * p[n]; }
        const al = rz / pa; for (let n = 0; n < N; n++) { x[n] += al * p[n]; r[n] -= al * Ap[n]; } pre(); let rn = 0; for (let n = 0; n < N; n++) rn += r[n] * z[n]; if (rn < 1e-14 * r0) break; const be = rn / rz; rz = rn; for (let n = 0; n < N; n++) p[n] = z[n] + be * p[n]; }
      let m = 0; for (let n = 0; n < N; n++) m = Math.max(m, Math.abs(x[n])); if (!isFinite(m)) return false; const k = m > 0.25 ? 0.25 / m : 1; for (let n = 0; n < N; n++) U[n] += k * x[n]; if (m < tol) return true;
    } return false;
  }
}

/** 縮減基底（依截面的鏡面對稱分成互不耦合的 parity 區塊）：T = 動能（含 barrier）、B = 基底向量（節點 × M） */
interface Basis { o: number; op: Op; M: number; B: Float64Array; T: Float64Array }
function makeBases(o: number, op: Op, g: Grid, both: boolean, Us: Float64Array[], k: number): Basis[] | null {
  const n = op.n, id = new Int32Array(g.N).fill(-1); op.unk.forEach((i, u) => (id[i] = u)); const mir = (fy: boolean, fz: boolean) => op.unk.map((i) => { const j = i % g.ny, q = (i - j) / g.ny; return id[(fz ? g.nz - 1 - q : q) * g.ny + (fy ? g.ny - 1 - j : j)]; });
  const my = mir(true, false), mz = both ? mir(false, true) : null, cls: Float64Array[][] = mz ? [[], [], [], []] : [[], []], part = (x: Float64Array, m: Int32Array, s: number) => x.map((v, i) => (v + s * x[m[i]]) / 2);
  for (const U of Us) { const e = solveOp(op, U, Math.min(n, k)); if (e.res > 1e-4 || !e.vec.length) return null; for (const v of e.vec) cls.forEach((V, c) => { let x = part(v, my, c & 1 ? -1 : 1); if (mz) x = part(x, mz, c & 2 ? -1 : 1); for (let p = 0; p < 2; p++) for (const u of V) { let s = 0; for (let i = 0; i < n; i++) s += u[i] * x[i]; for (let i = 0; i < n; i++) x[i] -= s * u[i]; } let nn = 0; for (let i = 0; i < n; i++) nn += x[i] * x[i]; nn = Math.sqrt(nn); if (nn < 2e-3) return; for (let i = 0; i < n; i++) x[i] /= nn; V.push(x); }); }
  return cls.filter((V) => V.length).map((V) => reduce(o, op, V));
}
function reduce(o: number, op: Op, V: Float64Array[]): Basis {
  const n = op.n;
  const M = V.length, B = new Float64Array(n * M), T = new Float64Array(M * M), w = op.b + 1; V.forEach((v, m) => { for (let i = 0; i < n; i++) B[i * M + m] = v[i]; });
  const HV = V.map((x) => { const y = new Float64Array(n); for (let i = 0; i < n; i++) { let s = (op.H0[i * w + op.b] + op.vb[i]) * x[i]; for (let j = Math.max(0, i - op.b); j < i; j++) { const h = op.H0[i * w + op.b - i + j]; if (h) { s += h * x[j]; y[j] += h * x[i]; } } y[i] += s; } return y; }); for (let a = 0; a < M; a++) for (let b = 0; b <= a; b++) { let s = 0; for (let i = 0; i < n; i++) s += V[a][i] * HV[b][i]; T[a * M + b] = T[b * M + a] = s; } return { o, op, M, B, T };
}
function sliceEig(b: Basis, U: Float64Array, off: number) { const { op, M, B } = b, A = b.T.slice(); for (let i = 0; i < op.n; i++) { const u = U[off + op.unk[i]], r = i * M; for (let a = 0; a < M; a++) { const c = u * B[r + a]; for (let d = 0; d <= a; d++) A[a * M + d] += c * B[r + d]; } } for (let a = 0; a < M; a++) for (let d = 0; d < a; d++) A[d * M + a] = A[a * M + d]; return eigSym(A, M); }
/** pchip：保單調的三次內插，把 E_n(x) 由 Poisson 網格帶到 NEGF 網格 */
export function refine(y: ArrayLike<number>, r: number): Float64Array { const n = y.length, d = new Float64Array(n), o = new Float64Array((n - 1) * r + 1); for (let i = 1; i < n - 1; i++) { const a = y[i] - y[i - 1], b = y[i + 1] - y[i]; d[i] = a * b > 0 ? (2 * a * b) / (a + b) : 0; } for (let i = 0; i < n - 1; i++) for (let k = 0; k < r; k++) { const u = k / r, v = 1 - u; o[i * r + k] = (1 + 2 * u) * v * v * y[i] + u * v * v * d[i] + u * u * (3 - 2 * u) * y[i + 1] - u * u * v * d[i + 1]; } o[o.length - 1] = y[n - 1]; return o; }

export function gridX(lg: number, num: Num) { const ng = Math.max(4, Math.round(lg / num.dx)), dx = lg / ng, ns = Math.ceil(num.lsd / dx), nx = ng + 2 * ns + 1, x = new Float64Array(nx), gated = new Uint8Array(nx); for (let i = 0; i < nx; i++) { x[i] = (i - ns) * dx - lg / 2; gated[i] = i >= ns && i <= ns + ng ? 1 : 0; } return { x, dx, nx, ns, ng, gated }; }

export function* solveDevice(p: Params, num: Num, from?: Device): Generator<Progress, Device> {
  check(p); const g = makeGrid(p, num.h), M = g.N, X = gridX(p.lg, num), { nx, dx, ns, ng, gated } = X, dg = p.kind === 'dg', P = new Poisson3D(g, nx, gated, dx), N = M * nx, Ug = flat0(p) - p.vgs, NC = nBand(p), muD = -p.vds, Nd = p.nsd * 1e-21;
  const reuse = from && from.g.N === M && from.x.length === nx && from.ok, U = reuse ? from.U.slice() : new Float64Array(N), wx = (s: number) => (s === 0 || s === nx - 1 ? dx / 2 : dx), dop = new Float64Array(N);
  for (let s = 0; s < nx; s++) { const f = s < ns || s > ns + ng ? 1 : s === ns || s === ns + ng ? 0.5 : 0; for (let i = 0; i < M; i++) dop[s * M + i] = f * Nd * g.volSi[i] * wx(s); }
  const setGate = () => { for (let n = 0; n < N; n++) if (P.fixed[n]) U[n] = Ug; };
  if (!reuse) { const eta = invFp(Nd / NC) * KT; for (let s = 0; s < nx; s++) { const mu = X.x[s] < 0 ? 0 : muD, b = s < ns || s > ns + ng ? mu - eta : Math.max(mu - eta, Ug); for (let i = 0; i < M; i++) U[s * M + i] = b; } }
  if (reuse && from.p.vds !== p.vds) for (let s = 0; s < nx; s++) { const f = Math.max(0, Math.min(1, (X.x[s] + p.lg / 2) / p.lg)); for (let i = 0; i < M; i++) U[s * M + i] -= f * (p.vds - from.p.vds); }
  setGate(); if (!reuse) P.newton(U, (u, q, d) => { for (let s = 0; s < nx; s++) { const mu = X.x[s] < 0 ? 0 : muD, w = wx(s); for (let i = 0; i < M; i++) { const v = g.volSi[i]; if (!v) continue; const n = s * M + i, e = (mu - u[n]) / KT; q[n] = NC * Fp(e) * v * w - dop[n]; d[n] = (-NC * dFp(e) * v * w) / KT; } } }, 1e-6, 60);
  const { ops, of, bv } = valleyOps(g, p), k: number[] = ops.map(() => (dg ? 6 : 10)), a = dx / num.refine, nf = (nx - 1) * num.refine + 1, xf = Float64Array.from({ length: nf }, (_, i) => X.x[0] + i * a), hist: number[] = []; let bases: Basis[] = [], dU = Infinity, ok = false, modes: Mode[] = [], q = new Float64Array(N), It = 0, Ih = 0, Isc = 0, cons = 0, rb = 0, bound = 0, nE = 0, status = '', N1 = new Float64Array(nx), iter = 0; const Emax = Math.max(0, muD) + (num.cut + 1) * KT, mid = ns + (ng >> 1);
  let keep: Float64Array[][] = [];
  // Anderson 混合
  const aX: Float64Array[] = [], aF: Float64Array[] = [];
  const pack = (): Device => ({ ok, status, iter, dU, p, num, x: X.x, xf, g, U, q, modes, I: It + Ih, It, Ih, Isc, cons, N1, muD, Emax, rb, bound, nE, hist });
  for (iter = 1; iter <= 80; iter++) {
    const last = iter > 1 && dU < num.tolU; // 收斂後再算一次，並檢查電流守恆
    if (!dg && iter <= 3) { const S = [U.subarray(0, M), U.subarray(mid * M, mid * M + M)].map((v) => Float64Array.from(v)); for (let o = 0; o < ops.length; o++) for (;;) { const e = solveOp(ops[o], S[0], k[o]), top = e.val[e.val.length - 1]; if (!e.vec.length) { status = 'Schrödinger 特徵值未收斂'; return pack(); } if (top < Emax && k[o] < Math.min(ops[o].n, 56)) k[o] = Math.min(ops[o].n, 56, k[o] + 8); else break; } bases = []; for (let o = 0; o < ops.length; o++) { const b = makeBases(o, ops[o], g, p.kind === 'gaa', S, k[o] + 2); if (!b) { status = 'Schrödinger 特徵值未收斂'; return pack(); } bases.push(...b); } }
    if (dg) bases = ops.map((o, oi) => { const n = o.n, B = new Float64Array(n * n), T = new Float64Array(n * n); for (let i = 0; i < n; i++) { B[i * n + i] = 1; for (let j = Math.max(0, i - o.b); j <= i; j++) T[i * n + j] = T[j * n + i] = o.H0[i * (o.b + 1) + o.b - i + j] + (i === j ? o.vb[i] : 0); } return { o: oi, op: o, M: n, B, T }; });
    // 每個切面的 subband，並依波函數重疊沿 x 追蹤同一個 mode
    const En: Float64Array[][] = [], vec: Float64Array[][] = [], ref: Float64Array[][] | null = !dg && iter > 4 ? keep : null; /* 後段疊代沿用前一次同一切面的 mode 對應，避免 avoided crossing 處標籤來回互換 */ bases.forEach((b, bi) => { const K = ref ? ref[bi][0].length / b.M : Math.max(1, sliceEig(b, U, 0).val.filter((e) => e < Emax).length), E = Array.from({ length: K }, () => new Float64Array(nx)), W = Array.from({ length: nx }, () => new Float64Array(K * b.M)); let prev: Float64Array | null = null; for (let s = 0; s < nx; s++) { const e = sliceEig(b, U, s * M), ord = Array.from({ length: K }, (_, i) => i); if (ref) prev = ref[bi][s]; if (prev && !dg) { const L = Math.min(b.M, K + 6), used = new Uint8Array(L); for (let m = 0; m < K; m++) { let best = -1, bv = -1; for (let j = 0; j < L; j++) { if (used[j]) continue; let ov = 0; for (let c = 0; c < b.M; c++) ov += prev[m * b.M + c] * e.vec[c * b.M + j]; ov = ov * ov; if (ov > bv) { bv = ov; best = j; } } used[best] = 1; ord[m] = best; } } for (let m = 0; m < K; m++) { E[m][s] = e.val[ord[m]]; for (let c = 0; c < b.M; c++) W[s][m * b.M + c] = e.vec[c * b.M + ord[m]]; } prev = W[s]; } En.push(E); vec.push(W); }); keep = vec;
    if (last && !dg) { const s = ns + (ng >> 2), e = solveOp(ops[0], U.subarray(s * M, s * M + M), 4), r = bases.filter((b) => b.o === 0).flatMap((b) => [...sliceEig(b, U, s * M).val]).sort((x, y) => x - y); rb = 0; for (let j = 0; j < Math.min(3, e.val.length); j++) rb = Math.max(rb, Math.abs(e.val[j] - r[j])); }
    modes = []; q = new Float64Array(N); It = Ih = Isc = cons = bound = nE = 0; N1 = new Float64Array(nx); const rho = bases.map((_, o) => Array.from({ length: nx }, () => new Float64Array(En[o].length)));
    of.forEach((oi, iv) => bases.forEach((b, o) => { if (b.o !== oi) return; const v = bv[iv], V = VALLEYS[v], gg = GS * V.gv, C = dg ? n1d(V.my) : 1; En[o].forEach((E, m) => {
      const e0 = Math.min(E[0], E[nx - 1] - muD); if (e0 > num.cut * KT) return; const f = dg ? (mu: number) => (e: number) => C * Fm((mu - e) / KT) : (mu: number) => (e: number) => fd((e - mu) / KT), r = solveMode(refine(E, num.refine), V.mx, a, f(0), f(muD), Math.max(0, muD), KT, { tol: num.tolE, bond: last, maxPanels: 400 }); nE += r.nE; const c = gg * G1; It += c * r.It; Ih += c * r.Ih; if (e0 < 8 * KT) bound = Math.max(bound, r.bound); cons += Math.abs(c * (r.It + r.Ih)) * r.cons; /* 各 mode 局部電流沿 x 的最大偏差之和（A），稍後除以總電流 */ const sc = c * KT * (dg ? C * (Fp(-r.top / KT) - Fp((muD - r.top) / KT)) : F0(-r.top / KT) - F0((muD - r.top) / KT)); Isc += sc;
      const L = new Float64Array(nx); for (let i = 0; i < nf; i++) { const s = Math.floor(i / num.refine), u = i / num.refine - s, w = gg * r.n[i] * (i === 0 || i === nf - 1 ? a / 2 : a); L[s] += (1 - u) * w; if (u) L[s + 1] += u * w; } for (let s = 0; s < nx; s++) { rho[o][s][m] += L[s]; N1[s] += L[s]; } modes.push({ v, E: E.slice(), It: c * r.It, Ih: c * r.Ih, Isc: sc, top: r.top, N: L }); }); }));
    bases.forEach((b, o) => { const op = b.op, K = En[o].length; const C = new Float64Array(b.M * b.M); for (let s = 0; s < nx; s++) { C.fill(0); const W = vec[o][s]; for (let m = 0; m < K; m++) { const R = rho[o][s][m]; if (R < 1e-14) continue; for (let c = 0; c < b.M; c++) for (let d = 0; d <= c; d++) C[c * b.M + d] += (c === d ? 1 : 2) * R * W[m * b.M + c] * W[m * b.M + d]; } for (let i = 0; i < op.n; i++) { let t = 0; const r = i * b.M; if (dg) t = C[i * b.M + i]; else for (let c = 0; c < b.M; c++) { let u = 0; for (let d = 0; d <= c; d++) u += C[c * b.M + d] * b.B[r + d]; t += u * b.B[r + c]; } q[s * M + op.unk[i]] += Math.max(0, t); } } });
    cons = Math.abs(It + Ih) > 0 ? cons / Math.abs(It + Ih) : 0; if (last) { ok = true; break; }
    // Gummel：以等效 quasi-Fermi level 表示 NEGF 密度對位能的響應
    const eta = new Float64Array(N), cap = new Float64Array(N); for (let s = 0; s < nx; s++) for (let i = 0; i < M; i++) { const n = s * M + i; if (q[n] > 0) { cap[n] = NC * g.vol[i] * wx(s); eta[n] = invFp(q[n] / cap[n]); } }
    const Uo = U.slice(), Un = U.slice(), good = P.newton(Un, (u, Q, d) => { for (let n = 0; n < N; n++) { Q[n] = -dop[n]; if (cap[n]) { const e = eta[n] - (u[n] - Uo[n]) / KT; Q[n] += cap[n] * Fp(e); d[n] = (-cap[n] * dFp(e)) / KT; } } }, Math.min(1e-5, num.tolU / 10)); if (!good) { status = 'Poisson 未收斂'; return pack(); }
    dU = 0; const F = new Float64Array(N); for (let n = 0; n < N; n++) { F[n] = Un[n] - Uo[n]; dU = Math.max(dU, Math.abs(F[n])); } if (!isFinite(dU)) { status = '數值發散'; return pack(); } hist.push(dU);
    aX.push(Uo); aF.push(F); if (aX.length > 9) { aX.shift(); aF.shift(); } const m = aF.length - 1; U.set(Un);
    if (m > 0 && dU < 0.08) { const A = new Float64Array(m * m), b = new Float64Array(m), dF = Array.from({ length: m }, (_, j) => { const r = new Float64Array(N); for (let n = 0; n < N; n++) r[n] = aF[j + 1][n] - aF[j][n]; return r; }); for (let i = 0; i < m; i++) { for (let j = 0; j <= i; j++) { let s = 0; for (let n = 0; n < N; n++) s += dF[i][n] * dF[j][n]; A[i * m + j] = A[j * m + i] = s; } let s = 0; for (let n = 0; n < N; n++) s += dF[i][n] * F[n]; b[i] = s; } let tr = 0; for (let i = 0; i < m; i++) tr += A[i * m + i]; for (let i = 0; i < m; i++) A[i * m + i] += 1e-10 * tr; const c = solveSmall(A, b, m); if (c && c.every((v) => Math.abs(v) < 5)) { let mx = 0; const T = Un.slice(); for (let j = 0; j < m; j++) for (let n = 0; n < N; n++) T[n] -= c[j] * (aX[j + 1][n] - aX[j][n] + dF[j][n]); for (let n = 0; n < N; n++) mx = Math.max(mx, Math.abs(T[n] - Uo[n])); if (mx < 4 * dU) U.set(T); } }
    else if (dU >= 0.08) { aX.length = 0; aF.length = 0; }
    yield { iter, dU };
  }
  status = ok ? '已收斂' : `未收斂（${iter - 1} 次疊代，位能變化 ${(dU * 1e3).toFixed(2)} meV）`; if (ok && cons > 1e-3) { ok = false; status = '電流不守恆，視為未收斂'; } return pack();
}
function solveSmall(A: Float64Array, b: Float64Array, n: number): Float64Array | null { for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r * n + c]) > Math.abs(A[p * n + c])) p = r; if (!A[p * n + c]) return null; for (let k = 0; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; } const t = b[c]; b[c] = b[p]; b[p] = t; for (let r = c + 1; r < n; r++) { const f = A[r * n + c] / A[c * n + c]; for (let k = c; k < n; k++) A[r * n + k] -= f * A[c * n + k]; b[r] -= f * b[c]; } } for (let c = n - 1; c >= 0; c--) { for (let k = c + 1; k < n; k++) b[c] -= A[c * n + k] * b[k]; b[c] /= A[c * n + c]; } return b; }

export interface Spectrum { E: Float64Array; T: Float64Array; /** 電流頻譜 dI/dE：低於、高於各 mode 的 barrier 頂端 */ Jt: Float64Array; Jh: Float64Array; ldos: Float32Array; nx: number; Etop: number; x: Float64Array }
/** 收斂後的 T(E)、電流頻譜 dI/dE 與 LDOS(E, x)（所有 mode 加總，含 degeneracy） */
export function spectrum(d: Device, nE = 240): Spectrum {
  const dg = d.p.kind === 'dg', r = d.num.refine, a = (d.x[1] - d.x[0]) / r, nf = d.xf.length, Etop = d.modes.reduce((m, q) => Math.min(m, q.top), Infinity), lo = Math.min(...d.modes.map((m) => Math.min(...m.E))) - 0.02, hi = Math.max(0, Etop) + 10 * KT, E = Float64Array.from({ length: nE }, (_, i) => lo + ((hi - lo) * i) / (nE - 1)), T = new Float64Array(nE), Jt = new Float64Array(nE), Jh = new Float64Array(nE), ld = new Float32Array(nE * nf), w = work(nf);
  for (const m of d.modes) { const V = VALLEYS[m.v], gg = GS * V.gv, C = dg ? n1d(V.my) : 1, U = refine(m.E, r), t = hop(V.mx, a), f = (mu: number, e: number) => (dg ? C * Fm((mu - e) / KT) : fd((e - mu) / KT)); for (let i = 0; i < nE; i++) { if (E[i] < Math.min(U[0], U[nf - 1])) continue; const t1 = solveE(E[i] + 1e-7, U, t, w); T[i] += gg * t1; (E[i] < m.top ? Jt : Jh)[i] += gg * G1 * t1 * (f(0, E[i]) - f(d.muD, E[i])); for (let k = 0; k < nf; k++) ld[i * nf + k] += (gg * (w.aS[k] + w.aD[k])) / (2 * Math.PI * a); } }
  return { E, T, Jt, Jh, ldos: ld, nx: nf, Etop, x: d.xf };
}
