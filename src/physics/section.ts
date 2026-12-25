/** 截面：有限體積離散、Poisson 與 effective-mass Schrödinger、量子與古典自洽解。double-gate 視為 ny = 1（每 nm 寬度） */
import { EPS_OX, EPS_SI, GS, HB2, KT, n1d, QE0, VALLEYS } from './constants';
import { dFm, dFp, F0, fd, Fm, Fp } from './fermi';
import { bandChol, bandSolve, lowest, type Eig } from './linalg';
import { dims, radius, wEff, type Params, bandsOf, flat0, nBand } from './params';

export interface Grid {
  ny: number; nz: number; N: number; y: number[]; z: number[]; /** element 材料：0 Si、1 oxide、2 gate */ mat: Uint8Array;
  vol: Float64Array; volSi: Float64Array; gate: Uint8Array;
  /** Poisson 耦合 ε·A/d：[0] gate 區、[1] source／drain 延伸區（gate 位置改為 spacer） */ cy: [Float64Array, Float64Array]; cz: [Float64Array, Float64Array];
  /** 每節點截面積 × ε（沿 x 的通量） */ ex: Float64Array; dist: Float64Array; inSi: Uint8Array; perim: number;
}
/** 由兩端向中央逐漸放大的網格 */
function graded(a: number, b: number, h: number, hm: number): number[] { const L = b - a, half: number[] = []; let s = 0, d = h; while (s + d < L / 2) { half.push(d); s += d; d = Math.min(hm, d * 1.12); } const n = half.length || 1; if (!half.length) return [a, (a + b) / 2, b]; const rest = L / 2 - s; if (rest > 0.45 * half[n - 1]) half.push(rest); const t = half.reduce((x, y) => x + y, 0), k = L / 2 / t, r = [a]; for (const v of half) r.push(r[r.length - 1] + v * k); for (let i = half.length - 1; i >= 0; i--) r.push(r[r.length - 1] + half[i] * k); r[r.length - 1] = b; return r; }
const uni = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const join = (...a: number[][]) => a.reduce((x, y) => [...x, ...y.slice(1)]);
/** 到 Si 截面邊界的有號距離（內部為負）；fin 底面不算 gate 面 */
export function sdf(p: Params, y: number, z: number): number { const { W, H } = dims(p), r = radius(p); if (p.kind === 'dg') return Math.max(-z, z - H); const Y = Math.abs(y) - W / 2; if (p.kind === 'fin') { const Z = z - H, qx = Y + r, qz = Z + r; return Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - r; } const Z = Math.abs(z - H / 2) - H / 2, qx = Y + r, qz = Z + r; return Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - r; }
export function makeGrid(p: Params, h: number): Grid {
  const { W, H } = dims(p), no = Math.max(3, Math.round(p.eot / Math.min(h, p.eot / 3))), ox = Math.min(no, Math.max(3, Math.ceil(p.eot / h))), hm = 2 * h, /* 長邊中段電子密度變化緩慢，可用較粗間距（驗證 13 有加密比較） */ hl = (L: number) => (L > 16 ? Math.min(3.5 * h, Math.max(hm, L / 18)) : hm); let y: number[], z: number[];
  if (p.kind === 'dg') { y = [0]; z = join(uni(-p.eot, 0, ox), graded(0, H, h, hm), uni(H, H + p.eot, ox)); }
  else { y = join(uni(-W / 2 - p.eot, -W / 2, ox), graded(-W / 2, W / 2, h, hl(W)), uni(W / 2, W / 2 + p.eot, ox)); z = p.kind === 'gaa' ? join(uni(-p.eot, 0, ox), graded(0, H, h, hl(H)), uni(H, H + p.eot, ox)) : join([-6, -4.2, -2.8, -1.7, -0.9, -0.4, 0], graded(0, H, h, hl(H)), uni(H, H + p.eot, ox)); }
  const ny = y.length, nz = z.length, N = ny * nz, ey = Math.max(1, ny - 1), mat = new Uint8Array(ey * (nz - 1)), g: Grid = { ny, nz, N, y, z, mat, vol: new Float64Array(N), volSi: new Float64Array(N), gate: new Uint8Array(N), cy: [new Float64Array(N), new Float64Array(N)], cz: [new Float64Array(N), new Float64Array(N)], ex: new Float64Array(N), dist: new Float64Array(N), inSi: new Uint8Array(N), perim: wEff(p) };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ey; j++) {
    const yc = ny === 1 ? 0 : (y[j] + y[j + 1]) / 2, zc = (z[k] + z[k + 1]) / 2, d = sdf(p, yc, zc), box = p.kind === 'fin' && zc < 0, m = box ? 1 : d < 0 ? 0 : d < p.eot - 1e-9 ? 1 : 2; mat[k * ey + j] = m;
    const dy = ny === 1 ? 1 : y[j + 1] - y[j], dz = z[k + 1] - z[k], A = dy * dz, no4 = ny === 1 ? [k, k + 1] : [k * ny + j, k * ny + j + 1, (k + 1) * ny + j, (k + 1) * ny + j + 1], e = m === 0 ? EPS_SI : EPS_OX;
    for (const i of no4) { g.vol[i] += A / no4.length; if (m === 0) g.volSi[i] += A / no4.length; g.ex[i] += (e * A) / no4.length; if (m === 2) g.gate[i] = 1; }
    for (const q of [0, 1] as const) { if (q === 0 && m === 2) continue; if (ny === 1) g.cz[q][k] += e / dz; else { g.cy[q][no4[0]] += (e * dz) / 2 / dy; g.cy[q][no4[2]] += (e * dz) / 2 / dy; g.cz[q][no4[0]] += (e * dy) / 2 / dz; g.cz[q][no4[1]] += (e * dy) / 2 / dz; } }
  }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { const i = k * ny + j, top = k === nz - 1, bot = k === 0 && p.kind !== 'fin', side = ny > 1 && (j === 0 || j === ny - 1) && (p.kind !== 'fin' || z[k] >= -1e-9); if (top || bot || side) g.gate[i] = 1; g.dist[i] = Math.max(0, -sdf(p, y[j], z[k])); if (g.volSi[i] > 0) g.inSi[i] = 1; }
  return g;
}

