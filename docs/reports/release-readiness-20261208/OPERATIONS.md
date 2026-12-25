# WinWin 本機營運與發布作業

本文件的已執行範圍是隔離、虛構資料環境。所有工具固定使用本輪本機專案及 loopback API，沒有遠端 fallback。正式供應商的權限、設定與還原能力需要另外驗收。

## 啟動及健康檢查

```sh
node app/integration/release.setup.mjs
node app/integration/release.serve.mjs
node scripts/release/health.mjs
```

前端 `http://127.0.0.1:5192/winwin/core`，API `127.0.0.1:59621`，本機 SMTP 捕信介面 `127.0.0.1:59624`。設定在 `/private/tmp/winwin-release-final-20261209`，資料由 Docker volume 保存。一般停止／啟動可保留資料；不要對審閱環境 reset 或使用 `--no-backup`。原先 599xx 核心測試環境保留，不會被這些指令覆蓋。

健康工具輸出 HTTP 狀態、延遲及最近 24 小時的固定錯誤代碼計數。`runtime/RENDER` 等驗收期紀錄含故障注入，不代表已觀察到正式使用事故。資料表不保存錯誤文字、URL、個案內容、email、密碼或 token，匿名客戶端無法寫入，事件 UUID 去重，每分鐘限流。正式排程／通知接收端尚未建立，也未擅自建立未要求的自動化。

## 加密備份與實際還原

先由作業系統或既有安全機制注入 `WINWIN_BACKUP_PASSPHRASE`（至少 20 字元）；不要把值放進聊天、命令參數、Git、文件或驗收日誌。

```sh
node scripts/release/backup.mjs /private/tmp/winwin-new-backup.dump.enc
node scripts/release/backup-rehearsal.mjs
```

- 保護 `public`、`auth`、`winwin_private`、`v2_private`、`supabase_migrations`。包含帳號與核心資料，因此僅保留加密輸出，權限為 0600，不印 dump。
- 格式 `WINWINBK2`：AES-256-GCM authenticated encryption、隨機 salt／IV、scrypt N32768/r8/p1。密鑰不包含於備份；錯誤密鑰或竄改不能進入還原。
- 原生 pg_dump 的 identity sequence ACL 還原差異已實測發現；備份加密容器另外保存原始序列 ACL，還原時精確重建，再核對擁有者／ACL／RLS。
- 演練只建立 `winwin_restore_drill_<pid>`，用本機 `supabase_admin` 還原原擁有者；不在來源資料庫 DROP 或覆寫資料。完成後只清理自身演練資料庫。
- 還原後清除還原出的 Session／refresh token，保留帳號、Identity、權限、照顧與責任歷史。不要讓舊登入憑證在恢復後重新有效。
- 演練密鑰只存在程序記憶體，未保存的密鑰不能用於日後解密；這是驗收用暫時備份。長期營運備份須先由管理者設定分離的安全密鑰保管與保留政策。
- 本機工具限制 dump 記憶體上限；不是已驗證的任意大小正式資料庫備份方案。若正式版本使用檔案 Storage，其物件備份另行納入。

移至新的正式平台時，先由供應商受控建立角色／extension，再依核准程序還原。資料庫 dump 不備份外部 SMTP、JWT 私鑰或供應商控制台設定。`authenticator` 的 `pgrst.db_pre_request` 是角色設定，正式復原後必須重新核對指向 `public.winwin_check_request_session` 並重載 PostgREST；若已有其他 hook，不能盲目覆蓋。必須再次執行登入、失權與 stale-token 反向驗收。

## migration 執行與復原

```sh
bash scripts/verification/verify-migration-manifest.sh
node app/integration/release.migrations.mjs
```

本輪三個新增 migration：

1. `20261208100000_winwin_release_sessions_operations.sql`：live Session／帳號檢查、照顧 API 僅接受密碼登入、健康與錯誤事件。
2. `20261208110000_winwin_core_care_facts.sql`：CareNeed provenance、更新連結、明確問題後續結果及授權讀取。
3. `20261208120000_winwin_authority_end_closure.sql`：失效授權的明確責任閉合，沿用既有重新指派。

原 26 個 migration 不改寫。除明確加強 `core_account_eligible()`，原有 canonical 函式保存；新的 PostgREST pre-request 保護也涵蓋歷史 RPC／直接 table requests。

本機套用工具要求先完成加密備份、完整 manifest 檢查及固定本機端點：

```sh
# WINWIN_BACKUP_PASSPHRASE 及 WINWIN_BACKUP_OUTPUT 由安全環境提供
node scripts/release/migrate-local.mjs
```

新增 migration 本身在交易內。套用後明確通知 PostgREST 刷新 schema cache，並以真正 API smoke 驗證新增 RPC；不以 SQL 建立成功代替 API 可用。驗收已實際注入失敗並確認無殘留 probe table 或資料變更。部署後若已有新資料，不執行未經審查的 down migration、DROP 或整庫覆蓋；先停止受影響寫入，保存證據與新備份，優先新增 forward-fix migration。可在資料格式相容時回退前端 artifact，但不移除安全檢查或責任歷史。

## SMTP 與實體手機

```sh
node scripts/release/smtp-preflight.mjs
node scripts/release/device-preflight.mjs
```

SMTP preflight 只列設定名稱是否齊全，不印值、不偷偷寄外部信。需要已驗證的寄件網域／地址、供應商／host／port、由安全環境提供的 username／password，以及明確測試收件地址。`supabase/templates/confirmation.html`、`recovery.html` 已在真實本機 Auth／SMTP 執行，正式設定需沿用受控的 SiteURL 與精確 callback allowlist。外部投遞到 Gmail、垃圾郵件分類、SPF／DKIM／DMARC 及真實收件確認尚未通過；不能以本機捕信代替。

手機不能直接用電腦的 127.0.0.1 當作網路地址。Android 可在明確選定且授權 USB 偵錯的裝置上，使用 ADB reverse 將 5192 及 59621 轉到電腦 loopback；本機目前沒有 adb，尚未連線任何裝置。iOS 或非 USB 路徑需要核准的 HTTPS 測試來源及正確 Auth callback；不要為了方便而公開資料庫、使用任意 tunnel 或放寬 allowlist。完成裝置資訊與路徑後，驗證實體鍵盤、觸控、Safari／Chrome、返回／背景恢復、收信開啟、慢網與失權。

## 發布包與外部授權

```sh
node scripts/release/prepare-package.mjs
```

工具要求帳號／需求／migration／備份／健康證據全通過，再建立 source、build、migration、郵件模板、驗證與營運工具的審閱包及 SHA-256 清單。套件不含 `.env`、node_modules、私鑰、密碼或備份密鑰；隔離 build 指向 loopback，不能當作已公開部署的正式 artifact。

正式發布仍需指定：hosting／Supabase 目標專案與環境、HTTPS 網域、精確 callback、SMTP 寄件身分與安全秘密注入、備份／監控責任人，以及允許的 migration 與部署操作。準備這些可審查成果不代表已取得公開部署、正式資料庫變更、付費或 App 商店提交授權；本輪未執行上述外部操作。
