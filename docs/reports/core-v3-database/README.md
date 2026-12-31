# V3 明示同意與自願回覆：資料庫階段

實作已完成本機 PostgreSQL 17.6／真實 Supabase Auth 與 PostgREST 的第一階段驗收，尚未代表雲端部署或實體 iPhone Safari 通過

- 33 份正式 migration 的指紋逐一核對，並在全新隔離資料庫成功套用；沒有複製 Auth 帳號資料
- 真實本機合成帳號通過七組 API 情境：六項權限明示接受與重試、回覆不建立工作／不解決問題、300 字與身分界線、已解決後收據重試、實際重疊的回覆與撤權、V1 升級、V2 升級
- V1／V2 原 Grant 的四項／五項能力保持不變，升級保留精確原 Membership 與結束期限
- 加密備份已在獨立資料庫實際還原，逐表資料及 ACL／RLS／擁有者一致；原本機資料保持不變
- 測試程式：`app/integration/invitationV3.local.mjs`；私人 fixture、帳密及備份不納入版本控制

仍待完成：Claude SQL 複核、更多邀請與撤權交錯／分離授權的負向驗收、V3 與正式回覆前端接線、遠端專案恢復與唯讀盤點／備份還原／部署、實體 iPhone Safari 驗收

公開 Pages 仍是展示版，沒有接上本機或正式資料庫