/** 一組 (my, mz) 的 Schrödinger 算子；未知數 φ = ψ·√vol，H 為對稱帶狀矩陣 */
export interface Op { unk: Int32Array; n: number; b: number; H0: Float64Array; vb: Float64Array; cls: Cls[] }
/** 依鏡面對稱（左右；nanosheet 另含上下）拆出的 parity 區塊。x 為每個全域節點對應的代表點與係數 */
interface Cls { n: number; b: number; H0: Float64Array; rep: Int32Array; to: Int32Array; c: Float64Array }
export function makeOp(g: Grid, p: Pick<Params, 'wall' | 'phiB' | 'mox'>, my: number, mz: number): Op {
  const { ny, nz, N } = g, ey = Math.max(1, ny - 1), hard = p.wall === 'hard', ok = new Uint8Array(N).fill(1);
  if (hard) { for (let i = 0; i < N; i++) if (g.volSi[i] < g.vol[i] * (1 - 1e-9)) ok[i] = 0; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) if (k === 0 || k === nz - 1 || (ny > 1 && (j === 0 || j === ny - 1))) ok[k * ny + j] = 0; } else for (let i = 0; i < N; i++) if (g.gate[i] || i < ny) ok[i] = 0;
  const id = new Int32Array(N).fill(-1), unk: number[] = []; if (ny <= nz) for (let i = 0; i < N; i++) { if (ok[i]) { id[i] = unk.length; unk.push(i); } } else for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) { const i = k * ny + j; if (ok[i]) { id[i] = unk.length; unk.push(i); } }
  const n = unk.length, ty = new Float64Array(N), tz = new Float64Array(N), vb = new Float64Array(n);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ey; j++) { const m = g.mat[k * ey + j]; if (m === 2) continue; const iy = HB2 / (m ? p.mox : my), iz = HB2 / (m ? p.mox : mz), dz = g.z[k + 1] - g.z[k]; if (ny === 1) { tz[k] += iz / dz; continue; } const dy = g.y[j + 1] - g.y[j], a = k * ny + j; ty[a] += (iy * dz) / 2 / dy; ty[a + ny] += (iy * dz) / 2 / dy; tz[a] += (iz * dy) / 2 / dz; tz[a + 1] += (iz * dy) / 2 / dz; }
  let b = 0; for (let u = 0; u < n; u++) { const i = unk[u]; if ((i + 1) % ny && id[i + 1] >= 0) b = Math.max(b, Math.abs(id[i + 1] - u)); if (i + ny < N && id[i + ny] >= 0) b = Math.max(b, Math.abs(id[i + ny] - u)); }
  const w = b + 1, H0 = new Float64Array(n * w), off = (i: number, c: number, j: number) => { const u = id[i], v = id[j]; if (u >= 0) H0[u * w + b] += c / g.vol[i]; if (v >= 0) H0[v * w + b] += c / g.vol[j]; if (u >= 0 && v >= 0) H0[Math.max(u, v) * w + b - Math.abs(u - v)] -= c / Math.sqrt(g.vol[i] * g.vol[j]); };
  for (let i = 0; i < N; i++) { if (ny > 1 && (i + 1) % ny && ty[i]) off(i, ty[i], i + 1); if (i + ny < N && tz[i]) off(i, tz[i], i + ny); }
  if (!hard) for (let u = 0; u < n; u++) vb[u] = p.phiB * (1 - g.volSi[unk[u]] / g.vol[unk[u]]);
  return { unk: Int32Array.from(unk), n, b, H0, vb, cls: ny > 1 ? parity(g, unk, id, n, b, H0) : [] };
}
function parity(g: Grid, unk: number[], id: Int32Array, n: number, b: number, H0: Float64Array): Cls[] {
  const { ny, nz } = g, w = b + 1, sz = g.z.every((v, k) => Math.abs(v - g.z[0] + g.z[nz - 1 - k] - g.z[nz - 1]) < 1e-9) && g.mat.every((m, e) => m === g.mat[(nz - 2 - Math.floor(e / (ny - 1))) * (ny - 1) + (e % (ny - 1))]), cy = (ny - 1) / 2, cz = (nz - 1) / 2, out: Cls[] = [];
  for (let c = 0; c < (sz ? 4 : 2); c++) {
    const oy = (c & 1) === 1, oz = (c & 2) === 2, to = new Int32Array(n).fill(-1), sg = new Float64Array(n), sf = new Float64Array(n), rep: number[] = [];
    for (let u = 0; u < n; u++) { const i = unk[u], j = i % ny, k = (i - j) / ny; if (j > cy || (sz && k > cz) || (oy && j === cy) || (oz && k === cz)) continue; const r = rep.length, orb: [number, number][] = [[u, 1]]; if (j < cy) orb.push([id[k * ny + ny - 1 - j], oy ? -1 : 1]); if (sz && k < cz) for (const [x, s] of [...orb]) { const q = unk[x], jj = q % ny; orb.push([id[(nz - 1 - k) * ny + jj], oz ? -s : s]); } rep.push(u); for (const [x, s] of orb) { to[x] = r; sg[x] = s; sf[x] = Math.sqrt(orb.length); } }
    const m = rep.length, ent: [number, number, number][] = []; let bb = 0; for (let r = 0; r < m; r++) { const u = rep[r], add = (v: number, h: number) => { if (!h || to[v] < 0 || to[v] > r) return; ent.push([r, to[v], (sg[v] * h * sf[u]) / sf[v]]); bb = Math.max(bb, r - to[v]); }; for (let v = Math.max(0, u - b); v <= u; v++) add(v, H0[u * w + v - u + b]); for (let v = u + 1; v <= Math.min(n - 1, u + b); v++) add(v, H0[v * w + u - v + b]); }
    const H = new Float64Array(m * (bb + 1)); for (const [r, q, h] of ent) H[r * (bb + 1) + q - r + bb] += h; out.push({ n: m, b: bb, H0: H, rep: Int32Array.from(rep), to, c: sg.map((v, i) => (sf[i] ? v / sf[i] : 0)) });
  } return out;
}
const direct = (o: { n: number; b: number; H0: Float64Array }, pot: (u: number) => number, k: number): Eig => { const H = o.H0.slice(), w = o.b + 1; let lo = Infinity; for (let u = 0; u < o.n; u++) { const v = pot(u); lo = Math.min(lo, v); H[u * w + o.b] += v; } return lowest(H, o.n, o.b, k, lo); };
/** 最低 k 個 subband。U 必須具有截面本身的鏡面對稱（Poisson 解自動滿足） */
export function solveOp(o: Op, U: ArrayLike<number>, k: number): Eig {
  const pot = (u: number) => U[o.unk[u]] + o.vb[u]; k = Math.min(k, o.n); if (!o.cls.length) return direct(o, pot, k);
  for (let kk = Math.ceil(k / o.cls.length) + 3; ; kk = Math.ceil(kk * 1.4) + 1) {
    const e = o.cls.map((c) => direct(c, (r) => pot(c.rep[r]), Math.min(kk, c.n))), all = e.flatMap((q, c) => q.vec.map((v, j) => ({ E: q.val[j], v, c }))).sort((a, b) => a.E - b.E), full = o.cls.every((c) => kk >= c.n), lim = Math.min(...e.map((q, c) => (q.vec.length >= o.cls[c].n ? Infinity : q.val[q.val.length - 1]))), res = Math.max(...e.map((q) => q.res)); // 每個區塊都解到 lim 以下才算完整
    if (!isFinite(res)) return { val: new Float64Array(0), vec: [], res }; const good = all.filter((q) => q.E <= lim).slice(0, k); if (good.length < k && !full) continue;
    return { val: Float64Array.from(good, (q) => q.E), res, vec: good.map((q) => { const c = o.cls[q.c], x = new Float64Array(o.n); for (let i = 0; i < o.n; i++) if (c.to[i] >= 0) x[i] = c.c[i] * q.v[c.to[i]]; return x; }) };
  }
}

