# V3 明示同意與自願回覆：資料庫階段

本頁保留 2026-12-31 的本機階段紀錄：實作已完成 PostgreSQL 17.6／真實 Supabase Auth 與 PostgREST 第一階段驗收。後續原雲端專案已恢復、備份還原驗證及 33 份 migration 部署完成，見[雲端部署報告](../cloud-deployment-20261231/README.md)。本頁本機結果不能代替實體 iPhone Safari 驗收

- 33 份正式 migration 的指紋逐一核對，並在全新隔離資料庫成功套用；沒有複製 Auth 帳號資料
- 真實本機合成帳號通過七組 API 情境：六項權限明示接受與重試、回覆不建立工作／不解決問題、300 字與身分界線、已解決後收據重試、實際重疊的回覆與撤權、V1 升級、V2 升級
- V1／V2 原 Grant 的四項／五項能力保持不變，升級保留精確原 Membership 與結束期限
- 加密備份已在獨立資料庫實際還原，逐表資料及 ACL／RLS／擁有者一致；原本機資料保持不變
- 測試程式：`app/integration/invitationV3.local.mjs`；私人 fixture、帳密及備份不納入版本控制

Claude 已複核契約、V3 SQL 及回覆 migration，確認無 SQL 阻擋；`boundaries.json` 記錄補驗的七組情境，包含舊 V1/V2 待接受邀請、實際並行接受、停止協作的兩種先後、來源撤權、分離 Grant 及私有表 ACL

前端已接上分版本條款與自願回覆，V1/V2 舊邀請照原版本處理，新邀請使用 V3；回覆草稿只存在記憶體，重試識別不包含回覆文字。1137 項測試／86 檔與 Pages 建置通過；390／320 寬合成頁沒有水平溢出，按鈕至少 44px，清空回覆後編輯區及焦點保留，不完整開頭不能送出

Claude 前端複核已確認無合併阻擋，並已補上四項建議：異常回覆收據保留原重試編號、隱藏空白唯讀表單、標示失效協作及精確的回覆重試提示

仍待完成：實體 iPhone Safari 驗收，見[受邀者操作卡](IPHONE_SAFARI_RUN_CARD.md)及[完整矩陣](IPHONE_SAFARI_CHECKLIST.md)

目前 Pages 同時保留[展示版](https://chennn231-code.github.io/WinWin/)與接上原雲端資料庫的[正式驗收入口](https://chennn231-code.github.io/WinWin/app/)。展示版使用記憶體資料，正式入口僅供既有驗收帳號與虛構個案；兩者證據分開
