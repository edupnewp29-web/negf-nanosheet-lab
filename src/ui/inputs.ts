import { ELEC, HOLE, isP, LIMITS, PRESETS, type Kind, type Params } from '../physics/params';
import { h, rich } from './dom';
export interface NumOpt { unit: string; k?: number; range?: [number, number]; log?: boolean; min?: number; max?: number; hint?: string }
let seq = 0; const uid = () => `f${++seq}`, SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** 1e5 以上改用科學記號，例如 1.5×10²⁰ */
const show = (v: number) => { if (Math.abs(v) < 1e5) return String(+v.toPrecision(5)); const [m, e] = v.toExponential(4).split('e+'); return `${+m}×10${[...e].map((c) => SUP[+c]).join('')}`; };
/** 接受 1e20、1x10^20、1×10²⁰；清空或不合格式回傳 NaN */
export const parseNum = (t: string) => { const s = t.trim().replace(/[−–]/g, '-').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (q) => `^${[...q].map((c) => SUP.indexOf(c)).join('')}`).replace(/\s*[×xX*]\s*10\s*\^\s*/, 'e').replace(/^10\s*\^\s*/, '1e'); return s === '' ? NaN : Number(s); };
/** 數值欄位＋滑桿；k 為顯示單位換算 */
export function num(label: string, v: number, o: NumOpt, on: (v: number) => void): HTMLElement {
  const k = o.k ?? 1, id = uid(), err = h('small', { class: 'err', role: 'alert' }), i = h('input', { class: 'num', id, inputmode: (o.min ?? -1) < 0 ? 'text' : 'decimal', autocomplete: 'off', value: show(v / k) }); err.hidden = true;
  const r = o.range && h('input', { type: 'range', 'aria-label': label.replace('_', ' '), min: 0, max: 1000, step: 1 }), pos = (x: number) => { const [a, b] = o.range!; return Math.round(1000 * Math.max(0, Math.min(1, o.log ? Math.log(x / a) / Math.log(b / a) : (x - a) / (b - a)))); }, paint = (x: number) => { if (r) { r.value = String(pos(x)); r.style.setProperty('--f', `${pos(x) / 10}%`); } };
  const commit = () => { const x = parseNum(i.value), bad = !isFinite(x) ? '請輸入數字' : o.min !== undefined && x < o.min ? `不可小於 ${show(o.min)}` : o.max !== undefined && x > o.max ? `不可大於 ${show(o.max)}` : ''; err.textContent = bad; err.hidden = !bad; i.setAttribute('aria-invalid', String(!!bad)); if (bad) return; paint(x); on(x * k); };
  i.addEventListener('input', commit); r?.addEventListener('input', () => { const [a, b] = o.range!, t = +r.value / 1000, x = o.log ? a * (b / a) ** t : a + (b - a) * t; i.value = show(+x.toPrecision(3)); commit(); }); i.addEventListener('change', () => { const x = parseNum(i.value); if (isFinite(x) && Math.abs(x) >= 1e5) i.value = show(x); }); paint(v / k);
  return h('div', { class: 'row' }, h('label', { class: 'nm', for: id, title: o.hint }, rich(label)), h('span', { class: 'val' }, i, h('em', {}, o.unit)), r, err);
}
export function sel<T extends string>(label: string, v: T, opts: readonly (readonly [T, string])[], on: (v: T) => void): HTMLElement { const id = uid(), s = h('select', { id, onchange: () => on(s.value as T) }, ...opts.map(([k, n]) => h('option', { value: k, selected: k === v }, n))) as HTMLSelectElement; return h('div', { class: 'row' }, h('label', { class: 'nm', for: id }, label), s); }
export const download = (name: string, text: string, type: string) => { const u = URL.createObjectURL(new Blob([text], { type })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
export const pick = (on: (t: string) => void) => { const i = h('input', { type: 'file', accept: '.json,application/json', onchange: () => { const f = i.files?.[0]; if (f) void f.text().then(on); i.remove(); } }) as HTMLInputElement; i.hidden = true; document.body.append(i); i.click(); };
export class Inputs {
  readonly el = h('div'); preset = 'gaa'; private note = h('p', { class: 'hint' }); private box = h('div', { class: 'preset' });
  constructor(private get: () => Params, private change: () => void, private load: (id: string) => void) {}
  private touch = () => { if (this.preset) { this.get().name = `自訂 ${this.get().name.replace(/^自訂 /, '')}`.slice(0, 60); this.preset = ''; this.presets(); } this.change(); };
  private presets() { this.box.replaceChildren(...PRESETS.map((q) => h('button', { class: q.id === this.preset ? 'on' : '', 'aria-pressed': String(q.id === this.preset), onclick: () => this.load(q.id) }, q.name))); this.note.replaceChildren(rich(PRESETS.find((q) => q.id === this.preset)?.note ?? '範例只使用公開教科書參數；幾何、EOT、摻雜與 work function 為教學假設，不代表任何公司製程。')); }
  draw() {
    const p = this.get(), P = isP(p), t = this.touch, L = LIMITS, n = (label: string, k: keyof typeof LIMITS, unit: string, range: [number, number], hint?: string, scale = 1, log = false) => num(label, p[k], { unit, k: scale, range, log, min: L[k][0] / scale, max: L[k][1] / scale, hint }, (v) => { p[k] = v; t(); }); this.presets();
    this.el.replaceChildren(h('h3', {}, '範例'), this.box, this.note,
      h('details', { open: true }, h('summary', {}, '結構'), sel<Kind>('類型', p.kind, [['dg', 'Double-gate（1D 厚度）'], ['fin', 'FinFET（三面 gate）'], ['gaa', 'Nanosheet GAA（四面）']], (v) => { p.kind = v; p.name = v === 'dg' ? 'Double-gate' : v === 'fin' ? 'FinFET' : 'Nanosheet GAA'; this.preset = 'x'; t(); this.draw(); }),
        sel('載子', P ? 'p' : 'n', [['n', '電子（n-type）'], ['p', '電洞（p-type，只看趨勢）']], (v) => { Object.assign(p, v === 'p' ? HOLE : ELEC); t(); this.draw(); }),
        ...(p.kind === 'fin' ? [n('Fin width', 'finW', 'nm', [3, 12]), n('Fin height', 'finH', 'nm', [10, 55])] : p.kind === 'gaa' ? [n('Sheet 厚度', 't', 'nm', [3, 10]), n('Sheet width', 'w', 'nm', [5, 40])] : [n('Body 厚度', 't', 'nm', [3, 12])]), p.kind !== 'dg' && n('Corner radius', 'r', 'nm', [0, 3], '超過短邊一半時自動取上限'), n('EOT', 'eot', 'nm', [0.6, 2], '以 ε = 3.9 的等效 oxide 計算'), n('L_g', 'lg', 'nm', [5, 30])),
      h('details', { open: true }, h('summary', {}, '偏壓與 gate'), n(P ? 'V_SG' : 'V_GS', 'vgs', 'V', [0, 0.8]), n(P ? 'V_SD' : 'V_DS', 'vds', 'V', [0, 0.8]), n('Work function', 'phiM', 'eV', [4.1, 4.9]), n('S/D 摻雜', 'nsd', 'cm⁻³', [1e19, 3e20], `${P ? 'p' : 'n'}-type，假設完全游離、abrupt junction`, 1, true)),
      h('details', {}, h('summary', {}, 'Si／oxide 界面'), sel('邊界', p.wall, [['hard', 'Hard wall（ψ = 0）'], ['finite', 'Finite barrier（滲入 oxide）']], (v) => { p.wall = v; t(); this.draw(); }), p.wall === 'finite' && n('Barrier 高度', 'phiB', 'eV', [2, 5], P ? 'Si/SiO₂ 電洞 barrier 約 4.6 eV：Taur & Ning 2nd ed.' : 'Si/SiO₂ 導帶差 3.1 eV：Taur & Ning 2nd ed.'), p.wall === 'finite' && n('Oxide 有效質量', 'mox', 'm0', [0.2, 0.9], '0.42 m0：Sze 3rd ed. 習題採用值'), h('p', { class: 'hint' }, P ? '電洞 barrier 4.6 eV（Taur & Ning 第 2 版）；oxide 有效質量 0.42 m0 沿用電子值，屬教學假設。' : 'Barrier 3.1 eV（Taur & Ning 第 2 版）；oxide 有效質量 0.42 m0（Sze 第 3 版習題所用值）。')));
  }
}
