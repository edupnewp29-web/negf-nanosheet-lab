/** 帶狀 Cholesky：A 為 SPD，下三角以 [i*(b+1) + (j − i + b)] 儲存 */
export function bandChol(a: Float64Array, n: number, b: number): boolean {
  const w = b + 1;
  for (let i = 0; i < n; i++) { const j0 = Math.max(0, i - b), ri = i * w + b - i; for (let j = j0; j <= i; j++) { const rj = j * w + b - j; let s = a[ri + j]; for (let k = Math.max(j0, j - b); k < j; k++) s -= a[ri + k] * a[rj + k]; if (j < i) a[ri + j] = s * a[rj + j]; else { if (!(s > 0)) return false; a[ri + i] = 1 / Math.sqrt(s); } } }
  return true; // 對角存倒數
}
export function bandSolve(L: Float64Array, n: number, b: number, x: Float64Array): void {
  const w = b + 1;
  for (let i = 0; i < n; i++) { const r = i * w + b - i; let s = x[i]; for (let k = Math.max(0, i - b); k < i; k++) s -= L[r + k] * x[k]; x[i] = s * L[r + i]; }
  for (let i = n - 1; i >= 0; i--) { const r = i * w + b - i, v = (x[i] *= L[r + i]); for (let k = Math.max(0, i - b); k < i; k++) x[k] -= L[r + k] * v; }
}
/** 對稱矩陣全部特徵值與特徵向量（Householder + implicit QL）。vec[i*n + j]：第 j 個向量的第 i 個分量，由小到大 */
export function eigSym(A: Float64Array, n: number): { val: Float64Array; vec: Float64Array } {
  const V = A.slice(), d = new Float64Array(n), e = new Float64Array(n); for (let j = 0; j < n; j++) d[j] = V[(n - 1) * n + j];
  for (let i = n - 1; i > 0; i--) {
    let sc = 0, h = 0; for (let k = 0; k < i; k++) sc += Math.abs(d[k]);
    if (sc === 0) { e[i] = d[i - 1]; for (let j = 0; j < i; j++) { d[j] = V[(i - 1) * n + j]; V[i * n + j] = 0; V[j * n + i] = 0; } }
    else {
      for (let k = 0; k < i; k++) { d[k] /= sc; h += d[k] * d[k]; } let f = d[i - 1], g = Math.sqrt(h); if (f > 0) g = -g; e[i] = sc * g; h -= f * g; d[i - 1] = f - g; for (let j = 0; j < i; j++) e[j] = 0;
      for (let j = 0; j < i; j++) { f = d[j]; V[j * n + i] = f; g = e[j] + V[j * n + j] * f; for (let k = j + 1; k <= i - 1; k++) { g += V[k * n + j] * d[k]; e[k] += V[k * n + j] * f; } e[j] = g; }
      f = 0; for (let j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; } const hh = f / (h + h); for (let j = 0; j < i; j++) e[j] -= hh * d[j];
      for (let j = 0; j < i; j++) { f = d[j]; g = e[j]; for (let k = j; k <= i - 1; k++) V[k * n + j] -= f * e[k] + g * d[k]; d[j] = V[(i - 1) * n + j]; V[i * n + j] = 0; }
    } d[i] = h;
  }
  for (let i = 0; i < n - 1; i++) { V[(n - 1) * n + i] = V[i * n + i]; V[i * n + i] = 1; const h = d[i + 1]; if (h !== 0) { for (let k = 0; k <= i; k++) d[k] = V[k * n + i + 1] / h; for (let j = 0; j <= i; j++) { let g = 0; for (let k = 0; k <= i; k++) g += V[k * n + i + 1] * V[k * n + j]; for (let k = 0; k <= i; k++) V[k * n + j] -= g * d[k]; } } for (let k = 0; k <= i; k++) V[k * n + i + 1] = 0; }
  for (let j = 0; j < n; j++) { d[j] = V[(n - 1) * n + j]; V[(n - 1) * n + j] = 0; } V[(n - 1) * n + n - 1] = 1; e[0] = 0;
  // 轉置：讓 QL 的旋轉沿連續記憶體進行
  const W = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) W[j * n + i] = V[i * n + j];
  for (let i = 1; i < n; i++) e[i - 1] = e[i]; e[n - 1] = 0; let f = 0, tst = 0;
  for (let l = 0; l < n; l++) {
    tst = Math.max(tst, Math.abs(d[l]) + Math.abs(e[l])); let m = l; while (m < n && Math.abs(e[m]) > 2.3e-16 * tst) m++;
    if (m > l) for (let it = 0; it < 80; it++) {
      let g = d[l], p = (d[l + 1] - g) / (2 * e[l]), r = Math.hypot(p, 1); if (p < 0) r = -r; d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r); const dl1 = d[l + 1]; let h = g - d[l]; for (let i = l + 2; i < n; i++) d[i] -= h; f += h;
      p = d[m]; let c = 1, c2 = c, c3 = c; const el1 = e[l + 1]; let s = 0, s2 = 0;
      for (let i = m - 1; i >= l; i--) { c3 = c2; c2 = c; s2 = s; g = c * e[i]; h = c * p; r = Math.hypot(p, e[i]); e[i + 1] = s * r; s = e[i] / r; c = p / r; p = c * d[i] - s * g; d[i + 1] = h + s * (c * g + s * d[i]); const a = i * n, b = a + n; for (let k = 0; k < n; k++) { h = W[b + k]; W[b + k] = s * W[a + k] + c * h; W[a + k] = c * W[a + k] - s * h; } }
      p = (-s * s2 * c3 * el1 * e[l]) / dl1; e[l] = s * p; d[l] = c * p; if (Math.abs(e[l]) <= 2.3e-16 * tst) break;
    } d[l] += f; e[l] = 0;
  }
  const o = Array.from(d, (_, i) => i).sort((a, b) => d[a] - d[b]), val = new Float64Array(n), vec = new Float64Array(n * n); o.forEach((k, j) => { val[j] = d[k]; for (let i = 0; i < n; i++) vec[i * n + j] = W[k * n + i]; }); return { val, vec };
}
export interface Eig { val: Float64Array; vec: Float64Array[]; res: number }
/** 帶狀對稱矩陣 H（同上儲存）的最低 k 個特徵對：shift-invert block Krylov ＋ Rayleigh–Ritz。block 大小 3 可處理重根 */
export function lowest(H: Float64Array, n: number, b: number, k: number, floor: number): Eig {
  const w = b + 1; k = Math.min(k, n);
  if (n <= 48) { const A = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = Math.max(0, i - b); j <= i; j++) A[i * n + j] = A[j * n + i] = H[i * w + j - i + b]; const r = eigSym(A, n); return { val: r.val.slice(0, k), vec: Array.from({ length: k }, (_, j) => Float64Array.from({ length: n }, (_, i) => r.vec[i * n + j])), res: 0 }; }
  const mul = (x: Float64Array) => { const y = new Float64Array(n); for (let i = 0; i < n; i++) { const r = i * w + b - i, xi = x[i]; let s = H[r + i] * xi; for (let j = Math.max(0, i - b); j < i; j++) { const h = H[r + j]; if (h !== 0) { s += h * x[j]; y[j] += h * xi; } } y[i] += s; } return y; };
  // shift 取最小位能（floor）稍下方：動能算子半正定，故 H − shift 必為 SPD
  const lo = floor - 2e-3;
  const L = H.slice(); for (let i = 0; i < n; i++) L[i * w + b] -= lo; if (!bandChol(L, n, b)) return { val: new Float64Array(0), vec: [], res: Infinity };
  const V: Float64Array[] = [], add = (x: Float64Array) => { const n0 = norm(x); for (let p = 0; p < 2; p++) for (const v of V) { let s = 0; for (let i = 0; i < n; i++) s += v[i] * x[i]; for (let i = 0; i < n; i++) x[i] -= s * v[i]; } const nn = norm(x); if (!(nn > 1e-10 * n0)) return false; for (let i = 0; i < n; i++) x[i] /= nn; V.push(x); return true; };
  let seed = 12345; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5, M0 = Math.max(k + 14, Math.round(1.9 * k) + 12); let last: Eig = { val: new Float64Array(0), vec: [], res: Infinity };
  for (let cyc = 0; cyc < 5; cyc++) {
    V.length = 0; const M = Math.min(n, Math.round(M0 * 1.5 ** cyc)); for (let i = 0; i < 3; i++) add(Float64Array.from({ length: n }, rnd));
    for (let q = 0; V.length < M && q < V.length; q++) { const x = V[q].slice(); bandSolve(L, n, b, x); add(x); }
    const m = V.length, HV = V.map(mul), A = new Float64Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) { let s = 0; const a = V[i], c = HV[j]; for (let q = 0; q < n; q++) s += a[q] * c[q]; A[i * m + j] = A[j * m + i] = s; }
    const r = eigSym(A, m), vec: Float64Array[] = []; let res = 0; const kk = Math.min(k, m);
    for (let j = 0; j < kk; j++) { const x = new Float64Array(n), hx = new Float64Array(n); for (let q = 0; q < m; q++) { const c = r.vec[q * m + j], v = V[q], h = HV[q]; for (let i = 0; i < n; i++) { x[i] += c * v[i]; hx[i] += c * h[i]; } } let e = 0; for (let i = 0; i < n; i++) e = Math.max(e, Math.abs(hx[i] - r.val[j] * x[i])); res = Math.max(res, e); vec.push(x); }
    last = { val: r.val.slice(0, kk), vec, res }; if (res < 1e-7) break; // 未收斂：加大子空間重算
  }
  return last;
}
const norm = (x: Float64Array) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s); };
