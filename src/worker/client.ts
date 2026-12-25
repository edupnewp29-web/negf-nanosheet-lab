import SolverWorker from './solver.worker.ts?worker&inline';
import type { Req, Res } from './protocol';
type Body<T> = T extends unknown ? Omit<T, 'id'> : never;
/** 每個 channel 只保留最新請求；舊結果一律丟棄。worker 於第一次使用時才建立 */
export class SolverClient {
  private w: Worker | null = null; private seq = 0; private cur = new Map<string, { id: number; cb: (r: Res) => void }>();
  constructor(private onCrash: (m: string) => void) {}
  private get worker() { if (!this.w) { this.w = new SolverWorker(); this.w.onmessage = (e: MessageEvent<Res>) => { const c = this.cur.get(e.data.ch); if (c && c.id === e.data.id) { if (e.data.done) this.cur.delete(e.data.ch); c.cb(e.data); } }; this.w.onerror = (e) => { this.cur.clear(); this.onCrash(e.message || 'worker 載入失敗'); }; } return this.w; }
  send(r: Body<Req>, cb: (r: Res) => void) { const id = ++this.seq; this.cur.set(r.ch, { id, cb }); this.worker.postMessage({ ...r, id }); }
  cancel(ch: string) { if (this.cur.delete(ch)) this.worker.postMessage({ id: ++this.seq, ch, k: 'cancel' }); }
}