export interface Subband { v: number; E: number; /** 線密度（nm⁻¹；double-gate 為 nm⁻²） */ N: number; phi: Float64Array; op: number }
export interface Metrics { Ntot: number; peakDist: number; centroid: number; ratio: number; nPeak: number; nMid: number }
export interface SectionState { ok: boolean; iter: number; dU: number; Vgs: number; U: Float64Array; n: Float64Array; q: Float64Array; subs: Subband[]; m: Metrics; trunc: number }
/** 每個 valley 對應的 Schrödinger 算子（質量組合相同者共用） */
export function valleyOps(g: Grid, p: Params) { const key: string[] = [], ops: Op[] = [], bv = bandsOf(p), of = bv.map((b) => { const v = VALLEYS[b]; const my = g.ny === 1 ? 0 : v.my, s = `${my}/${v.mz}`; let i = key.indexOf(s); if (i < 0) { i = key.length; key.push(s); ops.push(makeOp(g, p, v.my, v.mz)); } return i; }); return { ops, of, bv }; }
/** 平衡態 subband 密度（含 degeneracy）與導數；η = (μ − E)/kT */
export const subDens = (dg: boolean, v: number, eta: number) => { const V = VALLEYS[v], g = GS * V.gv; return dg ? g * n1d(V.mx) * n1d(V.my) * F0(eta) : g * n1d(V.mx) * Fm(eta); };
const dSub = (dg: boolean, v: number, eta: number) => { const V = VALLEYS[v], g = GS * V.gv; return dg ? g * n1d(V.mx) * n1d(V.my) * fd(-eta) : g * n1d(V.mx) * dFm(eta); };

