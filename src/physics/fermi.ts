/** Fermi–Dirac 積分（正規化：η → −∞ 時 F_j → e^η）。建表後以 ln F 的 cubic Hermite 內插 */
const A = -20, B = 80, H = 0.05, N = Math.round((B - A) / H) + 1;
interface Tab { y: Float64Array; d: Float64Array }
/** 以 x = u² 代換；被積函數為 u 的平滑偶函數，trapezoid 指數收斂 */
function quad(eta: number) {
  const h = 0.05, U = Math.sqrt(Math.max(eta, 0) + 42); let m3 = 0, m1 = 0, p1 = 0;
  for (let u = 0; u <= U; u += h) { const e = u * u - eta, f = e > 700 ? 0 : 1 / (1 + Math.exp(e)), w = u === 0 ? 0.5 : 1; m1 += w * f; p1 += w * u * u * f; m3 += w * f * (1 - f); }
  const c = (2 * h) / Math.sqrt(Math.PI); return { m3: c * m3, m1: c * m1, p1: 2 * c * p1 };
}
const tm: Tab = { y: new Float64Array(N), d: new Float64Array(N) }, tp: Tab = { y: new Float64Array(N), d: new Float64Array(N) };
for (let i = 0; i < N; i++) { const q = quad(A + i * H); tm.y[i] = Math.log(q.m1); tm.d[i] = q.m3 / q.m1; tp.y[i] = Math.log(q.p1); tp.d[i] = q.m1 / q.p1; }
function look(t: Tab, x: number, der: boolean): number {
  if (x <= A) return der ? 1 : Math.exp(Math.max(-700, x)); const s = Math.min(N - 1.000001, (x - A) / H), i = s | 0, u = s - i, y0 = t.y[i], y1 = t.y[i + 1], a = t.d[i] * H, b = t.d[i + 1] * H;
  if (der) return (6 * u * (u - 1) * (y0 - y1) + (1 - u) * (1 - 3 * u) * a + u * (3 * u - 2) * b) / H; // d lnF/dη
  return Math.exp((1 + 2 * u) * (1 - u) * (1 - u) * y0 + u * (1 - u) * (1 - u) * a + u * u * (3 - 2 * u) * y1 + u * u * (u - 1) * b);
}
export const Fm = (x: number) => look(tm, x, false); // F_{-1/2}
export const Fp = (x: number) => look(tp, x, false); // F_{1/2}
export const dFm = (x: number) => look(tm, x, false) * look(tm, x, true);
export const dFp = (x: number) => look(tp, x, false) * look(tp, x, true);
export const F0 = (x: number) => (x > 40 ? x : Math.log1p(Math.exp(x)));
export const fd = (x: number) => (x > 700 ? 0 : 1 / (1 + Math.exp(x)));
/** F_{1/2} 的反函數 */
export function invFp(v: number): number { if (!(v > 0)) return -700; if (v < 1e-8) return Math.log(v); let x = v < 1 ? Math.log(v) : (v * 0.75 * Math.sqrt(Math.PI)) ** (2 / 3); for (let i = 0; i < 40; i++) { const F = Fp(x), d = Math.log(F / v) / look(tp, x, true); x -= d; if (Math.abs(d) < 1e-12 * (1 + Math.abs(x))) break; } return x; }
