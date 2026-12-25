/** 單位：nm、eV、K。電流 A，濃度 nm⁻³（1 nm⁻³ = 1e21 cm⁻³） */
export const HB2 = 0.0380998212; // ħ²/(2 m0)，eV·nm²
export const KB = 8.617333262e-5; // eV/K
export const QE0 = 18.0951284; // q/ε0，V·nm
export const G1 = 38.7404586e-6; // q²/h（單一 spin），S
export const Q = 1.602176634e-19;
export const T = 300, KT = KB * T;
export const EPS_SI = 11.7, EPS_OX = 3.9, CHI = 4.05;
export const ML = 0.92, MT = 0.19;
/** (100) 表面、[100] 傳輸。x 傳輸、y 寬度、z 厚度（高度）；三組 valley pair，各 gv = 2 */
export interface Valley { name: string; mx: number; my: number; mz: number; gv: number }
export const VALLEYS: Valley[] = [
  { name: 'Δ[100]：傳輸方向 ml', mx: ML, my: MT, mz: MT, gv: 2 },
  { name: 'Δ[010]：寬度方向 ml', mx: MT, my: ML, mz: MT, gv: 2 },
  { name: 'Δ[001]：厚度方向 ml', mx: MT, my: MT, mz: ML, gv: 2 },
];
export const GS = 2;
/** 每個 1D subband 的有效態密度（不含 degeneracy），nm⁻¹ */
export const n1d = (m: number, kT = KT) => Math.sqrt((m * kT) / (4 * Math.PI * HB2));
/** 與 effective mass 一致的 3D Nc（含 spin 與 6 個 valley），nm⁻³ */
export const NC = GS * 6 * n1d(ML) * n1d(MT) ** 2;