/** 2D Poisson 的 Newton 步：K U − b − C·Q(U) = 0（U 為電子位能，C = q/ε0；Q 為每節點電子數） */
class Poisson2D { private map: Int32Array; readonly unk: number[] = []; private b = 0; private K: Float64Array;
  constructor(private g: Grid) { const { ny, nz, N } = g; this.map = new Int32Array(N).fill(-1); const put = (i: number) => { if (!g.gate[i]) { this.map[i] = this.unk.length; this.unk.push(i); } }; if (ny <= nz) for (let i = 0; i < N; i++) put(i); else for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) put(k * ny + j); this.unk.forEach((i, u) => { for (const j of this.nb(i)) if (this.map[j[0]] >= 0) this.b = Math.max(this.b, u - this.map[j[0]]); }); const w = this.b + 1; this.K = new Float64Array(this.unk.length * w); this.unk.forEach((i, u) => { for (const [j, c] of this.nb(i)) { this.K[u * w + this.b] += c; const v = this.map[j]; if (v >= 0 && v < u) this.K[u * w + this.b - (u - v)] -= c; } }); }
  private nb(i: number): [number, number][] { const { ny, N } = this.g, cy = this.g.cy[0], cz = this.g.cz[0], r: [number, number][] = []; if (ny > 1) { if ((i + 1) % ny && cy[i]) r.push([i + 1, cy[i]]); if (i % ny && cy[i - 1]) r.push([i - 1, cy[i - 1]]); } if (i + ny < N && cz[i]) r.push([i + ny, cz[i]]); if (i >= ny && cz[i - ny]) r.push([i - ny, cz[i - ny]]); return r; }
  solve(U: Float64Array, charge: (U: Float64Array, q: Float64Array, d: Float64Array) => void, tol = 1e-9): boolean {
    const n = this.unk.length, w = this.b + 1, q = new Float64Array(this.g.N), d = new Float64Array(this.g.N), r = new Float64Array(n);
    for (let it = 0; it < 60; it++) { q.fill(0); d.fill(0); charge(U, q, d); const J = this.K.slice(); for (let u = 0; u < n; u++) { const i = this.unk[u]; let s = QE0 * q[i]; for (const [j, c] of this.nb(i)) s += c * (U[j] - U[i]); r[u] = s; J[u * w + this.b] -= QE0 * d[i]; } if (!bandChol(J, n, this.b)) return false; bandSolve(J, n, this.b, r); let m = 0; for (let u = 0; u < n; u++) m = Math.max(m, Math.abs(r[u])); if (!isFinite(m)) return false; const k = m > 0.3 ? 0.3 / m : 1; for (let u = 0; u < n; u++) U[this.unk[u]] += k * r[u]; if (m < tol) return true; } return false; } }

