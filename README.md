# NEGF Nanosheet Lab

在瀏覽器內即時求解 double-gate、FinFET 與 nanosheet GAA 的量子截面與 ballistic 傳輸。純靜態網站，無後端。

線上版：https://edupnewp29-web.github.io/negf-nanosheet-lab/

> 這是教學與概念驗證工具。使用 effective mass 與 ballistic 近似，不含完整 band structure、strain、scattering、gate leakage 與 band-to-band tunneling。厚度小於約 3–4 nm、p-type 或需要絕對電流時不可直接採用，也不能取代商用或 atomistic 模擬。

## 執行
- 直接使用：雙擊 `NEGF_Nanosheet_Lab.html`（離線單檔）。
- 開發：`npm install`、`npm run dev`；測試 `npm test`；網站版 `npm run build`（輸出 `dist/`，相對路徑，可放 GitHub Pages）；單檔版 `npm run build:single`。
- 重新產生預先計算資料（id 為 dg、fin、gaa）：`npx rolldown scripts/precompute.ts -o pre.mjs --platform node`，再 `node pre.mjs dg`。

## 模型
| 部分 | 內容 | 程式 |
|---|---|---|
| 截面 Schrödinger | finite volume、BenDaniel–Duke，對稱化為 Hermitian；shift-invert block Krylov，依鏡面對稱分塊 | `src/physics/section.ts`、`linalg.ts` |
| 截面自洽 | predictor–corrector ＋ Newton；電荷用 1D subband 的 F_{-1/2}（double-gate 用 2D） | `section.ts` |
| 古典對照 | Fermi–Dirac classical Poisson，無 quantum correction；「相同 V_GS」與「相同總電荷」兩種基準 | `section.ts` |
| 沿通道 | uncoupled mode-space NEGF，recursive Green's function，lattice 解析 self-energy，Gauss–Kronrod adaptive 能量積分 | `negf.ts` |
| 自洽 | 3D Poisson（double-gate 為 2D）＋每個 x 切面的 Schrödinger；Gummel ＋ Anderson mixing | `device.ts` |
| 對照 | top-of-the-barrier ballistic model，使用同一個自洽 barrier | `device.ts` |

Tunneling 定義：每個 mode 中，能量低於該 subband 沿通道最高點的電流。
V_t：固定電流 100 nA × W_eff/L_g；W_eff 為 gate 覆蓋周長（double-gate 為兩個表面）。截面頁的 V_t shift 是另一種定義：總電荷達 1e11 cm⁻² × 周長。

## 假設與誤差來源
- 固定 (100) 表面、[100] 傳輸。實際 FinFET 常見 (110) 側壁與 ⟨110⟩ 傳輸，結果不同。
- 每次只算一種載子（電子或電洞）；忽略 mode coupling、scattering；S/D 為約 8 nm、完全游離、abrupt junction，不含 contact resistance。
- 電洞（p-type）只看趨勢：重電洞 0.49 m0、輕電洞 0.16 m0，等向 parabolic，以電洞能量（−E）解同一組方程式，偏壓以 V_SG、V_SD 正值表示。沒有 band mixing、warping、strain 與 split-off band；由此得到的 Nv 約 1.0e19 cm⁻³，低於 Sze 列出的 2.65e19 cm⁻³。準確計算需要 k·p。
- FinFET／nanosheet 的切面 Schrödinger 使用縮減基底（source 與 channel 中央的精確解），驗證頁列出能階誤差。
- 只計入 contact band edge 在 μ + 9–13 kT 以下的 mode。
- 「快速」網格的位能收斂標準為 0.5 meV；收斂緩慢的低摻雜結構，電流可能差約 1%。
- 通道內 band 低於兩端 contact 時，可能有未填入的束縛態，畫面會警告。

## 參數來源
| 參數 | 值 | 來源 |
|---|---|---|
| ml、mt | 0.92、0.19 m0 | Taur & Ning, *Fundamentals of Modern VLSI Devices*, 2nd ed. |
| Si/SiO₂ 電子 barrier | 3.1 eV | Taur & Ning 2nd ed. |
| Oxide 有效質量 | 0.42 m0 | Sze & Ng, *Physics of Semiconductor Devices*, 3rd ed.，習題採用值 |
| 重電洞、輕電洞 | 0.49、0.16 m0 | Sze & Ng 3rd ed. 附錄 G |
| Si/SiO₂ 電洞 barrier | 4.6 eV | Taur & Ning 2nd ed. |
| 電洞的 oxide 有效質量 | 0.42 m0 | 沿用電子值，教學假設 |
| Eg(Si) | 1.12 eV | Taur & Ning 2nd ed.、Sze 3rd ed. |
| χ(Si) | 4.05 eV | Sze & Ng 3rd ed. |
| ε(Si)、ε(SiO₂) | 11.7、3.9 | 常用教科書值，未逐頁核對 |
| 幾何、EOT、摻雜、work function | — | 教學假設 |
| 「TSMC N7／16 nm 級」fin 寬高 | 6×52、6×42 nm | WikiChip（第三方），經搜尋摘要取得，未能開啟原頁核對；非 TSMC 官方數字 |
| 「N2 世代 nanosheet」 | 5×30 nm | 教學假設，未找到 TSMC 公開尺寸 |

