/** 產生 src/content/lg.json：tunneling 比例、SS、V_t 對 gate length。執行方式見 README */
import { writeFileSync } from 'node:fs';
import { PRESETS } from '../src/physics/params';
import { lgJob } from '../src/solver/jobs';
const id = process.argv[2], p = PRESETS.find((q) => q.id === id)!.make(), g = lgJob(p); let r = g.next(); while (!r.done) r = g.next();
writeFileSync(`src/content/lg-${id}.json`, JSON.stringify({ id, p, num: 'fast', points: r.value.map((q) => ({ ...q, vt: +q.vt.toFixed(5), ss: +q.ss.toFixed(2), frac: +q.frac.toFixed(5) })) }, null, 1));
console.log(id, r.value.map((q) => `${q.lg}:${(q.frac * 100).toFixed(1)}%/${q.ss.toFixed(1)}/${q.ok}`).join(' '));
