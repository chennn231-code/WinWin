# 不需手機的補充驗收

2027-01-02：與 Claude 核對缺口後，使用原雲端 Supabase、既有三個合成帳號與獨立新個案完成補驗。未寄信、未改密碼或 Auth 設定，也未讀取或操作留給手機的驗收個案與邀請

[雲端結果](cloud-results.json)由 `app/integration/cloudRemaining.local.mjs` 執行，走實際 Auth／PostgREST 與正式 repository，不需要管理金鑰。帳密從 stdin 傳入，僅限手動執行，不加入 CI。報告不含帳號、個案識別碼、原始日誌或收回原因內容

| 補驗 | 結果與範圍 |
| --- | --- |
| 字數與連續回覆 | 300 個中文字、300 個 emoji 分別成功；301 字直接 RPC 被拒；空白與未完成前綴被拒；兩則依序保留 |
| 回應遺失後重試 | fetch 層先取得真實成功收據再丟掉回應；甲確認已存在一則；正式 commandKey 再取編號為 reused=true；重試後同一 reply_id、沒有重複 |
| 同編號改內容 | 精確 WINWIN_CONFLICT，原回覆仍保留；沒有因回覆建立工作或解決問題 |
| 問題已解決 | 舊收據可重試，新回覆被拒，can_reply=false |
| 收回工作與隱私 | 必填原因；原受邀者與管理者可見，其他協作者的原始 ending 回應不含原因欄位，個案與工作區無原因文字；重試後維持單一未接受週期，問題仍待確認 |
| 收尾 | 新個案協作已撤銷，乙再讀回覆與結束紀錄被拒；finally 也會嘗試撤銷有效協作；SDK 登出與清理無錯誤才輸出 PASS |

收回工作表單的說明已與 Claude 討論並改為「受邀者與目前的管理者看得到原因，其他協作者看不到」，放在原因欄位之前，避免填寫前誤解可見範圍

這輪仍會留下合成個案、登入及稽核紀錄，不是完全不改資料。未重跑已完成的雲端邀請／婉拒重派主流程，也未把本機並行情境當作新的雲端逐項驗收

TypeScript 及 [74 項／6 檔相關回歸](local-validation.json)通過，涵蓋正式元件／草稿／重試單元與展示版回覆流程，並不當作真實網頁或手機操作

## 證據界線與剩餘事項

- 以上是雲端 API 功能驗證，不是正式網頁按鈕操作，也不是實機斷網；不能代填 iPhone 結果
- DOM 元件、草稿、重試行為與展示版回歸分開記錄；原生中文輸入、觸控、旋轉、VoiceOver、外接鍵盤仍待手機實機
- 真實信件不改密碼取消、同信連結重用仍需本人方便時配合；合成 Auth＋DOM 的取消／重用已在[另一份報告](../email-return-acceptance/README.md)通過
- 首次註冊驗證信與其他供應商信箱投遞仍待驗，目前公開註冊暫停，不為了補驗而變更設定
- 手機依[受邀者操作卡](../core-v3-database/IPHONE_SAFARI_RUN_CARD.md)及[完整矩陣](../core-v3-database/IPHONE_SAFARI_CHECKLIST.md)接續，開始前重查邀請期限

[正式驗收入口](https://chennn231-code.github.io/WinWin/app/) · [展示版](https://chennn231-code.github.io/WinWin/)

發布確認：GitHub Pages build／deploy 成功，完整 1,160 項／88 檔測試通過，展示與正式入口 HTTPS 200；正式入口實際引用的 CoreRoutes 分段檔含新原因說明。此為已發布來源檢查，不稱為登入後表單互動驗收，見[發布結果](publication-results.json)
