# WinWin 帳號、需求及營運準備交付

交付日：2026-12-09（Asia/Taipei）。主專案：`/Volumes/WinWin Recovery/care-continuity-mvp-engine-implementation`。本輪接續真實雙帳號核心，不另建登入、權限或責任模型；維持 2026-12-15 全專案交付目標。

## 可操作入口

**http://127.0.0.1:5192/winwin/core**

本機捕信介面：**http://127.0.0.1:59624**。使用兩個不同瀏覽器設定檔註冊虛構 A、B；本次必須實際收取本機 SMTP 郵件、點擊確認連結，再以密碼登入及完成首次身分設定。信箱確認不建立個案權限。測試密碼及一次性連結不寫入驗收證據。

A 建立個案，可新增 CareNeed、連結更新、邀請 B、建立問題與工作；B 明確接受／開始／完成。A 另行確認問題後續，可選持續追蹤、需要新工作、轉介安排或確認解決。撤權及授權自然到期後，後續讀寫停止，舊責任明確閉合後再重新指派。

「忘記密碼」及「重新寄送驗證信」在登入頁；帳號安全中的「登出所有裝置」會重新驗證伺服器撤銷結果，網路失敗保持鎖定並可真正重試。恢復模式跨刷新仍不能開啟照顧 API，無效恢復連結不能更改另一個原本登入的帳號。

舊版 599xx／5190 審閱環境保留為先前版本；本輪目前入口為 5192，整條操作只需此入口，不需切換實驗頁或輸入 UUID。

## 四項工作結果

### 1. 正式帳號流程的實作與隔離驗收

- 真實 Auth／SMTP：註冊、確認、重寄、一次性連結、忘記密碼及密碼更新，並測試重複／過期／無效連結。
- 憑證離開網址歷史；referrer 不帶出連結；不把 email 確認 Session 或恢復 Session 當作照顧 API 的密碼登入。
- 新密碼前後比對、後端最少 10 字元；密碼更新後全域登出。
- 每次 PostgREST 請求重新核對 live Session、期限與 server-owned 帳號狀態，涵蓋歷史 RPC 及直接表格讀取。
- 保留共享 Auth mutation 序列鎖。SDK 在失敗登出時可能已清掉本機 Session，現在保留必要的短期撤銷憑證於記憶體，重試確實向伺服器撤銷，不虛報所有裝置已登出。

**尚未驗收：**向外部 Gmail 的真正投遞。已收到測試收件地址，但尚缺寄信供應商、已驗證寄件身分及安全 SMTP 設定位置；未要求把密碼或 API key 貼到聊天。失去原信箱或 Identity 綁定異常依身分治理人工核對，不自動合併／重綁歷史。

### 2. 完整需求核對及缺口實作

已依現行 2026-10-09 產品邊界、未被取代的 Frozen v1 及既有契約逐項核對，見 [需求矩陣](REQUIREMENTS.md)。唯讀比對的舊備份心規格沒有覆蓋 WinWin。

本輪補上真實 CareNeed 保存／作者 provenance／更新連結、有效成員與期限事實、明確問題後續種類，以及授權自然失效後的責任閉合。沿用同一 Membership／Grant 與既有 Action 接續；沒有把工作完成當成問題解決，沒有自動替補、假稱專業資格或實際服務受理。

既有展示及 Historical Runtime 不刪除；競賽 72 小時仍明示虛構，與實際 Core 雙帳號驗收分開。矩陣保留其他草案／候選項，不把本輪完成推論為全部歷史 Prototype 都已產品化或縮減全專案需求。

### 3. 使用環境、慢網路及跨裝置

實際執行桌機／手機尺寸的隔離瀏覽器帳號、500ms／64KBps 網路節流、重複提交、伺服器已寫入但回應中斷之重試、登入競爭、重新整理與重新登入保存。

以另一個獨立工作階段驗證全域登出／密碼更新後失效；仍未到 JWT expiry 的舊 token 被拒絕，帳號停用及 Session not_after 期限也有效。授權背景輪詢不破壞未變動的表單，失權後清空受保護內容；不是瞬間推播或追回已合法提供的內容。