## 驗證
驗證頁與 `npm test` 使用同一組檢查（`src/solver/validation.ts`、`fundamental.ts`）。實測數字：

| # | 項目 | 結果 |
|---|---|---|
| 1 | 1D infinite well，5 nm、0.92 m0 | E1 = 16.348 meV |
| 2 | 2D rectangular infinite well 8×5 nm，(my, mz) = (0.19, 0.92) m0，前 5 階 | 47.3、96.2、139.9、176.7、188.8 meV |
| 3 | 1D 波函數正規化與正交性 | 2.00e-15 |
| 3 | 2D 波函數正規化與正交性 | 1.11e-15 |
| 4 | 均勻通道：能帶內 T(E) | \|T − 1\|max = 1.70e-14 |
| 4 | 由電流求得的 conductance（單一 mode、簡併） | 77.480 µS |
| 5 | 矩形 barrier 3 nm、0.3 eV、0.19 m0，E = 0.05–0.25 eV | a = 0.25／0.125／0.0625／0.03125 nm：1.59%／0.40%／0.10%／0.02% |
| 6 | Double barrier 2／5／2 nm、0.4 eV 的共振能量 | NEGF 47.50、184.03、388.13 meV |
| 6 | 窄共振的 adaptive 能量積分（4／5／4 nm barrier） | 電流積分 5.10e-6 eV，1620 個能量點 |
| 7 | 每個 mode 的 T(E) 範圍 | 1.6e-25 至 1 − 2.0e-5 |
| 7 | 沿通道電流守恆（由 G 計算每個 bond 的局部電流） | 最大變動 7.31e-11 |
| 7 | nanosheet 自洽解的電流守恆 | 1.99e-14 |
| 8 | 均勻通道的 NEGF 密度與平衡態 1D Fermi–Dirac 密度（a = 0.1 nm） | 最大差 0.043% |
| 8 | V_DS = 0 的電流（double-gate，自洽） | 0.00e+0 A/µm |
| 8 | V_DS = 0 的 NEGF 密度，與封閉系統對角化後填 Fermi–Dirac 的獨立結果（最低 mode、沿整個通道） | 各點最大差 0.000%，總量差 -0.000% |
| 9 | V_DS = 0 時左右對稱 | 位能差 1.26e-14 eV，密度差 0.0000% |
| 10 | 長通道（double-gate，t = 5 nm、L_g = 40 nm）subthreshold swing | 59.73 mV/dec |
| 11 | L_g 縮短的 tunneling 比例（V_t − 0.1 V、V_DS = 0.6 V） | 6 nm：88.3%、8 nm：73.9%、10 nm：56.4%、14 nm：36.1%、20 nm：19.3%、40 nm：3.0% |
| 11 | L_g 縮短的 SS | 6 nm：160.5、8 nm：117.7、10 nm：96.1、14 nm：75.8、20 nm：65.2、40 nm：59.7 mV/dec |
| 12 | FinFET（高 14 nm、V_GS = 0.6 V）量子與古典總電荷的相對差距 | 4 nm：48.1%、6 nm：39.7%、8 nm：37.3%、12 nm：35.5% |
| 13 | 網格收斂：double-gate 的 I_D（V_GS = V_DS = 0.6 V） | 基準（h 0.5、dx 0.5 nm）：1531.2；截面加密（h 0.25 nm）：1527.4；通道加密（dx 0.25 nm）：1533.2；能量積分容差 ÷10：1531.2 µA/µm |
| 13 | 網格收斂：double-gate 的 V_t | 基準（h 0.5、dx 0.5 nm）：252.8；截面加密（h 0.25 nm）：252.9；通道加密（dx 0.25 nm）：252.3；能量積分容差 ÷10：252.8 mV |
| 13 | 網格收斂：nanosheet 5×10 nm（3D Poisson）的 I_D | 快速（0.6 nm）：4.811；截面 0.4 nm：4.827；通道 0.4 nm：4.817 µA |
| 13 | 縮減基底與完整截面 Schrödinger 的能階差（未用於建基底的切面） | 1.33e-3 meV |
| 14 | 電洞：5 nm infinite well 的 HH、LH 基態 | 30.68、93.95 meV |
| 14 | 電洞：V_SD = 0 的電流與左右對稱 | 0.00e+0 A/µm，密度差 0.0000% |
| 14 | 電洞：長通道（L_g = 40 nm）subthreshold swing | 59.76 mV/dec |
| 14 | 電洞：L_g 縮短的 tunneling 比例與 SS | 6 nm：63.8%、144.4 mV/dec；10 nm：35.9%、92.0 mV/dec；20 nm：12.4%、64.9 mV/dec；40 nm：2.0%、59.8 mV/dec |
| 14 | 電洞：double-gate I_D 的網格收斂與電流守恆 | 993.8／995.9／997.0 µA/µm；守恆 4.89e-15 |

第 2 項在粗網格下誤差為 6.3%（0.4 nm）與 2.8%（0.2 nm），需要 0.1 nm 才低於 1%；門檻沒有放寬。
