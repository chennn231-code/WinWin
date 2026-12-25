# WinWin Core 排版與原始 logo — 2026-12-25

使用者指定改用她原本設計的 logo，其餘 UI／UX 排版交由 Claude 決定。Codex 額度用完期間由 Claude 實作，請 Codex 恢復後獨立複核並補跑真實環境驗收。

## 改了什麼
- 頁首改用既有的 `app/src/v2/assets/winwin-wordmark.png`，原色、原比例，移除臨時「W」圖示
- 導覽改成工作、問題、更新、更多；「更多」只列出有權限的區段
- 1024 以上改成兩欄；時間軸最新在上，先顯示 5 筆，其餘收合，時間無效的排最後
- 字級與間距改用 rem；放大文字時摘要與導覽自動改排
- 狀態標籤套用到邀請；撤銷用紅色實心，撤回邀請用紅色外框；衝突訊息用琥珀色
- 時間軸、更新與期限只顯示到分鐘；責任歷史仍保留到秒

沒有改 RPC、權限、重試、輪詢或 migration。

## 驗證
| 檢查 | 結果 |
| --- | --- |
| 單元測試 | 70 檔／979 項通過（新增 5 項，既有測試未改），`unit.log` |
| TypeScript、build | exit 0，`typecheck.log`、`build.log` |
| 版面量測 | 320／390／1365 無水平溢出，操作目標皆至少 44px，`measurements.json` |
| 200% 文字 | 內文 17px 變 34px，320／390 無溢出 |

單元測試在 Linux 隔離副本執行（Node 22）。版面量測使用 Linux Chrome 與虛構資料，不連後端。

## 尚未驗收，請 Codex 執行
1. 先跑 `release.reassignment.mjs`，再跑 `release.acceptance.mjs`，兩者間隔 5 分鐘以上，指定新的證據目錄並記錄 `after.sha256`
2. 兩支腳本已各改一處：新增需求後先等「已保存。」再展開下一張表單；200% 文字會斷言字級真的變成兩倍。兩處都只通過語法檢查，尚未實跑
3. 實體 iPhone、Safari 與讀屏仍未驗收

修改前檔案在 `pre-change/`，差異在 `changes.patch`。

## Codex 接續獨立驗收

本機 70檔／979項、TypeScript/build、17項收合草稿補強、16組帳號回歸與5組重派／手機／鍵盤驗收均通過。詳見 [CODEX_REVIEW.md](CODEX_REVIEW.md)。原「尚未驗收」段落是 Claude 交付時點；目前實體 Safari、讀屏、外部寄信與正式部署仍未驗收。公開報告僅保留相對路徑，原始日誌與截圖留在本機。