**尚未驗收：**實體手機。手機型號、OS、瀏覽器及可連線路徑尚未提供，沒有將 Chrome 尺寸模擬宣稱為真機。詳見 [營運與裝置說明](OPERATIONS.md)。

### 4. 營運與發布準備

已建立並實跑加密備份／隔離還原、正確 owner／ACL／RLS 及 identity sequence ACL、還原後登入失效、來源資料保全、migration 失敗交易回滾、健康檢查與固定代碼錯誤追蹤。

另提供固定本機、先備份後 migration 的工具、復原／forward-fix 作業與 source／build／migration／郵件模板／工具的 SHA-256 審閱包。參閱 [營運作業](OPERATIONS.md)。未公開部署、未變更遠端正式資料庫、未使用付費服務或提交 App 商店。

## 證據索引

最終結果：922／922 單元與回歸測試、16 組真實 SMTP／瀏覽器驗收、5 組需求／權限驗收、加密還原與 29 個 migration 的 fresh／升級驗證均通過；TypeScript 與 build 通過。

| 檔案 | 實際內容 |
|---|---|
| `acceptance/results.json` | 真實 SMTP、雙帳號完整流程、慢網路、恢復與撤銷、過期／重試反向驗收 |
| `acceptance/*.png` | 虛構資料的桌機、手機尺寸、慢網及競賽保全畫面；不包含密碼或一次性連結 |
| `care-facts.json` | CareNeed、最低分享、明確後續結果、真正授權到期與責任接續 |
| `unit-results.json` | 全部既有回歸及新增安全測試 |
| `typecheck.log`、`build.log` | TypeScript 與 build |
| `release-migrations.json` | 26→29 舊資料／函式保全、fresh、完整 migration 來源雜湊 |
| `migration-manifest.log` | 原 26 檔不變，29 個有序 migration 完整性 |
| `backup-rehearsal.json` | 真實加密／還原、錯誤密鑰拒絕、ACL／RLS、Session 失效、回滾 |
| `health.json` | Auth／API／SMTP HTTP 狀態、延遲及無內容的錯誤計數 |
| `package.json`、`winwin-core-review-package.tar.gz` | 可審查 artifact、來源與檔案雜湊，並非公開部署 |
| `preservation.json`、`source-inventory.json` | 執行前原檔保全、刻意變更與交付來源 |
| `pre-change/` | 所有被編輯原檔的本輪執行前副本 |

## 重啟與重跑

在 USB 主專案執行：

```sh
node app/integration/release.setup.mjs
node app/integration/release.serve.mjs
```

停止 5192 前端後重跑驗收（驗收器會啟動自己的前端）：

```sh
node app/integration/release.acceptance.mjs
node app/integration/release.facts.mjs
node app/integration/release.migrations.mjs
node scripts/release/backup-rehearsal.mjs
node scripts/release/health.mjs
bash scripts/verification/verify-migration-manifest.sh
npm --prefix app run typecheck
npm --prefix app test
npm --prefix app run build
```

驗證器不讀 app `.env` 或連遠端；只使用專屬 loopback 後端與虛構帳號。瀏覽器使用既有 Chrome／Playwright，跨機器可用 `WINWIN_PLAYWRIGHT_MODULE`、`WINWIN_BROWSER_EXECUTABLE` 指定已安裝路徑。本機 SMTP 捕獲不代表外部送達。

## 停止界線與後續

本輪可在隔離環境自行完成的實作、整合、驗收及審閱成果均持續完成。仍需外部資訊／授權的部分為：

1. 寄信供應商、已驗證寄件網域／地址與安全設定位置，接通已提供的測試收件地址，實測外部投遞。
2. 手機型號／系統／瀏覽器及 USB 或核准 HTTPS 路徑，執行真機。
3. 若進入正式發布：指定 hosting／Supabase 目標、HTTPS／callback、秘密注入與營運責任人，並明確授權遠端 migration／部署。先完成可審查成果，才進入這些外部操作。

本文件不是全專案正式上線完成聲明，仍保留 2026-12-15 目標與現行完整範圍。