function metrics(g: Grid, p: Params, q: Float64Array, n: Float64Array): Metrics {
  let Q = 0, c = 0, pk = 0, pd = 0; const { H } = dims(p); for (let i = 0; i < g.N; i++) { Q += q[i]; c += q[i] * g.dist[i]; if (g.inSi[i] && n[i] > pk) { pk = n[i]; pd = g.dist[i]; } }
  // 沿厚度（fin 為寬度）方向通過中心的切線：以拋物線細化峰值位置
  const cut = cutLine(g, p, n); let k = 0; for (let i = 0; i < cut.x.length; i++) if (cut.v[i] > cut.v[k] * (1 + 1e-9)) k = i; const L = p.kind === 'fin' ? p.finW : H, x = cut.x, v = cut.v; let xp = x[k]; if (k > 0 && k < x.length - 1) { const a = x[k - 1], b = x[k], d = x[k + 1], A = (v[k] - v[k - 1]) / (b - a), B = (v[k + 1] - v[k]) / (d - b), C = (B - A) / (d - a); if (C < 0) xp = (a + b) / 2 - A / (2 * C); } pd = Math.min(xp, L - xp);
  const mid = at(cut.x, cut.v, L / 2); return { Ntot: Q, peakDist: Math.max(0, pd), centroid: Q > 0 ? c / Q : NaN, ratio: v[k] > 0 ? mid / v[k] : NaN, nPeak: pk, nMid: mid };
}
export const at = (x: number[], v: ArrayLike<number>, t: number) => { let i = 0; while (i < x.length - 2 && x[i + 1] < t) i++; return v[i] + ((v[i + 1] - v[i]) * (t - x[i])) / (x[i + 1] - x[i]); };
/** 通過截面中心、沿最薄方向的切線；座標 0 為界面 */
export function cutLine(g: Grid, p: Params, n: ArrayLike<number>): { x: number[]; v: number[] } {
  const { H } = dims(p), x: number[] = [], v: number[] = [], near = (a: number[], t: number) => { let b = 0; a.forEach((q, i) => { if (Math.abs(q - t) < Math.abs(a[b] - t)) b = i; }); return b; };
  if (p.kind === 'fin') { const k = near(g.z, H / 2); g.y.forEach((y, j) => { if (Math.abs(y) <= p.finW / 2 + 1e-9) { x.push(y + p.finW / 2); v.push(n[k * g.ny + j]); } }); } else { const j = g.ny === 1 ? 0 : near(g.y, 0); g.z.forEach((z, k) => { if (z > -1e-9 && z < H + 1e-9) { x.push(z); v.push(n[k * g.ny + j]); } }); }
  return { x, v };
}
export class Section {
  readonly g: Grid; private P: Poisson2D; readonly ops: Op[]; readonly of: number[]; readonly bv: number[]; private nb: number; private k: number[]; readonly dg: boolean;
  constructor(readonly p: Params, h: number) { this.g = makeGrid(p, h); this.P = new Poisson2D(this.g); const o = valleyOps(this.g, p); this.ops = o.ops; this.of = o.of; this.bv = o.bv; this.nb = nBand(p); this.dg = p.kind === 'dg'; this.k = this.ops.map(() => (this.dg ? 6 : 8)); }
  private start(Vgs: number, U0?: Float64Array) { const Ug = flat0(this.p) - Vgs, U = U0 ? U0.slice() : new Float64Array(this.g.N).fill(Ug); for (let i = 0; i < this.g.N; i++) if (this.g.gate[i]) U[i] = Ug; return U; }
  classical(Vgs: number, U0?: Float64Array): SectionState { const NC = this.nb, g = this.g, U = this.start(Vgs, U0), ok = this.P.solve(U, (u, q, d) => { for (let i = 0; i < g.N; i++) if (g.volSi[i]) { const e = -u[i] / KT; q[i] = NC * Fp(e) * g.volSi[i]; d[i] = (-NC * dFp(e) * g.volSi[i]) / KT; } }), n = new Float64Array(g.N), q = new Float64Array(g.N); for (let i = 0; i < g.N; i++) if (g.volSi[i]) { n[i] = NC * Fp(-U[i] / KT); q[i] = n[i] * g.volSi[i]; } return { ok, iter: 1, dU: 0, Vgs, U, n, q, subs: [], m: metrics(g, this.p, q, n), trunc: 0 }; }
  *quantum(Vgs: number, from?: SectionState): Generator<{ iter: number; dU: number }, SectionState> {
    const g = this.g, dg = this.dg, N = g.N, U = from ? this.start(Vgs, from.U) : this.classical(Vgs).U; let subs: Subband[] = [], ok = false, dU = Infinity, iter = 0, trunc = 0;
    for (iter = 1; iter <= 60; iter++) {
      const eig: Eig[] = []; const need = new Uint8Array(this.ops.length).fill(1); for (let tries = 0; tries < 8; tries++) { this.ops.forEach((o, i) => { if (need[i]) eig[i] = solveOp(o, U, this.k[i]); }); if (eig.some((e) => !e.vec.length || e.res > 1e-5)) return this.pack(Vgs, U, subs, false, iter, Infinity, 1); subs = []; this.of.forEach((o, iv) => { const v = this.bv[iv];  eig[o].vec.forEach((phi, j) => subs.push({ v, E: eig[o].val[j], N: subDens(dg, v, -eig[o].val[j] / KT), phi, op: o })); }); const tot = subs.reduce((a, s) => a + s.N, 0); let more = false; trunc = 0; const grow = new Uint8Array(this.ops.length); this.of.forEach((o, iv) => { const v = this.bv[iv], l = subs.filter((s) => s.v === v), t = l[l.length - 1].N / tot; trunc = Math.max(trunc, t); if (t > 1e-5 && this.k[o] < Math.min(this.ops[o].n, 60)) { more = true; grow[o] = 1; } }); if (!more) break; this.k = this.k.map((k, i) => (grow[i] ? Math.min(60, this.ops[i].n, Math.ceil(k * 1.5)) : k)); need.set(grow); }
      const old = U.slice();
      const sq = subs.map((s) => s.phi.map((x) => x * x)), good = this.P.solve(U, (u, q, d) => { for (let s = 0; s < subs.length; s++) { const S = subs[s], o = this.ops[S.op], f = sq[s], k = S.E / KT; if (S.N < 1e-12) continue; for (let a = 0; a < o.n; a++) { const i = o.unk[a], e = -k - (u[i] - old[i]) / KT; q[i] += f[a] * subDens(dg, S.v, e); d[i] -= (f[a] * dSub(dg, S.v, e)) / KT; } } });
      if (!good) return this.pack(Vgs, U, subs, false, iter, Infinity, trunc); dU = 0; for (let i = 0; i < N; i++) dU = Math.max(dU, Math.abs(U[i] - old[i])); if (dU < 1e-6) { ok = true; break; } yield { iter, dU };
    }
    return this.pack(Vgs, U, subs, ok, iter, dU, trunc);
  }
  private pack(Vgs: number, U: Float64Array, subs: Subband[], ok: boolean, iter: number, dU: number, trunc: number): SectionState { const g = this.g, q = new Float64Array(g.N), n = new Float64Array(g.N); for (const s of subs) { const o = this.ops[s.op]; for (let a = 0; a < o.n; a++) q[o.unk[a]] += s.N * s.phi[a] * s.phi[a]; } for (let i = 0; i < g.N; i++) n[i] = q[i] / g.vol[i]; return { ok, iter, dU, Vgs, U, n, q, subs: subs.sort((a, b) => a.E - b.E), m: metrics(g, this.p, q, n), trunc }; }
  /** 找出總電荷等於 target 的 V_GS（古典） */
  classicalAt(target: number, v0: number): SectionState | null { let a = v0 - 0.5, b = v0 + 0.5, s: SectionState | null = null; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; s = this.classical(m, s?.U); if (!s.ok) return null; const r = s.m.Ntot / target; if (Math.abs(r - 1) < 1e-7) return s; if (r > 1) b = m; else a = m; } return s && Math.abs(s.m.Ntot / target - 1) < 1e-4 ? s : null; }
}
export const drain = <T>(g: Generator<unknown, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
