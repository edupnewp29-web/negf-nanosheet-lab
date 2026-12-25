import type { Params } from '../physics/params';
import type { Check } from '../solver/checks';
import type { CompareRow, Curve, DeviceOut, LgPoint, SectionOut } from '../solver/jobs';
export type Req = { id: number; ch: string } & ({ k: 'section'; p: Params } | { k: 'device'; p: Params; num: 'fast' | 'std' | 'fine' } | { k: 'curve'; p: Params; key: string; axis: 'vgs' | 'vds'; fix: number; xs: number[] } | { k: 'lg'; p: Params } | { k: 'compare'; list: Params[] } | { k: 'validate'; groups: number[] } | { k: 'cancel' });
export interface ValGroup { i: number; name: string; checks: Check[]; error?: string; ms: number }
export interface Res { id: number; ch: string; done: boolean; msg?: string; error?: string; section?: SectionOut; device?: DeviceOut; curve?: Curve; lg?: LgPoint[]; cmp?: CompareRow; val?: ValGroup }
