# PROGRESS（v1.1.0，2026-12-25）
## 已完成
1–8 階段全部完成：求解器、截面頁、沿通道頁、I–V、FinFET／nanosheet 的 NEGF、3D、比較、教學 8 步、驗證頁、README、打包。
- v1.1.0：電洞（p-type）計算；S/D 摻雜用科學記號。
## 測試
- `npm test` 全部通過；網頁驗證頁 29 項全部通過（數字見 README）。
- 滑桿範圍角落掃描（快速網格）：double-gate、nanosheet、FinFET 各 48 組，144 組全部收斂；電洞 144 組有 142 組收斂，2 組（摻雜 1e19、V_SG = V_SD = 0.8 V、EOT 2 nm）顯示「未收斂」。
- 內建瀏覽器檢查 1440×900 與 414×896，無 console error、無橫向溢出。未在實體 iPhone 測試。
## 已知問題
- 滑桿以外的極端偏壓（例如 V_GS = 1.5 V、厚 15 nm、EOT 0.5 nm 的 nanosheet）可能不收斂，畫面顯示「未收斂」。
- 高 fin（N7、16 nm 級範例）約需 8 秒，I–V 需數分鐘。
- TSMC 相關尺寸來自第三方網站的搜尋摘要，未核對原頁。
## 部署
- 使用者同意後部署：https://edupnewp29-web.github.io/negf-nanosheet-lab/（gh-pages 分支放 `dist/` 內容）。更新時重新測試、build，再推 main 與 gh-pages。
## 部署注意
- 部署資料夾要新建並確認是空的。v1.0.0 首次部署誤用了含 SiGe HBT Lab 部署紀錄的舊資料夾，gh-pages 的歷史因此含有那些提交；v1.1.0 已移除多餘檔案，未改寫歷史。
## 選擇紀錄
- 驗證 2 未放寬門檻，改用 0.1 nm 網格並檢查收斂趨勢。
- 電流守恆以總電流檢查（單一 mode 的極小電流只有捨入誤差）。
- mode 以波函數重疊追蹤；第 5 次疊代後固定對應，避免 avoided crossing 造成振盪。
- 阻尼試過但收斂率變差，未採用；Anderson 歷史由 5 增為 9。
