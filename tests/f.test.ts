import { expect, it } from 'vitest';
import { DEFAULTS, HOLE, parse } from '../src/physics/params';
import { parseNum } from '../src/ui/inputs';
import { VALIDATIONS } from '../src/solver/validation';
it(VALIDATIONS[7].name, () => { for (const c of VALIDATIONS[7].run()) { console.log(`#${c.no} ${c.name}｜${c.value}｜${c.target}`); expect.soft(c.pass, `${c.no} ${c.name}: ${c.value}`).toBe(true); } }, 120000);
it('科學記號輸入', () => { for (const t of ['1.5e20', '1.5×10²⁰', '1.5x10^20', ' 1.5 × 10^20 ', '1.5E20']) expect(parseNum(t)).toBe(1.5e20); expect(parseNum('10^20')).toBe(1e20); expect(parseNum('−0.3')).toBe(-0.3); for (const t of ['', 'abc', '1×10']) expect(parseNum(t)).toBeNaN(); });
it('舊版 JSON 沒有載子欄位時視為電子；載子錯誤要拒絕', () => { const { carrier, ...old } = DEFAULTS; void carrier; expect(parse(old).carrier).toBe('n'); expect(parse({ ...DEFAULTS, ...HOLE }).carrier).toBe('p'); expect(() => parse({ ...DEFAULTS, carrier: 'x' })).toThrow(); });
