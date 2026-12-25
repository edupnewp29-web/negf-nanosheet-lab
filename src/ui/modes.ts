import { Plot } from '../charts/plot';
import { LESSONS, type Task } from '../content/lessons';
import { PRESETS, type Params, wEff, dims } from '../physics/params';
import { SectionView } from './views';
import type { CompareRow } from '../solver/jobs';
import { VALIDATIONS } from '../solver/validation';
import type { SolverClient } from '../worker/client';
import type { ValGroup } from '../worker/protocol';
import { h, rich, store, tex } from './dom';
const COL = ['--s1', '--s2', '--s3', '--s4', '--s5'], f = (v: number | undefined, d = 2) => (v !== undefined && isFinite(v) ? v.toFixed(d) : '—');
export class CompareView {
  readonly el = h('div'); private list: Params[]; private rows: (CompareRow | undefined)[] = []; private msg = ''; private plot = new Plot(); private maps = h('div', { class: 'maps' }); private views = new Map<number, [SectionView, SectionView]>(); private body = h('div'); shown = false; private dirty = true;
  constructor(private c: SolverClient, private cur: () => Params, private load: (p: Params) => void) { this.list = ['dg', 'fin', 'gaa'].map((i) => PRESETS.find((p) => p.id === i)!.make()); try { const s = JSON.parse(store.get('cmp') ?? 'null'); if (Array.isArray(s) && s.length && s.length <= 5) this.list = s; } catch { /* 忽略損壞的紀錄 */ } }
  add() { if (this.list.length >= 5) { this.msg = '最多比較 5 組，請先移除一組'; this.draw(); return; } this.list.push(structuredClone(this.cur())); this.run(true); }
  run(force = false) { if (force) this.dirty = true; if (!this.shown || !this.dirty) { this.draw(); return; } this.dirty = false; store.set('cmp', JSON.stringify(this.list)); this.rows = this.list.map(() => undefined); this.msg = '計算中…'; this.draw(); if (!this.list.length) { this.msg = ''; this.draw(); return; } this.c.send({ ch: 'compare', k: 'compare', list: this.list }, (r) => { if (r.cmp) { this.rows[r.cmp.i] = r.cmp; this.draw(); } if (r.msg) { this.msg = r.msg; const e = this.el.querySelector('.cmsg'); if (e) e.textContent = r.msg; } if (r.done) { this.msg = r.error ?? ''; this.draw(); } }); }
  draw() {
    const row = (n: string, g: (r: CompareRow, p: Params) => string) => h('tr', {}, h('td', {}, rich(n)), ...this.list.map((p, i) => { const r = this.rows[i]; return h('td', {}, r ? (r.error ? '錯誤' : g(r, p)) : '…'); })), sec = (n: string, g: (s: NonNullable<CompareRow['s']>, p: Params) => string) => row(n, (r, p) => (r.s ? (r.s.q.ok && r.s.c.ok ? g(r.s, p) : '未收斂') : '—')), ex = (n: string, g: (s: NonNullable<CompareRow['s']>) => string) => sec(n, (s) => (s.extra ? g(s) : '…')), dev = (n: string, g: (d: NonNullable<CompareRow['d']>) => string) => row(n, (r) => (r.d ? (r.d.ok ? g(r.d) : '未收斂') : '…'));
    const ser = this.list.flatMap((p, i) => { const s = this.rows[i]?.s; if (!s?.q.ok) return []; const L = p.kind === 'fin' ? dims(p).W : dims(p).H, k = (v: number[]) => v.map((x) => x * 1e21); return [{ name: `${i + 1} 量子`, color: `var(${COL[i]})`, x: s.q.cut.x.map((x) => x / L), y: k(s.q.cut.v) }, { name: `${i + 1} 古典`, color: `var(${COL[i]})`, x: s.c.cut.x.map((x) => x / L), y: k(s.c.cut.v), ref: true, width: 1.5 }]; });
    if (ser.length) this.plot.set({ title: '通過中心、沿最薄方向的載子密度（相同 V_GS）', xLabel: '位置／厚度', yLabel: 'n（cm⁻³）', series: ser, height: 260 }); else this.plot.message('載子密度切線', this.msg || '沒有資料');
    this.maps.replaceChildren(...this.list.map((p, i) => { const s = this.rows[i]?.s ?? null; let v = this.views.get(i); if (!v) this.views.set(i, (v = [new SectionView(), new SectionView()])); const ok = !!s && s.q.ok && s.c.ok; v[0].set(ok ? s : null, 'q', false, 0, s ? '未收斂' : ''); v[1].set(ok ? s : null, 'c', false, 0, s ? '未收斂' : ''); return h('div', { class: 'cmp2' }, h('b', {}, `${i + 1} ${p.name}`), h('div', { class: 'duo' }, h('figure', {}, h('figcaption', {}, '量子'), v[0].el), h('figure', {}, h('figcaption', {}, '古典（同色階）'), v[1].el)), h('div', { class: 'acts' }, h('button', { class: 'mini', onclick: () => this.load(structuredClone(p)) }, '載入到探索'), h('button', { class: 'mini', onclick: () => { this.list.splice(i, 1); this.views.clear(); this.run(true); } }, '移除'))); }));
    this.body.replaceChildren(h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, '量'), ...this.list.map((p, i) => h('th', {}, `${i + 1} ${p.name}`)))), h('tbody', {},
      row('L_g／EOT（nm）', (_, p) => `${p.lg}／${p.eot}`), row('載子', (_, p) => (p.carrier === 'p' ? '電洞（V_SG、V_SD）' : '電子')), row('V_GS／V_DS（V）', (_, p) => `${p.vgs}／${p.vds}`), row('W_eff（nm）', (_, p) => (p.kind === 'dg' ? '雙面' : wEff(p).toFixed(1))), sec('總電荷 量子／古典', (s) => `${(s.q.m.Ntot / s.c.m.Ntot).toFixed(3)}`), sec('峰值離界面 量子（nm）', (s) => f(s.q.m.peakDist)), sec('Centroid 量子／古典（nm）', (s) => `${f(s.q.m.centroid)}／${f(s.c.m.centroid)}`), sec('中央／峰值比', (s) => `${f(s.q.m.ratio)}／${f(s.c.m.ratio)}`), ex('V_t shift（mV）', (s) => f((s.vtq! - s.vtc!) * 1e3, 1)), ex('C_inv 量子／古典（µF/cm²）', (s) => `${f(s.cinvQ)}／${f(s.cinvC)}`), dev('I_D/W_eff（µA/µm）', (d) => (d.I * 1e9).toPrecision(3)), dev('Tunneling 比例', (d) => (d.I ? `${(d.frac * 100).toFixed(1)}%` : '—')), dev('Top-of-barrier 模型', (d) => (d.Isc * 1e9).toPrecision(3))))));
    this.el.replaceChildren(h('div', { class: 'acts' }, h('button', { class: 'act', onclick: () => this.add() }, '＋ 加入目前的設定'), h('button', { onclick: () => { this.list = ['dg', 'fin', 'gaa'].map((i) => PRESETS.find((p) => p.id === i)!.make()); this.views.clear(); this.run(true); } }, '回到預設三種結構')), h('p', { class: 'hint cmsg', role: 'status' }, this.msg), this.maps, this.plot.el, this.body, h('p', { class: 'hint' }, '電流以「快速」網格計算，並除以各自的 W_eff（gate 覆蓋周長）。'));
  }
}
export class TeachView {
  readonly el = h('div'); private i = Math.max(0, Math.min(LESSONS.length - 1, +(store.get('step') ?? 0) || 0)); private out = h('p', { class: 'sum', role: 'status' });
  constructor(private go: (t: Task) => void) { this.draw(); }
  result(t: string) { this.out.textContent = t; }
  private set(i: number) { this.i = i; store.set('step', String(i)); this.draw(); this.el.closest('.p-body')?.scrollTo(0, 0); }
  private draw() {
    const L = LESSONS[this.i], n = LESSONS.length;
    this.el.replaceChildren(h('div', { class: 'steps', role: 'tablist', 'aria-label': '教學步驟' }, ...LESSONS.map((l, i) => h('button', { role: 'tab', 'aria-selected': String(i === this.i), class: i === this.i ? 'on' : '', title: l.title, onclick: () => this.set(i) }, String(i + 1)))), h('h3', {}, `${this.i + 1}. `, rich(L.title)), h('p', { class: 'core' }, rich(L.core)), ...L.tex.map(tex), h('p', {}, rich(L.text)), h('p', { class: 'ana' }, h('b', {}, '類比　'), rich(L.analogy)), h('p', { class: 'lim' }, h('b', {}, '不成立之處　'), rich(L.limit)), h('div', { class: 'task' }, h('b', {}, '動手做'), h('div', { class: 'acts' }, ...L.tasks.map((t) => h('button', { class: 'act', onclick: () => this.go(t) }, rich(t.text)))), this.out), h('p', { class: 'hint' }, rich(L.more)), h('div', { class: 'pn' }, h('button', { disabled: this.i === 0, onclick: () => this.set(this.i - 1) }, '← 上一步'), h('button', { disabled: this.i === n - 1, onclick: () => this.set(this.i + 1) }, '下一步 →')));
  }
}
export class ValidateView {
  readonly el = h('div'); private g: ValGroup[] = []; private started = false; private err = '';
  constructor(private c: SolverClient[]) {}
  start() { if (this.started) return; this.started = true; this.g = []; this.err = ''; this.draw(); const G = [[3, 5, 0], [6, 7, 4, 1, 2]]; G.forEach((groups, i) => this.c[i % this.c.length].send({ ch: `validate${i}`, k: 'validate', groups }, (r) => { if (r.val) this.g.push(r.val); if (r.error) this.err = r.error; this.draw(); })); }
  private draw() {
    const all = this.g.flatMap((g) => g.checks), bad = all.filter((c) => !c.pass).length + this.g.filter((g) => g.error).length, n = VALIDATIONS.length, done = this.g.length === n, rows = [...all].sort((a, b) => a.no - b.no);
    this.el.replaceChildren(h('p', {}, '以下數字由你的瀏覽器此刻執行同一套求解器得到，不是預存結果。'), h('p', { class: 'sum', role: 'status' }, h('span', { class: `st ${bad ? 'b' : done ? 'g' : 'i'}` }, this.err ? `錯誤：${this.err}` : !done ? `計算中… ${this.g.length}／${n} 組` : bad ? `✗ ${bad} 項未通過` : `✓ ${all.length} 項全部通過`)), h('div', { class: 'acts' }, h('button', { disabled: !done && !this.err, onclick: () => { this.started = false; this.start(); } }, '重新執行')), h('div', { class: 'scroll' }, h('table', { class: 'vt' }, h('thead', {}, h('tr', {}, ...['#', '項目', '計算結果', '標準', '結果'].map((t) => h('th', {}, t)))), h('tbody', {}, ...rows.map((c) => h('tr', {}, h('td', {}, String(c.no)), h('td', {}, rich(c.name)), h('td', {}, rich(c.value)), h('td', {}, rich(c.target)), h('td', {}, h('span', { class: `st ${c.pass ? 'g' : 'b'}` }, c.pass ? '✓ 通過' : '✗ 未通過')))), ...this.g.filter((g) => g.error).map((g) => h('tr', {}, h('td', {}, '—'), h('td', {}, g.name), h('td', { colspan: 3, class: 'bad' }, g.error!)))))));
  }
}
