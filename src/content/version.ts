/** 版次的唯一來源；新版加在最前面，並同步 package.json 的 version（tests/version.test.ts 會檢查） */
export const RELEASES: { v: string; date: string; notes: string }[] = [
  { v: '1.1.0', date: '2026-12-25', notes: '加入電洞（p-type）的截面、沿通道與 I–V 計算（HH／LH 有效質量近似，只看趨勢）；S/D 摻雜改用科學記號，可輸入 1e20 或 1×10^20。' },
  { v: '1.0.0', date: '2026-12-25', notes: '第一版：double-gate、FinFET、nanosheet 的 Schrödinger–Poisson 與 mode-space NEGF 自洽、量子／古典對照、LDOS、T(E)、I–V、tunneling 比例、3D、比較、教學與驗證頁。' },
];
export const VERSION = RELEASES[0].v, VERSION_DATE = RELEASES[0].date;
