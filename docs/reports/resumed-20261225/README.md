# WinWin 13:21 接續執行紀錄

2026-12-25，Asia/Taipei。從 [暫停檢查點](../real-acceptance-20261225/RESUME.md) 接續，使用 Downloads 工作副本與原有本機隔離 Docker 服務。未清除原資料卷、未變更 migration、未同步桌面／USB／GitHub，未公開部署。

## 已完成的修正

- Core 重新指派欄位有明確 accessible name，仍須明選，沒有預選承接者。
- 手動重新讀取會丟棄記憶體中的舊重試提案；稍後讀取失敗不會讓已放棄的操作重新出現。
- 跨重新讀取／刷新仍保留不確定操作的雜湊與 operation key。使用者再次提交相同內容時，先要求明確確認原操作；不靜默當成新增成功，也不取消後端去重。確認原結果後，之後明確發布新一筆可取得新 key。
- 已知版本衝突保留畫面中的記憶體草稿，不提供沿用舊版本的重試；使用者可複製草稿後重新讀取。已知失權仍清空受保護內容與操作提案。
- 保存或失敗後將鍵盤焦點移到結果訊息，避免因畫面重載遺失焦點。
- 錯誤追蹤正確區分 case details／候選人查詢與 care facts／責任閉合 mutation；只傳允許的代碼，不傳照顧內容。
- TypeScript 納入全部 `tests/**/*.tsx`，而非只檢查兩個指定 TSX 測試。README 與 PLAN 增加現行入口與接續範圍，舊 checkpoint 保留。

## 真實 UI 重派、手機與鍵盤

最終新腳本：`app/integration/release.reassignment.mjs`。成功證據為 `reassignment-run7/` 與 `reassignment-run7.log`，5 組 PASS、exit 0。

使用真實本機 Auth／SMTP／PostgreSQL，A/B/C 三個獨立帳號；API 建立 fixture，受測登入及責任操作使用 Tab、Enter、原生選單鍵盤字首搜尋及鍵盤輸入，沒有以 click、fill、selectOption 或 DOM 設值代替該流程。

| 驗收 | 實際結果 |
| --- | --- |
| B 接受並開始，A 撤權 | 真實 UI 操作成功；B 不按更新，在授權輪詢後清空內容；舊 token API 被拒絕 |
| 明選 C、空白阻擋 | 至少 A/C 兩位有效候選；空白送出為 0 個 reassign request，焦點留在承接者欄位 |
| 成功回應遺失後重試 | 第一次請求已成功，再故意中斷回應；重試 payload／operation key 完全一致，後端只有一個新責任週期 |
| C 重新承擔責任 | 接受前為 ASSIGNED／version 1，未沿用 B 的接受／開始／完成時間；C 可接受、開始、完成，重新載入後保留 |
| B 舊歷史與問題 | 舊指派／接受／開始／結束時間及身分事實逐欄不變；後繼連結正確指向 C。原問題仍 OPEN、followups 數量未變 |
| 最低分享 | C 不見 CareNeed、成員、重派表單及問題確認表單 |
| 手機尺寸與觸控 | 320／390／768／1365 無水平溢出；另以 hasTouch／isMobile 模擬觸控更新；長姓名、長標題及可見按鈕至少 44px 通過 |
| 鍵盤與文字放大 | 記錄 21 個鍵盤目的地及可見焦點；5 次保存後焦點在 status；200% 文字與窄畫面通過 |

這是桌面 Chrome 的手機模擬與鍵盤驗收，不是實體 iPhone、Safari、讀屏或真實照護使用者驗收。沒有宣稱未蒐集的完整 console／所有 HTTP 錯誤監測已完成；腳本有 pageerror 檢查並刻意製造回應中斷。

## 回歸與證據

| 檢查 | 結果／證據 |
| --- | --- |
| 新失敗／重試重現測試，修改前 | 5 項失敗，`recovery-before.log`，行為斷言失敗 |
| 修改後針對性回歸 | `recovery-after.log`；最終全套含新測試 |
| 全套單元／回歸 | 68 檔、961 項通過，exit 0，`unit.log` |
| TypeScript／build | 皆通過、exit 0；`typecheck.log`、`build.log` |
| 既有 16 組真實帳號／瀏覽器回歸 | 修正後再次 16 組 PASS、exit 0；`acceptance.log`、`acceptance/results.json` |
| CareNeed／到期與閉合 | 5 組 PASS、exit 0；上輪 `real-acceptance-20261225/facts.log` 與 `care-facts.json`，本輪未改 schema |
| Migration manifest | 原 29 檔通過；上輪 `real-acceptance-20261225/migrations.log` |

`pre-change/` 保存本輪修改前程式與文件；其中 tsconfig 的副本是在擴充測試檢查範圍後才保存，不能當作其修改前位元備份（原 include 僅列兩個 TSX 測試，已在本輪工具讀取中確認）。`before.sha256` 是起始三個程式／腳本的雜湊。`changes.patch`、`after.sha256` 與審閱包另存本目錄。此副本沒有 .git，不能宣稱是 Git commit 或已合併。

中間失敗全部保留：run1 在登入後遇 `JWT issued at future`，主機／Auth／DB 時鐘核對一致後僅重啟隔離 PostgREST，沒有放寬 JWT 驗證。run2–5 暴露此版 Mac headless Chrome 原生 select 不響應方向鍵；最小 fixture 驗證後改用合法原生鍵盤字首搜尋，並非程式設值。run6 已成功送出／去重，但錯把衍生的 successor link 也要求不變；依既有 migration 的 LEFT JOIN 契約，改為只允許正確的新後繼連結，其餘舊事實全部不變，run7 通過。

## Claude 複核阻擋與剩餘事項

已沿用 Claude 上輪指出的驗收與缺口清單。此次嘗試恢復 WinWin 對話時，桌面工具先回傳 `noWindowsAvailable`，重新 getApp 再回傳 `cgWindowNotFound`；因此沒有把新差異冒充已由 Claude 複核。需在此 Mac 開啟可讀取的 [Claude WinWin 對話](https://claude.ai/chat/269cfef4-7b85-3a7f-81c1-59b616363322) 後交付本報告、diff 與證據。

外部寄信仍缺供應商、已驗證寄件者與安全設定位置；實體手機缺裝置／系統／瀏覽器與可信任連線方式；正式部署缺目標環境、網域、callback 與遠端操作授權。婉拒／收回工作、協作者擴權、同名識別及已解決問題再指派等產品規則仍待決策，沒有自行擴權。全專案正式發布尚未完成。

本次單次接續已收尾，沒有新增重複排程。Docker 服務保留運作，前端驗收行程已結束。下次從本報告與保留的差異開始，先完成 Claude 對新差異的複核，再決定外部 gate。
