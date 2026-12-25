# PROGRESS
## 已完成
- 階段 1–2、4–5（求解器）：1D／2D Schrödinger、截面自洽、古典對照、mode-space NEGF、3D Poisson 自洽。
- 驗證 1–13 全部通過（數字見 `src/solver/validation.ts` 執行結果）。
## 下一步
- worker、介面（探索／比較／教學／驗證）、3D、測試檔、README、build、瀏覽器檢查。
## 選擇紀錄
- 驗證 2 在粗網格（表面 0.4／0.2 nm）誤差 6.3%／2.8%，未放寬門檻，改用 0.1 nm 網格（0.75%）並同時檢查收斂趨勢。
- 忽略 contact band edge 高於 μ + 9–13 kT 的 mode；截面依鏡面對稱分塊對角化。
