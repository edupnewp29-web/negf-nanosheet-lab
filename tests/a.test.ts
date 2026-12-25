import { expect, it } from 'vitest';
import { VALIDATIONS } from '../src/solver/validation';
for (const i of [0, 1, 2]) it(VALIDATIONS[i].name, () => { for (const c of VALIDATIONS[i].run()) { console.log(`#${c.no} ${c.name}｜${c.value}｜${c.target}`); expect.soft(c.pass, `${c.no} ${c.name}: ${c.value}`).toBe(true); } }, 120000);
