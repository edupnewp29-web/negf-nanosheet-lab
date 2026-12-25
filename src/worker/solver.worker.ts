import { compareJob, curveJob, deviceJob, lgJob, sectionJob, type Yield } from '../solver/jobs';
import { VALIDATIONS } from '../solver/validation';
import type { Req, Res } from './protocol';
const latest = new Map<string, number>(), queue: Req[] = []; let running = false;
const post = (m: Res) => (self as unknown as Worker).postMessage(m);
// 用 MessageChannel 讓出 event loop，使新的請求能中斷過期的計算
const mc = new MessageChannel(); let wake: (() => void) | null = null; mc.port1.onmessage = () => wake?.(); const tick = () => new Promise<void>((r) => { wake = r; mc.port2.postMessage(0); });
const stale = (r: Req) => latest.get(r.ch) !== r.id, msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
self.onmessage = (e: MessageEvent<Req>) => { const r = e.data; latest.set(r.ch, r.id); for (let i = queue.length - 1; i >= 0; i--) if (queue[i].ch === r.ch) queue.splice(i, 1); if (r.k === 'cancel') return; queue.push(r); if (!running) void pump(); };
async function pump() { running = true; await tick(); while (queue.length) { const r = queue.shift()!; try { await run(r); } catch (e) { if (!stale(r)) post({ id: r.id, ch: r.ch, done: true, error: msg(e) }); } await tick(); } running = false; }
async function drive<T>(r: Req, g: Generator<Yield, T>): Promise<T | undefined> { for (;;) { const v = g.next(); if (v.done) return v.value; if (!stale(r)) post({ id: r.id, ch: r.ch, done: false, ...v.value }); await tick(); if (stale(r)) return undefined; } }
async function run(r: Req) {
  const end = (x: Partial<Res>) => { if (!stale(r)) post({ id: r.id, ch: r.ch, done: true, ...x }); };
  if (stale(r)) return;
  if (r.k === 'section') { const o = await drive(r, sectionJob(r.p)); if (o) end({ section: o }); }
  else if (r.k === 'device') { const o = await drive(r, deviceJob(r.p, r.num)); if (o) end({ device: o }); }
  else if (r.k === 'curve') { const o = await drive(r, curveJob(r.p, r.key, r.axis, r.fix, r.xs)); if (o) end({ curve: o }); }
  else if (r.k === 'lg') { const o = await drive(r, lgJob(r.p)); if (o) end({ lg: o }); }
  else if (r.k === 'compare') { if (await drive(r, compareJob(r.list))) end({}); }
  else if (r.k === 'validate') { for (const i of r.groups) { const V = VALIDATIONS[i], t = performance.now(); let val; try { val = { i, name: V.name, checks: V.run(), ms: performance.now() - t }; } catch (e) { val = { i, name: V.name, checks: [], error: msg(e), ms: performance.now() - t }; } if (stale(r)) return; post({ id: r.id, ch: r.ch, done: i === r.groups[r.groups.length - 1], val }); await tick(); } }
}
